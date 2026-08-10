import { Patrimony, PatrimonySector } from '../types';

// Gera e abre a "Ficha de Identificação e Inventário do Setor" (formato de
// impressão) para um setor de patrimônio, listando os bens atualmente
// alocados nele. Usado tanto na tela de Setores (Patrimônio) quanto na aba
// de Patrimônios do Operador.
export function printPatrimonySectorFicha(sector: PatrimonySector, sectorPatrimonies: Patrimony[], respName: string): void {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
        alert('O navegador bloqueou a nova janela. Por favor, permita popups para este site.');
        return;
    }

    const html = `
        <!DOCTYPE html>
        <html lang="pt-BR">
        <head>
        <meta charset="UTF-8">
        <title>Ficha de Identificação do Setor — Patrimônio</title>
        <style>
          *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; font-family: Arial, sans-serif; }
          body { padding: 20px; color: #000; background: #fff; font-size: 11px; }

          .ficha { border: 1px solid #000; max-width: 1000px; margin: 0 auto; display: flex; flex-direction: column; }

          .cab { display: flex; border-bottom: 1px solid #000; }
          .cab-logo { width: 80px; display: flex; align-items: center; justify-content: center; font-weight: bold; color: #1a3560; border-right: 1px solid #000; padding: 10px; }
          .cab-titulo { flex: 1; padding: 10px; border-right: 1px solid #000; display: flex; flex-direction: column; justify-content: center; }
          .cab-titulo .inst { font-size: 11px; text-transform: uppercase; }
          .cab-titulo .subtit { font-size: 14px; font-weight: bold; text-transform: uppercase; margin-top: 2px; }
          .cab-meta { width: 250px; display: flex; flex-direction: column; }
          .cab-meta .meta-row { padding: 4px 8px; border-bottom: 1px solid #000; flex: 1; display: flex; align-items: center; }
          .cab-meta .meta-row:last-child { border-bottom: none; }

          .sec-titulo { background: #111; color: #fff; text-align: center; font-weight: bold; font-size: 11px; text-transform: uppercase; padding: 6px; border-bottom: 1px solid #000; }

          .dados-setor { width: 100%; border-collapse: collapse; }
          .dados-setor td { border-bottom: 1px solid #000; padding: 6px 8px; font-size: 11px; }
          .dados-setor .rotulo { width: 260px; font-weight: normal; text-transform: uppercase; border-right: 1px solid #000; }
          .dados-setor .valor { outline: none; }
          .dados-setor .valor:focus { background: #fffde7; }

          .area-foto { border-bottom: 1px solid #000; margin: 0; min-height: 400px; display: flex; flex-direction: column; align-items: center; justify-content: center; position: relative; background: #f9f9f9; padding: 10px; cursor: pointer; }
          .area-foto:hover { background: #f0f0f0; }
          .area-foto img { max-width: 100%; max-height: 500px; object-fit: contain; }
          .area-foto .placeholder { text-align: center; color: #999; }
          .area-foto .placeholder svg { width: 48px; height: 48px; margin: 0 auto 6px auto; opacity: 0.5; }

          .tab-itens { width: 100%; border-collapse: collapse; }
          .tab-itens th { background: #111; color: #fff; font-size: 9px; font-weight: bold; text-align: center; text-transform: uppercase; padding: 6px; border: 1px solid #000; border-top: none; }
          .tab-itens td { border: 1px solid #000; padding: 4px 6px; font-size: 10px; vertical-align: middle; outline: none; }
          .tab-itens td:focus { background: #fffde7; }

          .col-item { width: 40px; text-align: center; }
          .col-etiq { width: 80px; text-align: center; }
          .col-desc { }
          .col-status { width: 80px; text-align: center; }
          .col-qtd { width: 60px; text-align: center; }

          #upload-input { display: none; }

          .no-print-btn { display: block; margin: 0 auto 20px auto; background: #1a3560; color: #fff; border: none; padding: 10px 20px; font-size: 14px; cursor: pointer; font-weight: bold; border-radius: 4px; }
          .no-print-btn:hover { background: #0f1e3c; }

          @media print {
              @page { size: landscape; margin: 10mm; }
              body { padding: 0; background: #fff; }
              .ficha { border: 1px solid #000; max-width: 100%; }
              .no-print { display: none !important; }
          }
          .nome-desc-w { display: flex; flex-direction: column; }
          .nome-desc-w strong { font-size: 10px; }
          .nome-desc-w span { font-size: 9px; color: #444; margin-top: 1px; }
        </style>
        </head>
        <body>
            <button class="no-print-btn no-print" onclick="window.print()">Imprimir Ficha (Após as edições estarem prontas)</button>
            <div class="ficha">
                <div class="cab">
                    <div class="cab-logo">CAB</div>
                    <div class="cab-titulo">
                        <div class="inst">Unidade de Gestão Patrimonial</div>
                        <div class="subtit">Ficha de Identificação e<br>Inventário do Setor</div>
                    </div>
                    <div class="cab-meta">
                        <div class="meta-row"><span class="meta-label">Ficha nº:&nbsp;</span><span contenteditable="true">01 / 01</span></div>
                        <div class="meta-row"><span class="meta-label">Local:&nbsp;</span><span contenteditable="true">${sector.name}</span></div>
                        <div class="meta-row"><span class="meta-label">Data de Emissão:&nbsp;</span><span contenteditable="true">${new Date().toLocaleDateString('pt-BR')}</span></div>
                        <div class="meta-row"><span class="meta-label">Total de Bens:&nbsp;</span><span contenteditable="true">${sectorPatrimonies.length}</span></div>
                    </div>
                </div>

                <div class="sec-titulo">DADOS DO SETOR</div>
                <table class="dados-setor">
                    <tr>
                        <td class="rotulo">NOME DO SETOR:</td>
                        <td class="valor" contenteditable="true">${sector.name}</td>
                    </tr>
                    <tr>
                        <td class="rotulo">LOCALIZAÇÃO EXATA (SALA/ANDAR/PRÉDIO):</td>
                        <td class="valor" contenteditable="true">${sector.description || ''}</td>
                    </tr>
                    <tr>
                        <td class="rotulo">RESPONSÁVEL DO SETOR:</td>
                        <td class="valor" contenteditable="true">${respName}</td>
                    </tr>
                </table>

                <div class="sec-titulo">IMAGEM GERAL DO SETOR (VISÃO DO ESPAÇO)</div>
                <div class="area-foto" id="area-foto" onclick="document.getElementById('upload-input').click()">
                    ${sector.environmentPhoto
                        ? `<img id="img-preview" src="${sector.environmentPhoto}" alt="Foto do Ambiente" />`
                        : `<div class="placeholder" id="placeholder-box">
                             <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                             <p style="font-weight:bold;">IMAGEM GERAL DO SETOR</p>
                             <p style="font-size:10px;margin-top:2px;">Clique aqui para inserir a foto do ambiente</p>
                           </div>
                           <img id="img-preview" src="" style="display:none;" />`}
                    <input type="file" id="upload-input" accept="image/*" class="no-print">
                </div>

                <div class="sec-titulo">DESCRIÇÃO DETALHADA DOS ITENS NO SETOR</div>
                <table class="tab-itens">
                    <thead>
                        <tr>
                            <th class="col-item">Nº ITEM</th>
                            <th class="col-etiq">CÓDIGO PATRIMÔNIO<br>(ETIQUETA)</th>
                            <th class="col-desc">NOME / DESCRIÇÃO DO BEM</th>
                            <th class="col-status">NOTA FISCAL</th>
                            <th class="col-status">CLASSIFICAÇÃO CONTÁBIL</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${sectorPatrimonies.length > 0 ? sectorPatrimonies.map((p, i) => `
                            <tr>
                                <td class="col-item" contenteditable="true">${i + 1}</td>
                                <td class="col-etiq" contenteditable="true">${p.tagNumber}</td>
                                <td contenteditable="true" class="nome-desc-w"><strong>${p.name}</strong><span style="color:#555;font-size:9px;">${p.description || ''}</span></td>
                                <td class="col-status" contenteditable="true">-</td>
                                <td class="col-status" contenteditable="true">-</td>
                            </tr>
                        `).join('') : `<tr><td colspan="5" style="text-align:center;padding:20px;color:#888;font-size:11px;">Nenhum item alocado neste setor.</td></tr>`}
                    </tbody>
                </table>
            </div>

            <script>
                // Lógica para permitir o upload da imagem clicando na área
                document.getElementById('upload-input').addEventListener('change', function(e) {
                    const file = e.target.files[0];
                    if (file) {
                        const reader = new FileReader();
                        reader.onload = function(event) {
                            const imgPreview = document.getElementById('img-preview');
                            const placeholder = document.getElementById('placeholder-box');
                            imgPreview.src = event.target.result;
                            imgPreview.style.display = 'block';
                            if (placeholder) {
                                placeholder.style.display = 'none';
                            }
                        };
                        reader.readAsDataURL(file);
                    }
                });

                // Evita quebra de linha com "Enter" nas propriedades de string simples
                document.querySelectorAll('span[contenteditable="true"]').forEach(el => {
                    el.addEventListener('keydown', function(e) {
                        if (e.key === 'Enter') {
                            e.preventDefault();
                            this.blur();
                        }
                    });
                });
            </script>
        </body>
        </html>
    `;
    printWindow.document.write(html);
    printWindow.document.close();
}
