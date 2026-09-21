import { useEffect, useState, useCallback } from 'react';
import { BASE_URL } from './api';

/**
 * Endereço usado nos QR Codes das etiquetas.
 *
 * O QR Code é lido por OUTROS aparelhos (celulares, tablets), então não pode
 * conter "localhost" — isso apontaria para o próprio aparelho que leu.
 * Ordem de escolha:
 *   1. endereço escolhido manualmente na tela de Etiquetas (salvo no navegador);
 *   2. PUBLIC_URL definido no backend/.env;
 *   3. o endereço atual do navegador, se já for um IP/nome da rede;
 *   4. o IP da rede detectado automaticamente pelo servidor.
 */
const OVERRIDE_KEY = 'gap-qr-base';
const LOCAL = /^(localhost|127\.\d+\.\d+\.\d+|\[?::1\]?|0\.0\.0\.0)$/i;

export const isLocalUrl = (url: string) => {
    try { return LOCAL.test(new URL(url).hostname); } catch { return true; }
};

export interface PublicConfig { publicUrl: string; source: 'env' | 'auto' | 'none'; candidates: { interface: string; url: string }[]; }

let cache: Promise<PublicConfig> | null = null;
const loadConfig = () => {
    if (!cache) {
        cache = fetch(`${BASE_URL}/public/config`).then((r) => (r.ok ? r.json() : Promise.reject()))
            .catch(() => ({ publicUrl: '', source: 'none', candidates: [] } as PublicConfig));
    }
    return cache;
};

export type QrBaseSource = 'manual' | 'env' | 'browser' | 'auto' | 'local';

const resolve = (cfg: PublicConfig | null, override: string): { base: string; source: QrBaseSource } => {
    const origin = window.location.origin;
    if (override) return { base: override, source: 'manual' };
    if (cfg?.source === 'env' && cfg.publicUrl) return { base: cfg.publicUrl, source: 'env' };
    if (!isLocalUrl(origin)) return { base: origin, source: 'browser' };
    if (cfg?.publicUrl) return { base: cfg.publicUrl, source: 'auto' };
    return { base: origin, source: 'local' }; // último recurso (só funciona neste computador)
};

export const useQrBaseUrl = () => {
    const [cfg, setCfg] = useState<PublicConfig | null>(null);
    const [override, setOverrideState] = useState(() => localStorage.getItem(OVERRIDE_KEY) || '');
    useEffect(() => { loadConfig().then(setCfg); }, []);

    const setOverride = useCallback((url: string) => {
        const clean = url.trim().replace(/\/+$/, '');
        if (clean) localStorage.setItem(OVERRIDE_KEY, clean); else localStorage.removeItem(OVERRIDE_KEY);
        setOverrideState(clean);
    }, []);

    const { base, source } = resolve(cfg, override);
    return { base, source, loading: !cfg, candidates: cfg?.candidates || [], serverUrl: cfg?.publicUrl || '', setOverride, isLocal: isLocalUrl(base) };
};
