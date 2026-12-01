# Rotina semanal de conteúdo (roda na nuvem, sem o computador do dono)

Objetivo: deixar a fila das redes cheia para os próximos 7 dias, com **1 carrossel por dia às 12h** e **1 imagem por dia às 19h** (horário de Brasília), no padrão de `conteudo/REGRAS.md`. Cada post entra "aguardando" e só sai depois do sim do dono no WhatsApp; a prévia vai sozinha às 20h da véspera.

## 0. Preparar a máquina
```bash
pip install -q playwright pillow
python3 -m playwright install --with-deps chromium
test -n "$SOCIAL_CHAVE_SERVICO" || echo "FALTA a variável SOCIAL_CHAVE_SERVICO no ambiente: pare e avise."
```

## 1. Ler antes de criar
- `conteudo/REGRAS.md` inteiro.
- O modelo aprovado: `conteudo/posts/2026-12-02-fipe-depreciacao/` (roteiro.json + legenda.txt + slides/prancha.jpg).
- Os posts já feitos em `conteudo/posts/` (para não repetir assunto, foto nem gancho).
- A fila: `node scripts/social-fila.mjs --dias-atras 21`. Não marque post onde já há um no mesmo dia e tipo.

## 2. Montar a pauta da semana
- Para cada um dos próximos 7 dias sem carrossel às 12h, um carrossel; sem imagem às 19h, uma imagem.
- Se o post `2026-12-02-fipe-depreciacao` ainda não está na fila (nem saiu), ele é o primeiro carrossel livre.
- Alterne os quadros aprovados. No máximo 2 posts de FIPE por semana, nunca em dias seguidos.
- Cada post com assunto próprio: não reaproveite o caso, o modelo ou o número de outro post.

## 3. Dados reais
- FIPE de caminhão, com histórico mês a mês (grátis, sem chave):
  - Tabela de referência: `POST https://veiculos.fipe.org.br/api/veiculos/ConsultarTabelaDeReferencia`
  - Marcas/modelos/anos: `ConsultarMarcas`, `ConsultarModelos`, `ConsultarAnoModelo` com `codigoTipoVeiculo=3`.
  - Valor: `ConsultarValorComTodosParametros` com `codigoTabelaReferencia`, `codigoTipoVeiculo=3`, `codigoMarca`, `codigoModelo`, `anoModelo`, `codigoTipoCombustivel=3`, `tipoConsulta=tradicional` (form-urlencoded, header `Referer: https://veiculos.fipe.org.br/`).
- Se não conseguir dado verificável, faça um quadro que não precise de número (Frase do Pátio, Enquete). Nunca invente.

## 4. Produzir cada post
1. Pasta `conteudo/posts/AAAA-MM-DD-<assunto>/` (data = dia da publicação).
2. `roteiro.json` no formato do modelo e `legenda.txt`.
3. `python3 conteudo/motor/manchete.py conteudo/posts/<pasta>`.
4. **Abra e olhe** `slides/prancha.jpg` (e cada lâmina que tiver dúvida). Corrija e gere de novo até passar no checklist:
   - gancho na capa com número ou provocação em até 8 palavras;
   - uma palavra laranja por lâmina; nenhum texto em cima da foto, saindo da lâmina ou com vazio grande;
   - foto real, um caminhão centrado, sem logo de empresa, sem placa legível, ambiente bonito, nenhuma foto repetida;
   - marca no masculino; nada de iTruck/Xavier/cliente real; todo número com período e fonte conferíveis;
   - uma chamada só, no fim.

## 5. Pôr na fila
```bash
P=conteudo/posts/<pasta>
node scripts/social-enfileirar.mjs --quando "AAAA-MM-DD 12:00" --tipo carrossel \
  --titulo "<título curto>" --legenda $P/legenda.txt $P/slides/slide-*.jpg
# imagem: --quando "AAAA-MM-DD 19:00" --tipo imagem ... $P/slides/slide-01.jpg
```
Confira com `node scripts/social-fila.mjs`.

## 6. Guardar e relatar
- Commit dos posts novos e das fotos novas num branch `conteudo/semana-AAAA-MM-DD` e push desse branch. **Nunca no main** (o main publica o painel).
- Mensagem final: a lista do que entrou na fila (dia, hora, tipo, título) e qualquer problema. Se algo falhou (fila, foto, dado), diga exatamente o quê.
