import { describe, expect, it } from 'vitest';
import {
  celularesNoTexto, dataDoRetorno, primeiroNome, retomadaDeAgora, textoDoCartao, type FatosDaRetomada,
} from '../../supabase/functions/_shared/davi-insistencia';
import { pararNoLote } from '../../supabase/functions/_shared/assistente-regras';
import { modeloDaMensagem } from '../../supabase/functions/_shared/prospeccao-regras';
import { textoDoModeloEnviado } from '../../supabase/functions/_shared/modelo-texto';
import { MODELOS } from '../../supabase/functions/_shared/modelos';
import { FERRAMENTAS, INSTRUCOES } from '../../supabase/functions/_shared/assistente-roteiro';

/* Horários em Brasília (-03:00): quarta, 02/12/2026. */
const bsb = (s: string) => new Date(`${s}-03:00`);
const base = (x: Partial<FatosDaRetomada>): FatosDaRetomada => ({
  ultimaDoLead: bsb('2026-12-02T10:00:00'), ultimaNossa: bsb('2026-12-02T10:01:00'),
  livresFeitas: 0, modelosFeitos: 0, retornarEm: null, ...x,
});

describe('a régua da insistência (dono, 02/12/2026: "SDR chato")', () => {
  it('ele escreveu por último: não é retomada, é resposta pendente', () => {
    expect(retomadaDeAgora(base({ ultimaDoLead: bsb('2026-12-02T10:05:00') }), bsb('2026-12-02T15:00:00'))).toBeNull();
  });
  it('1ª retomada por texto livre 3h depois da nossa última', () => {
    expect(retomadaDeAgora(base({}), bsb('2026-12-02T12:30:00'))).toBeNull();
    expect(retomadaDeAgora(base({}), bsb('2026-12-02T13:02:00'))).toEqual({ via: 'livre', numero: 1, combinada: false });
  });
  it('2ª livre na manhã seguinte, enquanto a janela de 24h está aberta', () => {
    const f = base({ ultimaNossa: bsb('2026-12-02T13:02:00'), livresFeitas: 1 });
    expect(retomadaDeAgora(f, bsb('2026-12-02T19:00:00'))).toBeNull();
    expect(retomadaDeAgora(f, bsb('2026-12-03T08:10:00'))).toEqual({ via: 'livre', numero: 2, combinada: false });
  });
  it('fechada a janela, só modelo: 2, 4 e 7 dias, e depois o fim', () => {
    const f = base({ ultimaNossa: bsb('2026-12-03T08:10:00'), livresFeitas: 2 });
    expect(retomadaDeAgora(f, bsb('2026-12-04T10:00:00'))).toBeNull();
    expect(retomadaDeAgora(f, bsb('2026-12-07T10:00:00'))).toMatchObject({ via: 'modelo', modelo: 'davi_retomada_1' });
    const g = base({ ultimaNossa: bsb('2026-12-07T10:00:00'), livresFeitas: 2, modelosFeitos: 1 });
    expect(retomadaDeAgora(g, bsb('2026-12-08T10:00:00'))).toBeNull();
    expect(retomadaDeAgora(g, bsb('2026-12-09T10:05:00'))).toMatchObject({ via: 'modelo', modelo: 'davi_retomada_2' });
    const h = base({ ultimaNossa: bsb('2026-12-09T10:05:00'), livresFeitas: 2, modelosFeitos: 3 });
    expect(retomadaDeAgora(h, bsb('2026-12-15T10:00:00'))).toEqual({ via: 'fim' });
  });
  it('conversa parada há dias (Cebolinha, Viga, FBM): vai direto ao 1º modelo', () => {
    const f = base({ ultimaDoLead: bsb('2026-11-23T18:22:00'), ultimaNossa: bsb('2026-11-23T18:23:00') });
    expect(retomadaDeAgora(f, bsb('2026-12-02T10:00:00'))).toMatchObject({ via: 'modelo', modelo: 'davi_retomada_1', numero: 1 });
  });
  it('nunca fora das 08h–20h nem no fim de semana', () => {
    const f = base({ ultimaDoLead: bsb('2026-11-23T18:22:00'), ultimaNossa: bsb('2026-11-23T18:23:00') });
    expect(retomadaDeAgora(f, bsb('2026-12-02T21:00:00'))).toBeNull();
    expect(retomadaDeAgora(f, bsb('2026-12-05T10:00:00'))).toBeNull(); // sábado
  });
  it('o retorno combinado ("me chama amanhã") manda na data, livre ou modelo', () => {
    const f = base({ ultimaDoLead: bsb('2026-12-02T14:00:00'), ultimaNossa: bsb('2026-12-02T14:01:00'), retornarEm: bsb('2026-12-03T09:00:00') });
    expect(retomadaDeAgora(f, bsb('2026-12-02T15:00:00'))).toBeNull(); // nem a régua normal: o combinado manda
    expect(retomadaDeAgora(f, bsb('2026-12-03T09:01:00'))).toEqual({ via: 'livre', numero: 1, combinada: true });
    const longe = base({ retornarEm: bsb('2026-12-11T09:00:00') });
    expect(retomadaDeAgora(longe, bsb('2026-12-11T09:05:00'))).toMatchObject({ via: 'modelo', modelo: 'davi_retorno_combinado', combinada: true });
  });
});

describe('a data do retorno', () => {
  const agora = bsb('2026-12-02T15:00:00');
  it('aceita o futuro e empurra fim de semana para segunda 08h', () => {
    expect(dataDoRetorno('2026-12-03T09:00:00-03:00', agora)?.toISOString()).toBe(bsb('2026-12-03T09:00:00').toISOString());
    expect(dataDoRetorno('2026-12-05T10:00:00-03:00', agora)?.toISOString()).toBe(bsb('2026-12-07T08:00:00').toISOString());
    expect(dataDoRetorno('2026-12-03T22:00:00-03:00', agora)?.toISOString()).toBe(bsb('2026-12-04T08:00:00').toISOString());
  });
  it('recusa passado, longe demais e lixo', () => {
    expect(dataDoRetorno('2026-12-01T09:00:00-03:00', agora)).toBeNull();
    expect(dataDoRetorno('2027-06-01T09:00:00-03:00', agora)).toBeNull();
    expect(dataDoRetorno('amanhã', agora)).toBeNull();
  });
});

describe('indicação: o número de outra pessoa', () => {
  it('acha o celular na resposta automática e no wa.me, e ignora fixo e o próprio número', () => {
    expect(celularesNoTexto('Estarei de férias. Para agilizar, fale com Danilo Araújo pelo número (16) 99750-4699.')).toEqual(['5516997504699']);
    expect(celularesNoTexto('Para falar na Porto Caminhões, click https://wa.me/5519989324488', ['5519998769252'])).toEqual(['5519989324488']);
    expect(celularesNoTexto('Horário: (11) 4216-3992')).toEqual([]);
    expect(celularesNoTexto('liga 15 99787-2241', ['5515997872241'])).toEqual([]);
  });
  it('o cartão de contato vira texto com nome e número', () => {
    expect(textoDoCartao([{ name: { formattedName: 'Rodrigo Pierre' }, phones: [{ phone: '+55 37 99964-8000', waId: '5537999648000' }] }]))
      .toBe('[contato] Rodrigo Pierre: 5537999648000');
    expect(textoDoCartao(undefined)).toBeNull();
  });
  it('primeiro nome só quando parece gente', () => {
    expect(primeiroNome('Rudnei Silva')).toBe('Rudnei');
    expect(primeiroNome('ELOCAMINHOES LTDA')).toBeNull();
    expect(primeiroNome('Caminhões Certos')).toBeNull();
    expect(primeiroNome(null, 'Daniel Rezende, responsável')).toBe('Daniel');
  });
});

describe('o pedido de parar é a última palavra dele (a Elo, 25/11)', () => {
  const m = (conteudo: string) => ({ conteudo });
  it('"Não tenho interesse" e depois pergunta de valor: a IA lê o lote', () => {
    expect(pararNoLote([m('Não tenho interesse'), m('Depois vamos analisar e te retornamos pra conversarmos'),
      m('Qual valor mensal do seu pacote de anúncios e quantidade de placas'), m('Quero ver funcionando')])).toBe(false);
  });
  it('"Não tenho interesse" sozinho, ou seguido de cortesia, encerra', () => {
    expect(pararNoLote([m('Não tenho interesse')])).toBe(true);
    expect(pararNoLote([m('Não tenho interesse'), m('Boa tarde amigo'), m('Bons negócios')])).toBe(true);
    expect(pararNoLote([m('oi'), m('não tenho interesse')])).toBe(true);
  });
  it('sem pedido de parar, nada', () => {
    expect(pararNoLote([m('Mecho com caminhão não amigo')])).toBe(false);
  });
});

describe('os modelos da retomada', () => {
  const nomes = ['davi_retomada_1', 'davi_retomada_2', 'davi_retomada_3', 'davi_retorno_combinado'] as const;
  it('existem, são de marketing, com duas variáveis e sem variável na ponta', () => {
    for (const n of nomes) {
      const md = MODELOS.find((x) => x.name === n);
      expect(md?.category).toBe('MARKETING');
      const corpo = String(md?.components.find((c) => c.type === 'BODY')?.text);
      expect(corpo).toContain('{{1}}');
      expect(corpo).toContain('{{2}}');
      expect(corpo.trim().startsWith('{{')).toBe(false);
      expect(corpo.trim().endsWith('}}')).toBe(false);
      expect(corpo).not.toMatch(/\bXavier\b|grátis|gratuito/i);
    }
  });
  it('o Davi reconhece cada um na conversa, com as variáveis preenchidas', () => {
    for (const n of nomes) {
      const texto = textoDoModeloEnviado(n, { body: ['Mauricio', 'Evolução Truck'] });
      expect(modeloDaMensagem(texto)).toBe(n);
    }
    expect(modeloDaMensagem('Oi! Aqui é o Davi, do Via Pesados. Uma pergunta rápida sobre a RB: hoje vocês…')).toBe('cadencia_canais');
  });
});

describe('o roteiro novo', () => {
  it('pede para entender antes de responder e tem as ferramentas novas', () => {
    expect(INSTRUCOES).toContain('Primeiro, entenda o que ele disse');
    expect(INSTRUCOES).toMatch(/mexo com caminhão não/);
    const responder = FERRAMENTAS.find((f) => f.name === 'responder');
    expect(responder?.input_schema.required).toContain('entendi');
    const registrar = FERRAMENTAS.find((f) => f.name === 'registrar');
    expect(Object.keys(registrar?.input_schema.properties ?? {})).toEqual(expect.arrayContaining(['retornar_em', 'retornar_motivo', 'indicacao']));
  });
  it('pedido de retorno não vai mais para a equipe: o Davi chama', () => {
    expect(INSTRUCOES).not.toMatch(/vou pedir pra alguém da nossa equipe te chamar \[no momento que ele disse\]/);
  });
});

import { horarioLivre, horariosLivres } from '../../supabase/functions/_shared/assistente-regras';

describe('dias sem reunião (dono, 03/12/2026: "o davi não pode marcar reuniões amanhã")', () => {
  const agenda = { dias_semana: [1, 2, 3, 4, 5], hora_inicio: '09:00', hora_fim: '18:00', duracao_min: 15, folga_min_horas: 2, max_reunioes_dia: 6, dias_sem_reuniao: ['2026-12-04'] };
  const agora = bsb('2026-12-03T15:00:00');
  it('não aceita nem oferece horário no dia bloqueado', () => {
    expect(horarioLivre(bsb('2026-12-04T10:00:00'), agora, agenda, [])).toBe(false);
    expect(horarioLivre(bsb('2026-12-07T10:00:00'), agora, agenda, [])).toBe(true);
    const oferecidos = horariosLivres(agora, agenda, [], 4).map((d) => d.getTime());
    const ini = bsb('2026-12-04T00:00:00').getTime(), fim = bsb('2026-12-05T00:00:00').getTime();
    expect(oferecidos.some((t) => t >= ini && t < fim)).toBe(false);
    expect(oferecidos[0]).toBe(bsb('2026-12-03T17:00:00').getTime());
    expect(oferecidos[1]).toBe(bsb('2026-12-07T09:00:00').getTime());
  });
});
