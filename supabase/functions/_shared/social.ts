/**
 * A fila de posts das redes: ler o dia, decidir (aprovar, segurar), mandar a prévia ao
 * dono no WhatsApp e publicar o que venceu. As regras puras estão em social-regras.ts.
 */
import { type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { configYCloud, enviarMidiaPorYCloud, enviarTextoPorYCloud } from './ycloud.ts';
import { gravarAvisoNaConversaDoDono, janelaDe24hAberta } from './assistente.ts';
import {
  cabecalhoDoPost, diaBRT, horaBRT, intervaloDoDia, NOME_DO_STATUS, NOME_DO_TIPO, oQueFazer, podeDecidir,
  type StatusDoPost, type TipoDoPost,
} from './social-regras.ts';

// deno-lint-ignore no-explicit-any
type Db = SupabaseClient<any, any, any>;

export type Post = {
  id: string; publicar_em: string; tipo: TipoDoPost; titulo: string; legenda: string; midias: string[];
  capa: string | null; canais: string[]; status: StatusDoPost; estado: Record<string, unknown>; erro: string | null;
};

const CAMPOS = 'id, publicar_em, tipo, titulo, legenda, midias, capa, canais, status, estado, erro';
const EXECUTAR = 'https://ljjkerbczuwmxdbnxfes.supabase.co/functions/v1/social-executar';

export async function postsDoDia(db: Db, dia: string): Promise<Post[]> {
  const { de, ate } = intervaloDoDia(dia);
  const { data, error } = await db.from('social_posts').select(CAMPOS).gte('publicar_em', de).lt('publicar_em', ate).order('publicar_em');
  if (error) throw new Error(error.message);
  return (data ?? []) as Post[];
}

/** A lista do dia, do jeito que o gestor conta ao dono. `n` é o número que o dono usa para falar do post. */
export function resumoDoDia(posts: Post[]) {
  return posts.map((p, i) => ({
    n: i + 1, id: p.id, hora: horaBRT(p.publicar_em), tipo: NOME_DO_TIPO[p.tipo], titulo: p.titulo,
    situacao: NOME_DO_STATUS[p.status], legenda: p.legenda, onde: p.canais.join(' e '),
    ...(p.erro ? { erro: p.erro } : {}),
    ...(p.estado?.ig_link ? { link: p.estado.ig_link } : {}),
  }));
}

/** Aprova ou segura posts de um dia. `quais` são os números da lista (1, 2, 3); vazio = todos. */
export async function decidirPosts(db: Db, dia: string, quais: number[], decisao: 'aprovar' | 'segurar') {
  const posts = await postsDoDia(db, dia);
  const alvo = posts.filter((_, i) => !quais.length || quais.includes(i + 1));
  if (!alvo.length) return { feito: false, motivo: `Não há post ${quais.length ? `número ${quais.join(', ')} ` : ''}no dia ${dia}.` };
  const mudou: string[] = [], ficou: string[] = [];
  for (const p of alvo) {
    const nome = `${horaBRT(p.publicar_em)} ${NOME_DO_TIPO[p.tipo]} "${p.titulo}"`;
    if (!podeDecidir(p.status)) { ficou.push(`${nome}: ${NOME_DO_STATUS[p.status]}`); continue; }
    const { error } = await db.from('social_posts').update({
      status: decisao === 'aprovar' ? 'aprovado' : 'segurado', decidido_em: new Date().toISOString(),
      ...(decisao === 'aprovar' ? { erro: null } : {}),
    }).eq('id', p.id).in('status', ['aguardando', 'aprovado', 'segurado', 'erro']);
    if (error) ficou.push(`${nome}: ${error.message}`); else mudou.push(nome);
  }
  return { feito: mudou.length > 0, decisao: decisao === 'aprovar' ? 'aprovados, saem no horário' : 'segurados, não saem', posts: mudou, nao_mexi: ficou };
}

/**
 * Manda os posts de um dia ao WhatsApp de um número: um cabeçalho, a mídia e a legenda de
 * cada um. Só dentro da janela de 24 h (fora dela a Meta recusa mensagem avulsa).
 */
export async function mandarPrevia(db: Db, para: string, dia: string, posts: Post[]): Promise<{ ok: boolean; motivo?: string; mensagens: number }> {
  const yc = configYCloud();
  if (!yc) return { ok: false, motivo: 'WhatsApp oficial não configurado', mensagens: 0 };
  if (!(await janelaDe24hAberta(db, para))) return { ok: false, motivo: 'janela de 24 h fechada', mensagens: 0 };
  let n = 0;
  const texto = async (t: string) => {
    const r = await enviarTextoPorYCloud(yc, { para, texto: t }); n++;
    await gravarAvisoNaConversaDoDono(db, para, t, r.id);
  };
  const [, mes, d] = dia.split('-');
  await texto(`📅 *Posts de ${d}/${mes}* (${posts.length})\n\nOlhe cada um e me responda: *aprova todos*, *aprova o 1 e o 3* ou *segura o 2*. Sem o seu sim, nenhum sai.`);
  for (const [i, p] of posts.entries()) {
    await texto(cabecalhoDoPost(p, i + 1));
    for (const link of p.midias) {
      await enviarMidiaPorYCloud(yc, { para, tipo: p.tipo === 'video' ? 'video' : 'image', link }); n++;
    }
    if (p.legenda) await texto(`Legenda do ${i + 1}:\n\n${p.legenda}`);
  }
  return { ok: true, mensagens: n };
}

/** Publica o que venceu. Devolve o que aconteceu com cada post, para o log e para o aviso de erro. */
export async function publicarVencidos(db: Db, agora = new Date()) {
  const segredo = Deno.env.get('WA_INTERNAL_SECRET') ?? '';
  const { data } = await db.from('social_posts').select(CAMPOS)
    .in('status', ['aprovado', 'publicando']).lte('publicar_em', agora.toISOString())
    .or(`travado_ate.is.null,travado_ate.lt.${agora.toISOString()}`).order('publicar_em').limit(3);
  const feitos: { titulo: string; resultado: string }[] = [];
  for (const p of (data ?? []) as Post[]) {
    const acao = oQueFazer(p, agora);
    if (acao === 'vencido') {
      await db.from('social_posts').update({ status: 'segurado', erro: 'Foi aprovado tarde demais para o horário marcado; não saiu.' }).eq('id', p.id).eq('status', 'aprovado');
      feitos.push({ titulo: p.titulo, resultado: 'passou do horário' });
      continue;
    }
    if (acao !== 'publicar') continue;
    /* A trava impede a rodada seguinte de pegar o mesmo post enquanto esta ainda fala com a Meta. */
    const { data: meu } = await db.from('social_posts')
      .update({ status: 'publicando', travado_ate: new Date(agora.getTime() + 4 * 60_000).toISOString() })
      .eq('id', p.id).in('status', ['aprovado', 'publicando'])
      .or(`travado_ate.is.null,travado_ate.lt.${agora.toISOString()}`).select('id');
    if (!meu?.length) continue;

    let r: { pronto?: boolean; estado?: Record<string, unknown>; erro?: string; definitivo?: boolean } | null = null;
    try {
      const resp = await fetch(EXECUTAR, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-interno': segredo },
        body: JSON.stringify({ acao: 'publicar', post: { tipo: p.tipo, legenda: p.legenda, midias: p.midias, capa: p.capa, canais: p.canais }, estado: p.estado }),
        signal: AbortSignal.timeout(140_000),
      });
      r = await resp.json().catch(() => null);
      if (!resp.ok && !r?.estado) r = null;
    } catch { r = null; }

    if (!r) {
      /* Sem resposta não dá para saber se saiu. Tentar de novo às cegas pode publicar duas vezes. */
      await db.from('social_posts').update({ status: 'erro', travado_ate: null, erro: 'O publicador não respondeu. Confira no perfil se o post saiu antes de aprovar de novo.' }).eq('id', p.id);
      feitos.push({ titulo: p.titulo, resultado: 'sem resposta' });
    } else if (r.pronto) {
      await db.from('social_posts').update({ status: 'publicado', estado: r.estado ?? {}, erro: null, travado_ate: null, publicado_em: new Date().toISOString() }).eq('id', p.id);
      feitos.push({ titulo: p.titulo, resultado: 'publicado' });
    } else if (r.erro) {
      await db.from('social_posts').update({ status: 'erro', estado: r.estado ?? p.estado, erro: r.erro, travado_ate: null }).eq('id', p.id);
      feitos.push({ titulo: p.titulo, resultado: `erro: ${r.erro}` });
    } else {
      /* Vídeo ainda processando na Meta: a próxima rodada continua de onde parou. */
      await db.from('social_posts').update({ estado: r.estado ?? p.estado, travado_ate: null }).eq('id', p.id);
      feitos.push({ titulo: p.titulo, resultado: 'processando' });
    }
  }
  return feitos;
}

/** A página e o Instagram estão autorizados? Pergunta ao servidor que guarda a chave. */
export async function contaDasRedes(): Promise<{ ligada: boolean; pagina?: string | null; instagram?: string | null }> {
  try {
    const r = await fetch(EXECUTAR, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-interno': Deno.env.get('WA_INTERNAL_SECRET') ?? '' },
      body: JSON.stringify({ acao: 'conta' }), signal: AbortSignal.timeout(15_000),
    });
    return await r.json();
  } catch { return { ligada: false }; }
}

export { diaBRT };
