import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

// QR Codes gerados localmente (sem depender de serviço externo/internet) e em cache
const cache = new Map<string, Promise<string>>();

export const qrDataUrl = (text: string, size = 160): Promise<string> => {
    const key = `${size}|${text}`;
    if (!cache.has(key)) {
        cache.set(key, QRCode.toDataURL(text, { width: size, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } }));
    }
    return cache.get(key)!;
};

export const useQrDataUrl = (text: string, size = 160) => {
    const [url, setUrl] = useState('');
    useEffect(() => {
        let alive = true;
        qrDataUrl(text, size).then((u) => alive && setUrl(u)).catch(() => alive && setUrl(''));
        return () => { alive = false; };
    }, [text, size]);
    return url;
};
