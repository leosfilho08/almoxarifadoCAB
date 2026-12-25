import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useData } from '../context/DataContext';
import { Card, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { PageHeader, Segmented } from '../components/ui/Common';
import { BackupStatusCard } from '../components/BackupStatusCard';
import { EmailReportCard } from '../components/EmailReportCard';
import { DataFolderCard } from '../components/DataFolderCard';
import { ReservationSettingsCard } from '../components/ReservationSettingsCard';
import { OperationSettingsCard } from '../components/OperationSettingsCard';
import { FiscalSettingsCard } from '../components/FiscalSettingsCard';
import { ThemeSelector } from '../components/ThemeToggle';
import { IconSettings, IconDownload, IconUpload, IconRefresh, IconFile, IconBuilding, IconCheck, IconAlert } from '../components/ui/Icons';
import { getDbStatus, checkBackup, BackupCheck } from '../lib/api';
import { plural } from '../lib/format';

type Status = Awaited<ReturnType<typeof getDbStatus>>;

const Settings: React.FC = () => {
    const { exportData, restoreBackup, importPlanilha } = useData();
    const [status, setStatus] = useState<Status | null>(null);
    const [files, setFiles] = useState<File[]>([]);
    const [mode, setMode] = useState<'merge' | 'replace'>('merge');
    const [confirm, setConfirm] = useState(false);
    const [confirmText, setConfirmText] = useState('');
    const [restoring, setRestoring] = useState(false);
    const [result, setResult] = useState<any>(null);
    const [check, setCheck] = useState<BackupCheck | null>(null);
    const [checking, setChecking] = useState(false);
    const [planilhaBusy, setPlanilhaBusy] = useState(false);
    const [planilhaResult, setPlanilhaResult] = useState<any>(null);
    const [exporting, setExporting] = useState(false);
    const [drag, setDrag] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    const loadStatus = () => getDbStatus().then(setStatus).catch((e) => toast.error(e.message));
    useEffect(() => { loadStatus(); }, []);

    const pickFiles = (list: FileList | null) => {
        if (!list) return;
        const accepted = Array.from(list).filter((f) => /\.(json|ndjson|bson)(\.gz)?$/i.test(f.name));
        if (accepted.length < list.length) toast.error('Alguns arquivos foram ignorados (use .json ou .bson).');
        setFiles(accepted);
        setResult(null);
        setCheck(null);
    };

    const doCheck = async () => {
        setChecking(true); setCheck(null);
        try { setCheck(await checkBackup(files)); } catch { /* toast já exibido */ } finally { setChecking(false); }
    };

    const doRestore = async () => {
        setConfirm(false);
        setRestoring(true);
        try {
            const r = await restoreBackup(files, mode);
            setResult(r);
            toast.success('Backup restaurado com sucesso!');
            setFiles([]);
            if (inputRef.current) inputRef.current.value = '';
            loadStatus();
        } catch { /* toast já exibido */ } finally { setRestoring(false); setConfirmText(''); }
    };

    const doPlanilha = async () => {
        setPlanilhaBusy(true);
        try {
            const r = await importPlanilha();
            setPlanilhaResult(r.report);
            toast.success(r.message);
            loadStatus();
        } catch { /* toast */ } finally { setPlanilhaBusy(false); }
    };

    return (
        <div className="space-y-6">
            <PageHeader title="Backup e configurações" subtitle="Aparência, cópias de segurança, restauração do MongoDB e importação da planilha patrimonial." icon={<IconSettings />} />
            <BackupStatusCard />
            <OperationSettingsCard />
            <FiscalSettingsCard />
            <ReservationSettingsCard />
            <DataFolderCard />
            <EmailReportCard />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="space-y-6">
                    <Card>
                        <CardHeader title="Aparência" subtitle="Tema claro, escuro ou seguindo o Windows/celular" />
                        <div className="p-5"><ThemeSelector /></div>
                    </Card>
                </div>

                <Card className="lg:col-span-2">
                    <CardHeader title="Banco de dados" subtitle={status ? `Banco "${status.database}" em ${status.host}` : 'Carregando...'}
                        actions={<Button size="sm" variant="ghost" icon={<IconRefresh className="h-4 w-4" />} onClick={loadStatus}>Atualizar</Button>} />
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-5">
                        {status?.counts?.map((c) => (
                            <div key={c.collection} className="rounded-xl border border-gray-200 px-3 py-2">
                                <p className="truncate text-[11px] font-semibold text-gray-600" title={c.collection}>{c.label}</p>
                                <p className="text-lg font-black text-gray-900">{c.count.toLocaleString('pt-BR')}</p>
                            </div>
                        ))}
                    </div>
                </Card>
            </div>

            <Card>
                <CardHeader title="Fazer backup agora" subtitle="Baixa um arquivo único com TODAS as coleções (inclusive patrimônio), no mesmo formato do MongoDB Compass." />
                <div className="p-5 flex flex-wrap items-center gap-3">
                    <Button icon={<IconDownload className="h-4 w-4" />} loading={exporting} onClick={async () => { setExporting(true); await exportData(); setExporting(false); }}>Baixar backup completo (.json)</Button>
                    <p className="text-xs text-gray-500">Dica: no servidor também é possível rodar <code className="rounded bg-gray-100 px-1 text-gray-800">npm run backup</code> (gera uma pasta com um arquivo por coleção).</p>
                </div>
            </Card>

            <Card>
                <CardHeader title="Restaurar backup" subtitle="Aceita: arquivos exportados pelo MongoDB Compass (um .json por coleção), mongoexport, mongodump (.bson) e backups deste sistema." />
                <div className="p-5 space-y-4">
                    <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
                        onDrop={(e) => { e.preventDefault(); setDrag(false); pickFiles(e.dataTransfer.files); }}
                        onClick={() => inputRef.current?.click()}
                        className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${drag ? 'border-primary-500 bg-primary-50' : 'border-gray-300 hover:border-primary-400 hover:bg-gray-50'}`}>
                        <IconUpload className="mx-auto h-8 w-8 text-gray-400" />
                        <p className="mt-2 font-semibold text-gray-800">Arraste os arquivos do backup aqui ou clique para selecionar</p>
                        <p className="text-xs text-gray-500">Você pode selecionar vários arquivos de uma vez (ex.: gap.products.json, gap.patrimonies.json...)</p>
                        <input ref={inputRef} type="file" multiple accept=".json,.ndjson,.bson,.gz" className="hidden" onChange={(e) => pickFiles(e.target.files)} />
                    </div>

                    {files.length > 0 && (
                        <div className="rounded-xl border border-gray-200 p-3">
                            <p className="mb-2 text-sm font-semibold text-gray-800">{plural(files.length, 'arquivo selecionado', 'arquivos selecionados')}:</p>
                            <ul className="flex flex-wrap gap-2">{files.map((f) => <li key={f.name} className="chip bg-gray-100 text-gray-700 normal-case tracking-normal"><IconFile className="h-3.5 w-3.5" />{f.name} · {(f.size / 1024).toFixed(0)} KB</li>)}</ul>
                        </div>
                    )}

                    <div className="flex flex-col md:flex-row md:items-center gap-3">
                        <Segmented value={mode} onChange={setMode} options={[{ value: 'merge', label: 'Mesclar (seguro)' }, { value: 'replace', label: 'Substituir coleções' }]} />
                        <p className="text-xs text-gray-600 flex-1">
                            {mode === 'merge'
                                ? 'Insere os registros do backup e atualiza os que já existem (pelo mesmo ID). Nada que esteja no banco é apagado.'
                                : 'Apaga as coleções presentes no backup e as recria exatamente como estão nos arquivos. Ideal para um banco novo.'}
                        </p>
                        <Button variant="outline" disabled={!files.length} loading={checking} icon={<IconCheck className="h-4 w-4" />} onClick={doCheck} data-testid="verificar-backup">Verificar antes</Button>
                        <Button variant={mode === 'replace' ? 'danger' : 'primary'} disabled={!files.length} loading={restoring} icon={<IconUpload className="h-4 w-4" />} onClick={() => setConfirm(true)}>Restaurar</Button>
                    </div>

                    {check && (
                        <div className={`rounded-xl border p-4 ${check.ok ? 'border-sky-200 bg-sky-50' : 'border-rose-200 bg-rose-50'}`} data-testid="resultado-verificacao">
                            <p className="mb-2 font-bold text-gray-900">Conferência do backup (nada foi gravado)</p>
                            <ul className="mb-2 flex flex-wrap gap-2">{check.collections.map((c) => <li key={c.collection} className="chip bg-white text-gray-700 normal-case tracking-normal">{c.label}: <b className="ml-1">{c.received}</b></li>)}</ul>
                            {check.avisos.length === 0
                                ? <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700"><IconCheck className="h-4 w-4" /> Tudo certo: sem repetições, sem referências quebradas e com administrador ativo. Pode restaurar.</p>
                                : <ul className="space-y-1 text-sm">{check.avisos.map((a, i) => <li key={i} className={a.nivel === 'erro' ? 'font-semibold text-rose-700' : 'text-amber-800'}>{a.nivel === 'erro' ? '✖' : '⚠'} {a.texto}</li>)}</ul>}
                            {check.ignored && check.ignored.length > 0 && <p className="mt-2 text-xs text-amber-700">Arquivos não reconhecidos: {check.ignored.join(', ')}</p>}
                        </div>
                    )}

                    {result && (
                        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                            <p className="mb-2 flex items-center gap-2 font-bold text-emerald-800"><IconCheck className="h-4 w-4" /> {result.message} (modo: {result.mode === 'replace' ? 'substituir' : 'mesclar'})</p>
                            <div className="overflow-x-auto">
                                <table className="table-base">
                                    <thead><tr><th>Coleção</th><th className="!text-right">No backup</th><th className="!text-right">Inseridos</th><th className="!text-right">Atualizados</th><th>Avisos</th></tr></thead>
                                    <tbody>{result.summary.map((r: any) => (
                                        <tr key={r.collection}><td>{r.label}</td><td className="text-right">{r.received}</td><td className="text-right">{r.inserted}</td><td className="text-right">{r.updated}</td><td className="text-xs text-amber-700">{r.errors.join(' · ')}</td></tr>
                                    ))}</tbody>
                                </table>
                            </div>
                            {result.verificacao && (
                                <p className={`mt-2 text-sm font-semibold ${result.verificacao.ok ? 'text-emerald-700' : 'text-rose-700'}`} data-testid="conferencia-final">
                                    {result.verificacao.ok ? '✔ Conferência final: o banco ficou com todos os registros do backup.' : `✖ Conferência final: diferenças em ${result.verificacao.linhas.filter((l: any) => !l.ok).map((l: any) => `${l.label} (esperado ${l.esperado}, no banco ${l.noBanco})`).join('; ')}`}
                                </p>
                            )}
                            {result.ignored?.length > 0 && <p className="mt-2 text-xs text-amber-700">Arquivos não reconhecidos: {result.ignored.join(', ')}</p>}
                        </div>
                    )}
                </div>
            </Card>

            <Card>
                <CardHeader title="Planilha patrimonial (Ficha de Identificação do Setor)" subtitle="Importa os 1.415 bens da planilha, criando automaticamente os LOCAIS e SETORES. Bens já cadastrados (mesma etiqueta) não são alterados." />
                <div className="p-5 space-y-3">
                    <div className="flex flex-wrap items-center gap-3">
                        <Button variant="outline" icon={<IconBuilding className="h-4 w-4" />} loading={planilhaBusy} onClick={doPlanilha}>Importar planilha patrimonial</Button>
                        <p className="text-xs text-gray-500">Recomendado: restaure primeiro o backup antigo e depois importe a planilha — assim nada é duplicado.</p>
                    </div>
                    {planilhaResult && (
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-sm">
                            {[['Na planilha', planilhaResult.total], ['Incluídos', planilhaResult.inserted], ['Completados', planilhaResult.completed], ['Setores criados', planilhaResult.sectorsCreated], ['Locais criados', planilhaResult.locationsCreated]].map(([l, v]) => (
                                <div key={l as string} className="rounded-xl border border-gray-200 px-3 py-2"><p className="text-[11px] text-gray-500">{l}</p><p className="text-lg font-black text-gray-900">{v}</p></div>
                            ))}
                            {planilhaResult.warnings?.map((w: string) => <p key={w} className="col-span-full text-xs text-amber-700">⚠ {w}</p>)}
                        </div>
                    )}
                </div>
            </Card>

            <Modal isOpen={confirm} onClose={() => setConfirm(false)} size="sm" title="Confirmar restauração"
                footer={<div className="flex justify-end gap-2"><Button variant="secondary" onClick={() => setConfirm(false)}>Cancelar</Button>
                    <Button variant={mode === 'replace' ? 'danger' : 'primary'} disabled={mode === 'replace' && confirmText.trim().toUpperCase() !== 'SUBSTITUIR'} onClick={doRestore}>Confirmar</Button></div>}>
                <div className="space-y-3 text-sm text-gray-700">
                    <p>Restaurar <b>{plural(files.length, 'arquivo', 'arquivos')}</b> no modo <b>{mode === 'merge' ? 'mesclar' : 'substituir'}</b>.</p>
                    <p className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-800"><IconAlert className="h-5 w-5 shrink-0" />Faça antes um backup do estado atual (botão "Baixar backup completo").</p>
                    {mode === 'replace' && <>
                        <p>Para confirmar, digite <b>SUBSTITUIR</b>:</p>
                        <input className="field" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoFocus />
                    </>}
                </div>
            </Modal>
        </div>
    );
};

export default Settings;
