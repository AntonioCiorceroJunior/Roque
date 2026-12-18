const STOCKFISH_WORKER_URL = './node_modules/stockfish/src/stockfish-17.1-lite-single-03e3232.js';
export const MATE_SCORE = 10000;

export function scoreToCp(type, value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  if (type === 'mate') {
    if (n === 0) return 0;
    return Math.sign(n) * (MATE_SCORE - Math.min(999, Math.abs(n)));
  }
  return n;
}

export function parseUciInfo(line, turn = 'w') {
  if (typeof line !== 'string' || !line.startsWith('info ')) return null;
  const scoreMatch = line.match(/\bscore (cp|mate) (-?\d+)/);
  if (!scoreMatch) return null;
  const pvMatch = line.match(/\bpv\s+([a-h][1-8][a-h][1-8][qrbn]?(?:\s+[a-h][1-8][a-h][1-8][qrbn]?)*)/);
  if (!pvMatch) return null;

  const pv = pvMatch[1].trim().split(/\s+/);
  const move = pv[0];
  if (!move) return null;

  const depthMatch = line.match(/\bdepth (\d+)/);
  const multipvMatch = line.match(/\bmultipv (\d+)/);
  const scoreType = scoreMatch[1];
  const scoreValue = Number(scoreMatch[2]);
  const cp = scoreToCp(scoreType, scoreValue);
  const whiteCp = (turn === 'w' ? 1 : -1) * cp;
  const bound = line.includes(' upperbound')
    ? 'upperbound'
    : line.includes(' lowerbound')
      ? 'lowerbound'
      : null;

  return {
    move,
    pv,
    depth: depthMatch ? Number(depthMatch[1]) : 0,
    multipv: multipvMatch ? Number(multipvMatch[1]) : 1,
    scoreType,
    scoreValue,
    cp,
    whiteCp,
    mate: scoreType === 'mate' ? scoreValue : null,
    bound
  };
}

function shouldReplaceEntry(prev, next) {
  if (!prev) return true;
  if (next.depth > prev.depth) return !next.bound || Boolean(prev.bound);
  if (next.depth === prev.depth) {
    if (prev.bound && !next.bound) return true;
    if (!prev.bound && next.bound) return false;
    return true;
  }
  return Boolean(prev.bound) && !next.bound;
}

function createAbortError() {
  const err = new Error('Busca cancelada');
  err.name = 'AbortError';
  return err;
}

function sanitizeUciList(list, limit = 6) {
  if (!Array.isArray(list) || !list.length) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const uci = String(item || '').trim().toLowerCase();
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) continue;
    if (seen.has(uci)) continue;
    seen.add(uci);
    out.push(uci);
    if (out.length >= limit) break;
  }
  return out;
}

function createStockfishWorker(workerFactory) {
  if (typeof workerFactory === 'function') return workerFactory();
  if (typeof Worker !== 'function') {
    throw new Error('Worker indisponível neste ambiente');
  }
  return new Worker(STOCKFISH_WORKER_URL);
}

export async function best(fen, level = 20, depth = 12, analysis = false) {
  return new Promise((resolve, reject) => {
    let worker;
    try {
      worker = createStockfishWorker(null);
    } catch (error) {
      reject(error);
      return;
    }

    const safeLevel = Math.max(0, Math.min(20, Math.round(Number(level) || 0)));
    const safeDepth = Math.max(1, Math.min(24, Math.round(Number(depth) || 12)));
    const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    const hardMs = safeDepth >= 14 ? 16000 : 10000;
    const softStopMs = safeDepth >= 14 ? 6500 : 8400;

    let cp = 0;
    let second;
    let depth1;
    let depth2;
    let settled = false;
    let searchStarted = false;

    const cleanup = () => {
      clearTimeout(timeout);
      clearTimeout(softTimer);
      if (worker) {
        worker.onmessage = null;
        worker.onerror = null;
        try { worker.terminate(); } catch {}
      }
    };

    const fail = (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };

    const done = (value) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(value);
    };

    const softTimer = setTimeout(() => {
      if (!settled && searchStarted) {
        try { worker.postMessage('stop'); } catch {}
      }
    }, softStopMs);

    const timeout = setTimeout(() => {
      fail(new Error('Timeout'));
    }, hardMs);

    worker.onmessage = (event) => {
      if (settled) return;
      const message = String(event?.data ?? '').trim();
      const score = message.match(/\bscore (cp|mate) (-?\d+)/);
      if (score) {
        const value = (turn === 'w' ? 1 : -1) * scoreToCp(score[1], score[2]);
        const depthNow = message.match(/depth (\d+)/)?.[1];
        if (message.includes('multipv 2 ')) {
          second = value;
          depth2 = depthNow;
        } else {
          cp = value;
          depth1 = depthNow;
        }
      }
      if (message === 'uciok') {
        if (analysis) worker.postMessage('setoption name MultiPV value 2');
        worker.postMessage(`setoption name Skill Level value ${safeLevel}`);
        worker.postMessage(`position fen ${fen}`);
        searchStarted = true;
        worker.postMessage(`go depth ${safeDepth}`);
      } else if (message.startsWith('bestmove')) {
        const move = message.split(/\s+/)[1];
        if (!move || move === '(none)') {
          fail(new Error('No legal move from engine'));
          return;
        }
        done(analysis ? { move, cp, second: depth1 === depth2 ? second : undefined } : move);
      }
    };

    worker.onerror = (error) => {
      fail(error instanceof Error ? error : new Error('Worker error'));
    };

    worker.postMessage('uci');
  });
}

export async function analyzeCandidates(fen, {
  multipv = 8,
  depth = 10,
  movetime = 550,
  skill = 20,
  extraMoves = [],
  extraDepth = 8,
  extraMovetime = 260,
  timeoutMs = 6500,
  signal = null,
  workerFactory = null
} = {}) {
  if (signal?.aborted) {
    throw createAbortError();
  }

  return new Promise((resolve, reject) => {
    let worker;
    try {
      worker = createStockfishWorker(workerFactory);
    } catch (error) {
      reject(error);
      return;
    }

    const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    const safeMultipv = Math.max(1, Math.min(20, Math.round(Number(multipv) || 8)));
    const safeDepth = Math.max(1, Math.min(20, Math.round(Number(depth) || 10)));
    const safeSkill = Math.max(0, Math.min(20, Math.round(Number(skill) || 20)));
    const safeMovetime = Math.max(80, Math.min(8000, Math.round(Number(movetime) || 550)));
    const safeExtraDepth = Math.max(1, Math.min(safeDepth, Math.round(Number(extraDepth) || 8)));
    const safeExtraMovetime = Math.max(0, Math.min(2500, Math.round(Number(extraMovetime) || 0)));
    const safeTimeout = Math.max(safeMovetime + safeExtraMovetime + 1800, Math.round(Number(timeoutMs) || 6500));
    const extras = sanitizeUciList(extraMoves, 6);

    const rootByMove = new Map();
    const extraByMove = new Map();
    let phase = 'init';
    let rootBestMove = '';
    let settled = false;
    let budgetTimer = null;

    // Retain the last complete MultiPV iteration instead of stale root candidates.
    const currentPV = new Map();
    let completePV = [];
    const buildResult = () => {
      if (completePV.length && !extraByMove.size) {
        rootByMove.clear();
        for (const line of completePV) rootByMove.set(line.move, line);
      }
      const merged = new Map();
      for (const [mv, info] of rootByMove.entries()) {
        merged.set(mv, { ...info, source: 'root' });
      }
      for (const [mv, info] of extraByMove.entries()) {
        const existing = merged.get(mv);
        if (!existing || (existing.bound && !info.bound) || info.depth > existing.depth) {
          merged.set(mv, { ...info, source: existing ? 'root' : 'extra' });
        }
      }
      const candidates = [...merged.values()].sort((a, b) =>
        b.cp - a.cp || b.depth - a.depth || a.multipv - b.multipv
      );
      const bestCand = candidates[0] || null;
      const maxDepth = candidates.reduce((acc, c) => Math.max(acc, c.depth || 0), 0);
      return {
        fen,
        turn,
        bestMove: bestCand?.move || rootBestMove || '',
        bestCp: bestCand?.cp ?? 0,
        bestMate: bestCand?.mate ?? null,
        depth: maxDepth,
        candidates,
        byMove: new Map(candidates.map(c => [c.move, c]))
      };
    };

    const cleanup = () => {
      clearTimeout(hardTimer);
      clearTimeout(budgetTimer);
      if (signal && onAbort) {
        try { signal.removeEventListener('abort', onAbort); } catch {}
      }
      if (worker) {
        worker.onmessage = null;
        worker.onerror = null;
        try { worker.terminate(); } catch {}
      }
    };

    const finishResolve = () => {
      if (settled) return;
      settled = true;
      const result = buildResult();
      cleanup();
      if (!result.candidates.length && !result.bestMove) {
        reject(new Error('Motor não retornou candidatos válidos'));
        return;
      }
      resolve(result);
    };

    const finishReject = (error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };

    const onAbort = () => {
      finishReject(createAbortError());
    };
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    const armBudget = (ms) => {
      clearTimeout(budgetTimer);
      budgetTimer = setTimeout(() => {
        if (!settled && (phase === 'root' || phase === 'extra')) {
          try { worker.postMessage('stop'); } catch {}
        }
      }, ms);
    };

    const hardTimer = setTimeout(() => {
      if (settled) return;
      if (rootByMove.size > 0 || rootBestMove) {
        finishResolve();
      } else {
        finishReject(new Error('Timeout na análise MultiPV'));
      }
    }, safeTimeout);

    const startRootSearch = () => {
      phase = 'root';
      worker.postMessage(`position fen ${fen}`);
      worker.postMessage(`go depth ${safeDepth}`);
      armBudget(safeMovetime);
    };

    const startExtraSearch = (missing) => {
      phase = 'extra';
      worker.postMessage(`setoption name MultiPV value ${missing.length}`);
      worker.postMessage(`position fen ${fen}`);
      worker.postMessage(`go depth ${safeExtraDepth} searchmoves ${missing.join(' ')}`);
      armBudget(safeExtraMovetime);
    };

    worker.onmessage = (event) => {
      if (settled) return;
      const message = String(event?.data ?? '').trim();
      if (!message) return;

      if (phase === 'init') {
        if (message === 'uciok') {
          worker.postMessage(`setoption name MultiPV value ${safeMultipv}`);
          worker.postMessage(`setoption name Skill Level value ${safeSkill}`);
          worker.postMessage('isready');
        } else if (message === 'readyok') {
          startRootSearch();
        }
        return;
      }

      if (message.startsWith('info ')) {
        const parsed = parseUciInfo(message, turn);
        if (!parsed) return;
        if (phase === 'root' && !parsed.bound) {
          if (parsed.multipv === 1) currentPV.clear();
          currentPV.set(parsed.multipv, parsed);
          if (currentPV.size === safeMultipv && [...currentPV.values()].every(c => c.depth === parsed.depth))
            completePV = [...currentPV.values()];
        }
        const targetMap = phase === 'root' ? rootByMove : extraByMove;
        const prev = targetMap.get(parsed.move);
        if (shouldReplaceEntry(prev, parsed)) {
          targetMap.set(parsed.move, parsed);
        }
        return;
      }

      if (message.startsWith('bestmove')) {
        clearTimeout(budgetTimer);
        const bm = message.split(/\s+/)[1];
        if (phase === 'root') {
          if (completePV.length) {
            rootByMove.clear();
            for (const line of completePV) rootByMove.set(line.move, line);
          }
          if (bm && bm !== '(none)') rootBestMove = bm;
          const missing = safeExtraMovetime > 0
            ? extras.filter(mv => !rootByMove.has(mv))
            : [];
          if (missing.length > 0 && !signal?.aborted) {
            startExtraSearch(missing);
          } else {
            finishResolve();
          }
        } else if (phase === 'extra') {
          finishResolve();
        }
      }
    };

    worker.onerror = (error) => {
      if (rootByMove.size > 0) {
        finishResolve();
      } else {
        finishReject(error instanceof Error ? error : new Error('Worker error'));
      }
    };

    worker.postMessage('uci');
  });
}
