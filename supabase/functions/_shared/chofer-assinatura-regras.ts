/**
 * As regras da assinatura do Chofer (o produto do caminhoneiro autônomo), sem banco nem rede,
 * para a função chofer-assinar e para os testes (src/lib/choferAssinatura.test.ts).
 *
 * Dono, 07/12/2026: o botão da página de vendas vai direto para o pagamento, R$ 49,90 por mês.
 */

/** A mensalidade do Chofer. */
export const VALOR_DO_CHOFER = 49.9;

/** Teto da porta pública: tentativas de assinar por IP numa hora e no total numa hora. */
export const TETO_ASSINAR_IP_HORA = 8;
export const TETO_ASSINAR_TOTAL_HORA = 300;

export const soDigitos = (s: unknown) => String(s ?? '').replace(/\D/g, '');

/** CPF com os dois dígitos verificadores certos (e não uma sequência repetida). */
export function cpfValido(cpf: string): boolean {
  const d = soDigitos(cpf);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dig = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dig(9) === Number(d[9]) && dig(10) === Number(d[10]);
}

/**
 * O WhatsApp no formato do Brasil sem o 55: DDD + número (10 ou 11 dígitos).
 * Aceita com 55 na frente, com parênteses, traço e espaço. Celular tem 11 dígitos e começa com 9.
 */
export function whatsappDoBrasil(bruto: string): string | null {
  let d = soDigitos(bruto);
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  if (d.length === 11 && d[2] === '9' && Number(d.slice(0, 2)) >= 11) return d;
  return null;
}

export type PedidoDeAssinatura = { nome: string; cpf: string; whatsapp: string };

/** Lê o que veio da página. `robo` = o campo isca veio preenchido. */
export function lerAssinatura(corpo: Record<string, unknown>):
  | { ok: true; pedido: PedidoDeAssinatura } | { ok: false; erro: string } | { ok: 'robo' } {
  if (String(corpo.site ?? '').trim()) return { ok: 'robo' };
  const nome = String(corpo.nome ?? '').replace(/\s+/g, ' ').trim();
  if (nome.length < 5 || !nome.includes(' ') || nome.length > 120 || /[0-9<>{}]/.test(nome)) {
    return { ok: false, erro: 'Escreva o seu nome completo.' };
  }
  const cpf = soDigitos(corpo.cpf);
  if (!cpfValido(cpf)) return { ok: false, erro: 'Confira o CPF: ele não está certo.' };
  const whatsapp = whatsappDoBrasil(String(corpo.whatsapp ?? ''));
  if (!whatsapp) return { ok: false, erro: 'Confira o WhatsApp: DDD e o número do celular, com o 9.' };
  return { ok: true, pedido: { nome, cpf, whatsapp } };
}

/** O dia de hoje em Brasília (UTC-3), AAAA-MM-DD: a primeira mensalidade vence no dia em que assina. */
export function hojeEmBrasilia(agora = new Date()): string {
  return new Date(agora.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
}

/** O status da assinatura a partir do status da cobrança (o mesmo vocabulário do asaas-webhook). */
export function statusDaAssinatura(statusDaCobranca: 'pago' | 'pendente' | 'atrasado' | 'cancelado'): 'pago' | 'aguardando' | 'atrasado' | 'cancelado' {
  return statusDaCobranca === 'pendente' ? 'aguardando' : statusDaCobranca;
}

/** Tentativas de cartão por hora, por IP e por tentativa de assinatura (barra quem testa cartão roubado). */
export const TETO_CARTAO_HORA = 5;

/**
 * Vencimento da primeira mensalidade: daqui a 2 dias (em Brasília). O Pix e o cartão pagam na hora
 * de qualquer jeito; os 2 dias dão tempo ao boleto. As próximas vencem no mesmo dia, todo mês.
 */
export function primeiroVencimento(agora = new Date()): string {
  return new Date(agora.getTime() - 3 * 3_600_000 + 2 * 86_400_000).toISOString().slice(0, 10);
}

export type CartaoLido = {
  cartao: { holderName: string; number: string; expiryMonth: string; expiryYear: string; ccv: string };
  titular: { nome?: string; cpf?: string; email: string; cep: string; numero: string };
};

/**
 * O cartão que a página manda. Confere o básico aqui (para o erro ser claro em português);
 * o resto quem confere é o Asaas. Nada disto é gravado.
 */
export function lerCartao(corpo: Record<string, unknown>, agora = new Date()): { ok: true } & CartaoLido | { ok: false; erro: string } {
  const c = (corpo.cartao ?? {}) as Record<string, unknown>;
  const t = (corpo.titular ?? {}) as Record<string, unknown>;
  const holderName = String(c.nome ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
  const number = soDigitos(c.numero);
  const [mm, aa] = String(c.validade ?? '').split('/').map((s) => soDigitos(s));
  const ccv = soDigitos(c.cvv);
  if (holderName.length < 3) return { ok: false, erro: 'Escreva o nome como está no cartão.' };
  if (number.length < 13 || number.length > 19 || !luhn(number)) return { ok: false, erro: 'Confira o número do cartão.' };
  const mes = Number(mm), ano = aa?.length === 2 ? 2000 + Number(aa) : Number(aa);
  const hoje = new Date(agora.getTime() - 3 * 3_600_000);
  if (!(mes >= 1 && mes <= 12) || !(ano >= 2000)
    || ano < hoje.getUTCFullYear() || (ano === hoje.getUTCFullYear() && mes < hoje.getUTCMonth() + 1)) {
    return { ok: false, erro: 'Confira a validade do cartão (mês/ano).' };
  }
  if (ccv.length < 3 || ccv.length > 4) return { ok: false, erro: 'Confira o código de segurança (CVV).' };
  const email = String(t.email ?? '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 120) return { ok: false, erro: 'Confira o e-mail do titular.' };
  const cep = soDigitos(t.cep);
  if (cep.length !== 8) return { ok: false, erro: 'Confira o CEP do titular.' };
  const numero = String(t.numero ?? '').trim().slice(0, 10);
  if (!numero) return { ok: false, erro: 'Escreva o número da casa do titular.' };
  const cpfTitular = soDigitos(t.cpf);
  if (cpfTitular && !cpfValido(cpfTitular)) return { ok: false, erro: 'Confira o CPF do titular do cartão.' };
  const nomeTitular = String(t.nome ?? '').replace(/\s+/g, ' ').trim();
  return {
    ok: true,
    cartao: { holderName, number, expiryMonth: String(mes).padStart(2, '0'), expiryYear: String(ano), ccv },
    titular: { nome: cpfTitular && nomeTitular ? nomeTitular : undefined, cpf: cpfTitular || undefined, email, cep, numero },
  };
}

/** O dígito de controle do número do cartão (Luhn). */
function luhn(n: string): boolean {
  let soma = 0;
  for (let i = 0; i < n.length; i++) {
    let d = Number(n[n.length - 1 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    soma += d;
  }
  return soma % 10 === 0;
}
