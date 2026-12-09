/**
 * Áudio e foto guardados no bucket privado `wa-midia` ({conversa_id}/{mensagem_id}.{ext}).
 *
 * Arquivo leve de propósito (sem a IA): o wa-receber importa daqui para guardar na hora
 * a mídia da Evolution, que só existe dentro do evento.
 */

// deno-lint-ignore no-explicit-any
type Db = any;

/** O bucket privado onde áudio e foto ficam guardados (o link do provedor expira). */
export const BUCKET = 'wa-midia';

const EXTENSAO: Record<string, string> = {
  'audio/ogg': 'ogg', 'audio/opus': 'ogg', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a',
  'audio/aac': 'aac', 'audio/amr': 'amr', 'audio/webm': 'webm', 'audio/wav': 'wav', 'audio/x-wav': 'wav',
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
};
export const tipoBase = (mime: string | null | undefined) => String(mime ?? '').split(';')[0].trim().toLowerCase();
export const extensaoDe = (mime: string | null | undefined) => EXTENSAO[tipoBase(mime)] ?? 'bin';

export function deBase64(b64: string): Uint8Array {
  const bin = atob(b64.replace(/^data:[^,]+,/, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export function paraBase64(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Guarda o arquivo no bucket privado e marca a mensagem. Devolve o caminho. */
export async function guardarMidia(db: Db, conversaId: string, mensagemId: string, bytes: Uint8Array, mime: string): Promise<string | null> {
  const caminho = `${conversaId}/${mensagemId}.${extensaoDe(mime)}`;
  const { error } = await db.storage.from(BUCKET).upload(caminho, bytes, { contentType: tipoBase(mime) || 'application/octet-stream', upsert: true });
  if (error) { console.warn('assistente: não guardou a mídia', error.message); return null; }
  await db.from('wa_mensagens').update({ media_salva: caminho }).eq('id', mensagemId);
  return caminho;
}


/* ── transcrição (leve: o wa-receber também usa) ──────────────── */

export type Transcritor = { nome: 'groq' | 'openai'; url: string; chave: string; modelo: string };
export function transcritor(): Transcritor | null {
  const groq = Deno.env.get('GROQ_API_KEY');
  if (groq) return { nome: 'groq', url: 'https://api.groq.com/openai/v1/audio/transcriptions', chave: groq, modelo: 'whisper-large-v3-turbo' };
  const openai = Deno.env.get('OPENAI_API_KEY');
  if (openai) return { nome: 'openai', url: 'https://api.openai.com/v1/audio/transcriptions', chave: openai, modelo: 'gpt-4o-mini-transcribe' };
  return null;
}

/** Uma transcrição, pela API compatível com a da OpenAI. Null se não tem chave ou falhou. */
export async function transcrever(bytes: Uint8Array, mime: string): Promise<string | null> {
  const t = transcritor();
  if (!t) return null;
  const form = new FormData();
  form.append('file', new Blob([bytes as Uint8Array<ArrayBuffer>], { type: tipoBase(mime) || 'audio/ogg' }), `audio.${extensaoDe(mime) === 'bin' ? 'ogg' : extensaoDe(mime)}`);
  form.append('model', t.modelo);
  form.append('language', 'pt');
  form.append('response_format', 'json');
  try {
    const r = await fetch(t.url, { method: 'POST', headers: { Authorization: `Bearer ${t.chave}` }, body: form, signal: AbortSignal.timeout(45_000) });
    const d = await r.json().catch(() => null);
    if (!r.ok) { console.warn('assistente: transcrição recusada', r.status, d?.error?.message ?? ''); return null; }
    const texto = String(d?.text ?? '').trim();
    return texto || null;
  } catch (e) {
    console.warn('assistente: transcrição falhou', e instanceof Error ? e.message : e);
    return null;
  }
}


/**
 * Áudio, foto e documento que chegam pela YCloud: guarda na hora e transcreve o áudio.
 * O link do evento só abre com a chave e expira; sem isto a tela mostrava só "[audio]"
 * nas conversas em que o Davi não estava (dono, 09/12/2026: "não consigo ver o áudio").
 */
export async function guardarMidiaDaYCloud(
  db: Db,
  m: { id: string; conversa_id: string; tipo: string; media_url: string | null; metadata?: Record<string, unknown> | null },
): Promise<{ media_salva: string | null; transcricao: string | null }> {
  if (!m.media_url) return { media_salva: null, transcricao: null };
  const chave = Deno.env.get('YCLOUD_API_KEY');
  if (!chave) return { media_salva: null, transcricao: null };
  const url = new URL(m.media_url);
  if (!/(^|\.)ycloud\.com$/i.test(url.hostname)) return { media_salva: null, transcricao: null };
  const r = await fetch(url, { headers: { 'X-API-Key': chave }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`A YCloud recusou a mídia (HTTP ${r.status}).`);
  const bytes = new Uint8Array(await r.arrayBuffer());
  const mime = tipoBase(typeof m.metadata?.mime === 'string' ? String(m.metadata.mime) : r.headers.get('content-type'));
  const media_salva = await guardarMidia(db, m.conversa_id, m.id, bytes, mime);
  let transcricao: string | null = null;
  if (m.tipo === 'audio') {
    transcricao = await transcrever(bytes, mime);
    if (transcricao) await db.from('wa_mensagens').update({ transcricao }).eq('id', m.id);
  }
  return { media_salva, transcricao };
}
