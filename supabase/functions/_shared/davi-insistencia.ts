/**
 * A insistência do Davi (dono, 02/12/2026: "Quero aquele clássico SDR chato, e muito chato…
 * dando um jeito de ter resposta").
 *
 * O buraco que as conversas mostraram: o lojista responde duas ou três perguntas, recebe os
 * horários e some — e o Davi nunca mais escrevia (Cebolinha, Viga, FBM, Americana, AFP, Diego,
 * Caminhões Certos…). Aqui mora a régua de quem JÁ CONVERSOU e parou de responder:
 *
 *   - dentro das 24h do WhatsApp (texto livre, escrito pela IA com o contexto):
 *       1ª retomada 3h depois da última mensagem do Davi;
 *       2ª na manhã seguinte, enquanto a janela ainda está aberta;
 *   - fechada a janela, só modelo aprovado: 2, 4 e 7 dias depois da última mensagem nossa
 *     (davi_retomada_1, _2 e _3). Depois da 3ª, a loja volta para a cadência longa.
 *   - "me chama amanhã", "depois do dia 10", "vou ver e aviso": o Davi marca o próprio retorno
 *     (retornar_em) e chama ele mesmo na data; antes, isso virava "alguém da equipe te chama"
 *     e ninguém chamava.
 *
 * Quem disse não, pediu para parar, adiou ("outro momento"), está com a equipe, tem reunião
 * marcada ou só teve o robô da loja respondendo não entra aqui. Tudo só de segunda a sexta,
 * das 08h às 20h. Puro: o banco fica na assistente-pendentes.
 */
import { diaUtil } from './prospeccao-regras.ts';
import { dentroDaJanela, proximaAbertura } from './regua.ts';

const H = 3_600_000;
const DIA = 24 * H;
/** Margem antes de a janela de 24h fechar: texto livre não sai depois disto. */
const JANELA_LIVRE_MS = 23 * H;

export const MODELOS_DA_RETOMADA = ['davi_retomada_1', 'davi_retomada_2', 'davi_retomada_3'] as const;
export type ModeloDaRetomada = (typeof MODELOS_DA_RETOMADA)[number] | 'davi_retorno_combinado';
/** Dias depois da última mensagem nossa, para cada modelo (a janela de 24h já fechou). */
export const DIAS_DOS_MODELOS = [2, 4, 7] as const;
/** Horas depois da última mensagem do Davi, para as retomadas por texto livre. */
export const HORAS_DAS_LIVRES = [3, 17] as const;

export type Retomada =
  | { via: 'livre'; numero: number; combinada: boolean }
  | { via: 'modelo'; modelo: ModeloDaRetomada; numero: number; combinada: boolean }
  | { via: 'fim' };

/** O que a conversa diz sobre a vez de insistir. */
export type FatosDaRetomada = {
  /** A última mensagem do lead (gente, não robô). */
  ultimaDoLead: Date | null;
  /** A última mensagem nossa (Davi, modelo, cadência). */
  ultimaNossa: Date | null;
  /** Retomadas por texto livre já feitas desde a última mensagem do lead. */
  livresFeitas: number;
  /** Modelos de retomada já mandados desde a última mensagem do lead. */
  modelosFeitos: number;
  /** O retorno que o Davi combinou com ele ("me chama amanhã"), se ainda não foi feito. */
  retornarEm: Date | null;
};

const podeSair = (agora: Date) => diaUtil(agora) && dentroDaJanela(agora);

/**
 * É hora de insistir? Devolve null (ainda não), a retomada a mandar agora, ou 'fim' (acabou a
 * régua: a loja volta para a cadência longa).
 */
export function retomadaDeAgora(f: FatosDaRetomada, agora = new Date()): Retomada | null {
  if (!f.ultimaNossa || !f.ultimaDoLead) return null;
  /* Ele escreveu depois da nossa última: é resposta pendente, não retomada. */
  if (f.ultimaDoLead.getTime() > f.ultimaNossa.getTime()) return null;
  if (!podeSair(agora)) return null;

  const desdeOLead = agora.getTime() - f.ultimaDoLead.getTime();
  const janela = desdeOLead < JANELA_LIVRE_MS;

  /* O retorno combinado manda: na data, uma mensagem, e a régua recomeça dali. */
  if (f.retornarEm) {
    if (agora.getTime() < f.retornarEm.getTime()) return null;
    return janela
      ? { via: 'livre', numero: f.livresFeitas + 1, combinada: true }
      : { via: 'modelo', modelo: 'davi_retorno_combinado', numero: f.modelosFeitos + 1, combinada: true };
  }

  const desdeANossa = agora.getTime() - f.ultimaNossa.getTime();
  if (janela && f.modelosFeitos === 0 && f.livresFeitas < HORAS_DAS_LIVRES.length) {
    return desdeANossa >= HORAS_DAS_LIVRES[f.livresFeitas] * H
      ? { via: 'livre', numero: f.livresFeitas + 1, combinada: false }
      : null;
  }
  if (janela) return null; // as duas livres já foram: espera a janela fechar para o modelo
  if (f.modelosFeitos >= MODELOS_DA_RETOMADA.length) return { via: 'fim' };
  /* O 1º modelo conta da última mensagem nossa; os seguintes, do modelo anterior (que é a última nossa). */
  const dias = f.modelosFeitos === 0 ? DIAS_DOS_MODELOS[0] : DIAS_DOS_MODELOS[f.modelosFeitos] - DIAS_DOS_MODELOS[f.modelosFeitos - 1];
  return desdeANossa >= dias * DIA
    ? { via: 'modelo', modelo: MODELOS_DA_RETOMADA[f.modelosFeitos], numero: f.modelosFeitos + 1, combinada: false }
    : null;
}

/**
 * A data do retorno que o Davi combinou, conferida: no futuro, até 120 dias, e empurrada para a
 * próxima abertura de dia útil (08h) quando cair fora do horário ou em fim de semana.
 */
export function dataDoRetorno(texto: string | null | undefined, agora = new Date()): Date | null {
  const d = new Date(String(texto ?? ''));
  if (Number.isNaN(d.getTime())) return null;
  if (d.getTime() <= agora.getTime() || d.getTime() - agora.getTime() > 120 * DIA) return null;
  let x = d;
  for (let i = 0; i < 10 && !podeSair(x); i++) {
    x = dentroDaJanela(x) && !diaUtil(x) ? proximaAbertura(new Date(x.getTime() + 13 * H)) : proximaAbertura(x);
  }
  return x;
}

/** O primeiro nome para o modelo: o do WhatsApp, quando parece nome de gente. */
export function primeiroNome(nomeNoWhatsApp: string | null | undefined, quemFala?: string | null): string | null {
  for (const v of [quemFala, nomeNoWhatsApp]) {
    const p = String(v ?? '').trim().split(/[\s,·(]+/)[0] ?? '';
    if (/^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]{2,14}$/.test(p) && !/^(caminh|carret|truck|loja|auto|via|grupo|comercial|seminov)/i.test(p)) return p;
  }
  return null;
}

/* ── indicação: o número de outra pessoa da loja ───────────────── */

/**
 * Celulares com DDD num texto (resposta automática com "fala com o Danilo (16) 99750-4699",
 * link wa.me, cartão de contato), já no formato 55 + DDD + 9 dígitos. Só celular: é para
 * mandar WhatsApp. Telefone fixo fica de fora.
 */
export function celularesNoTexto(texto: string | null | undefined, ignorar: string[] = []): string[] {
  const t = String(texto ?? '');
  const achados = new Set<string>();
  const re = /(?:\+?55[\s.-]*)?\(?\b([1-9]{2})\)?[\s.-]*(9[\s.]?\d{4})[\s.-]*(\d{4})\b/g;
  for (const m of t.matchAll(re)) {
    const n = `55${m[1]}${m[2].replace(/\D/g, '')}${m[3]}`;
    if (n.length === 13) achados.add(n);
  }
  for (const m of t.matchAll(/wa\.me\/(\d{12,13})/g)) {
    let n = m[1];
    if (n.length === 12 && n.startsWith('55') && /^[6-9]/.test(n.slice(4))) n = `${n.slice(0, 4)}9${n.slice(4)}`;
    if (n.length === 13 && n.startsWith('55') && n[4] === '9') achados.add(n);
  }
  const fora = new Set(ignorar.flatMap((x) => {
    const d = String(x ?? '').replace(/\D/g, '');
    return [d, d.length === 12 ? `${d.slice(0, 4)}9${d.slice(4)}` : d];
  }));
  return [...achados].filter((n) => !fora.has(n));
}

/** O cartão de contato da YCloud/Meta vira texto legível para a caixa e para o Davi. */
export function textoDoCartao(contatos: unknown): string | null {
  if (!Array.isArray(contatos) || !contatos.length) return null;
  const linhas = contatos.slice(0, 5).map((c: Record<string, any>) => {
    const nome = c?.name?.formatted_name ?? c?.name?.formattedName ?? [c?.name?.first_name, c?.name?.last_name].filter(Boolean).join(' ');
    const fones = (Array.isArray(c?.phones) ? c.phones : []).map((p: Record<string, any>) => p?.wa_id ?? p?.waId ?? p?.phone).filter(Boolean);
    return `${nome || 'sem nome'}: ${fones.join(', ') || 'sem telefone'}`;
  });
  return `[contato] ${linhas.join(' | ')}`;
}
