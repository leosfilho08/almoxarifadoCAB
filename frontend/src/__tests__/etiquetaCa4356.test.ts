import { describe, expect, it } from 'vitest';
import { LABEL_FORMATS, renderLabelPages, LabelData } from '../lib/labels';

const f = LABEL_FORMATS.find((x) => x.id === 'colacril-ca4356')!;
const bem = (n: number): LabelData => ({ kind: 'patrimony', title: `Mesa ${n}`, code: String(1000 + n), category: 'MÓVEIS', qr: 'data:image/png;base64,AAAA' });

describe('Etiqueta Colacril CA4356 (A4, 33 por folha, 25,4 × 63,5 mm)', () => {
    it('é o formato oficial da folha', () => {
        expect(f).toBeTruthy();
        expect([f.pageW, f.pageH]).toEqual([210, 297]);
        expect([f.cols, f.rows, f.cols * f.rows]).toEqual([3, 11, 33]);
        expect([f.w, f.h]).toEqual([63.5, 25.4]);
    });
    it('a grade cabe na folha, com margens simétricas e sem sobras', () => {
        const larguraUsada = f.left + f.cols * f.w + (f.cols - 1) * f.gapX;
        const alturaUsada = f.top + f.rows * f.h + (f.rows - 1) * f.gapY;
        expect(larguraUsada).toBeLessThanOrEqual(210);
        expect(210 - larguraUsada).toBeCloseTo(f.left, 0);       // margem direita ≈ esquerda
        expect(alturaUsada).toBeLessThanOrEqual(297);
        expect(297 - alturaUsada).toBeCloseTo(f.top, 1);          // margem inferior = superior (8,8 mm)
    });
    it('33 etiquetas = 1 folha; 34 = 2 folhas', () => {
        expect(renderLabelPages(Array.from({ length: 33 }, (_, i) => bem(i)), { format: f }).pages).toBe(1);
        expect(renderLabelPages(Array.from({ length: 34 }, (_, i) => bem(i)), { format: f }).pages).toBe(2);
    });
    it('"começar na etiqueta nº" reaproveita folha usada (pula posições)', () => {
        const r = renderLabelPages(Array.from({ length: 33 }, (_, i) => bem(i)), { format: f, startAt: 10 });
        expect(r.pages).toBe(2);                                  // 9 posições puladas + 33 = 42
        const primeira = renderLabelPages([bem(1)], { format: f, startAt: 4 }).html;                // 4ª = 2ª linha, 1ª coluna
        expect(primeira).toContain(`left:${f.left}mm;top:${f.top + f.h}mm`);
    });
    it('posiciona cada etiqueta na coluna e linha certas', () => {
        const html = renderLabelPages(Array.from({ length: 5 }, (_, i) => bem(i)), { format: f }).html;
        expect(html).toContain(`left:${f.left + f.w + f.gapX}mm;top:${f.top}mm`);           // 2ª etiqueta: 2ª coluna
        expect(html).toContain(`left:${f.left}mm;top:${f.top + f.h}mm`);                     // 4ª: 2ª linha
    });
    it('plaqueta de patrimônio usa o layout compacto: QR, categoria, tombamento e nome', () => {
        const html = renderLabelPages([bem(7)], { format: f }).html;
        expect(html).toContain('pat-compact');
        expect(html).toContain('1007');
        expect(html).toContain('MÓVEIS');
        expect(html).toContain('Mesa 7');
        expect(html).toContain('<img class="qr"');
    });
    it('o QR cabe dentro da altura da etiqueta', () => {
        const html = renderLabelPages([bem(1)], { format: f }).html;
        const qr = Number(/class="qr" src="[^"]+" style="width:([\d.]+)mm/.exec(html)![1]);
        expect(qr).toBeLessThanOrEqual(f.h - 3);
        expect(qr).toBeGreaterThanOrEqual(18);                  // legível por celular
    });
});
