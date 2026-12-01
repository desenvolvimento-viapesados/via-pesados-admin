#!/usr/bin/env node
/**
 * Põe um post na fila das redes do Via Pesados (tabela social_posts). Ele entra
 * "esperando o sim": só sai depois que o dono aprovar pelo WhatsApp.
 *
 *   SOCIAL_CHAVE_SERVICO=<chave de serviço do painel> node scripts/social-enfileirar.mjs \
 *     --quando "2026-12-01 07:30" --tipo carrossel --titulo "FIPE: quanto perde por dia" \
 *     --legenda caminho/legenda.txt [--capa capa.jpg] [--canais instagram,facebook] arquivo1 arquivo2 ...
 *
 * --quando é horário de Brasília. Imagem PNG vira JPEG (o Instagram só aceita JPEG).
 * A chave vem do ambiente e nunca é impressa.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';

const URL_BASE = 'https://ktjvyysqhsyvjmhumjly.supabase.co';
const chave = process.env.SOCIAL_CHAVE_SERVICO;
if (!chave) { console.error('Falta SOCIAL_CHAVE_SERVICO no ambiente.'); process.exit(1); }

const opcoes = {}, arquivos = [];
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith('--')) opcoes[a.slice(2)] = process.argv[++i]; else arquivos.push(a);
}
const { quando, tipo, titulo } = opcoes;
if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(quando ?? '') || !['imagem', 'carrossel', 'video'].includes(tipo) || !titulo || !arquivos.length) {
  console.error('Uso: --quando "AAAA-MM-DD HH:MM" --tipo imagem|carrossel|video --titulo "..." [--legenda arq.txt] arquivos...');
  process.exit(1);
}
if (tipo !== 'carrossel' && arquivos.length !== 1) { console.error(`${tipo} leva um arquivo só.`); process.exit(1); }
if (tipo === 'carrossel' && (arquivos.length < 2 || arquivos.length > 10)) { console.error('Carrossel leva de 2 a 10 imagens.'); process.exit(1); }

const publicarEm = new Date(`${quando.replace(' ', 'T')}:00-03:00`);
if (publicarEm.getTime() < Date.now()) { console.error('Esse horário já passou.'); process.exit(1); }
const legenda = opcoes.legenda ? readFileSync(opcoes.legenda, 'utf8').trim() : '';
const temp = mkdtempSync(join(tmpdir(), 'social-'));
const pasta = `${quando.slice(0, 10)}/${quando.slice(11).replace(':', 'h')}-${titulo.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}-${Date.now().toString(36)}`;

async function subir(arquivo, nome) {
  let caminho = arquivo, ext = extname(arquivo).toLowerCase();
  if (['.png', '.webp', '.heic'].includes(ext)) {
    caminho = join(temp, `${basename(arquivo, ext)}.jpg`);
    if (process.platform === 'darwin') {
      execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '92', arquivo, '--out', caminho], { stdio: 'ignore' });
    } else {
      // Fora do Mac (rotina na nuvem): Pillow faz a conversão.
      execFileSync('python3', ['-c', 'import sys; from PIL import Image; Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2], quality=92)', arquivo, caminho], { stdio: 'ignore' });
    }
    ext = '.jpg';
  }
  const mime = ext === '.mp4' ? 'video/mp4' : ['.jpg', '.jpeg'].includes(ext) ? 'image/jpeg' : null;
  if (!mime) throw new Error(`Formato não aceito: ${arquivo}`);
  const destino = `${pasta}/${nome}${ext === '.jpeg' ? '.jpg' : ext}`;
  const r = await fetch(`${URL_BASE}/storage/v1/object/social/${destino}`, {
    method: 'POST', headers: { Authorization: `Bearer ${chave}`, apikey: chave, 'Content-Type': mime, 'x-upsert': 'true' },
    body: readFileSync(caminho),
  });
  if (!r.ok) throw new Error(`Não subiu ${basename(arquivo)}: ${r.status} ${await r.text()}`);
  return `${URL_BASE}/storage/v1/object/public/social/${destino}`;
}

const midias = [];
for (const [i, a] of arquivos.entries()) midias.push(await subir(a, String(i + 1).padStart(2, '0')));
const capa = opcoes.capa ? await subir(opcoes.capa, 'capa') : null;

const r = await fetch(`${URL_BASE}/rest/v1/social_posts`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${chave}`, apikey: chave, 'Content-Type': 'application/json', Prefer: 'return=representation' },
  body: JSON.stringify({
    publicar_em: publicarEm.toISOString(), tipo, titulo, legenda, midias, capa,
    canais: (opcoes.canais ?? 'instagram,facebook').split(','),
  }),
});
const linha = await r.json();
if (!r.ok) { console.error('Não entrou na fila:', JSON.stringify(linha)); process.exit(1); }
console.log(`Na fila: ${linha[0].id} · ${quando} · ${tipo} · ${midias.length} arquivo(s) · esperando o sim`);
