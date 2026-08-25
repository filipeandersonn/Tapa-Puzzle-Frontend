# Tapa-Puzzle-Frontend

Frontend agnóstico ao método para testar solvers do jogo **Tapa**: biblioteca de tabuleiros, execução ao vivo com nome de teste, e resultados comparáveis.

HTML/CSS/JS puro — sem framework, sem build step, sem dependências. Abra `index.html` num navegador (via um servidor local, veja abaixo) ou publique a pasta como está.

## Passo a passo para rodar

Não precisa instalar nada além do que já vem no sistema (Python) ou, se preferir, Node — não tem `npm install`, não tem build. Só não dá pra abrir o `index.html` clicando duas vezes nele (`file://`): a Biblioteca carrega `assets/boards.json` via `fetch`, e o navegador bloqueia isso em arquivo local. Por isso os passos 3 e 4 abaixo.

**1. Clone o repositório**

```bash
git clone https://github.com/filipeandersonn/Tapa-Puzzle-Frontend.git
```

**2. Entre na pasta**

```bash
cd Tapa-Puzzle-Frontend
```

**3. Suba um servidor local** — escolha uma opção:

- Com Python (Mac/Linux, ou Windows se tiver Python instalado):
  ```bash
  python3 -m http.server 8000
  ```
  No Windows, se `python3` não for reconhecido, tenta `python -m http.server 8000` ou `py -m http.server 8000`.

- Sem Python, com Node.js:
  ```bash
  npx serve .
  ```
  (na primeira vez ele pergunta se pode instalar o pacote `serve` — responda que sim)

O terminal fica "preso" rodando o servidor — é esperado, deixa essa janela aberta enquanto for usar o site.

**4. Abra no navegador**

- Se usou Python: `http://localhost:8000`
- Se usou `npx serve`: ele mesmo imprime o endereço no terminal (geralmente `http://localhost:3000`)

**5. Pra parar o servidor**, quando terminar: volte na janela do terminal e aperte `Ctrl+C`.

**Alternativa sem instalar nada:** se o GitHub Pages estiver ativado neste repositório (Settings → Pages), o site fica disponível direto em `https://filipeandersonn.github.io/Tapa-Puzzle-Frontend/`, sem precisar clonar nem rodar servidor nenhum.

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

Dois pontos de extensão isolados em `assets/app.js`, para os dois pedaços que hoje são simulados/estáticos.

### 1. Trazer mais/outros tabuleiros — `fetchBoards()`

Hoje faz `fetch('assets/boards.json')`. Para atualizar os 653 ou trazer outros tipos de tabuleiro, repita o processo de extração descrito acima contra um `full_dataset.jsonl` mais novo, ou troque por uma API de verdade.

### 2. Conectar seu solver de verdade — `onStart()`

Hoje `onStart()` simula a execução com `setInterval` e números pseudo-aleatórios (veja o código em `assets/app.js`, é a função que roda quando o usuário clica em "Iniciar teste"). Ela não sabe nada sobre nenhum método específico — só manipula um objeto `state` simples e chama `render()` depois de cada mudança. É esse objeto que a interface inteira observa, então conectar um solver real é só **fazer o seu método escrever nesses mesmos campos, no lugar do `setInterval` fake**:

| Campo em `state` | Tipo | Quando setar |
|---|---|---|
| `state.running` | `boolean` | `true` assim que o teste começa, `false` quando termina ou é parado |
| `state.done` | `boolean` | `true` só quando o solver terminou (resolvido ou timeout) |
| `state.solved` | `boolean` | `true` se resolveu, `false` se deu timeout/falhou |
| `state.nodes` | `number` | nós explorados até agora (atualiza durante a execução) |
| `state.backtracks` | `number` | backtracks até agora |
| `state.elapsed` | `number` | segundos decorridos (float, ex: `3.42`) |
| `state.history` | `array` | ao terminar, adicione `{ id, name, boardId, nodes, backtracks, elapsed, solved }` no início do array |

O tabuleiro escolhido está em `state.selectedBoardId` (bate com o `id` de algum item de `state.boards` — cada um tem `width`, `height`, `cells: [{type: 'clue'|'unknown', label}]`, ou seja, dá pra montar a matriz preto/branco/pista que o seu solver espera a partir daí) e o nome do teste em `state.testName`.

**Exemplo — polling numa API REST**, substituindo o corpo de `onStart()`:

```javascript
function onStart() {
  if (state.running) { return; }
  var board = state.boards.filter(function (b) { return b.id === state.selectedBoardId; })[0];
  var name = (state.testName && state.testName.trim()) || ('teste-' + (state.history.length + 1));
  state.running = true; state.done = false; state.solved = false;
  state.nodes = 0; state.backtracks = 0; state.elapsed = 0; state.testName = name;
  render();

  var t0 = Date.now();
  fetch('https://meu-solver.exemplo.com/resolver', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ width: board.width, height: board.height, cells: board.cells })
  }).then(function (r) { return r.json(); })
    .then(function (job) {
      // job.id identifica a execução no seu backend; ajuste ao formato da sua API
      intervalId = setInterval(function () {
        fetch('https://meu-solver.exemplo.com/resolver/' + job.id).then(function (r) { return r.json(); }).then(function (status) {
          state.nodes = status.nodes;
          state.backtracks = status.backtracks;
          state.elapsed = (Date.now() - t0) / 1000;
          if (status.finished) {
            clearInterval(intervalId); intervalId = null;
            state.running = false; state.done = true; state.solved = status.solved;
            state.history = [{ id: t0, name: name, boardId: board.id, nodes: status.nodes, backtracks: status.backtracks, elapsed: state.elapsed, solved: status.solved }].concat(state.history);
          }
          render();
        });
      }, 300);
    });
}
```

**Exemplo — streaming por WebSocket** (troque a parte de `fetch(...).then(...)` acima):

```javascript
var ws = new WebSocket('wss://meu-solver.exemplo.com/resolver');
ws.onopen = function () {
  ws.send(JSON.stringify({ width: board.width, height: board.height, cells: board.cells }));
};
ws.onmessage = function (ev) {
  var msg = JSON.parse(ev.data); // ex.: { nodes, backtracks, finished, solved }
  state.nodes = msg.nodes;
  state.backtracks = msg.backtracks;
  state.elapsed = (Date.now() - t0) / 1000;
  if (msg.finished) {
    state.running = false; state.done = true; state.solved = msg.solved;
    state.history = [{ id: t0, name: name, boardId: board.id, nodes: msg.nodes, backtracks: msg.backtracks, elapsed: state.elapsed, solved: msg.solved }].concat(state.history);
  }
  render();
};
```

Em ambos os casos, o resto da interface — badges de status, tabela de Resultados, médias agregadas — já funciona sem nenhuma outra alteração, porque só lê esses mesmos campos de `state`. Isso vale pra qualquer método: LLM, busca exata, heurística evoluída, o que for — a interface nunca sabe qual é.
