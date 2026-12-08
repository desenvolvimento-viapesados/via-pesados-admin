import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { ipDoPedido, janelaDe, passouDoTeto } from '../_shared/lead-site-regras.ts';
import {
  TETO_ASSINAR_IP_HORA, TETO_ASSINAR_TOTAL_HORA, TETO_CARTAO_HORA, VALOR_DO_CHOFER, lerAssinatura, lerCartao,
  primeiroVencimento, soDigitos,
} from '../_shared/chofer-assinatura-regras.ts';

/**
 * O checkout próprio do Chofer (dono, 07–08/12/2026): "um checkout próprio, com a marca Chofer…
 * que passa tudo pelo nosso sistema". Igual ao do Via Pesados (checkout-publico): a pessoa paga na
 * NOSSA página, por Pix, cartão ou boleto. O Asaas fica por trás.
 *
 * PÚBLICA por desenho (sem login). Ações:
 *  - dados   {nome, cpf, whatsapp, site} → guarda a tentativa e devolve um token longo e aleatório.
 *            Nada vai ao Asaas ainda. CPF que já paga → {ja_assina}.
 *  - pix     {token} → cria (uma vez) cliente + assinatura mensal no Asaas e devolve o QR da 1ª cobrança.
 *  - boleto  {token} → idem, com a linha digitável e o PDF.
 *  - cartao  {token, cartao, titular, autorizar} → paga a 1ª cobrança no cartão; com `autorizar`,
 *            o cartão fica no Asaas e a mensalidade passa sozinha todo mês.
 *  - status  {token} → a página pergunta se o Pix caiu.
 *
 * Regras:
 * - Cartão NUNCA é gravado nem vai para log: atravessa daqui para o Asaas e morre.
 * - A resposta é montada campo a campo: nunca devolve a linha da tabela.
 * - Uma assinatura por tentativa: dois cliques ao mesmo tempo não criam duas (quem perde apaga a sua).
 * - Cliente do Asaas sempre novo, marcado `chofer:<id>`, com avisos do Asaas desligados
 *   (com o cliente, só WhatsApp). O asaas-webhook marca a linha como paga.
 * - Tetos (limite_publico): dados 8/IP/hora e 300/hora no total; cartão 5/IP/hora e 5/tentativa/hora
 *   (barra quem testa cartão roubado).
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

/** Erro com texto do Asaas ("cartão recusado", "CPF inválido"): vai para a tela, não vaza nada nosso. */
class ErroDoAsaas extends Error {}

async function asaas(base: string, chave: string, caminho: string, corpo?: unknown, metodo?: string) {
  const res = await fetch(`${base}${caminho}`, {
    method: metodo ?? (corpo ? 'POST' : 'GET'),
    headers: { 'Content-Type': 'application/json', access_token: chave, 'User-Agent': 'ViaPesados/1.0' },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const dados = await res.json().catch(() => null);
  if (!res.ok) {
    const detalhe = Array.isArray(dados?.errors)
      ? dados.errors.map((e: { description?: string }) => e.description).filter(Boolean).join(' · ')
      : `Asaas respondeu ${res.status}`;
    throw new ErroDoAsaas(detalhe);
  }
  return dados;
}

const FORA = 'O pagamento não abriu agora. Tente de novo em instantes.';
const PAGO = ['RECEIVED', 'CONFIRMED', 'RECEIVED_IN_CASH'];

type Linha = {
  id: string; nome: string; cpf: string; whatsapp: string; status: string;
  asaas_customer_id: string | null; asaas_subscription_id: string | null; asaas_payment_id: string | null;
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'Só POST.' });

  const chave = Deno.env.get('ASAAS_API_KEY');
  if (!chave) return json(500, { error: FORA });
  const base = baseDaChave(chave);

  const corpo = await req.json().catch(() => null) as Record<string, unknown> | null;
  if (!corpo || typeof corpo !== 'object') return json(400, { error: 'Pedido vazio.' });
  const acao = String(corpo.acao ?? 'dados');

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const agora = new Date();
  const ip = ipDoPedido(req.headers);
  const contar = async (k: string) => {
    const { data, error } = await db.rpc('limite_publico_contar', { p_chave: k, p_janela: janelaDe(agora, 'hora') });
    if (error) { console.error('chofer-assinar: contagem falhou', error.message); return 0; }
    return Number(data ?? 0);
  };

  try {
    /* ── dados: guarda a tentativa ─────────────────────────────────── */
    if (acao === 'dados') {
      const lido = lerAssinatura(corpo);
      if (lido.ok === 'robo') return json(400, { error: 'Confira os dados e tente de novo.' });
      if (!lido.ok) return json(400, { error: lido.erro });
      const p = lido.pedido;
      if (passouDoTeto(await contar(`chofer-assinar:ip:${ip}`), TETO_ASSINAR_IP_HORA)
        || passouDoTeto(await contar('chofer-assinar:total'), TETO_ASSINAR_TOTAL_HORA)) {
        return json(429, { error: 'Muitas tentativas agora. Espere alguns minutos e tente de novo.' });
      }
      const primeiro = p.nome.split(' ')[0];
      const { data: anteriores } = await db.from('chofer_assinaturas')
        .select('id, status, token').eq('cpf', p.cpf).order('criado_em', { ascending: false }).limit(5);
      if ((anteriores ?? []).some((a) => a.status === 'pago')) return json(200, { ok: true, ja_assina: true, primeiro });
      const esperando = (anteriores ?? []).find((a) => a.status === 'aguardando' || a.status === 'atrasado');
      if (esperando) {
        await db.from('chofer_assinaturas').update({ nome: p.nome, whatsapp: p.whatsapp, atualizado_em: agora.toISOString() }).eq('id', esperando.id);
        return json(200, { ok: true, token: esperando.token, primeiro });
      }
      const { data: nova, error } = await db.from('chofer_assinaturas')
        .insert({ nome: p.nome, cpf: p.cpf, whatsapp: p.whatsapp, valor: VALOR_DO_CHOFER }).select('token').single();
      if (error || !nova) { console.error('chofer-assinar: não gravou', error?.message); return json(500, { error: FORA }); }
      return json(200, { ok: true, token: nova.token, primeiro });
    }

    /* ── daqui para baixo, tudo pela tentativa (token) ─────────────── */
    const token = String(corpo.token ?? '');
    if (!/^[0-9a-f]{64}$/.test(token)) return json(400, { error: 'Comece de novo pelos seus dados.' });
    const { data: achada } = await db.from('chofer_assinaturas')
      .select('id, nome, cpf, whatsapp, status, asaas_customer_id, asaas_subscription_id, asaas_payment_id')
      .eq('token', token).maybeSingle();
    if (!achada) return json(404, { error: 'Comece de novo pelos seus dados.' });
    const linha = achada as Linha;
    if (linha.status === 'pago') return json(200, { ok: true, pago: true });
    if (linha.status === 'cancelado') return json(410, { error: 'Essa tentativa expirou. Comece de novo pelos seus dados.' });
    const ref = `chofer:${linha.id}`;

    const garantirCliente = async (): Promise<string> => {
      if (linha.asaas_customer_id) return linha.asaas_customer_id;
      const c = await asaas(base, chave, '/customers', {
        name: linha.nome, cpfCnpj: linha.cpf, mobilePhone: linha.whatsapp, externalReference: ref, notificationDisabled: true,
      });
      await db.from('chofer_assinaturas').update({ asaas_customer_id: c.id }).eq('id', linha.id);
      linha.asaas_customer_id = c.id;
      return c.id;
    };

    /** Grava a assinatura só se ninguém gravou antes; quem perde a corrida apaga a sua no Asaas. */
    const gravarAssinatura = async (subId: string): Promise<string> => {
      const { data: ganhou } = await db.from('chofer_assinaturas')
        .update({ asaas_subscription_id: subId, atualizado_em: new Date().toISOString() })
        .eq('id', linha.id).is('asaas_subscription_id', null).select('id');
      if (ganhou?.length) { linha.asaas_subscription_id = subId; return subId; }
      await asaas(base, chave, `/subscriptions/${encodeURIComponent(subId)}`, undefined, 'DELETE').catch(() => null);
      const { data: atual } = await db.from('chofer_assinaturas').select('asaas_subscription_id').eq('id', linha.id).maybeSingle();
      linha.asaas_subscription_id = atual?.asaas_subscription_id ?? null;
      return linha.asaas_subscription_id!;
    };

    /* Assinatura aberta (UNDEFINED): cada mês aceita Pix, boleto ou cartão. */
    const garantirAssinaturaAberta = async (): Promise<string> => {
      if (linha.asaas_subscription_id) return linha.asaas_subscription_id;
      const customer = await garantirCliente();
      const sub = await asaas(base, chave, '/subscriptions', {
        customer, billingType: 'UNDEFINED', value: VALOR_DO_CHOFER, nextDueDate: primeiroVencimento(agora),
        cycle: 'MONTHLY', description: 'Chofer, do Via Pesados: assinatura mensal', externalReference: ref,
      });
      return await gravarAssinatura(sub.id);
    };

    const primeiraCobranca = async (subId: string) => {
      if (linha.asaas_payment_id) {
        const p = await asaas(base, chave, `/payments/${encodeURIComponent(linha.asaas_payment_id)}`).catch(() => null);
        if (p?.id && !p.deleted) return p;
      }
      const lista = await asaas(base, chave, `/subscriptions/${encodeURIComponent(subId)}/payments`);
      const todas = (Array.isArray(lista?.data) ? lista.data : []) as { id: string; dueDate: string }[];
      const p = todas.sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
      if (p?.id) {
        await db.from('chofer_assinaturas').update({ asaas_payment_id: p.id }).eq('id', linha.id);
        linha.asaas_payment_id = p.id;
      }
      // deno-lint-ignore no-explicit-any
      return (p ?? null) as any;
    };

    const marcarPago = async () => {
      const quando = new Date().toISOString();
      await db.from('chofer_assinaturas').update({ status: 'pago', pago_em: quando, atualizado_em: quando })
        .eq('id', linha.id).neq('status', 'pago');
    };

    /* ── Pix e boleto ─────────────────────────────────────────────── */
    if (acao === 'pix' || acao === 'boleto') {
      const subId = await garantirAssinaturaAberta();
      const cobranca = await primeiraCobranca(subId);
      if (!cobranca) return json(502, { error: 'A cobrança ainda está sendo gerada. Tente em alguns segundos.' });
      if (PAGO.includes(String(cobranca.status))) { await marcarPago(); return json(200, { ok: true, pago: true }); }

      if (acao === 'pix') {
        const qr = await asaas(base, chave, `/payments/${cobranca.id}/pixQrCode`);
        return json(200, { ok: true, tipo: 'pix', qr_base64: qr.encodedImage, copia_cola: qr.payload, vence_em: cobranca.dueDate });
      }
      /* Em cobrança aberta o Asaas só emite a linha digitável sob pedido. */
      let linhaDigitavel: string | null = cobranca.identificationField ?? null;
      if (!linhaDigitavel) {
        try { linhaDigitavel = (await asaas(base, chave, `/payments/${cobranca.id}/identificationField`))?.identificationField ?? null; }
        catch { /* sem linha, ainda resta o PDF */ }
      }
      return json(200, { ok: true, tipo: 'boleto', linha_digitavel: linhaDigitavel, boleto_url: cobranca.bankSlipUrl ?? null, vence_em: cobranca.dueDate });
    }

    /* ── Cartão ───────────────────────────────────────────────────── */
    if (acao === 'cartao') {
      if (passouDoTeto(await contar(`chofer-cartao:ip:${ip}`), TETO_CARTAO_HORA)
        || passouDoTeto(await contar(`chofer-cartao:linha:${linha.id}`), TETO_CARTAO_HORA)) {
        return json(429, { error: 'Muitas tentativas no cartão. Espere uma hora ou pague no Pix.' });
      }
      const lido = lerCartao(corpo);
      if (!lido.ok) return json(400, { error: lido.erro });
      const creditCard = lido.cartao;
      const creditCardHolderInfo = {
        name: lido.titular.nome ?? linha.nome, cpfCnpj: lido.titular.cpf ?? linha.cpf, email: lido.titular.email,
        postalCode: lido.titular.cep, addressNumber: lido.titular.numero, phone: soDigitos(linha.whatsapp),
      };
      const autorizar = corpo.autorizar === true;

      /* Primeira compra com débito automático: o cartão vai direto na assinatura e quem guarda é o
         Asaas (não nós). Sem autorização, assinatura aberta e o cartão paga só este mês. */
      if (!linha.asaas_subscription_id && autorizar) {
        const customer = await garantirCliente();
        const sub = await asaas(base, chave, '/subscriptions', {
          customer, billingType: 'CREDIT_CARD', value: VALOR_DO_CHOFER, nextDueDate: primeiroVencimento(agora),
          cycle: 'MONTHLY', description: 'Chofer, do Via Pesados: assinatura mensal', externalReference: ref,
          creditCard, creditCardHolderInfo, remoteIp: ip,
        });
        const subId = await gravarAssinatura(sub.id);
        await db.from('chofer_assinaturas').update({ recorrencia_cartao: true }).eq('id', linha.id);
        const cobranca = await primeiraCobranca(subId);
        const pago = PAGO.includes(String(cobranca?.status));
        if (pago) await marcarPago();
        return json(200, { ok: true, tipo: 'cartao', pago, recorrencia: true });
      }

      const subId = await garantirAssinaturaAberta();
      const cobranca = await primeiraCobranca(subId);
      if (!cobranca) return json(502, { error: 'A cobrança ainda está sendo gerada. Tente em alguns segundos.' });
      if (PAGO.includes(String(cobranca.status))) { await marcarPago(); return json(200, { ok: true, pago: true }); }

      const pagoAgora = await asaas(base, chave, `/payments/${cobranca.id}/payWithCreditCard`, { creditCard, creditCardHolderInfo });
      if (!PAGO.includes(String(pagoAgora?.status))) {
        return json(400, { error: 'O cartão não passou. Confira os dados ou tente outro cartão.' });
      }
      await marcarPago();

      /* Débito automático só com autorização e SEMPRE depois do mês pago: se guardar o cartão
         falhar, o dinheiro já entrou e ele escolhe de novo no mês que vem. */
      let recorrencia = false;
      if (autorizar) {
        try {
          await asaas(base, chave, `/subscriptions/${subId}/creditCard`, { creditCard, creditCardHolderInfo, remoteIp: ip }, 'PUT');
          await asaas(base, chave, `/subscriptions/${subId}`, { billingType: 'CREDIT_CARD' }, 'PUT');
          await db.from('chofer_assinaturas').update({ recorrencia_cartao: true }).eq('id', linha.id);
          recorrencia = true;
        } catch (e) { console.error('chofer-assinar: recorrência não ligou', e instanceof Error ? e.message : e); }
      }
      return json(200, { ok: true, tipo: 'cartao', pago: true, recorrencia });
    }

    /* ── status: o Pix já caiu? ───────────────────────────────────── */
    if (acao === 'status') {
      if (!linha.asaas_payment_id) return json(200, { ok: true, pago: false });
      const p = await asaas(base, chave, `/payments/${encodeURIComponent(linha.asaas_payment_id)}`);
      const pago = PAGO.includes(String(p?.status));
      if (pago) await marcarPago();
      return json(200, { ok: true, pago });
    }

    return json(400, { error: 'Ação desconhecida.' });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('chofer-assinar: falhou', acao, msg);
    return json(e instanceof ErroDoAsaas ? 400 : 502, { error: e instanceof ErroDoAsaas ? msg : FORA });
  }
});
