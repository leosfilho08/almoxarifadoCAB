/** Importação de XML (um arquivo ou em lote) e de cupom fiscal, com a revisão antes de lançar. */

import React, { useState, useRef } from 'react';
import { useData } from '../../context/DataContext';
import { parseProductEntryXML } from '../../lib/api';
import toast from 'react-hot-toast';

export const useXmlImport = () => {
    const { finalizeProductEntryImport } = useData();
    // Estados para Importação XML
    const [isImporting, setIsImporting] = useState(false);
    const [importData, setImportData] = useState<any>(null);
    const [showImportModal, setShowImportModal] = useState(false);
    const [showCupom, setShowCupom] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Importação em lote: fila de arquivos revisados um depois do outro
    const [fila, setFila] = useState<File[]>([]);
    const [lote, setLote] = useState<{ total: number; atual: number; ok: string[]; pulados: string[]; erros: string[] } | null>(null);

    /** Abre a revisão do próximo arquivo da fila (ou encerra o lote com um resumo). */
    const processarProximo = async (restantes: File[], estado: NonNullable<typeof lote>) => {
        if (!restantes.length) {
            setLote(null); setFila([]); setImportData(null); setShowImportModal(false);
            if (estado.total > 1) {
                const partes = [`${estado.ok.length} lançada(s)`];
                if (estado.pulados.length) partes.push(`${estado.pulados.length} pulada(s)`);
                if (estado.erros.length) partes.push(`${estado.erros.length} com erro: ${estado.erros.join('; ')}`);
                (estado.erros.length ? toast.error : toast.success)(`Importação em lote concluída — ${partes.join(' · ')}.`, { duration: 9000 });
            }
            return;
        }
        const [arquivo, ...depois] = restantes;
        const proximo = { ...estado, atual: estado.total - depois.length };
        setLote(proximo); setFila(depois);
        setIsImporting(true);
        try {
            const data = await parseProductEntryXML(arquivo);
            setImportData(data);
            setShowImportModal(true);
        } catch (error: any) {
            // arquivo inválido não trava o lote: registra e segue para o próximo
            const comErro = { ...proximo, erros: [...proximo.erros, `${arquivo.name} (${error.message})`] };
            if (proximo.total === 1) toast.error('Erro ao processar XML: ' + error.message);
            await processarProximo(depois, comErro);
        } finally {
            setIsImporting(false);
        }
    };

    const handleImportXML = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const arquivos = Array.from(e.target.files || []).filter((f) => /\.xml$/i.test(f.name));
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (!arquivos.length) return;
        await processarProximo(arquivos, { total: arquivos.length, atual: 0, ok: [], pulados: [], erros: [] });
    };

    const handleFinalizeImport = async (finalData: any) => {
        setIsImporting(true);
        try {
            const newEntry = await finalizeProductEntryImport(finalData);
            if (newEntry) {
                const numero = importData?.invoice?.number || '';
                if (!lote || lote.total === 1) toast.success('Nota fiscal processada e entrada de produto(s) finalizada com sucesso.');
                setShowImportModal(false);
                setImportData(null);
                if (lote) await processarProximo(fila, { ...lote, ok: [...lote.ok, numero] });
            }
        } catch (error: any) {
            toast.error('Erro ao finalizar importação: ' + error.message);
        } finally {
            setIsImporting(false);
        }
    };

    /** Fechar a revisão: no lote, pula esta nota e segue para a próxima. */
    const fecharRevisao = async () => {
        setShowImportModal(false);
        if (lote && lote.total > 1) {
            const numero = importData?.invoice?.number || '?';
            setImportData(null);
            await processarProximo(fila, { ...lote, pulados: [...lote.pulados, numero] });
        } else { setLote(null); setImportData(null); }
    };

    /** Dados lidos de um cupom fiscal: abre a mesma revisão, fora de lote. */
    const abrirCupom = (data: any) => { setShowCupom(false); setLote(null); setFila([]); setImportData(data); setShowImportModal(true); };

    return { isImporting, importData, showImportModal, showCupom, setShowCupom, fileInputRef, lote, handleImportXML, handleFinalizeImport, fecharRevisao, abrirCupom };
};
