import { analyzeCandidates as defaultAnalyzeCandidates, best as defaultBest } from './engine.mjs';
import {
  calibrationForProfile,
  chooseMove as defaultChooseMove,
  inspectProfile,
  pickWeighted
} from './strength.mjs';
import {
  analyzeMoveTactics,
  getFen4,
  isMateInOneMove,
  legalMovesMap,
  moveToUci,
  safeHeuristicMove
} from './strength-tactics.mjs';
import { styleCandidates as defaultStyleCandidates } from './style-book.mjs';

const BEST_REPERTOIRE_MAX_LOSS_CP = 60;
const BEST_REPERTOIRE_HANG_LOSS_CP = 45;
const MATE_SCORE = 10000;

let playersBookPromise = null;
let circuitBookPromise;

async function loadCircuitBook() {
  circuitBookPromise ??= import('./duel-book.json', { with: { type: 'json' } })
    .then(mod => mod.default).catch(error => { circuitBookPromise = null; throw error; });
  return circuitBookPromise;
}

async function loadDefaultPlayersBook() {
  if (!playersBookPromise) {
    playersBookPromise = import('./players-book.json', { with: { type: 'json' } })
      .then(mod => (mod && typeof mod === 'object' ? (mod.default || mod) : {}))
      .catch(() => ({}));
  }
  return playersBookPromise;
}

function createAbortError(message = 'Busca cancelada') {
  const err = new Error(message);
  err.name = 'AbortError';
  return err;
}

function isAbortError(err) {
  return Boolean(err && (err.name === 'AbortError' || /cancel/i.test(String(err.message || ''))));
}

function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw createAbortError();
  }
}

function compareUci(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareHistoryCandidates(a, b) {
  return b.count - a.count || compareUci(a.uci, b.uci);
}

export function normalizeDuelMode(mode) {
  const normalized = String(mode || 'frequent').trim().toLowerCase();
  if (normalized === 'varied' || normalized === 'best' || normalized === 'frequent') {
    return normalized;
  }
  return 'frequent';
}

function sideToMoveCp(entry, turn) {
  if (!entry || typeof entry !== 'object') return null;
  if (typeof entry.cp === 'number' && Number.isFinite(entry.cp)) {
    return entry.cp;
  }
  if (typeof entry.whiteCp === 'number' && Number.isFinite(entry.whiteCp)) {
    return (turn === 'b' ? -1 : 1) * entry.whiteCp;
  }
  if (typeof entry.mate === 'number' && Number.isFinite(entry.mate)) {
    if (entry.mate === 0) return 0;
    return Math.sign(entry.mate) * (MATE_SCORE - Math.min(999, Math.abs(entry.mate)));
  }
  return null;
}

function extractEvaluatedMoves(analysis, fen, turn, legal, tacticsByUci) {
  const evalByMove = new Map();
  if (!analysis || typeof analysis !== 'object') return evalByMove;

  const addEntry = (rawEntry, fallbackMove = '') => {
    if (!rawEntry || rawEntry.bound || typeof rawEntry !== 'object') return;
    const uci = moveToUci(rawEntry.move || fallbackMove);
    if (!uci || !legal.has(uci)) return;
    const cp = sideToMoveCp(rawEntry, turn);
    if (cp == null) return;
    const mate = rawEntry.mate != null && Number.isFinite(Number(rawEntry.mate))
      ? Number(rawEntry.mate)
      : null;
    const depth = Number.isFinite(Number(rawEntry.depth)) ? Number(rawEntry.depth) : 0;

    const prev = evalByMove.get(uci);
    if (prev && prev.depth >= depth) return;

    const tactics = tacticsByUci.get(uci) || analyzeMoveTactics(fen, legal.get(uci));
    tacticsByUci.set(uci, tactics);

    evalByMove.set(uci, { uci, cp, mate, depth, tactics });
  };

  if (Array.isArray(analysis.candidates)) {
    for (const entry of analysis.candidates) {
      addEntry(entry);
    }
  }

  if (analysis.byMove instanceof Map) {
    for (const [mv, entry] of analysis.byMove.entries()) {
      addEntry(entry, mv);
    }
  } else if (analysis.byMove && typeof analysis.byMove === 'object') {
    for (const [mv, entry] of Object.entries(analysis.byMove)) {
      addEntry(entry, mv);
    }
  }

  // Exclui avaliações rasas abandonadas durante o aprofundamento da busca.
  const minDepth = Math.min(9, Math.max(0, ...Array.from(evalByMove.values(), e => e.depth)) - 2);
  for (const [uci, entry] of evalByMove) if (entry.depth < minDepth) evalByMove.delete(uci);
  return evalByMove;
}

function isStrongRepertoireMove(candEval, bestEngine) {
  if (!candEval || !bestEngine) return false;
  if (bestEngine.mate != null && bestEngine.mate > 0 && !(candEval.mate != null && candEval.mate > 0)) {
    return false;
  }
  if (candEval.mate != null && candEval.mate < 0 && !(bestEngine.mate != null && bestEngine.mate < 0)) {
    return false;
  }
  const loss = Math.max(0, bestEngine.cp - candEval.cp);
  if (loss > BEST_REPERTOIRE_MAX_LOSS_CP) return false;
  if ((candEval.tactics.hangsQueen || candEval.tactics.hangsRook) && loss >= BEST_REPERTOIRE_HANG_LOSS_CP) {
    return false;
  }
  return true;
}

function boostProfileForBestMode(profile, info) {
  if (!Array.isArray(profile) || info.kind !== 'legend') return profile;
  const copy = [...profile];
  copy[1] = Math.max(info.elo || 2400, 2750);
  copy[2] = 20;
  copy[3] = Math.max(info.depth || 12, 14);
  return copy;
}

function mapStrengthSource(decision) {
  if (!decision || typeof decision !== 'object') return 'fallback';
  if (decision.source === 'forced') return 'forced';
  if (decision.fallback || decision.degraded) return 'fallback';
  if (decision.source === 'players-book') return 'history';
  if (decision.source === 'style-book') return 'style';
  if (
    decision.source === 'legend-engine' ||
    decision.source === 'engine-stockfish' ||
    decision.source === 'engine-maia' ||
    decision.source === 'stockfish-multipv'
  ) {
    return 'engine';
  }
  return 'fallback';
}

export function lookupDuelHistory(game, id, playersBook, legalMap = null) {
  const empty = { candidates: [], byMove: new Map(), total: 0, games: 0 };
  if (!id || !playersBook || typeof playersBook !== 'object') return empty;

  const normalizedId = String(id).trim().toLowerCase();
  if (!normalizedId || !Object.prototype.hasOwnProperty.call(playersBook, normalizedId)) {
    return empty;
  }

  const entry = playersBook[normalizedId];
  if (!entry || typeof entry !== 'object') return empty;

  const rawGames = Number(entry.games);
  const games = Number.isFinite(rawGames) && rawGames > 0 ? rawGames : 0;

  const positions = entry.positions;
  if (!positions || typeof positions !== 'object') {
    return { candidates: [], byMove: new Map(), total: 0, games };
  }

  const fen4 = getFen4(game);
  if (!fen4 || !Object.prototype.hasOwnProperty.call(positions, fen4)) {
    return { candidates: [], byMove: new Map(), total: 0, games };
  }

  const posMoves = positions[fen4];
  if (!posMoves || typeof posMoves !== 'object') {
    return { candidates: [], byMove: new Map(), total: 0, games };
  }

  const legal = legalMap || legalMovesMap(game);
  const turn = typeof game.turn === 'function' ? game.turn() : (fen4.split(' ')[1] === 'b' ? 'b' : 'w');
  const byMove = new Map();
  let total = 0;

  for (const [rawUci, rawCount] of Object.entries(posMoves)) {
    const uci = String(rawUci || '').trim().toLowerCase();
    const count = Number(rawCount);
    if (!Number.isFinite(count) || count <= 0) continue;
    const moveObj = legal.get(uci);
    if (!moveObj || moveObj.color !== turn) continue;

    const existing = byMove.get(uci);
    if (existing) {
      existing.count += count;
      existing.weight += count;
    } else {
      byMove.set(uci, { uci, count, weight: count, moveObj });
    }
    total += count;
  }

  const candidates = [...byMove.values()].sort(compareHistoryCandidates);
  return { candidates, byMove, total, games };
}

export function createDuelChooser(deps = {}) {
  const {
    getPlayersBook = loadDefaultPlayersBook,
    playersBook = undefined,
    analyzeCandidates: analyzeCandidatesFn = defaultAnalyzeCandidates,
    best: bestFn = defaultBest,
    styleCandidates: styleCandidatesFn = defaultStyleCandidates,
    chooseMove: chooseMoveFn = defaultChooseMove
  } = deps;

  return async function chooseDuelMoveBound(
    game,
    profile,
    { mode = 'frequent', signal, rng = Math.random } = {}
  ) {
    throwIfAborted(signal);

    if (!game || typeof game.fen !== 'function' || typeof game.moves !== 'function') {
      return null;
    }
    if (typeof game.isGameOver === 'function' && game.isGameOver()) {
      return null;
    }

    const legal = legalMovesMap(game);
    if (legal.size === 0) {
      return null;
    }

    const info = inspectProfile(profile);
    const normalizedMode = normalizeDuelMode(mode);
    const fen = game.fen();
    const turn = typeof game.turn === 'function' ? game.turn() : (fen.split(' ')[1] === 'b' ? 'b' : 'w');

    let book = null;
    if (info.kind === 'legend' && info.id) {
      throwIfAborted(signal);
      book = playersBook !== undefined ? playersBook
        : info.meta.rosterOnly && getPlayersBook === loadDefaultPlayersBook
          ? await loadCircuitBook() : await getPlayersBook();
      throwIfAborted(signal);
    }

    const historyInfo = lookupDuelHistory(game, info.id, book, legal);

    // Único lance legal: evita custo desnecessário do motor
    if (legal.size === 1) {
      const onlyUci = [...legal.keys()][0];
      const histCand = historyInfo.byMove.get(onlyUci);
      return {
        move: onlyUci,
        source: 'forced',
        count: histCand ? histCand.count : 0,
        total: historyInfo.total,
        games: historyInfo.games
      };
    }

    // Garantia tática 1: jogar mate em 1 sempre que disponível
    const mateInOneMoves = [];
    for (const [uci, moveObj] of legal.entries()) {
      if (isMateInOneMove(moveObj)) {
        mateInOneMoves.push(uci);
      }
    }
    if (mateInOneMoves.length > 0) {
      mateInOneMoves.sort(compareUci);
      const historyMates = mateInOneMoves
        .map(uci => historyInfo.byMove.get(uci))
        .filter(Boolean)
        .sort(compareHistoryCandidates);

      if (historyMates.length > 0) {
        const chosen = historyMates[0];
        return {
          move: chosen.uci,
          source: 'history',
          count: chosen.count,
          total: historyInfo.total,
          games: historyInfo.games
        };
      }

      return {
        move: mateInOneMoves[0],
        source: 'forced',
        count: 0,
        total: historyInfo.total,
        games: historyInfo.games
      };
    }

    // Repertório histórico em players-book.json
    const tacticsByUci = new Map();
    if (historyInfo.candidates.length > 0) {
      const analyzedHistory = historyInfo.candidates.map(cand => {
        const tactics = analyzeMoveTactics(fen, cand.moveObj);
        tacticsByUci.set(cand.uci, tactics);
        return { ...cand, tactics };
      });

      const safeHistory = analyzedHistory.filter(c => !c.tactics.allowsMateIn1);
      let historyPool = safeHistory;

      if (historyPool.length === 0) {
        const hasSafeLegalMove = [...legal.entries()].some(([uci, moveObj]) => {
          const tactics = tacticsByUci.get(uci) || analyzeMoveTactics(fen, moveObj);
          tacticsByUci.set(uci, tactics);
          return !tactics.allowsMateIn1;
        });
        if (!hasSafeLegalMove) {
          historyPool = analyzedHistory;
        }
      }

      if (historyPool.length > 0) {
        if (normalizedMode === 'frequent') {
          const chosen = historyPool[0];
          return {
            move: chosen.uci,
            source: 'history',
            count: chosen.count,
            total: historyInfo.total,
            games: historyInfo.games
          };
        }

        if (normalizedMode === 'varied') {
          const chosen = pickWeighted(historyPool, rng) || historyPool[0];
          return {
            move: chosen.uci,
            source: 'history',
            count: chosen.count,
            total: historyInfo.total,
            games: historyInfo.games
          };
        }

        // Modo 'best': comparar candidatas do repertório via Stockfish local (analyzeCandidates)
        const cal = calibrationForProfile(info);
        const extraMoves = historyPool.slice(0, 6).map(c => c.uci);
        const searchDepth = Math.max(10, Math.min(16, cal.searchDepth));
        const movetime = Math.max(450, Math.min(1400, cal.movetime));
        const multipv = Math.max(4, Math.min(6, cal.multipv));
        const extraDepth = Math.max(8, Math.min(12, searchDepth - 2));
        const extraMovetime = extraMoves.length ? Math.max(260, cal.extraMovetime) : 0;

        let analysis = null;
        if (typeof analyzeCandidatesFn === 'function') {
          throwIfAborted(signal);
          try {
            analysis = await analyzeCandidatesFn(fen, {
              multipv,
              depth: searchDepth,
              movetime,
              skill: 20,
              extraMoves,
              extraDepth,
              extraMovetime,
              signal
            });
          } catch (err) {
            if (isAbortError(err) || signal?.aborted) {
              throw isAbortError(err) ? err : createAbortError();
            }
            analysis = null;
          }
          throwIfAborted(signal);
        }

        const evalByMove = extractEvaluatedMoves(analysis, fen, turn, legal, tacticsByUci);
        if (evalByMove.size > 0) {
          const allEvaluated = [...evalByMove.values()];
          const safeEvaluated = allEvaluated.filter(e => !e.tactics.allowsMateIn1 && e.mate !== -1);
          const enginePool = safeEvaluated.length > 0 ? safeEvaluated : allEvaluated;
          enginePool.sort((a, b) => b.cp - a.cp || b.depth - a.depth || compareUci(a.uci, b.uci));

          const bestEngine = enginePool[0];
          const strongHistory = historyPool
            .map(cand => ({ cand, evalInfo: evalByMove.get(cand.uci) }))
            .filter(item => {
              if (!item.evalInfo) return false;
              if (safeEvaluated.length > 0 && (item.evalInfo.tactics.allowsMateIn1 || item.evalInfo.mate === -1)) {
                return false;
              }
              return isStrongRepertoireMove(item.evalInfo, bestEngine);
            })
            .sort((a, b) =>
              b.evalInfo.cp - a.evalInfo.cp ||
              b.cand.count - a.cand.count ||
              compareUci(a.cand.uci, b.cand.uci)
            );

          if (strongHistory.length > 0) {
            const chosen = strongHistory[0].cand;
            return {
              move: chosen.uci,
              source: 'history',
              count: chosen.count,
              total: historyInfo.total,
              games: historyInfo.games
            };
          }

          const engineHistCand = historyInfo.byMove.get(bestEngine.uci);
          return {
            move: bestEngine.uci,
            source: 'engine',
            count: engineHistCand ? engineHistCand.count : 0,
            total: historyInfo.total,
            games: historyInfo.games
          };
        }

        // Fallback caso o motor não tenha conseguido avaliar candidatas no modo 'best'
        const fallbackHist = historyPool[0];
        return {
          move: fallbackHist.uci,
          source: 'fallback',
          count: fallbackHist.count,
          total: historyInfo.total,
          games: historyInfo.games
        };
      }
    }

    // Sem histórico utilizável: delega a chooseMove de strength.mjs com book vazio
    const effectiveProfile = normalizedMode === 'best'
      ? boostProfileForBestMode(profile, info)
      : profile;
    const effectiveRng = normalizedMode === 'best' ? () => 0 : rng;

    throwIfAborted(signal);
    let decision = null;
    try {
      decision = await chooseMoveFn(game, effectiveProfile, {
        rating: info.elo,
        predict: null,
        analyzeCandidates: analyzeCandidatesFn,
        best: bestFn,
        playersBook: {},
        styleCandidates: styleCandidatesFn,
        rng: effectiveRng,
        signal
      });
    } catch (err) {
      if (isAbortError(err) || signal?.aborted) {
        throw isAbortError(err) ? err : createAbortError();
      }
      decision = null;
    }
    throwIfAborted(signal);

    const chosenUci = moveToUci(decision?.move);
    if (chosenUci && legal.has(chosenUci)) {
      const histCand = historyInfo.byMove.get(chosenUci);
      return {
        move: chosenUci,
        source: mapStrengthSource(decision),
        count: histCand ? histCand.count : 0,
        total: historyInfo.total,
        games: historyInfo.games
      };
    }

    const fallbackMove = safeHeuristicMove(game, { style: info.style, rng: effectiveRng }) || [...legal.keys()][0];
    const histCand = historyInfo.byMove.get(fallbackMove);
    return {
      move: fallbackMove,
      source: 'fallback',
      count: histCand ? histCand.count : 0,
      total: historyInfo.total,
      games: historyInfo.games
    };
  };
}



export async function chooseDuelMove(
  game,
  profile,
  { mode = 'frequent', signal, rng = Math.random, remainingMs = Infinity } = {}
) {
  let gapCp = 0;
  const budget = Math.max(80, Math.floor(remainingMs / 32));
  const choose = createDuelChooser({
    analyzeCandidates: async (fen, opts) => {
      const report = await defaultAnalyzeCandidates(fen, {
      ...opts, movetime: Math.min(opts.movetime, budget),
      extraMovetime: budget < 350 ? 0 : Math.min(opts.extraMovetime || 0, Math.floor(budget / 4))
      });
      const [first, second] = report.candidates.filter(c => c.source === 'root' && !c.bound);
      if (second && first.depth === second.depth) gapCp = Math.max(0, first.cp - second.cp);
      return report;
    }
  });
  const decision = await choose(game, profile, { mode, signal, rng });
  return decision && gapCp ? { ...decision, gapCp, critical: gapCp >= 150 } : decision;
}
