import { Chess } from './node_modules/chess.js/dist/esm/chess.js';

export function computeLegalDests(chess) {
  const dests = new Map();
  if (!chess || chess.isGameOver()) return dests;
  for (const m of chess.moves({ verbose: true })) {
    let list = dests.get(m.from);
    if (!list) {
      list = [];
      dests.set(m.from, list);
    }
    if (!list.includes(m.to)) list.push(m.to);
  }
  return dests;
}

export function describeTerminalState(chess) {
  if (!chess || !chess.isGameOver()) {
    return { ending: '', label: '', detail: '', reason: '' };
  }
  if (chess.isCheckmate()) {
    const winner = chess.turn() === 'w' ? 'b' : 'w';
    const winnerLabel = winner === 'w' ? 'Brancas' : 'Pretas';
    return {
      ending: winner,
      label: `Xeque-mate · ${winnerLabel}`,
      detail: `${winnerLabel} vencem por xeque-mate nesta sequência hipotética.`,
      reason: 'checkmate'
    };
  }
  if (chess.isStalemate()) {
    return {
      ending: 'draw',
      label: 'Empate por afogamento',
      detail: 'O lado da vez não tem lances legais e o rei não está em xeque.',
      reason: 'stalemate'
    };
  }
  if (chess.isThreefoldRepetition()) {
    return {
      ending: 'draw',
      label: 'Empate por repetição',
      detail: 'A mesma posição se repetiu três vezes nesta sequência.',
      reason: 'repetition'
    };
  }
  if (chess.isInsufficientMaterial()) {
    return {
      ending: 'draw',
      label: 'Empate por material insuficiente',
      detail: 'Nenhum dos lados possui material suficiente para aplicar xeque-mate.',
      reason: 'insufficient'
    };
  }
  const fifty = typeof chess.isDrawByFiftyMoves === 'function' && chess.isDrawByFiftyMoves();
  if (fifty) {
    return {
      ending: 'draw',
      label: 'Empate pela regra dos 50 lances',
      detail: 'Foram 50 lances sem captura nem avanço de peão.',
      reason: 'fifty-moves'
    };
  }
  return {
    ending: 'draw',
    label: 'Empate',
    detail: 'Posição empatada pelas regras do xadrez.',
    reason: 'draw'
  };
}

export function createVariationState(baseFen, opts = {}) {
  const initialChess = new Chess(baseFen);
  const canonicalBaseFen = initialChess.fen();
  const originPly = Number.isInteger(opts.originPly) && opts.originPly >= 0 ? opts.originPly : 0;
  const originMove = opts.originMove || null;
  const originLastMove = Array.isArray(opts.originLastMove) && opts.originLastMove.length === 2
    ? [...opts.originLastMove]
    : (originMove?.from && originMove?.to ? [originMove.from, originMove.to] : undefined);

  let orientation = opts.orientation === 'black' ? 'black' : 'white';
  let chess = new Chess(canonicalBaseFen);
  let moves = [];
  let cursor = 0;

  function rebuildTo(targetCursor) {
    const safe = Math.max(0, Math.min(targetCursor, moves.length));
    const fresh = new Chess(canonicalBaseFen);
    for (let i = 0; i < safe; i++) {
      const m = moves[i];
      fresh.move({ from: m.from, to: m.to, promotion: m.promotion });
    }
    chess = fresh;
    cursor = safe;
  }

  function needsPromotion(from, to) {
    if (!from || !to || chess.isGameOver()) return false;
    return chess.moves({ square: from, verbose: true }).some(m => m.to === to && Boolean(m.promotion));
  }

  function getSnapshot() {
    const turn = chess.turn();
    const inCheck = chess.inCheck();
    const isCheckmate = chess.isCheckmate();
    const isStalemate = chess.isStalemate();
    const isThreefoldRepetition = chess.isThreefoldRepetition();
    const isInsufficientMaterial = chess.isInsufficientMaterial();
    const isDrawByFiftyMoves = typeof chess.isDrawByFiftyMoves === 'function' && chess.isDrawByFiftyMoves();
    const isDraw = chess.isDraw();
    const isGameOver = chess.isGameOver();
    const terminal = describeTerminalState(chess);
    const currentMove = cursor > 0 ? moves[cursor - 1] : null;
    const lastMove = currentMove ? [currentMove.from, currentMove.to] : originLastMove;

    return {
      baseFen: canonicalBaseFen,
      fen: chess.fen(),
      turn,
      turnColor: turn === 'w' ? 'white' : 'black',
      orientation,
      inCheck,
      isCheckmate,
      isStalemate,
      isThreefoldRepetition,
      isInsufficientMaterial,
      isDrawByFiftyMoves,
      isDraw,
      isGameOver,
      ending: terminal.ending,
      endingLabel: terminal.label,
      endingDetail: terminal.detail,
      endingReason: terminal.reason,
      dests: computeLegalDests(chess),
      moves: moves.slice(),
      visibleMoves: moves.slice(0, cursor),
      cursor,
      moveCount: moves.length,
      currentMove,
      lastMove,
      originPly,
      originMove,
      canUndo: cursor > 0,
      canRedo: cursor < moves.length,
      canReset: moves.length > 0,
      isAtRoot: cursor === 0
    };
  }

  function play(from, to, promotion) {
    if (!from || !to || chess.isGameOver()) {
      return { ok: false, move: null, snapshot: getSnapshot() };
    }
    let applied = null;
    try {
      const spec = promotion ? { from, to, promotion } : { from, to };
      applied = chess.move(spec);
    } catch {
      applied = null;
    }
    if (!applied) {
      return { ok: false, move: null, snapshot: getSnapshot() };
    }
    if (cursor < moves.length) {
      moves = moves.slice(0, cursor);
    }
    moves.push(applied);
    cursor = moves.length;
    return { ok: true, move: applied, snapshot: getSnapshot() };
  }

  function undo() {
    if (cursor <= 0) return { changed: false, snapshot: getSnapshot() };
    rebuildTo(cursor - 1);
    return { changed: true, snapshot: getSnapshot() };
  }

  function redo() {
    if (cursor >= moves.length) return { changed: false, snapshot: getSnapshot() };
    const next = moves[cursor];
    try {
      chess.move({ from: next.from, to: next.to, promotion: next.promotion });
      cursor += 1;
    } catch {
      rebuildTo(cursor + 1);
    }
    return { changed: true, snapshot: getSnapshot() };
  }

  function jumpTo(targetCursor) {
    const safe = Math.max(0, Math.min(Number(targetCursor) || 0, moves.length));
    if (safe === cursor) return { changed: false, snapshot: getSnapshot() };
    rebuildTo(safe);
    return { changed: true, snapshot: getSnapshot() };
  }

  function reset() {
    if (!moves.length && cursor === 0) return { changed: false, snapshot: getSnapshot() };
    moves = [];
    cursor = 0;
    chess = new Chess(canonicalBaseFen);
    return { changed: true, snapshot: getSnapshot() };
  }

  function flipOrientation() {
    orientation = orientation === 'white' ? 'black' : 'white';
    return getSnapshot();
  }

  return {
    getSnapshot,
    needsPromotion,
    play,
    undo,
    redo,
    jumpTo,
    reset,
    flipOrientation
  };
}
