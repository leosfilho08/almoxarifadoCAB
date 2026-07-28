
import React, { useState } from 'react';
import { useData } from '../context/DataContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import type { ImportResult } from '../types';

const COLLECTION_LABELS: Record<string, string> = {
    users: 'Usuários',
    categories: 'Categorias',
    sectors: 'Setores',
    suppliers: 'Fornecedores',
    products: 'Produtos',
    orders: 'Pedidos',
    productEntries: 'Entradas de Produto',
};

const Settings: React.FC = () => {
    const { exportData, importData } = useData();
    const [fileContent, setFileContent] = useState<string | null>(null);
    const [fileName, setFileName] = useState<string>('');
    const [isImporting, setIsImporting] = useState(false);
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error', message: string } | null>(null);
    const [importResult, setImportResult] = useState<ImportResult | null>(null);

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        setFeedback(null);
        if (file) {
            setFileName(file.name);
            const reader = new FileReader();
            reader.onload = (e) => {
                const text = e.target?.result;
                setFileContent(text as string);
            };
            reader.readAsText(file);
        } else {
            setFileContent(null);
            setFileName('');
        }
    };

    const generateImportReportPdf = (result: ImportResult) => {
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
            alert('O navegador bloqueou a nova janela. Por favor, permita popups para este site.');
            return;
        }

        const totalInserted = result.results.reduce((s, r) => s + r.inserted, 0);
        const totalFailed = result.results.reduce((s, r) => s + r.failed, 0);
        const now = new Date().toLocaleString('pt-BR');

        const rowsHtml = result.results.map(r => `
            <tr>
                <td>${COLLECTION_LABELS[r.collection] || r.collection}</td>
                <td class="text-right">${r.inserted}</td>
                <td class="text-right">${r.failed}</td>
            </tr>
        `).join('');

        const errorsHtml = result.results.flatMap(r =>
            r.errors.map(err => `<li><strong>${COLLECTION_LABELS[r.collection] || r.collection}:</strong> ${err}</li>`)
        ).join('');

        const passwordsHtml = (result.generatedPasswords || []).map(p => `
            <tr>
                <td>${p.username}</td>
                <td class="font-mono">${p.temporaryPassword}</td>
            </tr>
        `).join('');

        const html = `
            <!DOCTYPE html>
            <html lang="pt-BR">
            <head>
                <meta charset="UTF-8">
                <title>Relatório de Restauração de Backup</title>
                <style>
                    * { box-sizing: border-box; font-family: Arial, sans-serif; }
                    body { padding: 24px; color: #111; font-size: 12px; }
                    h1 { font-size: 20px; margin: 0 0 4px 0; }
                    .subtitle { color: #555; font-size: 12px; margin-bottom: 20px; }
                    h2 { font-size: 14px; margin: 24px 0 8px 0; border-bottom: 1px solid #ccc; padding-bottom: 4px; }
                    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
                    th, td { border: 1px solid #ccc; padding: 6px 8px; font-size: 11px; }
                    th { background: #f3f3f3; text-align: left; text-transform: uppercase; font-size: 10px; }
                    .text-right { text-align: right; }
                    .font-mono { font-family: 'Courier New', monospace; }
                    .summary { display: flex; gap: 16px; margin-top: 8px; }
                    .summary div { border: 1px solid #ccc; border-radius: 6px; padding: 10px 16px; }
                    .summary .label { font-size: 10px; text-transform: uppercase; color: #666; }
                    .summary .value { font-size: 18px; font-weight: bold; }
                    .warning-box { background: #fff8e1; border: 1px solid #ffd54f; border-radius: 6px; padding: 10px 14px; margin-top: 8px; font-size: 11px; }
                    ul { margin: 8px 0 0 0; padding-left: 18px; }
                    .no-print-btn { background: #1a3560; color: #fff; border: none; padding: 10px 20px; font-size: 13px; cursor: pointer; font-weight: bold; border-radius: 6px; margin-bottom: 16px; }
                    @media print { .no-print { display: none !important; } }
                </style>
            </head>
            <body>
                <button class="no-print-btn no-print" onclick="window.print()">Imprimir / Salvar como PDF</button>
                <h1>Relatório de Restauração de Backup</h1>
                <p class="subtitle">Gerado em ${now} — GAP Almoxarifado e Patrimônio</p>

                <div class="summary">
                    <div><div class="label">Registros Importados</div><div class="value">${totalInserted}</div></div>
                    <div><div class="label">Registros com Erro</div><div class="value">${totalFailed}</div></div>
                </div>

                <h2>Resultado por Coleção</h2>
                <table>
                    <thead><tr><th>Coleção</th><th class="text-right">Importados</th><th class="text-right">Com Erro</th></tr></thead>
                    <tbody>${rowsHtml}</tbody>
                </table>

                ${errorsHtml ? `
                    <h2>Erros Encontrados</h2>
                    <ul>${errorsHtml}</ul>
                ` : ''}

                ${passwordsHtml ? `
                    <h2>Medida de Correção Aplicada: Senhas Temporárias</h2>
                    <p>Por segurança, o backup exportado nunca contém o hash da senha dos usuários. Ao restaurar, todo
                    usuário sem senha no arquivo recebeu automaticamente uma senha temporária aleatória, listada abaixo.
                    Repasse-a com segurança a cada pessoa e peça a troca no próximo login.</p>
                    <table>
                        <thead><tr><th>Usuário</th><th>Senha Temporária</th></tr></thead>
                        <tbody>${passwordsHtml}</tbody>
                    </table>
                ` : ''}
            </body>
            </html>
        `;

        printWindow.document.write(html);
        printWindow.document.close();
    };

    const handleImportClick = async () => {
        if (!fileContent) {
            setFeedback({ type: 'error', message: 'Por favor, selecione um arquivo para importar.' });
            return;
        }

        if (window.confirm('Atenção: Esta ação substituirá todos os dados atuais. Deseja continuar?')) {
            setIsImporting(true);
            setFeedback(null);
            setImportResult(null);
            try {
                const result = await importData(fileContent);
                const totalFailed = result.results?.reduce((sum, r) => sum + r.failed, 0) ?? 0;
                setFeedback({
                    type: totalFailed > 0 ? 'error' : 'success',
                    message: result.message,
                });
                setImportResult(result);
                setFileContent(null);
                setFileName('');
                const fileInput = document.getElementById('import-file') as HTMLInputElement;
                if(fileInput) fileInput.value = '';

            } catch (error: any) {
                console.error('Import failed:', error);
                setFeedback({ type: 'error', message: error.message || 'Falha na importação. Verifique o arquivo e tente novamente.' });
            } finally {
                setIsImporting(false);
            }
        }
    };

    return (
        <div className="space-y-8 animate-fade-in">
            <div>
                <h1 className="text-[28px] font-semibold text-gray-900 tracking-tight">Configurações</h1>
                <p className="text-[15px] text-gray-600 mt-1">Backup e restauração de dados do sistema.</p>
            </div>
            
            <Card className="p-6">
                <h2 className="text-[17px] font-semibold text-gray-900">Exportar Dados</h2>
                <p className="text-[14px] text-gray-600 mt-1">
                    Crie um arquivo de backup com todos os dados atuais do sistema.
                </p>
                <div className="mt-5">
                    <Button variant="secondary" onClick={exportData}>
                        <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" /></svg>
                        Exportar (.json)
                    </Button>
                </div>
            </Card>

            <Card>
                <div className="p-5 bg-apple-red/5 border-b border-apple-red/10 rounded-t-2xl">
                    <h2 className="text-[17px] font-semibold text-apple-red">Importar Dados</h2>
                    <p className="text-[14px] text-gray-600 mt-1">
                        Substitua todos os dados existentes por um arquivo de backup. <span className="font-semibold">Esta ação é irreversível.</span>
                    </p>
                </div>
                <div className="p-6 space-y-4">
                    <Input
                        id="import-file"
                        label="Arquivo de Backup (.json)"
                        type="file"
                        accept=".json"
                        onChange={handleFileChange}
                        disabled={isImporting}
                    />
                    {fileName && <p className="text-[13px] text-gray-600">Arquivo selecionado: {fileName}</p>}
                    <Button variant="danger" onClick={handleImportClick} disabled={!fileContent || isImporting}>
                        {isImporting ? 'Importando...' : 'Importar e Substituir Dados'}
                    </Button>
                    {feedback && (
                        <div className={`p-3 rounded-[10px] text-[13px] font-medium ${feedback.type === 'success' ? 'bg-apple-green/10 text-apple-green' : 'bg-apple-red/10 text-apple-red'}`}>
                            {feedback.message}
                        </div>
                    )}
                    {importResult && (
                        <div className="space-y-3">
                            <div className="flex justify-end">
                                <Button variant="secondary" onClick={() => generateImportReportPdf(importResult)}>
                                    <svg className="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                                    Gerar Relatório PDF
                                </Button>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                {importResult.results.map((r) => (
                                    <div key={r.collection} className={`p-2.5 rounded-[10px] text-[12px] border ${r.failed > 0 ? 'border-apple-red/30 bg-apple-red/5' : 'border-gray-200 bg-gray-50'}`}>
                                        <p className="font-semibold text-gray-900">{COLLECTION_LABELS[r.collection] || r.collection}</p>
                                        <p className="text-gray-600">{r.inserted} importado(s){r.failed > 0 ? ` · ${r.failed} com erro` : ''}</p>
                                    </div>
                                ))}
                            </div>

                            {importResult.results.some(r => r.errors.length > 0) && (
                                <div className="p-3 rounded-[10px] bg-apple-red/5 border border-apple-red/20 text-[13px] text-gray-800 max-h-56 overflow-y-auto">
                                    <p className="font-semibold text-apple-red mb-1.5">Registros não importados</p>
                                    <ul className="space-y-1 list-disc list-inside">
                                        {importResult.results.flatMap((r) =>
                                            r.errors.map((err, i) => (
                                                <li key={`${r.collection}-${i}`}>
                                                    <span className="font-medium">{COLLECTION_LABELS[r.collection] || r.collection}:</span> {err}
                                                </li>
                                            ))
                                        )}
                                    </ul>
                                </div>
                            )}

                            {importResult.generatedPasswords && importResult.generatedPasswords.length > 0 && (
                                <div className="p-3 rounded-[10px] bg-apple-yellow/10 border border-apple-yellow/30 text-[13px] text-gray-800">
                                    <p className="font-semibold mb-1.5">{importResult.warning}</p>
                                    <ul className="space-y-1">
                                        {importResult.generatedPasswords.map((p) => (
                                            <li key={p.username}><span className="font-mono">{p.username}</span> — <span className="font-mono">{p.temporaryPassword}</span></li>
                                        ))}
                                    </ul>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </Card>
        </div>
    );
};

export default Settings;
