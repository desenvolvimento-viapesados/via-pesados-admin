#!/usr/bin/env node
/**
 * Mostra a fila das redes do Via Pesados: o que está marcado daqui para a frente e o que saiu nos últimos dias.
 * Serve para a rotina de conteúdo não repetir assunto nem marcar dois posts no mesmo horário.
 *
 *   SOCIAL_CHAVE_SERVICO=<chave de serviço do painel> node scripts/social-fila.mjs [--dias-atras 14]
 *
 * A chave vem do ambiente e nunca é impressa.
 */
const URL_BASE = 'https://ktjvyysqhsyvjmhumjly.supabase.co';
const chave = process.env.SOCIAL_CHAVE_SERVICO;
if (!chave) { console.error('Falta SOCIAL_CHAVE_SERVICO no ambiente.'); process.exit(1); }

const i = process.argv.indexOf('--dias-atras');
const diasAtras = i > 0 ? Number(process.argv[i + 1]) : 14;
const desde = new Date(Date.now() - diasAtras * 86400000).toISOString();

const r = await fetch(
  `${URL_BASE}/rest/v1/social_posts?select=publicar_em,tipo,titulo,status,erro&publicar_em=gte.${encodeURIComponent(desde)}&order=publicar_em.asc`,
  { headers: { Authorization: `Bearer ${chave}`, apikey: chave } },
);
const linhas = await r.json();
if (!r.ok) { console.error('Não consegui ler a fila:', JSON.stringify(linhas)); process.exit(1); }
const fmt = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
if (!linhas.length) console.log('Fila vazia.');
for (const l of linhas) console.log(`${fmt(l.publicar_em)} · ${l.tipo} · ${l.status}${l.erro ? ` (${l.erro})` : ''} · ${l.titulo}`);
