import { describe, expect, it } from 'vitest';
import { cabecalhoDoPost, diaBRT, horaBRT, intervaloDoDia, lerDia, oQueFazer, podeDecidir } from '../../supabase/functions/_shared/social-regras.ts';

const AGORA = new Date('2026-11-30T23:00:00Z'); // 20h de Brasília

describe('fila de posts das redes', () => {
  it('o dia é o de Brasília, não o de Londres', () => {
    expect(diaBRT(new Date('2026-12-01T01:30:00Z'))).toBe('2026-11-30');
    expect(diaBRT(AGORA, 1)).toBe('2026-12-01');
    expect(intervaloDoDia('2026-12-01')).toEqual({ de: '2026-12-01T03:00:00.000Z', ate: '2026-12-02T03:00:00.000Z' });
    expect(horaBRT('2026-12-01T10:30:00Z')).toBe('07h30');
  });

  it('entende hoje, amanhã e data', () => {
    expect(lerDia('amanhã', AGORA)).toBe('2026-12-01');
    expect(lerDia('', AGORA)).toBe('2026-12-01');
    expect(lerDia('hoje', AGORA)).toBe('2026-11-30');
    expect(lerDia('03/12', AGORA)).toBe('2026-12-03');
    expect(lerDia('2026-12-05', AGORA)).toBe('2026-12-05');
  });

  it('só sai o aprovado, na hora, e nunca muito atrasado', () => {
    const p = (status: string, publicar_em: string) => ({ status, publicar_em }) as never;
    expect(oQueFazer(p('aguardando', '2026-11-30T10:00:00Z'), AGORA)).toBe('nada');
    expect(oQueFazer(p('segurado', '2026-11-30T10:00:00Z'), AGORA)).toBe('nada');
    expect(oQueFazer(p('publicado', '2026-11-30T10:00:00Z'), AGORA)).toBe('nada');
    expect(oQueFazer(p('aprovado', '2026-12-01T10:30:00Z'), AGORA)).toBe('esperar');
    expect(oQueFazer(p('aprovado', '2026-11-30T22:00:00Z'), AGORA)).toBe('publicar');
    expect(oQueFazer(p('aprovado', '2026-11-30T10:30:00Z'), AGORA)).toBe('vencido');
    // O que já começou a sair termina, mesmo demorando (vídeo processando).
    expect(oQueFazer(p('publicando', '2026-11-30T10:30:00Z'), AGORA)).toBe('publicar');
  });

  it('não deixa mexer no que já saiu', () => {
    expect(podeDecidir('aguardando')).toBe(true);
    expect(podeDecidir('segurado')).toBe(true);
    expect(podeDecidir('publicado')).toBe(false);
    expect(podeDecidir('publicando')).toBe(false);
  });

  it('o cabeçalho diz hora, tipo e situação', () => {
    const t = cabecalhoDoPost({ publicar_em: '2026-12-01T10:30:00Z', tipo: 'carrossel', titulo: 'FIPE', midias: ['a', 'b', 'c'], status: 'aguardando' }, 1);
    expect(t).toContain('1. 07h30 · Carrossel (3 lâminas)');
    expect(t).toContain('esperando o seu sim');
  });
});
