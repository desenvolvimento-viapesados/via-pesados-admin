/**
 * Rotina (20h de Brasília): manda ao dono, no WhatsApp, os posts de amanhã para ele validar.
 * Corpo opcional: { "dia": "AAAA-MM-DD", "de_novo": true }.
 * Com a janela de 24 h fechada a prévia não sai (a Meta recusa); fica marcada como não
 * enviada e o gestor mostra quando o dono escrever "posts de amanhã".
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { exigir } from '../_shared/acesso.ts';
import { diaBRT, mandarPrevia, postsDoDia } from '../_shared/social.ts';
import { lerConfig } from '../_shared/assistente.ts';
import { numerosDoAviso } from '../_shared/assistente-regras.ts';

const json = (b: unknown) => new Response(JSON.stringify(b), { headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const nao = await exigir(req, ['cron', 'servico']);
  if (nao) return nao;
  const corpo = await req.json().catch(() => ({})) as { dia?: string; de_novo?: boolean };
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(corpo.dia ?? '') ? corpo.dia! : diaBRT(new Date(), 1);

  const todos = await postsDoDia(db, dia);
  const posts = todos.filter((p) => p.status === 'aguardando');
  if (!posts.length) return json({ ok: true, dia, enviados: 0, motivo: 'nenhum post esperando aprovação' });
  if (!corpo.de_novo) {
    const { data: ja } = await db.from('social_posts').select('id').in('id', posts.map((p) => p.id)).not('previa_enviada_em', 'is', null);
    if ((ja ?? []).length === posts.length) return json({ ok: true, dia, enviados: 0, motivo: 'prévia já enviada' });
  }

  const cfg = await lerConfig(db);
  const resultados: Record<string, unknown> = {};
  let saiu = false;
  for (const para of numerosDoAviso(cfg?.aviso_whatsapp)) {
    try {
      const r = await mandarPrevia(db, para, dia, posts);
      resultados[`final ${para.slice(-4)}`] = r;
      saiu ||= r.ok;
    } catch (e) { resultados[`final ${para.slice(-4)}`] = { ok: false, motivo: e instanceof Error ? e.message : String(e) }; }
  }
  if (saiu) await db.from('social_posts').update({ previa_enviada_em: new Date().toISOString() }).in('id', posts.map((p) => p.id));
  return json({ ok: saiu, dia, posts: posts.length, resultados });
});
