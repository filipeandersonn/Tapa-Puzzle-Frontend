# Tapa-Puzzle-Frontend

Frontend agnóstico ao método para testar solvers do jogo **Tapa**: biblioteca de tabuleiros, execução ao vivo com nome de teste, e resultados comparáveis.

HTML/CSS/JS puro — sem framework, sem build step, sem dependências. Abra `index.html` num navegador (via um servidor local, veja abaixo) ou publique a pasta como está.

## Rodando localmente

Como é tudo estático, qualquer servidor HTTP simples funciona (precisa ser HTTP, não `file://`, porque a biblioteca carrega `assets/boards.json` via `fetch`):

```bash
python3 -m http.server 8000
# depois abra http://localhost:8000
```

## Estrutura

```text
index.html            página única
assets/styles.css     tokens de design e todos os componentes visuais
assets/app.js         estado da aplicação, render (innerHTML) e lógica de interação
assets/boards.json    653 tabuleiros Tapa reais — todos os do dataset (ver proveniência abaixo)
```

## O que já funciona

- **Biblioteca** — 653 tabuleiros, paginados (30 por página), com busca por ID/autor e filtros por porte (pequeno/médio/grande/extragrande, mesmos cortes do relatório do experimento) e por complexidade. Tabuleiros muito grandes (dimensão alta o bastante pra virar milhares de células) mostram uma miniatura simplificada na Biblioteca em vez da grade real, só por questão de legibilidade e desempenho — a tela de Executar sempre mostra a grade real e completa, com rolagem se não couber.
- **Executar** — seleciona um tabuleiro, dá nome ao teste, inicia e acompanha nós/backtracks/tempo subindo ao vivo (simulado) até "Resolvido" ou "Timeout".
- **Resultados** — cada execução nomeada vira uma linha comparável, com métricas agregadas no topo.

## Os tabuleiros são reais

`assets/boards.json` tem **os 653 tabuleiros Tapa reais** do dataset Pencil Puzzle Bench — pistas, posições e dimensões exatas, mais autor e link da fonte original de cada um.

Como foi obtido: o dataset completo (`full_dataset.jsonl`, ~62 mil tabuleiros de vários tipos) só é distribuído pelo HuggingFace (`bluecoconut/pencil-puzzle-bench`) — não vem dentro do repositório GitHub, que só traz embutida uma amostra de 300 tabuleiros curados (15 deles Tapa; foi o que este projeto usava antes desta atualização). O arquivo completo foi baixado à parte (em streaming, filtrando só as linhas `"pid":"tapa"` — 653 no total, batendo exatamente com o número citado no relatório do experimento) e trazido para cá.

Cada tabuleiro é descrito nesse dataset por uma `puzzlink_url` no formato compacto do [puzz.link](https://puzz.link/). Em vez de tentar decifrar esse formato "no olho", carreguei o próprio motor JS do repositório GitHub (`ppbench/vendor/pzprjs/dist/js/pzpr.js` + o módulo de regras `pzpr-variety/tapa.js`) num navegador headless, abri cada uma das 653 `puzzlink_url` com `new pzpr.Puzzle().open(url)` e li o grid já decodificado via `puzzle.getFileData()` — o mesmo método que o wrapper Python do próprio repositório (`ppbench/puzzle.py`) usa internamente. As 653 decodificaram sem nenhum erro. Isso garante que as pistas e posições batem exatamente com o que o motor oficial do dataset entende, sem gambiarra de parsing manual.

**O que isso significa na prática:**
- Dimensões, posição e valor de cada pista: **reais**, verificados contra o motor oficial, para os 653.
- Porte (pequeno/médio/grande/extragrande): calculado com os mesmos cortes de dimensão do relatório do experimento (`RELATORIO_EXPERIMENTO_PPBENCH.md`). Com o conjunto completo aparecem tabuleiros bem maiores que os 15 anteriores — o maior tem 44×44 (1.936 células), e há um 10×100 e um 45×30 também.
- Complexidade (baixa/média/alta): **não é** a métrica de triagem do relatório (que depende de rodar o solver). É um proxy simples — `number_required_moves / área`, dividido em terços entre os 653 tabuleiros — só para dar algo filtrável. Está rotulado como "Complexidade" na UI, não "Perfil", justamente para não ser confundido com a métrica do relatório.
- **A célula preta/resolvida não é real** — o dataset guarda a solução como uma sequência de cliques do mouse (`solution_enc`), não como um grid pronto; decodificar isso exigiria reproduzir os cliques no motor pzpr.js, o que não foi feito aqui. A animação "resolvendo" continua sendo simulada visualmente (um subconjunto fixo de células desconhecidas pulsando), só as pistas e a moldura do tabuleiro são reais.
- Isto é um **retrato estático**, tirado uma vez, não uma conexão ao vivo com o HuggingFace ou o GitHub. Atualizar exigiria repetir o processo acima (baixar o dataset de novo, rodar a extração de novo).

## O que ainda é simulado / não está conectado

- **A execução do solver é simulada** — não existe conexão com nenhum método/algoritmo real. Os números de nós/backtracks/tempo são gerados no navegador só para dar a sensação de execução ao vivo.
- **A célula preta ao final ("Resolvido") não reflete a solução real** do tabuleiro, como explicado acima.

## Como conectar de verdade

Dois pontos de extensão isolados em `assets/app.js`:

1. `fetchBoards()` — hoje faz `fetch('assets/boards.json')`. Para atualizar os 653 ou trazer outros tipos de tabuleiro, repita o processo de extração acima contra um `full_dataset.jsonl` mais novo, ou troque por uma API de verdade.
2. `onStart()` — hoje simula a execução com `setInterval` e números pseudo-aleatórios. Para conectar um solver de verdade, troque esse trecho por uma chamada ao seu método (local, via WebSocket, ou via API) que vá emitindo atualizações de nós/backtracks/tempo e, ao final, resolvido ou timeout — o resto da interface (estado, tabela de resultados, badges) já está pronto para receber esses dados, seja qual for o método.
