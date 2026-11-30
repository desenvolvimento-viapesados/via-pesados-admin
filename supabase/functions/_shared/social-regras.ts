/**
 * Regras puras da fila de posts das redes (sem banco, sem rede), para dar para testar.
 * Brasília é UTC-3 o ano todo.
 */
export type StatusDoPost = 'aguardando' | 'aprovado' | 'segurado' | 'publicando' | 'publicado' | 'erro';
export type TipoDoPost = 'imagem' | 'carrossel' | 'video';

export const NOME_DO_TIPO: Record<TipoDoPost, string> = { imagem: 'Imagem', carrossel: 'Carrossel', video: 'Vídeo' };
export const NOME_DO_STATUS: Record<StatusDoPost, string> = {
  aguardando: 'esperando o seu sim', aprovado: 'aprovado, sai no horário', segurado: 'segurado, não sai',
  publicando: 'saindo agora', publicado: 'publicado', erro: 'deu erro ao publicar',
};

/** Passou disto do horário marcado, o post não sai mais sozinho: fora de hora é pior que não postar. */
export const ATRASO_MAXIMO_H = 6;

const BRT_MS = 3 * 3_600_000;

/** O dia de Brasília ("AAAA-MM-DD") de um instante, deslocado em `dias`. */
export function diaBRT(agora = new Date(), dias = 0): string {
  return new Date(agora.getTime() - BRT_MS + dias * 86_400_000).toISOString().slice(0, 10);
}

/** O intervalo em UTC que cobre um dia de Brasília. */
export function intervaloDoDia(dia: string): { de: string; ate: string } {
  const de = new Date(`${dia}T03:00:00.000Z`);
  return { de: de.toISOString(), ate: new Date(de.getTime() + 86_400_000).toISOString() };
}

/** "07h30" no horário de Brasília. */
export function horaBRT(iso: string): string {
  const d = new Date(new Date(iso).getTime() - BRT_MS);
  return `${String(d.getUTCHours()).padStart(2, '0')}h${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/** "hoje", "amanhã", "ontem" ou "AAAA-MM-DD" / "DD/MM" viram o dia de Brasília. */
export function lerDia(texto: unknown, agora = new Date()): string {
  const t = String(texto ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (!t || t === 'amanha') return diaBRT(agora, 1);
  if (t === 'hoje') return diaBRT(agora, 0);
  if (t === 'ontem') return diaBRT(agora, -1);
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (m) return `${diaBRT(agora).slice(0, 4)}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return diaBRT(agora, 1);
}

/** O que a fila faz com um post aprovado, dado o relógio. */
export function oQueFazer(p: { status: StatusDoPost; publicar_em: string }, agora = new Date()): 'publicar' | 'esperar' | 'vencido' | 'nada' {
  if (p.status !== 'aprovado' && p.status !== 'publicando') return 'nada';
  const quando = new Date(p.publicar_em).getTime();
  if (quando > agora.getTime()) return 'esperar';
  if (p.status === 'aprovado' && agora.getTime() - quando > ATRASO_MAXIMO_H * 3_600_000) return 'vencido';
  return 'publicar';
}

/** A decisão do dono só vale para post que ainda não saiu. */
export function podeDecidir(status: StatusDoPost): boolean {
  return status === 'aguardando' || status === 'aprovado' || status === 'segurado' || status === 'erro';
}

/** O cabeçalho que vai ao WhatsApp antes da mídia de cada post. */
export function cabecalhoDoPost(p: { publicar_em: string; tipo: TipoDoPost; titulo: string; midias: string[]; status: StatusDoPost }, n: number): string {
  const laminas = p.tipo === 'carrossel' ? ` (${p.midias.length} lâminas)` : '';
  return `*${n}. ${horaBRT(p.publicar_em)} · ${NOME_DO_TIPO[p.tipo]}${laminas}*\n${p.titulo}\n_${NOME_DO_STATUS[p.status]}_`;
}
