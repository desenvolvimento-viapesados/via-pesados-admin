import { describe, expect, it } from 'vitest';
import { cpfValido, hojeEmBrasilia, lerAssinatura, whatsappDoBrasil } from '../../supabase/functions/_shared/chofer-assinatura-regras';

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
});
