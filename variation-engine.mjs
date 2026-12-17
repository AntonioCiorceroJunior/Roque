import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import { formatEvaluation } from './metrics.mjs';

const WORKER_PATH = './node_modules/stockfish/src/stockfish-17.1-lite-single-03e3232.js';
const DEFAULT_DEPTH = 11;
const DEFAULT_TIMEOUT_MS = 10000;

export function formatVariationEval(score, snapshot) {
  const base = formatEvaluation(score, {
    checkmate: Boolean(snapshot?.isCheckmate),
    turn: snapshot?.turn || 'w',
    draw: Boolean(snapshot?.isDraw)
  });

  if (snapshot?.isDraw && snapshot?.endingLabel) {
    return {
      ...base,
      label: snapshot.endingLabel,
      compact: `0,00 · ${snapshot.endingLabel}`
    };
  }

  if (!base.terminal && !base.pending && Number.isFinite(score?.mateIn) && score.mateIn > 0 && Math.abs(score.cp) > 9000) {
    const whiteWins = score.cp > 0;
    const steps = score.mateIn;
    return {
      ...base,
      value: whiteWins ? `+M${steps}` : `-M${steps}`,
      shortValue: whiteWins ? `+M${steps}` : `-M${steps}`,
      label: whiteWins ? `Mate em ${steps} · Brancas` : `Mate em ${steps} · Pretas`,
      compact: `${whiteWins ? '+M' : '-M'}${steps} · ${whiteWins ? 'Brancas' : 'Pretas'}`
    };
  }

  return base;
}

export function resolveSuggestedMove(fen, uciMove) {
  if (!fen || !uciMove || uciMove.length < 4 || uciMove === '(none)') return null;
  try {
    const chess = new Chess(fen);
    const spec = { from: uciMove.slice(0, 2), to: uciMove.slice(2, 4) };
    if (uciMove.length >= 5) spec.promotion = uciMove[4];
    return chess.move(spec) || null;
  } catch {
    return null;
  }
}

export function createVariationEvaluator({ depth = DEFAULT_DEPTH, timeoutMs = DEFAULT_TIMEOUT_MS, seedFen = '', seedScore = null } = {}) {
  const sessionCache = new Map();
  if (seedFen && seedScore && Number.isFinite(seedScore.cp) && seedScore.move) {
    sessionCache.set(seedFen, {
      cp: seedScore.cp,
      move: seedScore.move,
      mateIn: Number.isFinite(seedScore.mateIn) ? seedScore.mateIn : null
    });
  }

  let activeWorker = null;
  let activeTimer = null;
  let requestId = 0;
  let disposed = false;

  function cancel() {
    requestId += 1;
    if (activeTimer) {
      clearTimeout(activeTimer);
      activeTimer = null;
    }
    if (activeWorker) {
      try { activeWorker.terminate(); } catch {}
      activeWorker = null;
    }
  }

  function evaluatePosition(fen, snapshot, { onPending, onResult, onError } = {}) {
    if (disposed) return;
    cancel();
    const myId = requestId;

    if (snapshot?.isCheckmate) {
      const cp = snapshot.turn === 'w' ? -10000 : 10000;
      onResult?.({ cp, move: '', mateIn: 0, terminal: true });
      return;
    }
    if (snapshot?.isDraw) {
      onResult?.({ cp: 0, move: '', mateIn: null, terminal: true });
      return;
    }

    if (sessionCache.has(fen)) {
      onResult?.(sessionCache.get(fen));
      return;
    }

    onPending?.();

    let worker;
    try {
      worker = new Worker(WORKER_PATH);
    } catch (err) {
      onError?.(err);
      return;
    }

    activeWorker = worker;
    const turnSign = fen.split(' ')[1] === 'w' ? 1 : -1;
    let cp = 0;
    let mateIn = null;

    activeTimer = setTimeout(() => {
      if (myId !== requestId || disposed) return;
      cancel();
      onError?.(new Error('Tempo limite da avaliação Stockfish'));
    }, timeoutMs);

    worker.onmessage = (event) => {
      if (myId !== requestId || disposed) {
        try { worker.terminate(); } catch {}
        return;
      }
      const message = String(event.data || '').trim();
      const score = message.match(/\bscore (cp|mate) (-?\d+)/);
      if (score) {
        const n = Number(score[2]);
        if (score[1] === 'cp') {
          cp = turnSign * n;
          mateIn = null;
        } else {
          const sign = n === 0 ? -1 : Math.sign(n);
          cp = turnSign * sign * (10000 - Math.abs(n));
          mateIn = Math.abs(n);
        }
      }

      if (message === 'uciok') {
        worker.postMessage('setoption name Skill Level value 20');
        worker.postMessage(`position fen ${fen}`);
        worker.postMessage(`go depth ${depth}`);
      } else if (message.startsWith('bestmove')) {
        if (activeTimer) {
          clearTimeout(activeTimer);
          activeTimer = null;
        }
        try { worker.terminate(); } catch {}
        if (activeWorker === worker) activeWorker = null;
        const rawMove = message.split(' ')[1] || '';
        const move = rawMove === '(none)' ? '' : rawMove;
        const result = { cp, move, mateIn };
        sessionCache.set(fen, result);
        onResult?.(result);
      }
    };

    worker.onerror = (err) => {
      if (myId !== requestId || disposed) return;
      cancel();
      onError?.(err);
    };

    worker.postMessage('uci');
  }

  function dispose() {
    disposed = true;
    cancel();
    sessionCache.clear();
  }

  return {
    evaluatePosition,
    cancel,
    dispose
  };
}
