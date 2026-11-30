/**
 * Rotina (a cada 5 min): publica no Instagram e no Facebook os posts aprovados cujo horário
 * chegou. Se algum falhar, avisa o dono no WhatsApp (uma vez por post, se a janela estiver aberta).
 */
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { exigir } from '../_shared/acesso.ts';
import { publicarVencidos } from '../_shared/social.ts';
import { lerConfig, gravarAvisoNaConversaDoDono, janelaDe24hAberta } from '../_shared/assistente.ts';
import { numerosDoAviso } from '../_shared/assistente-regras.ts';
import { configYCloud, enviarTextoPorYCloud } from '../_shared/ycloud.ts';

Deno.serve(async (req) => {
  const nao = await exigir(req, ['cron', 'servico']);
  if (nao) return nao;
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const feitos = await publicarVencidos(db);

  const ruins = feitos.filter((f) => f.resultado.startsWith('erro') || f.resultado === 'sem resposta' || f.resultado === 'passou do horário');
  const yc = configYCloud();
  if (ruins.length && yc) {
    const cfg = await lerConfig(db);
    const texto = `⚠️ *Post que não saiu*\n\n${ruins.map((f) => `• ${f.titulo}: ${f.resultado}`).join('\n')}`;
    for (const para of numerosDoAviso(cfg?.aviso_whatsapp)) {
      try {
        if (!(await janelaDe24hAberta(db, para))) continue;
        const r = await enviarTextoPorYCloud(yc, { para, texto });
        await gravarAvisoNaConversaDoDono(db, para, texto, r.id);
      } catch (e) { console.warn('social-publicar: aviso não saiu', e instanceof Error ? e.message : e); }
    }
  }
  return new Response(JSON.stringify({ ok: true, feitos }), { headers: { 'Content-Type': 'application/json' } });
});
