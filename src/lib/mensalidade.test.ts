import { describe, expect, it } from 'vitest';
import { linkDaFatura, resumoDaMensalidade, type CobrancaDoBanco } from '../../supabase/functions/_shared/mensalidade';

const c = (due_date: string, status: string, amount = 437): CobrancaDoBanco => ({
  due_date, status, amount, paid_at: status === 'pago' ? `${due_date}T00:00:00+00:00` : null, method: null,
  invoice_url: 'https://www.asaas.com/i/abc',
});
const ver = (cobrancas: CobrancaDoBanco[], hoje: string, testeAte: string | null = null, mrr = 437) =>
  resumoDaMensalidade({ mrr, cobrancas, linkDePagamento: 'https://viapesados.com.br/bemvindo/x', testeAte, hoje });

describe('mensalidade que o cliente vê', () => {
  const base = [c('2026-11-26', 'pago'), c('2026-12-26', 'pendente')];
  it('em dia, perto de vencer, no dia e atrasada', () => {
    expect(ver(base, '2026-12-14').situacao).toBe('em_dia');
    expect(ver(base, '2026-12-21').situacao).toBe('vence_em_breve');
    expect(ver(base, '2026-12-26').situacao).toBe('vence_hoje');
    expect(ver(base, '2026-12-27')).toMatchObject({ situacao: 'atrasada', em_atraso: { quantas: 1, total: 437 } });
  });
  it('manda pagar a mais antiga e soma só o que venceu', () => {
    const r = ver([c('2026-11-14', 'atrasado', 10), c('2026-12-14', 'pendente', 10), c('2027-01-14', 'pendente', 10)], '2026-12-14');
    expect(r).toMatchObject({ vencimento: '2026-11-14', situacao: 'atrasada', em_atraso: { quantas: 1, total: 10 } });
  });
  it('a data do pagamento não recua um dia', () => {
    expect(ver(base, '2026-12-14').cobrancas[1]).toMatchObject({ situacao: 'paga', paga_em: '2026-11-26' });
  });
  it('teste grátis e cliente sem cobrança', () => {
    expect(ver([], '2026-12-14', '2027-01-10').situacao).toBe('teste');
    expect(ver([], '2026-12-14', null, 0)).toMatchObject({ situacao: 'sem_cobranca', valor: null, link_pagamento: null });
  });
  it('cancelada não vira dívida', () => {
    expect(ver([c('2026-11-01', 'cancelado')], '2026-12-14')).toMatchObject({ situacao: 'em_dia', vencimento: null, em_atraso: null });
  });
  it('só link do Asaas passa', () => {
    expect(linkDaFatura('https://www.asaas.com/i/1')).toBe('https://www.asaas.com/i/1');
    for (const u of ['https://asaas.com.golpe.com/i', 'http://www.asaas.com/i', 'javascript:alert(1)', null]) expect(linkDaFatura(u)).toBeNull();
  });
});
