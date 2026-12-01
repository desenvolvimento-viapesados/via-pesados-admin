# Regras dos posts do Via Pesados (Instagram e Facebook)

Tudo aqui saiu de aprovações e reprovações do dono entre 23/11 e 01/12/2026. Quando houver dúvida, vale o que está aqui.

## Para quem e por quê
- Público: **dono e gerente de loja de veículos pesados** (caminhão, carreta, implemento e máquina). Não é o caminhoneiro.
- O Via Pesados é uma **empresa de tecnologia** para lojas de pesados, não é loja de caminhão. A marca é **masculina**: "o Via Pesados", "do Via Pesados", "no Via Pesados". Nunca "a Via Pesados".
- Nunca citar iTruck, Walker, Xavier nem "o dono". Nada de nome de cliente real.
- O post **prende e entrega valor sem forçar venda**. Uma chamada só, no fim. Toda frase tem de responder: isso ajuda o lojista a vender mais ou a perder menos dinheiro e tempo?
- Não tratar o lojista como leigo ("todo mundo olha FIPE antes de comprar… ninguém é idiota"). Risco óbvio ("caminhão parado perde dinheiro") não serve: use o achado que **só o dado mostra**.

## O que funciona (pesquisa de 27/11 e aprovações)
- Dinheiro concreto em R$, dado público verificável, ranking ou comparação direta, dor do dia a dia da loja, post feito para mandar para alguém ("manda para o seu sócio").
- Gancho = pergunta que provoca ou número que dói, em até 8 palavras, na capa.
- Quadros aprovados. **Carrossel:** Colinha do Lojista, Ranking, Antes × Depois, série FIPE/depreciação. **Imagem:** Frase do Pátio, Número do Dia, Você Sabia?, Enquete.
- Reprovados: "FIPE da Semana", "Vale a Pena?", dica genérica sem número, história inventada, institucional/motivacional, vitrine de estoque.

## Números
- Só número que se pode conferir: Tabela FIPE (veiculos.fipe.org.br), ANTT, IBGE, Fenabrave, CNT. Diga o período ("nov/2025 a nov/2026").
- **Só conclusão que seja comparação direta** (mesmo modelo e ano, mesma potência). Nada de média de faixa nem generalização com amostra fraca.
- Nunca inventar número, caso, cliente ou depoimento. Sem dado verificável, faça outro quadro (Frase do Pátio, Enquete).
- Exemplo ilustrativo tem de aparecer como exemplo ("Exemplo · …").

## Formato visual: "manchete" (o único aprovado)
- Motor: `python3 conteudo/motor/manchete.py conteudo/posts/<pasta>`. Ver o post `2026-12-02-fipe-depreciacao` como modelo de roteiro.
- 1080×1350. Toda lâmina na linha da capa: foto real grande no alto, escurecendo até o preto; título Inter 900 em CAIXA ALTA; **uma** palavra ou número em laranja (`*assim*`); texto embaixo; seta laranja na frase final (`fecha`).
- Capa (`tipo: capa`): `manchete` + `sub`. Miolo (`tipo: cheio`): `titulo` + `corpo` e/ou `lista` + `fecha`. Cartão de números: `cartao`. Logo só no fecho (`logo_canto: true`), uma vez.
- Carrossel: 6 a 9 lâminas, uma ideia por lâmina, última com o pedido. Imagem: uma lâmina só, `tipo: capa`.
- Topo de toda lâmina: `["Via Pesados", "@viapesados", "<Mês Ano>"]`.
- Confira a prancha (`slides/prancha.jpg`): texto não pode invadir a foto, nem sair da lâmina, nem sobrar vazio grande. O motor avisa "AVISO: texto alto demais".

## Fotos (regra dura)
- **Só foto real** de caminhão/carreta/máquina. Nada de IA, render 3D de site de montadora, ilustração.
- Primeiro a biblioteca `conteudo/fotos/` (já aprovadas). Foto nova: imprensa da montadora do modelo exato → matéria de entrega de frota (transportabrasil.com.br, transportemoderno.com.br, cargapesada.com.br) → Pexels. Sem crédito em lugar nenhum.
- Critério do dono: **um caminhão só, centrado e grande**, frente em diagonal; **sem logo de transportadora/empresa** (nem pequeno na porta); **sem placa legível**; pouca cor e pouca bagunça; **ambiente bonito** (estrada, paisagem, pátio limpo). Pátio feio, fila de caminhões coloridos, caminhão estrangeiro fora de linha: não.
- Nunca foto de estoque de loja, das amostras `demo-*`, da iTruck nem da Rodolima.
- Nunca a mesma foto em duas lâminas do mesmo post, nem em posts de dias seguidos.
- Foto nova baixada vai para `conteudo/fotos/` com nome claro (`scania-r450-estrada.jpg`), no máximo 1600 px.

## Legenda (`legenda.txt`)
- 1ª linha = o gancho com o número. Depois 2 a 4 parágrafos curtos com o achado. Fecho com UM pedido: "Comente FIPE…" (só quando o post é sobre FIPE: o Manychat responde "FIPE" com o link da ferramenta) ou "Manda para o seu sócio" ou uma pergunta para comentar.
- 4 a 6 hashtags do nicho no fim (#caminhaousado #lojadecaminhao #vendadecaminhao #caminhoes …).
- Português do Brasil, frases curtas, sem travessão, sem "Você sabia que…?" clichê, sem emoji em excesso (no máximo 1).
- Fonte de dado vai numa linha da legenda ou da lâmina, nunca uma lâmina só para isso.

## Música
- A API da Meta não usa a biblioteca de músicas do Instagram. Carrossel e imagem saem sem música. Música só em vídeo, gravada dentro do arquivo.

## Fila e aprovação
- Ponha na fila com `node scripts/social-enfileirar.mjs` (ver `conteudo/ROTINA.md`). O post entra "aguardando" e **só sai depois do sim do dono no WhatsApp** (prévia às 20h da véspera). Nunca marque um post como aprovado.
- Horários (Brasília): carrossel às 12h, imagem às 19h.
