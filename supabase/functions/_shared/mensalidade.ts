/**
 * O que o cliente vê da própria mensalidade, no botão do topo do sistema dele.
 *
 * Só conta e datas, sem nada de Deno: o vitest do painel confere daqui.
 * Nunca entra aqui nada que seja da equipe (anotação, responsável, CPF).
 */
import { DIAS_ANTES_DA_MENSALIDADE, somarDias } from './regua.ts';

export type CobrancaDoBanco = {
  amount: number | string; due_date: string; paid_at: string | null; status: string;
  method: string | null; invoice_url: string | null;
};
export type SituacaoDaMensalidade = 'em_dia' | 'vence_em_breve' | 'vence_hoje' | 'atrasada' | 'teste' | 'sem_cobranca';

const aberta = (c: CobrancaDoBanco) => c.status === 'pendente' || c.status === 'atrasado';

/** Só link do Asaas sai daqui: é para onde o botão de pagar leva a pessoa. */
export function linkDaFatura(url: string | null): string | null {
  try {
    const u = new URL(url ?? '');
    return u.protocol === 'https:' && (u.hostname === 'asaas.com' || u.hostname.endsWith('.asaas.com')) ? u.href : null;
  } catch { return null; }
}

export function resumoDaMensalidade(e: {
  mrr: number | string | null; cobrancas: CobrancaDoBanco[]; linkDePagamento: string | null;
  testeAte: string | null; hoje: string;
}) {
  const lista = [...e.cobrancas].sort((a, b) => b.due_date.localeCompare(a.due_date));
  const abertas = lista.filter(aberta).reverse(); // a mais antiga primeiro: é ela que se paga antes
  const daVez = abertas[0] ?? null;
  const vencidas = abertas.filter((c) => c.due_date < e.hoje);

  let situacao: SituacaoDaMensalidade = 'em_dia';
  if (vencidas.length) situacao = 'atrasada';
  else if (daVez?.due_date === e.hoje) situacao = 'vence_hoje';
  else if (daVez && daVez.due_date <= somarDias(e.hoje, DIAS_ANTES_DA_MENSALIDADE)) situacao = 'vence_em_breve';
  else if (!lista.length) situacao = e.testeAte ? 'teste' : 'sem_cobranca';

  const mrr = Number(e.mrr ?? 0);
  return {
    valor: mrr > 0 ? mrr : lista[0] ? Number(lista[0].amount) : null,
    situacao,
    vencimento: daVez?.due_date ?? null,
    em_atraso: vencidas.length ? { quantas: vencidas.length, total: vencidas.reduce((s, c) => s + Number(c.amount), 0) } : null,
    link_pagamento: daVez ? e.linkDePagamento ?? linkDaFatura(daVez.invoice_url) : null,
    teste_ate: e.testeAte,
    hoje: e.hoje,
    cobrancas: lista.slice(0, 24).map((c) => ({
      vencimento: c.due_date,
      valor: Number(c.amount),
      situacao: c.status === 'pago' ? 'paga' : !aberta(c) ? 'cancelada' : c.due_date < e.hoje ? 'atrasada' : 'em_aberto',
      // paid_at é só a data do Asaas, gravada à meia-noite UTC: lida no fuso daqui recuaria um dia.
      paga_em: c.status === 'pago' ? c.paid_at?.slice(0, 10) ?? null : null,
      forma: c.method,
      link: linkDaFatura(c.invoice_url),
    })),
  };
}
