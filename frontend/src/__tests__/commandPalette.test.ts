import { describe, it, expect } from 'vitest';
import { filtrarComandos, normalizarComando, Comando } from '../components/CommandPalette';

const c = (id: string, titulo: string, grupo = 'Geral'): Comando => ({ id, titulo, grupo, executar: () => {} });
const itens = [c('1', 'Fornecedores', 'Almoxarifado'), c('2', 'Solicitações de compra', 'Almoxarifado'), c('3', 'Pedidos de compra', 'Almoxarifado'), c('4', 'Inventário por sala', 'Patrimônio'), c('5', 'Sair do sistema', 'Ações')];

describe('paleta de comandos (Ctrl K)', () => {
    it('ignora acentos e maiúsculas', () => {
        expect(normalizarComando('  SOLICITAÇÕES ')).toBe('solicitacoes');
        expect(filtrarComandos(itens, 'solicitacoes').map((x) => x.id)).toEqual(['2']);
        expect(filtrarComandos(itens, 'inventario').map((x) => x.id)).toEqual(['4']);
    });
    it('sem termo devolve tudo na ordem original', () => {
        expect(filtrarComandos(itens, '').map((x) => x.id)).toEqual(['1', '2', '3', '4', '5']);
    });
    it('título que começa com o termo vem antes de quem só contém', () => {
        expect(filtrarComandos(itens, 'compra').map((x) => x.id)).toEqual(['2', '3']);
        expect(filtrarComandos(itens, 'de').map((x) => x.id)[0]).toBe('2');
    });
    it('também acha pelo nome do grupo, depois dos títulos', () => {
        expect(filtrarComandos(itens, 'patrimonio').map((x) => x.id)).toEqual(['4']);
    });
    it('termo sem resultado devolve lista vazia', () => {
        expect(filtrarComandos(itens, 'xyz')).toEqual([]);
    });
});
