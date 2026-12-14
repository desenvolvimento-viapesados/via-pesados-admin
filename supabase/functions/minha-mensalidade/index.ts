import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { resumoDaMensalidade } from '../_shared/mensalidade.ts';
import { linkDePagamento } from '../_shared/licenca.ts';
import { hojeBRT } from '../_shared/regua.ts';

/**
 * A mensalidade de quem está logado no sistema do cliente (lojista ou
 * transportes): valor, vencimento, situação e cobranças. É o botão
 * "Mensalidade" do topo (pedido do dono, 14/12/2026).
 *
 * O login é do OUTRO projeto, então quem confere é ele: a função repassa o
 * token e pergunta de que empresa a pessoa é e se ela responde pela empresa
 * (RPC quem_cuida_da_mensalidade). O id da empresa nunca vem do navegador.
 * Quem não é responsável recebe só `responsavel: false`, sem valor nenhum.
 *
 * Sobe com --no-verify-jwt (o token não é deste projeto). Só leitura.
 */
const SISTEMAS = {
  lojista: {
    url: 'https://ljjkerbczuwmxdbnxfes.supabase.co',
    chave: 'sb_publishable_5o3vNBKpKwzRc66beS8Pew_Hmx_R7OE',
    coluna: 'lojista_company_id',
  },
  transportes: {
    url: 'https://bxmpjgjjrlefmsyprvrb.supabase.co',
    chave: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJ4bXBqZ2pqcmxlZm1zeXBydnJiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTMyODA2MTQsImV4cCI6MjEwODg1NjYxNH0.8Nqvv60tacubDfdHHCmclB8GBOfeRDMyaL_d9lrCuJg',
    coluna: 'transportes_empresa_id',
  },
} as const;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (s: number, b: unknown) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return json(405, { error: 'Use POST' });
  try {
    const { sistema } = await req.json().catch(() => ({}));
    if (sistema !== 'lojista' && sistema !== 'transportes') return json(400, { error: 'sistema desconhecido' });
    const s = SISTEMAS[sistema as keyof typeof SISTEMAS];

    const token = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
    if (!token) return json(401, { error: 'não autenticado' });
    const r = await fetch(`${s.url}/rest/v1/rpc/quem_cuida_da_mensalidade`, {
      method: 'POST',
      headers: { apikey: s.chave, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: '{}',
      signal: AbortSignal.timeout(10_000),
    });
    if (r.status === 401 || r.status === 403) return json(401, { error: 'não autenticado' });
    if (!r.ok) return json(502, { error: 'o sistema não respondeu' });
    const [quem] = await r.json();
    if (!quem?.empresa || !quem.responsavel) return json(200, { responsavel: false });

    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: c, error } = await db.from('clients').select('id, mrr, checkout_token').eq(s.coluna, quem.empresa).limit(1).maybeSingle();
    if (error) throw error;
    if (!c) return json(200, { responsavel: true, cliente: false }); // amostra, ou loja sem ficha no painel

    const [p, t] = await Promise.all([
      db.from('payments').select('amount, due_date, paid_at, status, method, invoice_url')
        .eq('client_id', c.id).order('due_date', { ascending: false }).limit(60),
      db.from('testes_gratis').select('fim').eq('client_id', c.id).eq('status', 'em_teste').maybeSingle(),
    ]);
    if (p.error) throw p.error;
    return json(200, {
      responsavel: true, cliente: true,
      ...resumoDaMensalidade({
        mrr: c.mrr, cobrancas: p.data ?? [], linkDePagamento: linkDePagamento(c.checkout_token),
        testeAte: t.data?.fim ?? null, hoje: hojeBRT(),
      }),
    });
  } catch (e) {
    console.error('minha-mensalidade:', e);
    return json(500, { error: 'Não foi possível ler a mensalidade agora.' });
  }
});
