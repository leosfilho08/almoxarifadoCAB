
import React, { useState } from 'react';
import { useData } from '../context/DataContext';
import { Card } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';

const Settings: React.FC = () => {
    const { exportData, importData } = useData();
    const [fileContent, setFileContent] = useState<string | null>(null);
    const [fileName, setFileName] = useState<string>('');
    const [isImporting, setIsImporting] = useState(false);
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error', message: string } | null>(null);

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

    const handleImportClick = async () => {
        if (!fileContent) {
            setFeedback({ type: 'error', message: 'Por favor, selecione um arquivo para importar.' });
            return;
        }

        if (window.confirm('Atenção: Esta ação substituirá todos os dados atuais. Deseja continuar?')) {
            setIsImporting(true);
            setFeedback(null);
            try {
                await importData(fileContent);
                setFeedback({ type: 'success', message: 'Dados importados com sucesso! A aplicação será atualizada.' });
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
                </div>
            </Card>
        </div>
    );
};

export default Settings;
