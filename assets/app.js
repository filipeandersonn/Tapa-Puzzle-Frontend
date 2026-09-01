(function () {
  'use strict';

  // ---------------------------------------------------------------------
  // Data: real Tapa boards from two sources.
  //
  // assets/boards.json (source "ppbench") holds all 653 real Tapa puzzles
  // from the Pencil Puzzle Bench dataset's full_dataset.jsonl, decoded
  // with the pzpr.js engine from
  // https://github.com/approximatelabs/pencil-puzzle-bench — not guessed.
  // It does NOT include a real solution grid (the dataset stores solutions
  // as mouse-click sequences, not a grid).
  //
  // assets/boards-gridpuzzle.json (source "gridpuzzle") holds 180 real
  // Tapa puzzles scraped from gridpuzzle.com by
  // https://github.com/alexsantee/tapas_puzzle (MIT), WITH a real 0/1
  // solution grid each. All 180 were checked against the actual Tapa
  // rules (clue counts, no 2x2 block, single connected region) before
  // being included here — see README. Because these have a real
  // solution, the Solver view offers a "Ver gabarito" toggle for them.
  //
  // Both are snapshots taken once, not a live connection. See README for
  // provenance and how to refresh either one.
  //
  // `fetchBoards()` is the seam: swap the fetch() calls below for a real
  // API once one exists, without touching the rest of the app.
  // ---------------------------------------------------------------------

  var PORTE_LABEL = { pequeno: 'Pequeno', 'médio': 'Médio', grande: 'Grande', extragrande: 'Extragrande' };
  var COMPLEXIDADE_LABEL = { baixa: 'Baixa', 'média': 'Média', alta: 'Alta' };
  var FONTE_LABEL = { ppbench: 'Pencil Puzzle Bench', gridpuzzle: 'GridPuzzle' };
  var DIFFICULTY_TO_COMPLEXIDADE = { easy: 'baixa', medium: 'média', hard: 'alta' };
  var PAGE_SIZE = 30;
  // Above this many cells, a full-resolution thumbnail is both illegible
  // and expensive to render 30-at-a-time in the library grid, so the card
  // shows a simplified placeholder instead. The Solver view (one board at
  // a time) still renders every real board at full resolution.
  var HUGE_THUMB_AREA = 900;

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function safeHref(url) {
    return /^https?:\/\//i.test(url || '') ? url : '#';
  }

  function fmtInt(n) { return Math.round(n).toLocaleString('pt-BR'); }
  function fmtSec(n) { return n.toFixed(1).replace('.', ',') + ' s'; }

  // Classification cutoffs match the ones used in the PPBench experiment
  // report ("maior dimensão até 8 / até 10 / até 15 / acima de 15").
  function classifyPorte(maxDim) {
    if (maxDim <= 8) { return 'pequeno'; }
    if (maxDim <= 10) { return 'médio'; }
    if (maxDim <= 15) { return 'grande'; }
    return 'extragrande';
  }

  // NOT the report's propagation/search triage (baixo/médio/alto/timeout)
  // — we don't have a solver running here to measure that. This is a
  // simple proxy (required-moves per cell, split into thirds across the
  // PPBench set only) so the library can still be filtered by roughly
  // how fiddly a puzzle is. Labelled "Complexidade" in the UI to not be
  // confused with the report's metric, and flagged complexidadeReal:
  // false so the UI can disclose it's estimated, not declared.
  function classifyComplexidadePpbench(boards) {
    var ranked = boards.slice().sort(function (a, b) {
      return (a.numberRequiredMoves / a.area) - (b.numberRequiredMoves / b.area);
    });
    var third = Math.ceil(ranked.length / 3);
    ranked.forEach(function (b, i) {
      b.complexidade = i < third ? 'baixa' : (i < third * 2 ? 'média' : 'alta');
      b.complexidadeReal = false;
    });
  }

  function sizing(w, h, targetPx, gapPx, minCell, ratio, minFont) {
    var maxDim = Math.max(w, h);
    var cell = Math.max(minCell, Math.floor((targetPx - (maxDim - 1) * gapPx) / maxDim));
    var font = Math.max(minFont, Math.round(cell * ratio));
    return { cell: cell, font: font };
  }

  function addAnim(boards) {
    boards.forEach(function (b) {
      // Deterministic subset of unknown cells used only to animate the
      // "solving" preview — not derived from any real solution data.
      b.cells.forEach(function (c, ci) { c.anim = c.type === 'unknown' && ci % 3 === 1; });
    });
  }

  function fetchBoards() {
    var ppbench = fetch('assets/boards.json').then(function (r) {
      if (!r.ok) { throw new Error('HTTP ' + r.status + ' on boards.json'); }
      return r.json();
    }).then(function (raw) {
      raw.forEach(function (b) {
        b.source = 'ppbench';
        b.porte = classifyPorte(Math.max(b.width, b.height));
      });
      addAnim(raw);
      classifyComplexidadePpbench(raw);
      return raw;
    });

    var gridpuzzle = fetch('assets/boards-gridpuzzle.json').then(function (r) {
      if (!r.ok) { throw new Error('HTTP ' + r.status + ' on boards-gridpuzzle.json'); }
      return r.json();
    }).then(function (raw) {
      raw.forEach(function (b) {
        b.porte = classifyPorte(Math.max(b.width, b.height));
        // Real difficulty declared by gridpuzzle.com, just relabelled to
        // share the same filter as the PPBench proxy above.
        b.complexidade = DIFFICULTY_TO_COMPLEXIDADE[b.difficulty];
        b.complexidadeReal = true;
      });
      addAnim(raw);
      return raw;
    });

    return Promise.all([ppbench, gridpuzzle]).then(function (results) {
      return results[0].concat(results[1]);
    });
  }

  function previewClass(type) {
    return type === 'clue' ? 'cell cell-clue' : 'cell cell-unknown';
  }

  function liveClass(cell, running, done, solved) {
    if (cell.type === 'clue') { return 'cell cell-clue'; }
    if (cell.anim) {
      if (done) { return solved ? 'cell cell-black' : 'cell cell-unknown'; }
      if (running) { return 'cell cell-anim'; }
    }
    return 'cell cell-unknown';
  }

  // Real gabarito, used only for boards that ship a real solution array.
  function solutionClass(cell, solVal) {
    if (cell.type === 'clue') { return 'cell cell-clue'; }
    return solVal === 1 ? 'cell cell-black' : 'cell cell-unknown';
  }

  function decorate(b) {
    var thumb = sizing(b.width, b.height, 128, 2, 4, 0.5, 6);
    var main = sizing(b.width, b.height, 320, 3, 10, 0.42, 9);
    var hasSolution = Array.isArray(b.solution) && b.solution.length === b.width * b.height;
    return Object.assign({}, b, {
      porteLabel: PORTE_LABEL[b.porte],
      complexidadeLabel: COMPLEXIDADE_LABEL[b.complexidade],
      complexidadeTitle: b.complexidadeReal ? 'Dificuldade declarada pela fonte (gridpuzzle.com)' : 'Estimada a partir do número de jogadas da solução — não é a métrica de triagem do relatório',
      sourceLabel: FONTE_LABEL[b.source],
      hasSolution: hasSolution,
      porteBadgeClass: 'badge badge-neutral',
      complexidadeBadgeClass: b.complexidade === 'alta' ? 'badge badge-warn' : 'badge badge-neutral',
      cellPxThumb: thumb.cell,
      fontPxThumb: thumb.font,
      cellPxMain: main.cell,
      fontPxMain: main.font,
      hugeThumb: b.area > HUGE_THUMB_AREA,
      previewCells: b.area > HUGE_THUMB_AREA ? [] : b.cells.map(function (c) {
        var multi = c.type === 'clue' && c.label.indexOf(' ') !== -1;
        return { cls: previewClass(c.type), label: c.type === 'clue' ? c.label : '', px: thumb.cell, fontPx: multi ? Math.round(thumb.font * 0.6) : thumb.font };
      })
    });
  }

  // ---------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------

  var state = {
    loading: true,
    loadError: false,
    boards: [],
    view: 'library',
    query: '',
    filterPorte: 'todos',
    filterComplexidade: 'todos',
    filterFonte: 'todos',
    page: 1,
    selectedBoardId: null,
    testName: '',
    showSolution: false,
    running: false,
    done: false,
    solved: false,
    nodes: 0,
    backtracks: 0,
    elapsed: 0,
    history: []
  };
  var intervalId = null;

  // ---------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------

  function setView(v) { state.view = v; render(); }

  function selectBoard(id) {
    state.selectedBoardId = id;
    state.view = 'solver';
    state.running = false;
    state.done = false;
    state.solved = false;
    state.nodes = 0;
    state.backtracks = 0;
    state.elapsed = 0;
    state.testName = '';
    state.showSolution = false;
    render();
  }

  function setFilterPorte(v) { state.filterPorte = v; state.page = 1; render(); }
  function setFilterComplexidade(v) { state.filterComplexidade = v; state.page = 1; render(); }
  function setFilterFonte(v) { state.filterFonte = v; state.page = 1; render(); }
  function goPage(p) { state.page = p; render(); var appEl = document.getElementById('app'); if (appEl) { appEl.scrollIntoView({ block: 'start' }); } }
  function toggleSolution() { state.showSolution = !state.showSolution; render(); }

  function onStop() {
    if (intervalId) { clearInterval(intervalId); intervalId = null; }
    state.running = false;
    render();
  }

  function onReset() {
    if (intervalId) { clearInterval(intervalId); intervalId = null; }
    state.running = false;
    state.done = false;
    state.solved = false;
    state.nodes = 0;
    state.backtracks = 0;
    state.elapsed = 0;
    state.testName = '';
    state.showSolution = false;
    render();
  }

  function onStart() {
    if (state.running) { return; }
    var board = state.boards.filter(function (b) { return b.id === state.selectedBoardId; })[0];
    var name = (state.testName && state.testName.trim()) || ('teste-' + (state.history.length + 1));
    state.running = true;
    state.done = false;
    state.solved = false;
    state.nodes = 0;
    state.backtracks = 0;
    state.elapsed = 0;
    state.testName = name;
    state.showSolution = false;
    render();

    var t0 = Date.now();
    var willTimeOut = Math.random() < 0.18;
    var targetSeconds = willTimeOut ? 5.4 : 3.0 + Math.random() * 2.2;
    var rate = 560 + (board ? (board.width * 31 + board.height * 7 + board.clueCount) % 300 : 40);

    intervalId = setInterval(function () {
      var elapsed = (Date.now() - t0) / 1000;
      if (elapsed >= targetSeconds) {
        clearInterval(intervalId);
        intervalId = null;
        var nodes = Math.round(targetSeconds * rate);
        var backtracks = Math.round(nodes * 0.74);
        var solved = !willTimeOut;
        var run = { id: t0, name: name, boardId: state.selectedBoardId, nodes: nodes, backtracks: backtracks, elapsed: targetSeconds, solved: solved };
        state.running = false;
        state.done = true;
        state.solved = solved;
        state.nodes = nodes;
        state.backtracks = backtracks;
        state.elapsed = targetSeconds;
        state.history = [run].concat(state.history);
        render();
      } else {
        var n = Math.round(elapsed * rate);
        state.nodes = n;
        state.backtracks = Math.round(n * 0.74);
        state.elapsed = elapsed;
        render();
      }
    }, 220);
  }

  // ---------------------------------------------------------------------
  // Derived view-model (pure function of state)
  // ---------------------------------------------------------------------

  function computeViewModel() {
    var s = state;
    var q = s.query.trim().toLowerCase();

    var decoratedBoards = s.boards.map(decorate);
    var filteredBoards = decoratedBoards.filter(function (b) {
      if (s.filterPorte !== 'todos' && b.porte !== s.filterPorte) { return false; }
      if (s.filterComplexidade !== 'todos' && b.complexidade !== s.filterComplexidade) { return false; }
      if (s.filterFonte !== 'todos' && b.source !== s.filterFonte) { return false; }
      if (q && b.id.toLowerCase().indexOf(q) === -1 && b.sourceName.toLowerCase().indexOf(q) === -1) { return false; }
      return true;
    });

    var totalPages = Math.max(1, Math.ceil(filteredBoards.length / PAGE_SIZE));
    var page = Math.min(Math.max(1, s.page), totalPages);
    var pageBoards = filteredBoards.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
    var pageStart = filteredBoards.length ? (page - 1) * PAGE_SIZE + 1 : 0;
    var pageEnd = Math.min(page * PAGE_SIZE, filteredBoards.length);

    var porteChips = ['todos', 'pequeno', 'médio', 'grande', 'extragrande'].map(function (key) {
      return { key: key, label: key === 'todos' ? 'Todos' : PORTE_LABEL[key], active: s.filterPorte === key };
    });
    var complexidadeChips = ['todos', 'baixa', 'média', 'alta'].map(function (key) {
      return { key: key, label: key === 'todos' ? 'Todos' : COMPLEXIDADE_LABEL[key], active: s.filterComplexidade === key };
    });
    var fonteChips = ['todos', 'ppbench', 'gridpuzzle'].map(function (key) {
      return { key: key, label: key === 'todos' ? 'Todos' : FONTE_LABEL[key], active: s.filterFonte === key };
    });

    var rawSelected = s.boards.filter(function (b) { return b.id === s.selectedBoardId; })[0] || null;
    var selectedBoard = rawSelected ? decorate(rawSelected) : null;
    var showingSolution = !!(selectedBoard && selectedBoard.hasSolution && s.showSolution);
    var selectedCells = rawSelected ? rawSelected.cells.map(function (c, i) {
      var multi = c.type === 'clue' && c.label.indexOf(' ') !== -1;
      return {
        cls: showingSolution ? solutionClass(c, rawSelected.solution[i]) : liveClass(c, s.running, s.done, s.solved),
        label: c.type === 'clue' ? c.label : '',
        animDelay: ((i * 0.13) % 1.1).toFixed(2),
        px: selectedBoard.cellPxMain,
        fontPx: multi ? Math.round(selectedBoard.fontPxMain * 0.6) : selectedBoard.fontPxMain
      };
    }) : [];

    var canStart = !s.running && !s.done;
    var statusClass = s.running ? 'badge badge-run' : (s.done ? (s.solved ? 'badge badge-good' : 'badge badge-warn') : 'badge badge-neutral');
    var statusLabel = s.running ? 'Rodando' : (s.done ? (s.solved ? 'Resolvido' : 'Timeout') : 'Aguardando início');
    var dotClass = s.running ? 'statusdot pulse' : 'statusdot';

    var showNumbers = s.running || s.done;
    var nodesDisplay = showNumbers ? fmtInt(s.nodes) : '—';
    var backtracksDisplay = showNumbers ? fmtInt(s.backtracks) : '—';
    var elapsedDisplay = showNumbers ? fmtSec(s.elapsed) : '—';

    var totalTests = s.history.length;
    var solvedCount = s.history.filter(function (r) { return r.solved; }).length;
    var solveRateDisplay = totalTests ? Math.round((solvedCount / totalTests) * 100) + '%' : '—';
    var avgNodes = totalTests ? s.history.reduce(function (acc, r) { return acc + r.nodes; }, 0) / totalTests : 0;
    var avgElapsed = totalTests ? s.history.reduce(function (acc, r) { return acc + r.elapsed; }, 0) / totalTests : 0;

    var historyRows = s.history.map(function (r) {
      return {
        name: r.name,
        boardLabel: r.boardId,
        statusClass: r.solved ? 'badge badge-good' : 'badge badge-warn',
        statusLabel: r.solved ? 'Resolvido' : 'Timeout',
        nodesFmt: fmtInt(r.nodes),
        backtracksFmt: fmtInt(r.backtracks),
        elapsedFmt: fmtSec(r.elapsed)
      };
    });

    return {
      isLibrary: s.view === 'library', isSolver: s.view === 'solver', isResults: s.view === 'results',
      filteredBoards: filteredBoards, noResults: !s.loading && !s.loadError && filteredBoards.length === 0,
      pageBoards: pageBoards, page: page, totalPages: totalPages, hasPrevPage: page > 1, hasNextPage: page < totalPages,
      pageStart: pageStart, pageEnd: pageEnd, resultCount: filteredBoards.length,
      porteChips: porteChips, complexidadeChips: complexidadeChips, fonteChips: fonteChips,
      hasSelectedBoard: !!selectedBoard, selectedBoard: selectedBoard, selectedCells: selectedCells, showingSolution: showingSolution,
      canStart: canStart, statusClass: statusClass, statusLabel: statusLabel, dotClass: dotClass,
      nodesDisplay: nodesDisplay, backtracksDisplay: backtracksDisplay, elapsedDisplay: elapsedDisplay,
      hasHistory: totalTests > 0, totalTests: totalTests, solveRateDisplay: solveRateDisplay,
      avgNodesDisplay: totalTests ? fmtInt(avgNodes) : '—', avgElapsedDisplay: totalTests ? fmtSec(avgElapsed) : '—',
      historyRows: historyRows
    };
  }

  // ---------------------------------------------------------------------
  // Rendering (plain innerHTML — no framework, no build step)
  // ---------------------------------------------------------------------

  function cellHtml(cell) {
    var delay = cell.animDelay != null ? 'animation-delay:' + cell.animDelay + 's;' : '';
    return '<div class="' + cell.cls + '" style="width:' + cell.px + 'px;height:' + cell.px + 'px;font-size:' + cell.fontPx + 'px;' + delay + '">' + escapeHtml(cell.label) + '</div>';
  }

  function gridHtml(w, h, cellPx, gapPx, cells) {
    var style = 'display:grid;grid-template-columns:repeat(' + w + ',' + cellPx + 'px);grid-template-rows:repeat(' + h + ',' + cellPx + 'px);gap:' + gapPx + 'px;position:relative;';
    return '<div style="' + style + '">' + cells.map(cellHtml).join('') + '</div>';
  }

  function renderNav(vm) {
    var libClass = 'navtab' + (state.view === 'library' ? ' active' : '');
    var solClass = 'navtab' + (state.view === 'solver' ? ' active' : '');
    var resClass = 'navtab' + (state.view === 'results' ? ' active' : '');
    var badge = vm.hasHistory ? '<span class="tabbadge">' + vm.totalTests + '</span>' : '';
    return (
      '<div style="position:sticky;top:0;z-index:20;backdrop-filter:blur(10px);background:rgba(246,244,236,0.9);border-bottom:1px solid var(--border);">' +
        '<div class="container" style="height:76px;display:flex;align-items:center;justify-content:space-between;">' +
          '<div style="display:flex;align-items:center;gap:10px;">' +
            '<svg width="26" height="26" viewBox="0 0 26 26" fill="none"><rect x="1" y="1" width="11" height="11" rx="2" fill="var(--text-primary)"/><rect x="14" y="1" width="11" height="11" rx="2" fill="var(--series-1)"/><rect x="1" y="14" width="11" height="11" rx="2" fill="var(--series-1)"/><rect x="14" y="14" width="11" height="11" rx="2" fill="var(--text-primary)"/></svg>' +
            '<span style="font-family:var(--font-display);font-weight:700;font-size:19px;">TapaEvolve</span>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:30px;">' +
            '<button class="' + libClass + '" data-action="go-view" data-view="library">Biblioteca</button>' +
            '<button class="' + solClass + '" data-action="go-view" data-view="solver">Executar</button>' +
            '<button class="' + resClass + '" data-action="go-view" data-view="results">Resultados' + badge + '</button>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderBoardCard(board) {
    var thumb = board.hugeThumb
      ? '<div style="background:#f6f4ec;padding:8px;border-radius:8px;flex-shrink:0;width:128px;height:128px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;">' +
          '<span style="font-family:var(--font-mono);font-weight:700;font-size:14px;color:var(--text-secondary);">' + board.width + '&times;' + board.height + '</span>' +
          '<span style="font-size:10px;color:var(--text-muted);text-align:center;">grade grande<br/>demais p/ miniatura</span>' +
        '</div>'
      : '<div style="background:#f6f4ec;padding:8px;border-radius:8px;flex-shrink:0;">' + gridHtml(board.width, board.height, board.cellPxThumb, 2, board.previewCells) + '</div>';
    return (
      '<div class="card" style="padding:18px;display:flex;flex-direction:column;gap:14px;">' +
        '<div style="display:flex;gap:14px;align-items:flex-start;">' +
          thumb +
          '<div style="min-width:0;">' +
            '<div style="font-family:var(--font-mono);font-weight:600;font-size:13px;overflow-wrap:anywhere;">' + escapeHtml(board.id) + '</div>' +
            '<div style="margin-top:5px;font-size:12.5px;color:var(--text-secondary);">' + board.width + '&times;' + board.height + ' &middot; ' +
              '<a href="' + escapeHtml(safeHref(board.sourceUrl)) + '" target="_blank" rel="noopener">' + escapeHtml(board.sourceName) + '</a>' +
            '</div>' +
            '<div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap;">' +
              '<span class="' + board.porteBadgeClass + '">' + board.porteLabel + '</span>' +
              '<span class="' + board.complexidadeBadgeClass + '" title="' + escapeHtml(board.complexidadeTitle) + '">' + board.complexidadeLabel + (board.complexidadeReal ? '' : '&nbsp;*') + '</span>' +
              '<span class="badge badge-neutral">' + board.sourceLabel + '</span>' +
              (board.hasSolution ? '<span class="badge badge-good">Gabarito</span>' : '') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<button class="btn btn-ghost" style="width:100%;justify-content:center;" data-action="select-board" data-id="' + escapeHtml(board.id) + '">Testar este tabuleiro &rarr;</button>' +
      '</div>'
    );
  }

  function renderLibrary(vm) {
    var chips = function (list, action) {
      return list.map(function (c) {
        return '<span class="chip' + (c.active ? ' active' : '') + '" data-action="' + action + '" data-value="' + c.key + '">' + c.label + '</span>';
      }).join('');
    };
    var cards = vm.pageBoards.map(renderBoardCard).join('');
    var empty = vm.noResults ? '<div class="card" style="padding:48px;text-align:center;margin-top:8px;"><p style="font-size:14.5px;color:var(--text-secondary);">Nenhum tabuleiro encontrado com esses filtros.</p></div>' : '';
    var resultLine = (!state.loading && !state.loadError && vm.resultCount > 0)
      ? '<p style="font-size:12.5px;color:var(--text-muted);margin-bottom:16px;">Mostrando ' + vm.pageStart + '&ndash;' + vm.pageEnd + ' de ' + vm.resultCount + ' tabuleiro' + (vm.resultCount === 1 ? '' : 's') + '</p>'
      : '';
    var pager = (!state.loading && !state.loadError && vm.totalPages > 1)
      ? '<div style="display:flex;align-items:center;justify-content:center;gap:14px;margin-top:28px;">' +
          '<button class="btn btn-ghost"' + (vm.hasPrevPage ? '' : ' disabled') + ' data-action="page" data-value="' + (vm.page - 1) + '">&larr; Anterior</button>' +
          '<span style="font-size:13px;color:var(--text-secondary);">Página ' + vm.page + ' de ' + vm.totalPages + '</span>' +
          '<button class="btn btn-ghost"' + (vm.hasNextPage ? '' : ' disabled') + ' data-action="page" data-value="' + (vm.page + 1) + '">Próxima &rarr;</button>' +
        '</div>'
      : '';
    var body;
    if (state.loading) {
      body = '<div class="card" style="padding:48px;text-align:center;"><p style="font-size:14.5px;color:var(--text-secondary);">Carregando tabuleiros&hellip;</p></div>';
    } else if (state.loadError) {
      body = '<div class="card" style="padding:48px;text-align:center;"><p style="font-size:14.5px;color:var(--text-secondary);">Não foi possível carregar assets/boards.json.</p></div>';
    } else {
      body = resultLine + '<div class="grid-3">' + cards + '</div>' + empty + pager;
    }

    return (
      '<div class="container view-enter" style="padding:48px 40px 100px;">' +
        '<div style="max-width:640px;margin-bottom:24px;">' +
          '<div class="pill" style="margin-bottom:14px;">Pencil Puzzle Bench &amp; GridPuzzle</div>' +
          '<h1 style="font-size:32px;">Biblioteca de tabuleiros</h1>' +
          '<p style="margin-top:10px;font-size:15px;color:var(--text-secondary);line-height:1.6;">Escolha um tabuleiro Tapa para testar o seu método de solução.</p>' +
        '</div>' +
        '<div class="card" style="padding:16px 20px;display:flex;align-items:center;gap:12px;margin-bottom:28px;background:#eef4fb;border-color:rgba(42,120,214,0.20);">' +
          '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--series-1)" stroke-width="1.7" style="flex-shrink:0;"><circle cx="12" cy="12" r="9"/><path d="M12 8v0.5M12 11v5"/></svg>' +
          '<p style="font-size:13.5px;color:var(--text-secondary);line-height:1.55;">Este painel é agnóstico ao método de solução: conecte o seu solver, escolha um tabuleiro, dê um nome ao teste e acompanhe a execução e as métricas aqui. <strong>Todos os 833 tabuleiros abaixo são reais</strong> &mdash; 653 do dataset Pencil Puzzle Bench e 180 do GridPuzzle (esses com gabarito real, veja o selo "Gabarito") &mdash; mas a execução em si ainda é simulada, sem solver conectado. Complexidade marcada com <strong>*</strong> é estimada, não declarada pela fonte.</p>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;margin-bottom:28px;">' +
          '<input class="input" style="max-width:260px;" type="text" placeholder="Buscar por ID ou autor" value="' + escapeHtml(state.query) + '" data-bind="query" />' +
          '<div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;"><span style="font-size:12px;color:var(--text-muted);margin-right:2px;">Fonte:</span>' + chips(vm.fonteChips, 'set-fonte') + '</div>' +
          '<div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;"><span style="font-size:12px;color:var(--text-muted);margin-right:2px;">Porte:</span>' + chips(vm.porteChips, 'set-porte') + '</div>' +
          '<div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;"><span style="font-size:12px;color:var(--text-muted);margin-right:2px;">Complexidade:</span>' + chips(vm.complexidadeChips, 'set-complexidade') + '</div>' +
        '</div>' +
        body +
      '</div>'
    );
  }

  function renderSolver(vm) {
    if (!vm.hasSelectedBoard) {
      return (
        '<div class="container view-enter" style="padding:44px 40px 100px;">' +
          '<button class="navtab" style="display:inline-flex;margin-bottom:24px;padding:0;" data-action="go-view" data-view="library">&larr; Biblioteca</button>' +
          '<div class="card" style="padding:48px;text-align:center;">' +
            '<p style="font-size:15px;color:var(--text-secondary);margin-bottom:20px;">Nenhum tabuleiro selecionado ainda.</p>' +
            '<button class="btn btn-primary" data-action="go-view" data-view="library">Escolher um tabuleiro</button>' +
          '</div>' +
        '</div>'
      );
    }

    var sb = vm.selectedBoard;
    var sweepDiv = (state.running && !vm.showingSolution) ? '<div style="position:absolute;inset:-40%;background:linear-gradient(120deg, transparent 35%, rgba(42,120,214,0.18) 50%, transparent 65%);animation:sweep 3.2s linear infinite;pointer-events:none;"></div>' : '';
    var solutionToggle = sb.hasSolution
      ? '<button class="btn btn-ghost" style="margin-top:10px;width:100%;justify-content:center;"' + (state.running ? ' disabled' : '') + ' data-action="toggle-solution">' + (vm.showingSolution ? 'Ocultar gabarito' : 'Ver gabarito real &#128065;') + '</button>'
      : '<p style="margin-top:10px;font-size:12px;color:var(--text-muted);">Este tabuleiro não tem gabarito real disponível (fonte: ' + escapeHtml(sb.sourceLabel) + ').</p>';
    var originalLink = (sb.puzzlinkUrl && /^https?:\/\//i.test(sb.puzzlinkUrl))
      ? '<div style="font-size:12.5px;margin-bottom:12px;"><a href="' + escapeHtml(sb.puzzlinkUrl) + '" target="_blank" rel="noopener">Abrir tabuleiro original &#8599;</a></div>'
      : '';

    var actions;
    if (vm.canStart) {
      actions = '<button class="btn btn-primary" style="flex:1;justify-content:center;" data-action="start">Iniciar teste</button>';
    } else if (state.running) {
      actions = '<div class="btn btn-ghost" style="flex:1;justify-content:center;opacity:0.65;cursor:default;">Rodando&hellip;</div>' +
        '<button class="btn btn-ghost" data-action="stop">Parar</button>';
    } else {
      actions = '<button class="btn btn-ghost" style="flex:1;justify-content:center;" data-action="reset">Executar novamente</button>' +
        '<button class="btn btn-primary" style="flex:1;justify-content:center;" data-action="go-view" data-view="results">Ver nos resultados &rarr;</button>';
    }

    return (
      '<div class="container view-enter" style="padding:44px 40px 100px;">' +
        '<button class="navtab" style="display:inline-flex;margin-bottom:24px;padding:0;" data-action="go-view" data-view="library">&larr; Biblioteca</button>' +
        '<div style="display:grid;grid-template-columns:0.95fr 1.05fr;gap:40px;align-items:start;">' +
          '<div class="card" style="padding:22px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;">' +
              '<span style="font-size:13px;color:var(--text-secondary);font-weight:500;">Pré-visualização</span>' +
              (vm.showingSolution
                ? '<span class="badge badge-good">Gabarito real</span>'
                : '<span class="' + vm.statusClass + '"><span class="' + vm.dotClass + '"></span>' + vm.statusLabel + '</span>') +
            '</div>' +
            '<div style="background:#f6f4ec;border-radius:12px;padding:16px;position:relative;overflow:auto;max-height:440px;">' +
              sweepDiv +
              gridHtml(sb.width, sb.height, sb.cellPxMain, 3, vm.selectedCells) +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:16px;margin-top:14px;font-size:11.5px;color:var(--text-muted);">' +
              '<span style="display:flex;align-items:center;gap:6px;"><span style="width:10px;height:10px;background:#f7f6f0;border:1px solid #ded9c9;border-radius:2px;"></span>desconhecido</span>' +
              '<span style="display:flex;align-items:center;gap:6px;"><span style="width:10px;height:10px;background:#14130f;border-radius:2px;"></span>preto' + (vm.showingSolution ? ' (real)' : '') + '</span>' +
              '<span style="display:flex;align-items:center;gap:6px;"><span style="width:10px;height:10px;background:#fff;border:1px solid #14130f;border-radius:2px;"></span>pista</span>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:18px;">' +
            '<div class="card" style="padding:22px;">' +
              '<div style="font-family:var(--font-mono);font-weight:600;font-size:14.5px;margin-bottom:12px;overflow-wrap:anywhere;">' + escapeHtml(sb.id) + '</div>' +
              '<div style="font-size:13px;color:var(--text-secondary);margin-bottom:8px;">' + sb.width + '&times;' + sb.height + ' &middot; por <a href="' + escapeHtml(safeHref(sb.sourceUrl)) + '" target="_blank" rel="noopener">' + escapeHtml(sb.sourceName) + '</a></div>' +
              originalLink +
              '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
                '<span class="' + sb.porteBadgeClass + '">' + sb.porteLabel + '</span>' +
                '<span class="' + sb.complexidadeBadgeClass + '" title="' + escapeHtml(sb.complexidadeTitle) + '">' + sb.complexidadeLabel + (sb.complexidadeReal ? '' : '&nbsp;*') + '</span>' +
                '<span class="badge badge-neutral">' + sb.sourceLabel + '</span>' +
              '</div>' +
              solutionToggle +
            '</div>' +
            '<div class="card" style="padding:22px;">' +
              '<label style="font-size:12.5px;font-weight:600;color:var(--text-secondary);display:block;margin-bottom:10px;">Nome do teste</label>' +
              '<input class="input" type="text" placeholder="ex.: meu-solver-v3-run1" value="' + escapeHtml(state.testName) + '" data-bind="testName"' + (state.running || state.done ? ' disabled' : '') + ' />' +
              '<p style="margin-top:10px;font-size:12px;color:var(--text-muted);line-height:1.5;">Identifica essa execução nos resultados. Se ficar em branco, geramos um nome automático.</p>' +
            '</div>' +
            '<div style="display:flex;gap:12px;">' + actions + '</div>' +
            '<div class="grid-3">' +
              '<div class="card" style="padding:16px;"><div class="kpi-val" style="font-size:21px;">' + vm.nodesDisplay + '</div><div style="margin-top:4px;font-size:12px;color:var(--text-muted);">nós</div></div>' +
              '<div class="card" style="padding:16px;"><div class="kpi-val" style="font-size:21px;">' + vm.backtracksDisplay + '</div><div style="margin-top:4px;font-size:12px;color:var(--text-muted);">backtracks</div></div>' +
              '<div class="card" style="padding:16px;"><div class="kpi-val" style="font-size:21px;">' + vm.elapsedDisplay + '</div><div style="margin-top:4px;font-size:12px;color:var(--text-muted);">tempo</div></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>'
    );
  }

  function renderResults(vm) {
    var body;
    if (vm.hasHistory) {
      var rows = vm.historyRows.map(function (r) {
        return (
          '<tr>' +
            '<td style="font-weight:600;">' + escapeHtml(r.name) + '</td>' +
            '<td style="font-family:var(--font-mono);color:var(--text-secondary);font-size:12px;">' + escapeHtml(r.boardLabel) + '</td>' +
            '<td><span class="' + r.statusClass + '">' + r.statusLabel + '</span></td>' +
            '<td style="font-variant-numeric:tabular-nums;">' + r.nodesFmt + '</td>' +
            '<td style="font-variant-numeric:tabular-nums;">' + r.backtracksFmt + '</td>' +
            '<td style="font-variant-numeric:tabular-nums;">' + r.elapsedFmt + '</td>' +
          '</tr>'
        );
      }).join('');
      body = (
        '<div class="grid-4" style="margin-bottom:24px;">' +
          '<div class="card" style="padding:20px;"><div class="kpi-val" style="font-size:25px;">' + vm.totalTests + '</div><div style="margin-top:6px;font-size:12.5px;color:var(--text-secondary);">testes rodados</div></div>' +
          '<div class="card" style="padding:20px;"><div class="kpi-val" style="font-size:25px;color:var(--good);">' + vm.solveRateDisplay + '</div><div style="margin-top:6px;font-size:12.5px;color:var(--text-secondary);">taxa de resolução</div></div>' +
          '<div class="card" style="padding:20px;"><div class="kpi-val" style="font-size:25px;">' + vm.avgNodesDisplay + '</div><div style="margin-top:6px;font-size:12.5px;color:var(--text-secondary);">nós em média</div></div>' +
          '<div class="card" style="padding:20px;"><div class="kpi-val" style="font-size:25px;">' + vm.avgElapsedDisplay + '</div><div style="margin-top:6px;font-size:12.5px;color:var(--text-secondary);">tempo médio</div></div>' +
        '</div>' +
        '<div class="card" style="padding:4px 26px;overflow-x:auto;">' +
          '<table class="rtable"><thead><tr><th>Teste</th><th>Tabuleiro</th><th>Status</th><th>Nós</th><th>Backtracks</th><th>Tempo</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        '</div>'
      );
    } else {
      body = '<div class="card" style="padding:48px;text-align:center;"><p style="font-size:15px;color:var(--text-secondary);margin-bottom:20px;">Você ainda não rodou nenhum teste.</p><button class="btn btn-primary" data-action="go-view" data-view="library">Escolher um tabuleiro</button></div>';
    }

    return (
      '<div class="container view-enter" style="padding:44px 40px 100px;">' +
        '<div style="max-width:640px;margin-bottom:28px;">' +
          '<div class="pill" style="margin-bottom:14px;">Resultados</div>' +
          '<h1 style="font-size:32px;">Testes executados</h1>' +
          '<p style="margin-top:10px;font-size:15px;color:var(--text-secondary);line-height:1.6;">Cada linha é uma execução nomeada, de qualquer método conectado a este front, num tabuleiro da biblioteca.</p>' +
        '</div>' +
        body +
      '</div>'
    );
  }

  function renderFooter() {
    return (
      '<div style="border-top:1px solid var(--border);margin-top:20px;">' +
        '<div class="container" style="padding:28px 40px;display:flex;align-items:center;justify-content:space-between;">' +
          '<span style="font-size:12.5px;color:var(--text-muted);">TapaEvolve &middot; front agnóstico ao método &middot; 833 tabuleiros reais (Pencil Puzzle Bench + GridPuzzle)</span>' +
          '<span style="font-size:12.5px;color:var(--text-muted);">Conecte seu solver e acompanhe os testes aqui</span>' +
        '</div>' +
      '</div>'
    );
  }

  var app = document.getElementById('app');

  function render() {
    var active = document.activeElement;
    var bind = active && active.getAttribute ? active.getAttribute('data-bind') : null;
    var selStart = active && 'selectionStart' in active ? active.selectionStart : null;
    var selEnd = active && 'selectionEnd' in active ? active.selectionEnd : null;

    var vm = computeViewModel();
    var view = vm.isLibrary ? renderLibrary(vm) : (vm.isSolver ? renderSolver(vm) : renderResults(vm));
    app.innerHTML = renderNav(vm) + view + renderFooter();

    if (bind) {
      var el = app.querySelector('[data-bind="' + bind + '"]');
      if (el) {
        el.focus();
        if (selStart != null && el.setSelectionRange) {
          try { el.setSelectionRange(selStart, selEnd); } catch (e) { /* ignore */ }
        }
      }
    }
  }

  // ---------------------------------------------------------------------
  // Event delegation
  // ---------------------------------------------------------------------

  app.addEventListener('click', function (e) {
    var el = e.target.closest('[data-action]');
    if (!el) { return; }
    var action = el.getAttribute('data-action');
    if (action === 'go-view') { setView(el.getAttribute('data-view')); }
    else if (action === 'select-board') { selectBoard(el.getAttribute('data-id')); }
    else if (action === 'set-porte') { setFilterPorte(el.getAttribute('data-value')); }
    else if (action === 'set-complexidade') { setFilterComplexidade(el.getAttribute('data-value')); }
    else if (action === 'set-fonte') { setFilterFonte(el.getAttribute('data-value')); }
    else if (action === 'page') { goPage(parseInt(el.getAttribute('data-value'), 10)); }
    else if (action === 'start') { onStart(); }
    else if (action === 'stop') { onStop(); }
    else if (action === 'reset') { onReset(); }
    else if (action === 'toggle-solution') { toggleSolution(); }
  });

  app.addEventListener('input', function (e) {
    var bind = e.target.getAttribute && e.target.getAttribute('data-bind');
    if (!bind) { return; }
    if (bind === 'query') { state.query = e.target.value; state.page = 1; render(); }
    else if (bind === 'testName') { state.testName = e.target.value; render(); }
  });

  window.addEventListener('beforeunload', function () {
    if (intervalId) { clearInterval(intervalId); }
  });

  // ---------------------------------------------------------------------
  // Boot
  // ---------------------------------------------------------------------

  render();
  fetchBoards().then(function (boards) {
    state.boards = boards;
    state.loading = false;
    render();
  }).catch(function (err) {
    console.error('failed to load assets/boards.json', err);
    state.loading = false;
    state.loadError = true;
    render();
  });
})();
