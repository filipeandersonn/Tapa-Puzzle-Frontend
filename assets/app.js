(function () {
  'use strict';

  // ---------------------------------------------------------------------
  // Data: sample boards.
  //
  // These 9 boards are generated locally so the UI has something to show.
  // They are NOT the real Pencil Puzzle Bench dataset (653 real Tapa
  // boards) and are not fetched from any live database. `fetchBoards()`
  // below is the single seam meant to be replaced by a real network call
  // (e.g. a static JSON export of the dataset, or an API) once one exists.
  // ---------------------------------------------------------------------

  var PORTE_LABEL = { pequeno: 'Pequeno', 'médio': 'Médio', grande: 'Grande', extragrande: 'Extragrande' };
  var PERFIL_LABEL = { baixo: 'Baixo', 'médio': 'Médio', alto: 'Alto', timeout: 'Timeout' };
  var PORTE_DIM = { pequeno: 7, 'médio': 10, grande: 13, extragrande: 18 };

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function fmtInt(n) { return Math.round(n).toLocaleString('pt-BR'); }
  function fmtSec(n) { return n.toFixed(1).replace('.', ',') + ' s'; }

  function seededRandom(seed) {
    var s = seed;
    return function () { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  }

  function sizing(dim, targetPx, gapPx, minCell, ratio, minFont) {
    var cell = Math.max(minCell, Math.floor((targetPx - (dim - 1) * gapPx) / dim));
    var font = Math.max(minFont, Math.round(cell * ratio));
    return { cell: cell, font: font };
  }

  function makeCells(seed, dim) {
    var rnd = seededRandom(seed);
    var cells = [];
    var total = dim * dim;
    for (var i = 0; i < total; i++) {
      var r = rnd();
      if (r < 0.16) { cells.push({ type: 'clue', label: String(Math.floor(rnd() * 5)) }); }
      else if (r < 0.34) { cells.push({ type: 'black', label: '' }); }
      else if (r < 0.62) { cells.push({ type: 'frontier', label: '' }); }
      else { cells.push({ type: 'unknown', label: '' }); }
    }
    return cells;
  }

  function buildSampleBoards() {
    var defs = [
      { id: 'PPB-0417', source: 'puzz.link · #A231', porte: 'pequeno', perfil: 'baixo', seed: 11 },
      { id: 'PPB-1182', source: 'Nikoli · arquivo', porte: 'médio', perfil: 'médio', seed: 27 },
      { id: 'PPB-0933', source: 'janko.at · coleção', porte: 'médio', perfil: 'alto', seed: 43 },
      { id: 'PPB-2044', source: 'puzz.link · #B087', porte: 'grande', perfil: 'timeout', seed: 59 },
      { id: 'PPB-0561', source: 'Conceptis · arquivo', porte: 'pequeno', perfil: 'médio', seed: 73 },
      { id: 'PPB-1739', source: 'puzz.link · #C412', porte: 'extragrande', perfil: 'timeout', seed: 91 },
      { id: 'PPB-0298', source: 'Nikoli · arquivo', porte: 'médio', perfil: 'baixo', seed: 107 },
      { id: 'PPB-1455', source: 'janko.at · coleção', porte: 'grande', perfil: 'alto', seed: 131 },
      { id: 'PPB-0812', source: 'puzz.link · #A905', porte: 'pequeno', perfil: 'baixo', seed: 149 }
    ];
    return defs.map(function (d) {
      var dim = PORTE_DIM[d.porte];
      return Object.assign({}, d, { dim: dim, cells: makeCells(d.seed, dim) });
    });
  }

  // Swap this for a real fetch() against a PPBench-derived API or a
  // static JSON manifest when one exists. Kept async on purpose so the
  // call site never has to change.
  function fetchBoards() {
    return Promise.resolve(buildSampleBoards());
  }

  function previewClass(type) {
    if (type === 'clue') { return 'cell cell-clue'; }
    if (type === 'black') { return 'cell cell-black'; }
    return 'cell cell-unknown';
  }

  function liveClass(cell, running, done, solved) {
    if (cell.type === 'clue') { return 'cell cell-clue'; }
    if (cell.type === 'black') { return 'cell cell-black'; }
    if (cell.type === 'frontier') {
      if (done) { return solved ? 'cell cell-black' : 'cell cell-unknown'; }
      if (running) { return 'cell cell-anim'; }
      return 'cell cell-unknown';
    }
    return 'cell cell-unknown';
  }

  function decorate(b) {
    var thumb = sizing(b.dim, 128, 2, 4, 0.5, 6);
    var main = sizing(b.dim, 320, 3, 10, 0.42, 9);
    return Object.assign({}, b, {
      porteLabel: PORTE_LABEL[b.porte],
      perfilLabel: b.perfil === 'timeout' ? 'Timeout 0,25s' : PERFIL_LABEL[b.perfil],
      porteBadgeClass: 'badge badge-neutral',
      perfilBadgeClass: b.perfil === 'timeout' ? 'badge badge-warn' : 'badge badge-neutral',
      cellPxThumb: thumb.cell,
      fontPxThumb: thumb.font,
      cellPxMain: main.cell,
      fontPxMain: main.font,
      previewCells: b.cells.map(function (c) {
        return { cls: previewClass(c.type), label: c.type === 'clue' ? c.label : '', px: thumb.cell, fontPx: thumb.font };
      })
    });
  }

  // ---------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------

  var state = {
    loading: true,
    boards: [],
    view: 'library',
    query: '',
    filterPorte: 'todos',
    filterPerfil: 'todos',
    selectedBoardId: null,
    testName: '',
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
    render();
  }

  function setFilterPorte(v) { state.filterPorte = v; render(); }
  function setFilterPerfil(v) { state.filterPerfil = v; render(); }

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
    render();

    var t0 = Date.now();
    var willTimeOut = Math.random() < 0.18;
    var targetSeconds = willTimeOut ? 5.4 : 3.0 + Math.random() * 2.2;
    var rate = 560 + ((board ? board.seed : 40) % 300);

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
      if (s.filterPerfil !== 'todos' && b.perfil !== s.filterPerfil) { return false; }
      if (q && b.id.toLowerCase().indexOf(q) === -1 && b.source.toLowerCase().indexOf(q) === -1) { return false; }
      return true;
    });

    var porteChips = ['todos', 'pequeno', 'médio', 'grande', 'extragrande'].map(function (key) {
      return { key: key, label: key === 'todos' ? 'Todos' : PORTE_LABEL[key], active: s.filterPorte === key };
    });
    var perfilChips = ['todos', 'baixo', 'médio', 'alto', 'timeout'].map(function (key) {
      return { key: key, label: key === 'todos' ? 'Todos' : PERFIL_LABEL[key], active: s.filterPerfil === key };
    });

    var rawSelected = s.boards.filter(function (b) { return b.id === s.selectedBoardId; })[0] || null;
    var selectedBoard = rawSelected ? decorate(rawSelected) : null;
    var selectedCells = rawSelected ? rawSelected.cells.map(function (c, i) {
      return {
        cls: liveClass(c, s.running, s.done, s.solved),
        label: c.type === 'clue' ? c.label : '',
        animDelay: ((i * 0.13) % 1.1).toFixed(2),
        px: selectedBoard.cellPxMain,
        fontPx: selectedBoard.fontPxMain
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
      filteredBoards: filteredBoards, noResults: filteredBoards.length === 0,
      porteChips: porteChips, perfilChips: perfilChips,
      hasSelectedBoard: !!selectedBoard, selectedBoard: selectedBoard, selectedCells: selectedCells,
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

  function gridHtml(dim, cellPx, gapPx, cells) {
    var style = 'display:grid;grid-template-columns:repeat(' + dim + ',' + cellPx + 'px);grid-template-rows:repeat(' + dim + ',' + cellPx + 'px);gap:' + gapPx + 'px;position:relative;';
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
    return (
      '<div class="card" style="padding:18px;display:flex;flex-direction:column;gap:14px;">' +
        '<div style="display:flex;gap:14px;align-items:flex-start;">' +
          '<div style="background:#f6f4ec;padding:8px;border-radius:8px;flex-shrink:0;">' +
            gridHtml(board.dim, board.cellPxThumb, 2, board.previewCells) +
          '</div>' +
          '<div style="min-width:0;">' +
            '<div style="font-family:var(--font-mono);font-weight:600;font-size:14.5px;">' + escapeHtml(board.id) + '</div>' +
            '<div style="margin-top:3px;font-size:12.5px;color:var(--text-secondary);">' + escapeHtml(board.source) + '</div>' +
            '<div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap;">' +
              '<span class="' + board.porteBadgeClass + '">' + board.porteLabel + '</span>' +
              '<span class="' + board.perfilBadgeClass + '">' + board.perfilLabel + '</span>' +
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
    var cards = vm.filteredBoards.map(renderBoardCard).join('');
    var empty = vm.noResults ? '<div class="card" style="padding:48px;text-align:center;margin-top:8px;"><p style="font-size:14.5px;color:var(--text-secondary);">Nenhum tabuleiro encontrado com esses filtros.</p></div>' : '';
    var loading = state.loading ? '<div class="card" style="padding:48px;text-align:center;"><p style="font-size:14.5px;color:var(--text-secondary);">Carregando tabuleiros&hellip;</p></div>' : (
      '<div class="grid-3">' + cards + '</div>' + empty
    );

    return (
      '<div class="container view-enter" style="padding:48px 40px 100px;">' +
        '<div style="max-width:640px;margin-bottom:24px;">' +
          '<div class="pill" style="margin-bottom:14px;">Pencil Puzzle Bench</div>' +
          '<h1 style="font-size:32px;">Biblioteca de tabuleiros</h1>' +
          '<p style="margin-top:10px;font-size:15px;color:var(--text-secondary);line-height:1.6;">Escolha um tabuleiro Tapa para testar o seu método de solução.</p>' +
        '</div>' +
        '<div class="card" style="padding:16px 20px;display:flex;align-items:center;gap:12px;margin-bottom:28px;background:#eef4fb;border-color:rgba(42,120,214,0.20);">' +
          '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--series-1)" stroke-width="1.7" style="flex-shrink:0;"><circle cx="12" cy="12" r="9"/><path d="M12 8v0.5M12 11v5"/></svg>' +
          '<p style="font-size:13.5px;color:var(--text-secondary);line-height:1.55;">Este painel é agnóstico ao método de solução: conecte o seu solver, escolha um tabuleiro, dê um nome ao teste e acompanhe a execução e as métricas aqui. <strong>Os tabuleiros abaixo são dados de exemplo</strong> gerados localmente &mdash; ainda não conectados ao dataset real do Pencil Puzzle Bench.</p>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:18px;flex-wrap:wrap;margin-bottom:28px;">' +
          '<input class="input" style="max-width:260px;" type="text" placeholder="Buscar por ID ou fonte" value="' + escapeHtml(state.query) + '" data-bind="query" />' +
          '<div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;"><span style="font-size:12px;color:var(--text-muted);margin-right:2px;">Porte:</span>' + chips(vm.porteChips, 'set-porte') + '</div>' +
          '<div style="display:flex;align-items:center;gap:7px;flex-wrap:wrap;"><span style="font-size:12px;color:var(--text-muted);margin-right:2px;">Perfil:</span>' + chips(vm.perfilChips, 'set-perfil') + '</div>' +
        '</div>' +
        loading +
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
    var sweepDiv = state.running ? '<div style="position:absolute;inset:-40%;background:linear-gradient(120deg, transparent 35%, rgba(42,120,214,0.18) 50%, transparent 65%);animation:sweep 3.2s linear infinite;pointer-events:none;"></div>' : '';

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
              '<span class="' + vm.statusClass + '"><span class="' + vm.dotClass + '"></span>' + vm.statusLabel + '</span>' +
            '</div>' +
            '<div style="background:#f6f4ec;border-radius:12px;padding:16px;position:relative;overflow:hidden;">' +
              sweepDiv +
              gridHtml(sb.dim, sb.cellPxMain, 3, vm.selectedCells) +
            '</div>' +
            '<div style="display:flex;align-items:center;gap:16px;margin-top:14px;font-size:11.5px;color:var(--text-muted);">' +
              '<span style="display:flex;align-items:center;gap:6px;"><span style="width:10px;height:10px;background:#f7f6f0;border:1px solid #ded9c9;border-radius:2px;"></span>desconhecido</span>' +
              '<span style="display:flex;align-items:center;gap:6px;"><span style="width:10px;height:10px;background:#14130f;border-radius:2px;"></span>preto</span>' +
              '<span style="display:flex;align-items:center;gap:6px;"><span style="width:10px;height:10px;background:#fff;border:1px solid #14130f;border-radius:2px;"></span>pista</span>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:18px;">' +
            '<div class="card" style="padding:22px;">' +
              '<div style="font-family:var(--font-mono);font-weight:600;font-size:16px;margin-bottom:12px;">' + escapeHtml(sb.id) + '</div>' +
              '<div style="font-size:13px;color:var(--text-secondary);margin-bottom:12px;">' + escapeHtml(sb.source) + '</div>' +
              '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
                '<span class="' + sb.porteBadgeClass + '">' + sb.porteLabel + '</span>' +
                '<span class="' + sb.perfilBadgeClass + '">' + sb.perfilLabel + '</span>' +
              '</div>' +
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
            '<td style="font-family:var(--font-mono);color:var(--text-secondary);">' + escapeHtml(r.boardLabel) + '</td>' +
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
          '<p style="margin-top:10px;font-size:15px;color:var(--text-secondary);line-height:1.6;">Cada linha é uma execução nomeada, de qualquer método conectado a este front, num tabuleiro do Pencil Puzzle Bench.</p>' +
        '</div>' +
        body +
      '</div>'
    );
  }

  function renderFooter() {
    return (
      '<div style="border-top:1px solid var(--border);margin-top:20px;">' +
        '<div class="container" style="padding:28px 40px;display:flex;align-items:center;justify-content:space-between;">' +
          '<span style="font-size:12.5px;color:var(--text-muted);">TapaEvolve &middot; front agnóstico ao método &middot; dados de exemplo</span>' +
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
    else if (action === 'set-perfil') { setFilterPerfil(el.getAttribute('data-value')); }
    else if (action === 'start') { onStart(); }
    else if (action === 'stop') { onStop(); }
    else if (action === 'reset') { onReset(); }
  });

  app.addEventListener('input', function (e) {
    var bind = e.target.getAttribute && e.target.getAttribute('data-bind');
    if (!bind) { return; }
    if (bind === 'query') { state.query = e.target.value; render(); }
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
  });
})();
