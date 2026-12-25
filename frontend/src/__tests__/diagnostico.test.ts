import { describe, expect, it } from 'vitest';
import { TELAS } from '../lib/screenChecks';
import { ROUTES } from '../lib/router';

describe('diagnóstico das telas', () => {
    it('confere todas as telas que têm endereço', () => {
        expect(TELAS.map((t) => t.view).sort()).toEqual(Object.keys(ROUTES).sort());
    });
});
