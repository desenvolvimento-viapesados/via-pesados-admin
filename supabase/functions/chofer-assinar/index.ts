import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { ipDoPedido, janelaDe, passouDoTeto } from '../_shared/lead-site-regras.ts';
import {
  TETO_ASSINAR_IP_HORA, TETO_ASSINAR_TOTAL_HORA, VALOR_DO_CHOFER, hojeEmBrasilia, lerAssinatura,
} from '../_shared/chofer-assinatura-regras.ts';

/**
 * A porta de pagamento do Chofer (dono, 07/12/2026): o botão da página de vendas vai direto
 * para o pagamento, R$ 49,90 por mês.
 *
 * PÚBLICA por desenho: quem assina não tem login. Recebe nome, CPF e WhatsApp, cria no Asaas o
 * cliente e a assinatura mensal e devolve SÓ o link da fatura do Asaas, onde ele paga por Pix,
 * cartão ou boleto. Nenhum dado de cartão passa por aqui.
 *
 * - Cliente do Asaas sempre novo, marcado `chofer:<id>`: nunca reaproveita um cliente do sistema
 *   dos lojistas pelo CPF (o asaas-webhook acharia o lojista e lançaria a mensalidade nele).
 * - Avisos do Asaas desligados (notificationDisabled): com o cliente, só WhatsApp.
 * - O mesmo CPF de novo, ainda sem pagar, recebe o mesmo link (não cria outra assinatura).
 * - Teto: 8 tentativas por IP e 300 no total por hora (limite_publico).
 *
 * Sobe com --no-verify-jwt.
 */

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const baseDaChave = (c: string) => (c.includes('_hmlg_') ? 'https://api-sandbox.asaas.com/v3' : 'https://api.asaas.com/v3');

async function asaas(base: string, chave: string, caminho: string, corpo?: unknown) {
  const res = await fetch(`${base}${caminho}`, {
    method: corpo ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', access_token: chave, 'User-Agent': 'ViaPesados/1.0' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const dados = await res.json().catch(() => null);
  if (!res.ok) {
    const detalhe = Array.isArray(dados?.errors)
      ? dados.errors.map((e: { description?: string }) => e.description).filter(Boolean).join(' · ')
      : `Asaas respondeu ${res.status}`;
    throw new Error(detalhe);
  }
  return dados;
}

const PAGAMENTO_FORA = 'O pagamento não abriu agora. Tente de novo em instantes.';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'Só POST.' });

  const chave = Deno.env.get('ASAAS_API_KEY');
  if (!chave) return json(500, { error: PAGAMENTO_FORA });
  const base = baseDaChave(chave);

  const corpo = await req.json().catch(() => null);
  if (!corpo || typeof corpo !== 'object') return json(400, { error: 'Pedido vazio.' });
  const lido = lerAssinatura(corpo as Record<string, unknown>);
  if (lido.ok === 'robo') return json(400, { error: 'Confira os dados e tente de novo.' });
  if (!lido.ok) return json(400, { error: lido.erro });
  const p = lido.pedido;

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const agora = new Date();
  const contar = async (k: string) => {
    const { data, error } = await db.rpc('limite_publico_contar', { p_chave: k, p_janela: janelaDe(agora, 'hora') });
    if (error) { console.error('chofer-assinar: contagem falhou', error.message); return 0; }
    return Number(data ?? 0);
  };
  const ip = ipDoPedido(req.headers);
  if (passouDoTeto(await contar(`chofer-assinar:ip:${ip}`), TETO_ASSINAR_IP_HORA)
    || passouDoTeto(await contar('chofer-assinar:total'), TETO_ASSINAR_TOTAL_HORA)) {
    return json(429, { error: 'Muitas tentativas agora. Espere alguns minutos e tente de novo.' });
  }

  let linhaId: string | null = null;
  try {
    /* Mesmo CPF: já pagou, ou tem um link esperando pagamento. */
    const { data: anteriores } = await db.from('chofer_assinaturas')
      .select('id, status, link_pagamento').eq('cpf', p.cpf).order('criado_em', { ascending: false }).limit(5);
    if ((anteriores ?? []).some((a) => a.status === 'pago')) {
      return json(200, { ok: true, ja_assina: true });
    }
    const esperando = (anteriores ?? []).find((a) => a.status === 'aguardando' && a.link_pagamento);
    if (esperando) {
      await db.from('chofer_assinaturas').update({ nome: p.nome, whatsapp: p.whatsapp, atualizado_em: agora.toISOString() }).eq('id', esperando.id);
      return json(200, { ok: true, link: esperando.link_pagamento });
    }

    const { data: linha, error: erroLinha } = await db.from('chofer_assinaturas')
      .insert({ nome: p.nome, cpf: p.cpf, whatsapp: p.whatsapp, valor: VALOR_DO_CHOFER }).select('id').single();
    if (erroLinha || !linha) { console.error('chofer-assinar: não gravou', erroLinha?.message); return json(500, { error: PAGAMENTO_FORA }); }
    linhaId = linha.id;
    const ref = `chofer:${linha.id}`;

    const cliente = await asaas(base, chave, '/customers', {
      name: p.nome, cpfCnpj: p.cpf, mobilePhone: p.whatsapp, externalReference: ref, notificationDisabled: true,
    });
    const assinatura = await asaas(base, chave, '/subscriptions', {
      customer: cliente.id, billingType: 'UNDEFINED', value: VALOR_DO_CHOFER, nextDueDate: hojeEmBrasilia(agora),
      cycle: 'MONTHLY', description: 'Chofer, do Via Pesados: assinatura mensal', externalReference: ref,
    });
    const cobrancas = await asaas(base, chave, `/payments?subscription=${encodeURIComponent(assinatura.id)}&limit=1`);
    const primeira = cobrancas?.data?.[0];
    if (!primeira?.invoiceUrl) throw new Error('a assinatura não trouxe a primeira cobrança');

    await db.from('chofer_assinaturas').update({
      asaas_customer_id: cliente.id, asaas_subscription_id: assinatura.id, asaas_payment_id: primeira.id,
      link_pagamento: primeira.invoiceUrl, atualizado_em: new Date().toISOString(),
    }).eq('id', linha.id);

    return json(200, { ok: true, link: primeira.invoiceUrl });
  } catch (e) {
    console.error('chofer-assinar: falhou', e instanceof Error ? e.message : e);
    /* A tentativa que não abriu o pagamento não fica como "aguardando". */
    if (linhaId) await db.from('chofer_assinaturas').update({ status: 'cancelado', atualizado_em: new Date().toISOString() }).eq('id', linhaId).is('link_pagamento', null);
    return json(502, { error: PAGAMENTO_FORA });
  }
});
