import { describe, expect, it } from 'vitest';
import { cpfValido, hojeEmBrasilia, lerAssinatura, lerCartao, primeiroVencimento, whatsappDoBrasil } from '../../supabase/functions/_shared/chofer-assinatura-regras';

describe('assinatura do Chofer', () => {
  it('confere o CPF pelos dígitos', () => {
    expect(cpfValido('529.982.247-25')).toBe(true);
    expect(cpfValido('529.982.247-26')).toBe(false);
    expect(cpfValido('111.111.111-11')).toBe(false);
    expect(cpfValido('123')).toBe(false);
  });

  it('aceita o WhatsApp de celular do jeito que vier', () => {
    expect(whatsappDoBrasil('(33) 98814-4005')).toBe('33988144005');
    expect(whatsappDoBrasil('+55 33 98814-4005')).toBe('33988144005');
    expect(whatsappDoBrasil('3388144005')).toBeNull(); // sem o 9
    expect(whatsappDoBrasil('0098814400')).toBeNull();
  });

  it('pede nome completo, CPF certo e celular', () => {
    expect(lerAssinatura({ nome: 'José', cpf: '52998224725', whatsapp: '33988144005' })).toEqual({ ok: false, erro: 'Escreva o seu nome completo.' });
    expect(lerAssinatura({ nome: 'José da Silva', cpf: '52998224726', whatsapp: '33988144005' }).ok).toBe(false);
    expect(lerAssinatura({ nome: '  José   da Silva ', cpf: '529.982.247-25', whatsapp: '(33) 98814-4005' }))
      .toEqual({ ok: true, pedido: { nome: 'José da Silva', cpf: '52998224725', whatsapp: '33988144005' } });
  });

  it('o campo isca preenchido é robô', () => {
    expect(lerAssinatura({ nome: 'José da Silva', cpf: '52998224725', whatsapp: '33988144005', site: 'x' })).toEqual({ ok: 'robo' });
  });

  it('a primeira mensalidade vence no dia de hoje em Brasília', () => {
    expect(hojeEmBrasilia(new Date('2026-12-08T02:00:00Z'))).toBe('2026-12-07');
    expect(hojeEmBrasilia(new Date('2026-12-08T04:00:00Z'))).toBe('2026-12-08');
  });

  it('primeira mensalidade vence em 2 dias, no dia de Brasília', () => {
    expect(primeiroVencimento(new Date('2026-12-08T02:00:00Z'))).toBe('2026-12-09'); // 23h do dia 7 em Brasília
    expect(primeiroVencimento(new Date('2026-12-31T15:00:00Z'))).toBe('2027-01-02');
  });

  it('lê o cartão e barra o que está errado antes de ir ao Asaas', () => {
    const agora = new Date('2026-12-08T15:00:00Z');
    const bom = { cartao: { nome: 'marcos a ribeiro', numero: '4111 1111 1111 1111', validade: '12/28', cvv: '123' }, titular: { email: 'm@x.com', cep: '35010-000', numero: '12' } };
    const r = lerCartao(bom, agora);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.cartao).toEqual({ holderName: 'MARCOS A RIBEIRO', number: '4111111111111111', expiryMonth: '12', expiryYear: '2028', ccv: '123' });
      expect(r.titular.cpf).toBeUndefined();
    }
    expect(lerCartao({ ...bom, cartao: { ...bom.cartao, numero: '4111 1111 1111 1112' } }, agora)).toEqual({ ok: false, erro: 'Confira o número do cartão.' });
    expect(lerCartao({ ...bom, cartao: { ...bom.cartao, validade: '11/26' } }, agora)).toEqual({ ok: false, erro: 'Confira a validade do cartão (mês/ano).' });
    expect(lerCartao({ ...bom, cartao: { ...bom.cartao, validade: '12/26' } }, agora).ok).toBe(true);
    expect(lerCartao({ ...bom, titular: { ...bom.titular, cep: '350' } }, agora)).toEqual({ ok: false, erro: 'Confira o CEP do titular.' });
    expect(lerCartao({ ...bom, titular: { ...bom.titular, cpf: '529.982.247-26' } }, agora)).toEqual({ ok: false, erro: 'Confira o CPF do titular do cartão.' });
  });
});
