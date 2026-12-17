import { Chess } from './node_modules/chess.js/dist/esm/chess.js';

export const PIECE_CP = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0
};

export function moveToUci(move) {
  if (!move) return '';
  if (typeof move === 'string') return move.trim().toLowerCase();
  return `${move.from}${move.to}${move.promotion || ''}`;
}

export function getFen4(fenOrGame) {
  const fen = typeof fenOrGame === 'string' ? fenOrGame : fenOrGame?.fen?.();
  if (!fen) return '';
  return fen.split(' ').slice(0, 4).join(' ');
}

export function legalMovesMap(game) {
  const map = new Map();
  for (const m of game.moves({ verbose: true })) {
    map.set(moveToUci(m), m);
  }
  return map;
}

export function isMateInOneMove(move) {
  return Boolean(move?.san && move.san.endsWith('#'));
}

function squareCoords(sq) {
  return [sq.charCodeAt(0) - 97, Number(sq[1]) - 1];
}

function findKingSquare(game, color) {
  const board = game.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = board[r][f];
      if (piece && piece.type === 'k' && piece.color === color) {
        return piece.square;
      }
    }
  }
  return null;
}

export function analyzeMoveTactics(fen, move) {
  if (isMateInOneMove(move)) {
    return {
      deliversMateIn1: true,
      allowsMateIn1: false,
      hangsQueen: false,
      hangsRook: false,
      hangsMinor: false,
      maxOppCaptureGain: 0,
      netMaterialLoss: 0,
      worstCapturedPiece: null
    };
  }

  const after = new Chess(fen);
  const applied = after.move({
    from: move.from,
    to: move.to,
    promotion: move.promotion
  });
  if (!applied) {
    return {
      deliversMateIn1: false,
      allowsMateIn1: false,
      hangsQueen: false,
      hangsRook: false,
      hangsMinor: false,
      maxOppCaptureGain: 0,
      netMaterialLoss: 0,
      worstCapturedPiece: null
    };
  }

  if (after.isCheckmate()) {
    return {
      deliversMateIn1: true,
      allowsMateIn1: false,
      hangsQueen: false,
      hangsRook: false,
      hangsMinor: false,
      maxOppCaptureGain: 0,
      netMaterialLoss: 0,
      worstCapturedPiece: null
    };
  }

  const oppMoves = after.moves({ verbose: true });
  let allowsMateIn1 = false;
  const bestCaptureByTarget = new Map();

  for (const reply of oppMoves) {
    if (reply.san.endsWith('#')) {
      allowsMateIn1 = true;
    }
    if (!reply.captured) continue;
    const victimVal = PIECE_CP[reply.captured] || 0;
    const attackerVal = reply.piece === 'k' ? 1000 : (PIECE_CP[reply.piece] || 0);
    const prev = bestCaptureByTarget.get(reply.to);
    if (!prev || attackerVal < prev.attackerVal) {
      bestCaptureByTarget.set(reply.to, { reply, victimVal, attackerVal });
    }
  }

  const myGain = (PIECE_CP[applied.captured] || 0)
    + (applied.promotion ? Math.max(0, (PIECE_CP[applied.promotion] || 0) - PIECE_CP.p) : 0);

  let maxOppCaptureGain = 0;
  let worstCapturedPiece = null;
  let hangsQueen = false;
  let hangsRook = false;
  let hangsMinor = false;

  for (const { reply, victimVal } of bestCaptureByTarget.values()) {
    const oppPromoGain = reply.promotion ? Math.max(0, (PIECE_CP[reply.promotion] || 0) - PIECE_CP.p) : 0;
    let oppGain = victimVal + oppPromoGain;

    if (victimVal >= PIECE_CP.p) {
      const afterCap = new Chess(reply.after);
      const recaptures = afterCap.moves({ verbose: true }).filter(m => m.to === reply.to);
      if (recaptures.length > 0) {
        const oppPieceVal = PIECE_CP[reply.promotion || reply.piece] || 0;
        const canRecaptureWithNonKing = recaptures.some(m => m.piece !== 'k');
        if (reply.piece === 'k' && !canRecaptureWithNonKing) {
          oppGain = victimVal + oppPromoGain;
        } else {
          oppGain = Math.max(0, victimVal + oppPromoGain - oppPieceVal);
        }
      }
    }

    const netLoss = oppGain - myGain;
    if (oppGain > maxOppCaptureGain) {
      maxOppCaptureGain = oppGain;
      worstCapturedPiece = reply.captured;
    }
    if (reply.captured === 'q' && netLoss >= 380) hangsQueen = true;
    if (reply.captured === 'r' && netLoss >= 240) hangsRook = true;
    if ((reply.captured === 'n' || reply.captured === 'b') && netLoss >= 210) hangsMinor = true;
  }

  return {
    deliversMateIn1: false,
    allowsMateIn1,
    hangsQueen,
    hangsRook,
    hangsMinor,
    maxOppCaptureGain,
    netMaterialLoss: Math.max(0, maxOppCaptureGain - myGain),
    worstCapturedPiece
  };
}

export function moveStyleFeatures(game, move, tactics = null) {
  const oppColor = move.color === 'w' ? 'b' : 'w';
  const oppKingSq = findKingSquare(game, oppColor);
  let isKingAttack = false;
  if (oppKingSq && move.piece !== 'k') {
    const [kf, kr] = squareCoords(oppKingSq);
    const [tf, tr] = squareCoords(move.to);
    const [ff, fr] = squareCoords(move.from);
    const distTo = Math.max(Math.abs(kf - tf), Math.abs(kr - tr));
    const distFrom = Math.max(Math.abs(kf - ff), Math.abs(kr - fr));
    isKingAttack = distTo <= 2 && distTo < distFrom;
  }

  const isCheck = move.san.includes('+') || move.san.includes('#');
  const isCapture = Boolean(move.captured);
  const myGain = PIECE_CP[move.captured] || 0;
  const isGoodCapture = isCapture && (myGain >= (PIECE_CP[move.piece] || 0) || (tactics ? tactics.netMaterialLoss <= 50 : true));
  const isCastle = move.san === 'O-O' || move.san === 'O-O-O';
  const isCenter = /^[de][45]$/.test(move.to);
  const isExtendedCenter = /^[cdef][3456]$/.test(move.to);
  const isDevelop = (!isCapture && 'nb'.includes(move.piece) && /^[18]$/.test(move.from)) || isCastle;
  const isQueenTrade = move.piece === 'q' && move.captured === 'q';
  const isRookFile = move.piece === 'r' && /^[cdef]/.test(move.to);
  const isPawnPush = move.piece === 'p' && !isCapture && /^[cdef][45]$/.test(move.to);

  return {
    isCheck,
    isCapture,
    isGoodCapture,
    isCastle,
    isCenter,
    isExtendedCenter,
    isDevelop,
    isQueenTrade,
    isKingAttack,
    isRookFile,
    isPawnPush,
    isPromotion: Boolean(move.promotion)
  };
}

export function safeHeuristicMove(game, { style = 0, rng = null } = {}) {
  const moves = game.moves({ verbose: true });
  if (!moves.length) return null;
  if (moves.length === 1) return moveToUci(moves[0]);

  const fen = game.fen();
  const ply = game.history().length;
  const analyzed = moves.map(move => {
    const tactics = analyzeMoveTactics(fen, move);
    const features = moveStyleFeatures(game, move, tactics);
    return { move, uci: moveToUci(move), tactics, features };
  });

  const mateNow = analyzed.find(item => item.tactics.deliversMateIn1);
  if (mateNow) return mateNow.uci;

  const nonMateAllowed = analyzed.filter(item => !item.tactics.allowsMateIn1);
  const pool = nonMateAllowed.length ? nonMateAllowed : analyzed;

  const scored = pool.map(item => {
    const { move, tactics, features } = item;
    let score = 0;

    if (tactics.hangsQueen) score -= 950;
    if (tactics.hangsRook) score -= 540;
    if (tactics.hangsMinor) score -= 280;
    score -= tactics.netMaterialLoss * 1.35;

    if (move.captured) {
      const capVal = PIECE_CP[move.captured] || 0;
      const myVal = PIECE_CP[move.piece] || 0;
      score += capVal * 0.85 - myVal * 0.12;
    }

    if (move.promotion) {
      score += move.promotion === 'q' ? 680 : (PIECE_CP[move.promotion] || 0) * 0.6;
    }

    if (features.isCastle) score += 75;
    if (features.isDevelop && ply < 20) score += 48;
    if (features.isCenter) score += 36;
    else if (features.isExtendedCenter && move.piece !== 'k') score += 14;

    if (features.isCheck && tactics.netMaterialLoss <= 0) score += 22;
    if (move.piece === 'k' && !features.isCastle && ply < 24) score -= 50;
    if (move.piece === 'q' && !move.captured && ply < 10) score -= 24;
    if (move.piece === 'r' && !move.captured && !features.isRookFile && ply < 14) score -= 22;
    if (move.piece === 'p' && /^[ah]/.test(move.from) && ply < 14) score -= 18;

    const styleMatch = [
      false,
      features.isCheck,
      features.isGoodCapture,
      features.isCenter,
      features.isDevelop
    ][style] || false;
    if (styleMatch && tactics.netMaterialLoss <= 0) {
      score += 12;
    }

    return { ...item, score };
  });

  scored.sort((a, b) => b.score - a.score);

  if (typeof rng === 'function') {
    const topScore = scored[0].score;
    const nearBest = scored.filter(item => topScore - item.score <= 15).slice(0, 3);
    if (nearBest.length > 1) {
      const idx = Math.min(nearBest.length - 1, Math.floor(Math.max(0, Math.min(0.999999, rng())) * nearBest.length));
      return nearBest[idx].uci;
    }
  }

  return scored[0].uci;
}
