/**
 * Relatório mensal por e-mail.
 *
 * No dia escolhido (padrão: dia 1, às 8h), o servidor envia à direção um resumo do mês
 * anterior — gasto, comparação com o mês anterior e com o ano passado, gasto por setor
 * com orçamento, indicadores do processo e perdas de inventário — com a planilha em anexo.
 *
 * .env (sem SMTP_HOST, o envio fica desligado e o resto do sistema funciona normalmente):
 *   SMTP_HOST=smtp.gmail.com   SMTP_PORT=587   SMTP_USER=almoxarifado@escola   SMTP_PASS=senha-de-app
 *   SMTP_FROM="GAP Almoxarifado <almoxarifado@escola>"
 *   REPORT_EMAIL_TO=direcao@escola, financeiro@escola
 *   REPORT_EMAIL_DAY=1   REPORT_EMAIL_HOUR=8
 */
const fs = require('fs');
const path = require('path');
const log = require('./logger');

const configuracao = () => ({
    ativo: !!(process.env.SMTP_HOST && process.env.REPORT_EMAIL_TO),
    host: process.env.SMTP_HOST || '',
    porta: Number(process.env.SMTP_PORT) || 587,
    usuario: process.env.SMTP_USER || '',
    remetente: process.env.SMTP_FROM || process.env.SMTP_USER || '',
    destinatarios: String(process.env.REPORT_EMAIL_TO || '').split(/[,;]/).map((s) => s.trim()).filter(Boolean),
    dia: Math.min(28, Math.max(1, Number(process.env.REPORT_EMAIL_DAY) || 1)),
    hora: Math.min(23, Math.max(0, Number(process.env.REPORT_EMAIL_HOUR ?? 8))),
});

const ARQUIVO_STATUS = () => path.join(require('./autoBackup').PASTA, 'email-status.json');
const lerStatus = () => { try { return JSON.parse(fs.readFileSync(ARQUIVO_STATUS(), 'utf8')); } catch { return {}; } };
const gravarStatus = (s) => { try { fs.mkdirSync(path.dirname(ARQUIVO_STATUS()), { recursive: true }); fs.writeFileSync(ARQUIVO_STATUS(), JSON.stringify(s, null, 2)); } catch { /* ignora */ } };

const brl = (n) => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (n) => (n == null ? '—' : `${n > 0 ? '+' : ''}${n.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/** Monta o e-mail (assunto, HTML e anexo CSV) a partir dos indicadores do mês de referência. */
const montarEmail = (d) => {
    const r = d.resumo;
    const linhasSetor = d.porSetor.map((s) => `<tr><td>${esc(s.setor)}</td><td style="text-align:right">${brl(s.gastoMesAtual)}</td>
        <td style="text-align:right">${s.orcamento != null ? brl(s.orcamento) : '—'}</td>
        <td style="text-align:right;color:${s.alerta === 'estourado' ? '#b91c1c' : s.alerta === 'atencao' ? '#b45309' : '#374151'}">${s.usoOrcamento != null ? `${s.usoOrcamento}%` : '—'}</td></tr>`).join('');
    const p = d.processo;
    const html = `<div style="font-family:Arial,sans-serif;color:#1f2937;max-width:680px">
      <h2 style="color:#9a3412;margin:0 0 4px">Almoxarifado — resumo de ${esc(d.referencia)}</h2>
      <p style="color:#6b7280;margin:0 0 16px">Colégio Americano Batista · gerado automaticamente pelo GAP</p>
      <table style="border-collapse:collapse;width:100%;margin-bottom:16px"><tr>
        <td style="padding:10px;border:1px solid #e5e7eb"><small>Gasto com material</small><br><b style="font-size:18px">${brl(r.gastoMes)}</b><br><small>${pct(r.variacaoMesAnterior)} vs mês anterior · ${pct(r.variacaoAnoPassado)} vs ano passado</small></td>
        <td style="padding:10px;border:1px solid #e5e7eb"><small>Pedidos atendidos</small><br><b style="font-size:18px">${r.pedidosMes}</b></td>
        <td style="padding:10px;border:1px solid #e5e7eb"><small>Perdas de inventário (período)</small><br><b style="font-size:18px">${brl(r.perdasPeriodo)}</b></td>
      </tr></table>
      <h3 style="margin:12px 0 6px">Gasto por setor no mês</h3>
      <table style="border-collapse:collapse;width:100%;font-size:13px" border="1" cellpadding="6"><tr style="background:#1f2937;color:#fff"><th align="left">Setor</th><th align="right">Gasto</th><th align="right">Orçamento</th><th align="right">Uso</th></tr>${linhasSetor || '<tr><td colspan="4">Sem consumo no mês.</td></tr>'}</table>
      <h3 style="margin:16px 0 6px">Processo</h3>
      <p style="margin:0">Aprovação (mediana): <b>${p.horasAprovacaoMediana != null ? `${p.horasAprovacaoMediana} h` : '—'}</b> · Retirada após aprovar: <b>${p.horasRetiradaMediana != null ? `${p.horasRetiradaMediana} h` : '—'}</b> · Negados: <b>${p.percentualNegados != null ? `${p.percentualNegados}%` : '—'}</b> · Reservas paradas há 7+ dias: <b>${p.reservasParadas7Dias}</b></p>
      <p style="color:#6b7280;font-size:12px;margin-top:18px">A planilha com o gasto por setor mês a mês segue em anexo. Detalhes em Relatórios → Indicadores.</p></div>`;
    const csv = ['\uFEFFSetor;' + d.meses.join(';') + ';Total;Orçamento mensal',
        ...d.porSetor.map((s) => [s.setor, ...s.valores.map((v) => String(v).replace('.', ',')), String(s.total).replace('.', ','), s.orcamento != null ? String(s.orcamento).replace('.', ',') : ''].join(';'))].join('\r\n');
    return { assunto: `Almoxarifado CAB — resumo de ${d.referencia}`, html, anexo: { filename: `gasto_por_setor_${d.referencia.replace('/', '-')}.csv`, content: csv } };
};

/** Envia o resumo do mês de referência (padrão: mês anterior). */
const enviarResumo = async ({ referencia, para, transporte } = {}) => {
    const cfg = configuracao();
    const destinatarios = para ? [para] : cfg.destinatarios;
    if (!transporte && !cfg.host) throw Object.assign(new Error('Envio de e-mail não configurado (SMTP_HOST no backend/.env).'), { statusCode: 400 });
    if (!destinatarios.length) throw Object.assign(new Error('Nenhum destinatário (REPORT_EMAIL_TO no backend/.env).'), { statusCode: 400 });
    const hoje = new Date();
    const ref = referencia || new Date(hoje.getFullYear(), hoje.getMonth() - 1, 15);
    const dados = await require('./indicators').indicadores({ meses: 12, referencia: ref });
    const email = montarEmail(dados);
    const nodemailer = require('nodemailer');
    const t = transporte || nodemailer.createTransport({
        host: cfg.host, port: cfg.porta, secure: cfg.porta === 465,
        auth: cfg.usuario ? { user: cfg.usuario, pass: process.env.SMTP_PASS || '' } : undefined,
    });
    const info = await t.sendMail({ from: cfg.remetente || 'GAP <nao-responda@localhost>', to: destinatarios.join(', '), subject: email.assunto, html: email.html, attachments: [email.anexo] });
    return { ok: true, referencia: dados.referencia, destinatarios, id: info.messageId };
};

/** Agendamento: confere de hora em hora se é o dia/hora do envio e se ainda não enviou neste mês. */
const iniciarEnvioMensal = () => {
    const cfg = configuracao();
    if (!cfg.ativo) { log.info('Relatório mensal por e-mail: desligado (configure SMTP_HOST e REPORT_EMAIL_TO no .env para ativar).'); return; }
    log.info(`Relatório mensal por e-mail: todo dia ${cfg.dia}, a partir das ${cfg.hora}h, para ${cfg.destinatarios.join(', ')}`);
    const checar = async () => {
        const agora = new Date();
        const chave = `${agora.getFullYear()}-${agora.getMonth() + 1}`;
        const status = lerStatus();
        if (agora.getDate() < cfg.dia || (agora.getDate() === cfg.dia && agora.getHours() < cfg.hora) || status.ultimoMesEnviado === chave) return;
        try {
            const r = await enviarResumo();
            gravarStatus({ ...status, ultimoMesEnviado: chave, ultimoEnvio: new Date().toISOString(), ultimoResultado: `Enviado (${r.referencia}) para ${r.destinatarios.join(', ')}` });
            log.info(`Relatório mensal enviado: ${r.referencia}`);
        } catch (e) {
            gravarStatus({ ...status, ultimoErro: `${new Date().toISOString()} — ${e.message}` });
            log.error(`Falha ao enviar o relatório mensal: ${e.message}`);
        }
    };
    setTimeout(checar, 2 * 60 * 1000).unref();
    setInterval(checar, 60 * 60 * 1000).unref();
};

const situacaoEmail = () => { const c = configuracao(); return { ...c, usuario: c.usuario ? `${c.usuario.slice(0, 3)}…` : '', ...lerStatus() }; };

module.exports = { enviarResumo, iniciarEnvioMensal, situacaoEmail, montarEmail, configuracao };
