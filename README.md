# Tapa-Puzzle-Frontend

Frontend agnóstico ao método para testar solvers do jogo **Tapa**: biblioteca de tabuleiros, execução ao vivo com nome de teste, e resultados comparáveis.

HTML/CSS/JS puro — sem framework, sem build step, sem dependências. Abra `index.html` num navegador ou publique a pasta como está.

## Rodando localmente

Como é tudo estático, qualquer servidor HTTP simples funciona, por exemplo:

```bash
python3 -m http.server 8000
# depois abra http://localhost:8000
```

(Abrir `index.html` direto como `file://` também funciona, exceto que as fontes do Google Fonts não carregam por causa de CORS — o layout continua igual, só troca a fonte pra a fallback do sistema.)

## Estrutura

```text
index.html          página única
assets/styles.css    tokens de design e todos os componentes visuais
assets/app.js        estado da aplicação, render (innerHTML) e lógica de interação
```

## O que já funciona

- **Biblioteca** — busca por ID/fonte e filtros por porte (pequeno/médio/grande/extragrande) e perfil de dificuldade.
- **Executar** — seleciona um tabuleiro, dá nome ao teste, inicia e acompanha nós/backtracks/tempo subindo ao vivo (simulado) até "Resolvido" ou "Timeout".
- **Resultados** — cada execução nomeada vira uma linha comparável, com métricas agregadas no topo.

## O que ainda é simulado / não está conectado

- **Os 9 tabuleiros são dados de exemplo**, gerados localmente em `assets/app.js` (`buildSampleBoards`). Não são os tabuleiros reais do [Pencil Puzzle Bench](https://github.com/approximatelabs/pencil-puzzle-bench) — esse dataset tem centenas de tabuleiros reais que ainda não foram importados aqui.
- **A execução do solver é simulada** — não existe conexão com nenhum método/algoritmo real. Os números de nós/backtracks/tempo são gerados no navegador só para dar a sensação de execução ao vivo.

## Como conectar de verdade

Dois pontos de extensão isolados em `assets/app.js`:

1. `fetchBoards()` — hoje retorna `buildSampleBoards()` local. Troque por um `fetch()` real para uma API ou para um JSON estático exportado do dataset do Pencil Puzzle Bench.
2. `onStart()` — hoje simula a execução com `setInterval` e números pseudo-aleatórios. Para conectar um solver de verdade, troque esse trecho por uma chamada ao seu método (local, via WebSocket, ou via API) que vá emitindo atualizações de nós/backtracks/tempo e, ao final, resolvido ou timeout — o resto da interface (estado, tabela de resultados, badges) já está pronto para receber esses dados, seja qual for o método.
