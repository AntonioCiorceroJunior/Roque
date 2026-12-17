import { analyzeCandidates } from './engine.mjs';
import { formatEvaluation } from './metrics.mjs';

const MATE_THRESHOLD = 9000;

export const LIVE_EVAL_OPTIONS = Object.freeze({
  multipv: 2,
  depth: 12,
  movetime: 480,
  skill: 20,
  extraMoves: [],
  extraMovetime: 0,
  timeoutMs: 2500
});

function clampEdge(edge) {
  const numeric = Number.isFinite(edge) ? Math.max(0, Math.min(100, edge)) : 50;
  return Number(numeric.toFixed(2));
}

function drawReason(game) {
  if (typeof game?.isThreefoldRepetition === 'function' && game.isThreefoldRepetition()) {
    return 'Empate por repetição';
  }
  if (typeof game?.isStalemate === 'function' && game.isStalemate()) {
    return 'Empate por afogamento';
  }
  if (typeof game?.isInsufficientMaterial === 'function' && game.isInsufficientMaterial()) {
    return 'Empate por material insuficiente';
  }
  if (typeof game?.isDrawByFiftyMoves === 'function' && game.isDrawByFiftyMoves()) {
    return 'Empate pela regra dos 50 lances';
  }
  return 'Empate';
}

export function formatShortEval(whiteCp, mate = null) {
  if (!Number.isFinite(whiteCp)) return '—';
  if (Math.abs(whiteCp) > MATE_THRESHOLD) {
    const sign = whiteCp > 0 ? '+' : '-';
    const moves = Number.isInteger(mate) && mate !== 0 ? Math.abs(mate) : null;
    return moves && moves <= 99 ? `${sign}M${moves}` : `${sign}M`;
  }
  const tenths = Math.sign(whiteCp) * Math.round(Math.abs(whiteCp) / 10);
  if (tenths === 0) return '0,0';
  const sign = tenths > 0 ? '+' : '-';
  return `${sign}${(Math.abs(tenths) / 10).toFixed(1).replace('.', ',')}`;
}

export function buildIdleEvalState() {
  const info = formatEvaluation(0, { turn: 'w' });
  return {
    edge: clampEdge(info.edge),
    text: '',
    adv: 'w',
    tone: info.tone,
    state: 'idle',
    tooltip: 'Avaliação da posição · Início 50/50 · Atualiza após o primeiro lance',
    ariaText: 'Posição inicial equilibrada, 50 por cento para cada lado'
  };
}

export function buildErrorEvalState() {
  const info = formatEvaluation(null);
  return {
    edge: clampEdge(info.edge),
    text: '—',
    adv: 'w',
    tone: info.tone,
    state: 'error',
    tooltip: 'Avaliação indisponível no momento · erro do motor',
    ariaText: 'Avaliação indisponível no momento'
  };
}

export function buildNumericEvalState(whiteCp, { turn = 'w', mate = null } = {}) {
  const info = formatEvaluation(whiteCp, { turn });
  const edge = clampEdge(info.edge);
  const text = formatShortEval(whiteCp, mate);
  const isMate = Math.abs(whiteCp) > MATE_THRESHOLD;
  const adv = isMate ? (whiteCp > 0 ? 'w' : 'b') : (text.startsWith('-') ? 'b' : 'w');
  const mateMoves = isMate && Number.isInteger(mate) && mate !== 0 ? Math.abs(mate) : null;
  const label = mateMoves
    ? `${info.label} (em ${mateMoves} ${mateMoves === 1 ? 'lance' : 'lances'})`
    : info.label;
  const tooltip = isMate
    ? `Avaliação: ${text} · ${label}`
    : `Avaliação: ${text} · ${label} (+ brancas, − pretas)`;

  return {
    edge,
    text,
    adv,
    tone: info.tone,
    state: 'ready',
    tooltip,
    ariaText: `${text}, ${label}`
  };
}

export function buildTerminalEvalState(game) {
  if (!game) return null;
  const turn = typeof game.turn === 'function' ? game.turn() : 'w';

  if (typeof game.isCheckmate === 'function' && game.isCheckmate()) {
    const info = formatEvaluation(null, { checkmate: true, turn });
    const whiteWins = turn === 'b';
    const text = whiteWins ? '+M' : '-M';
    return {
      edge: clampEdge(info.edge),
      text,
      adv: whiteWins ? 'w' : 'b',
      tone: info.tone,
      state: 'terminal',
      tooltip: `Avaliação: ${text} · ${info.label}`,
      ariaText: info.label
    };
  }

  if (typeof game.isDraw === 'function' && game.isDraw()) {
    const info = formatEvaluation(null, { draw: true, turn });
    const reason = drawReason(game);
    return {
      edge: clampEdge(info.edge),
      text: '0,0',
      adv: 'w',
      tone: info.tone,
      state: 'terminal',
      tooltip: `Avaliação: 0,0 · ${reason}`,
      ariaText: `0,0, ${reason}`
    };
  }

  return null;
}

export function createLiveEval({ root = null, valueEl = null, analyzer = analyzeCandidates } = {}) {
  let matchToken = 0;
  let seq = 0;
  let activeAbort = null;
  let lastPositionKey = '';
  let currentSide = 'w';

  function abortPending() {
    if (activeAbort) {
      try { activeAbort.abort(); } catch {}
      activeAbort = null;
    }
    if (root) root.dataset.busy = 'false';
  }

  function apply(state, orientation = currentSide) {
    currentSide = orientation === 'b' ? 'b' : 'w';
    if (!root) return;
    root.style.setProperty('--edge', `${state.edge}%`);
    root.dataset.side = currentSide;
    root.dataset.adv = state.adv;
    root.dataset.state = state.state;
    root.dataset.tone = state.tone;
    root.setAttribute('aria-valuenow', String(Math.round(state.edge)));
    root.setAttribute('aria-valuetext', state.ariaText);
    root.title = state.tooltip;
    if (valueEl) {
      valueEl.textContent = state.text;
      valueEl.dataset.compact = state.text.length >= 5 ? 'true' : 'false';
    }
  }

  function setSide(side) {
    currentSide = side === 'b' ? 'b' : 'w';
    if (root) root.dataset.side = currentSide;
  }

  function reset(side = currentSide) {
    matchToken++;
    seq++;
    lastPositionKey = '';
    abortPending();
    apply(buildIdleEvalState(), side);
  }

  function cancel() {
    seq++;
    abortPending();
  }

  function update(game, side = currentSide) {
    setSide(side);
    if (!root || !game) return;

    const ply = typeof game.history === 'function' ? game.history().length : 0;
    if (ply === 0) {
      seq++;
      lastPositionKey = `${matchToken}|0`;
      abortPending();
      apply(buildIdleEvalState(), side);
      return;
    }

    const fen = typeof game.fen === 'function' ? game.fen() : '';
    const key = `${matchToken}|${ply}|${fen}`;
    if (key === lastPositionKey) return;
    lastPositionKey = key;

    const terminal = buildTerminalStateSafe(game);
    if (terminal) {
      seq++;
      abortPending();
      apply(terminal, side);
      return;
    }

    abortPending();
    const myMatch = matchToken;
    const mySeq = ++seq;
    const controller = new AbortController();
    activeAbort = controller;
    root.dataset.busy = 'true';
    const turn = typeof game.turn === 'function'
      ? game.turn()
      : (fen.split(' ')[1] === 'b' ? 'b' : 'w');

    Promise.resolve()
      .then(() => analyzer(fen, { ...LIVE_EVAL_OPTIONS, signal: controller.signal }))
      .then((result) => {
        if (myMatch !== matchToken || mySeq !== seq || controller.signal.aborted) return;
        // O mapa do motor também contém alternativas de iterações rasas.
        const top = result?.candidates?.filter(c => c.multipv === 1 && !c.bound)
          .sort((a, b) => b.depth - a.depth)[0] ?? result?.candidates?.[0];
        if (!top || !Number.isFinite(top.whiteCp)) {
          throw new Error('Avaliação sem pontuação válida');
        }
        apply(
          buildNumericEvalState(top.whiteCp, {
            turn: result.turn || turn,
            mate: top.mate ?? null
          }),
          currentSide
        );
      })
      .catch((err) => {
        if (
          myMatch !== matchToken ||
          mySeq !== seq ||
          controller.signal.aborted ||
          err?.name === 'AbortError'
        ) {
          return;
        }
        apply(buildErrorEvalState(), currentSide);
      })
      .finally(() => {
        if (activeAbort === controller) {
          activeAbort = null;
          if (root) root.dataset.busy = 'false';
        }
      });
  }

  function buildTerminalStateSafe(game) {
    try {
      return buildTerminalEvalState(game);
    } catch {
      return null;
    }
  }

  apply(buildIdleEvalState(), currentSide);

  return {
    reset,
    update,
    setSide,
    cancel
  };
}
