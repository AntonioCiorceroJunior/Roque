import book from './openings.json' with { type: 'json' };
import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import { best } from './engine.mjs';

const PIECE_VALUES = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const PIECE_NAMES_PT = { p: 'peão', n: 'cavalo', b: 'bispo', r: 'torre', q: 'dama', k: 'rei' };
const MATE_THRESHOLD = 9000;
const ANALYSIS_DEPTH = 12;
const CRITICAL_LABELS = new Set(['Imprecisão', 'Erro', 'Erro grave', 'Chance perdida']);

export function logisticSlope(rating = 800) {
  const numeric = rating === null || rating === undefined || rating === '' ? 800 : Number(rating);
  const clamped = Number.isFinite(numeric) ? Math.max(400, Math.min(2400, numeric)) : 800;
  const t = (clamped - 400) / 2000;
  return 0.0037 + 0.0005 * t;
}

export function expectedPoints(playerCp, rating = 800) {
  if (!Number.isFinite(playerCp)) return 0.5;
  if (playerCp >= MATE_THRESHOLD) return 1;
  if (playerCp <= -MATE_THRESHOLD) return 0;
  const k = logisticSlope(rating);
  return 1 / (1 + Math.exp(-k * playerCp));
}

function fenPositionKey(fen) {
  return String(fen || '').trim().split(/\s+/).slice(0, 4).join(' ');
}

function materialDiff(pos, color) {
  let diff = 0;
  for (const row of pos.board()) {
    for (const sq of row) {
      if (!sq) continue;
      const val = PIECE_VALUES[sq.type] || 0;
      diff += sq.color === color ? val : -val;
    }
  }
  return diff;
}

function attackerPieceTypes(pos, square, attackerColor) {
  return pos.attackers(square, attackerColor)
    .map(sq => pos.get(sq)?.type)
    .filter(Boolean);
}

function attackerValue(pieceType) {
  return pieceType === 'k' ? Infinity : (PIECE_VALUES[pieceType] || 0);
}

function isTrivialRecapture(m, beforePos, afterPos) {
  if (!m.captured) return false;
  const movedVal = m.piece === 'k' ? 0 : (PIECE_VALUES[m.piece] || 0);
  const capturedVal = PIECE_VALUES[m.captured] || 0;
  const oppCanRetake = afterPos.moves({ verbose: true }).some(r => r.to === m.to);
  const matBefore = materialDiff(beforePos, m.color);

  if (!oppCanRetake && (capturedVal >= 3 || m.piece === 'k' || m.piece === 'p')) {
    return true;
  }
  if (matBefore < 0 && capturedVal >= movedVal) {
    return true;
  }
  if (m.piece === 'p' && capturedVal >= 3) {
    return true;
  }
  return false;
}

function detectVoluntarySacrifice(m, beforePos, afterPos) {
  const movedVal = m.piece === 'k' ? 0 : (PIECE_VALUES[m.piece] || 0);
  if (movedVal < 3) return null;

  const capturedVal = m.captured ? (PIECE_VALUES[m.captured] || 0) : 0;
  const offered = movedVal - capturedVal;
  if (offered < 2) return null;

  const opp = m.color === 'w' ? 'b' : 'w';

  // Exige sacrifício voluntário: se a peça já estava sob ameaça real em m.from, precisa ter fuga segura
  if (beforePos.isAttacked(m.from, opp)) {
    const defendedBefore = beforePos.isAttacked(m.from, m.color);
    const attackersBefore = attackerPieceTypes(beforePos, m.from, opp);
    const threatenedByCheaper = attackersBefore.some(p => attackerValue(p) < movedVal);
    if (!defendedBefore || threatenedByCheaper) {
      const hasSafeRetreat = beforePos.moves({ verbose: true, square: m.from }).some(alt => {
        if (alt.to === m.to) return false;
        const altPos = new Chess(alt.after);
        if (!altPos.isAttacked(alt.to, opp)) return true;
        const altDefended = altPos.isAttacked(alt.to, m.color);
        const altAttackers = attackerPieceTypes(altPos, alt.to, opp);
        return altDefended && !altAttackers.some(p => attackerValue(p) < movedVal);
      });
      if (!hasSafeRetreat) return null;
    }
  }

  // O adversário precisa poder capturar legalmente a peça sacrificada em m.to
  const replies = afterPos.moves({ verbose: true }).filter(r => r.to === m.to);
  if (!replies.length) return null;

  let maxNetLoss = 0;
  for (const reply of replies) {
    const replyVal = attackerValue(reply.piece);
    const afterReplyPos = new Chess(reply.after);
    const retakes = afterReplyPos.moves({ verbose: true }).filter(x => x.to === m.to);

    let bestImmediateRecovery = 0;
    if (retakes.length > 0 && Number.isFinite(replyVal)) {
      for (const retake of retakes) {
        const retakeVal = retake.piece === 'k' ? 0 : (PIECE_VALUES[retake.piece] || 0);
        const afterRetakePos = new Chess(retake.after);
        const oppCanRecap = afterRetakePos.moves({ verbose: true }).some(y => y.to === m.to);
        if (!oppCanRecap || retakeVal <= replyVal) {
          bestImmediateRecovery = Math.max(bestImmediateRecovery, replyVal);
        }
      }
    }

    const netLoss = offered - bestImmediateRecovery;
    if (netLoss > maxNetLoss) maxNetLoss = netLoss;
  }

  if (maxNetLoss < 2) return null;

  return {
    piece: m.piece,
    captured: m.captured || null,
    offered,
    netLoss: maxNetLoss
  };
}

function buildBrilliantReason(sac, afterExp) {
  const name = PIECE_NAMES_PT[sac.piece] || 'peça';
  if (sac.captured === 'p') {
    return afterExp >= 0.68
      ? `Sacrifício voluntário de ${name} por peão que abre um ataque decisivo.`
      : `Sacrifício voluntário de ${name} por peão com compensação real na posição.`;
  }
  if (sac.captured) {
    return `Sacrifício voluntário de ${name} que gera iniciativa e compensação real.`;
  }
  return afterExp >= 0.68
    ? `Sacrifício voluntário de ${name} que desbloqueia um ataque forte.`
    : `Sacrifício voluntário de ${name} que mantém a posição sob forte pressão.`;
}

function makeResult(label, reason, loss, expectedLoss, forced = false) {
  return {
    label,
    reason,
    loss: Math.max(0, Math.round(Number.isFinite(loss) ? loss : 0)),
    expectedLoss: Math.max(0, Math.min(1, Number.isFinite(expectedLoss) ? expectedLoss : 0)),
    critical: CRITICAL_LABELS.has(label),
    forced: Boolean(forced)
  };
}

export async function evaluate(fen, depth = ANALYSIS_DEPTH) {
  const chess = new Chess(fen);
  if (chess.isGameOver()) {
    if (chess.isCheckmate()) {
      return { cp: chess.turn() === 'w' ? -10000 : 10000, move: '' };
    }
    return { cp: 0, move: '' };
  }
  return best(fen, 20, depth, true);
}

export function classify(m, before, after, prior, rating = 800) {
  const sign = m.color === 'w' ? 1 : -1;
  const beforeCp = Number.isFinite(before?.cp) ? before.cp : 0;
  const afterCp = Number.isFinite(after?.cp) ? after.cp : beforeCp;
  const secondCp = Number.isFinite(before?.second) ? before.second : null;
  const priorCp = Number.isFinite(prior?.cp) ? prior.cp : null;

  const beforePlayerCp = sign * beforeCp;
  const afterPlayerCp = sign * afterCp;
  const secondPlayerCp = secondCp !== null ? sign * secondCp : null;
  const priorPlayerCp = priorCp !== null ? sign * priorCp : null;

  const playedMove = m.lan || (m.from + m.to + (m.promotion || ''));
  const bestMove = typeof before?.move === 'string' ? before.move : '';

  const beforePos = new Chess(m.before);
  const afterPos = new Chess(m.after);
  const legalMoves = beforePos.moves({ verbose: true });
  const forced = legalMoves.length === 1;
  const isCheckmate = afterPos.isCheckmate();
  const isBestMove = Boolean((bestMove && playedMove === bestMove) || isCheckmate);

  const rawLoss = Math.max(0, Math.round(beforePlayerCp - afterPlayerCp));
  const beforeExp = expectedPoints(beforePlayerCp, rating);
  const afterExp = expectedPoints(afterPlayerCp, rating);
  const secondExp = secondPlayerCp !== null ? expectedPoints(secondPlayerCp, rating) : null;
  const priorExp = priorPlayerCp !== null ? expectedPoints(priorPlayerCp, rating) : null;
  const rawExpectedLoss = Math.max(0, beforeExp - afterExp);
  const effectiveExpectedLoss = isBestMove ? 0 : rawExpectedLoss;

  // 1. Única jogada legal: forçada, nunca erro nem ! automático
  if (forced) {
    return makeResult('Melhor lance', 'Única jogada legal', 0, 0, true);
  }

  // 2. Xeque-mate imediato: não vira livro nem ! banal
  if (isCheckmate) {
    return makeResult('Melhor lance', 'Aplica xeque-mate imediato.', 0, 0, false);
  }

  // Detecção de exceções críticas (impedem que teoria encubra falhas)
  const missedMate = !isBestMove
    && beforePlayerCp >= MATE_THRESHOLD
    && afterPlayerCp < MATE_THRESHOLD
    && afterExp >= 0.35
    && (rawExpectedLoss >= 0.05 || beforePlayerCp >= 9999);

  const opponentGift = priorExp !== null ? beforeExp - priorExp : 0;
  const missedPunishment = !isBestMove
    && priorExp !== null
    && opponentGift >= 0.12
    && beforeExp >= 0.65
    && rawExpectedLoss >= 0.10
    && afterExp >= 0.35
    && afterExp <= 0.62;

  const isMissedChance = missedMate || missedPunishment;

  // 3. Teoria de abertura conhecida sem encobrir exceções críticas
  const bookName = book[fenPositionKey(m.after)];
  const isBook = (
    bookName && bookName !== book[fenPositionKey(m.before)]
    && effectiveExpectedLoss < 0.05
    && !isMissedChance
    && afterExp >= 0.35
    && Math.abs(beforePlayerCp) < MATE_THRESHOLD
    && Math.abs(afterPlayerCp) < MATE_THRESHOLD
  );

  // 4. Genial (!!): sacrifício real voluntário, melhor ou quase, boa posição final e sem vitória trivial prévia
  const isBestOrNearBest = isBestMove || effectiveExpectedLoss < 0.02;
  const matBefore = materialDiff(beforePos, m.color);
  const hasTrivialPriorWin = (secondExp !== null ? secondExp >= 0.82 : beforeExp >= 0.85)
    || (matBefore >= 5 && (secondExp === null || secondExp >= 0.75));

  if (isBestOrNearBest && !hasTrivialPriorWin && afterExp >= 0.45) {
    const sac = detectVoluntarySacrifice(m, beforePos, afterPos);
    if (sac) {
      return makeResult(
        'Genial',
        buildBrilliantReason(sac, afterExp),
        isBestMove ? 0 : rawLoss,
        effectiveExpectedLoss,
        false
      );
    }
  }

  // 5. Melhor lance e Grande lance (!) sem penalizar oscilação de profundidade
  if (isBestMove) {
    if (!isTrivialRecapture(m, beforePos, afterPos)) {
      const gapExp = secondExp !== null ? beforeExp - secondExp : null;
      const turnaroundGain = priorExp !== null ? beforeExp - priorExp : null;

      const onlyDefenseSaves = secondExp !== null
        && beforeExp >= 0.42
        && secondExp <= 0.34
        && gapExp >= 0.15;

      const uniqueStrongMove = secondExp !== null
        && beforeExp >= 0.42
        && secondExp <= 0.62
        && gapExp >= 0.18;

      const decisiveTurnaround = priorExp !== null
        && turnaroundGain >= 0.22
        && beforeExp >= 0.72
        && (secondExp === null || gapExp >= 0.10);

      if (onlyDefenseSaves || uniqueStrongMove || decisiveTurnaround) {
        let reason;
        if (onlyDefenseSaves && beforeExp <= 0.62) {
          reason = 'Única defesa que salva a posição; as outras opções deixam o adversário vencer.';
        } else if (decisiveTurnaround) {
          reason = 'Aproveita com precisão o erro do adversário para virar o jogo.';
        } else {
          reason = 'Único lance realmente forte da posição; a segunda opção piora claramente.';
        }
        return makeResult('Grande lance', reason, 0, 0, false);
      }
    }
    if (isBook) return makeResult('Lance de livro', `Segue teoria conhecida de abertura (${bookName}).`, 0, 0);
    return makeResult('Melhor lance', 'Primeira escolha do Stockfish nesta posição.', 0, 0, false);
  }

  if (isBook) return makeResult('Lance de livro', `Segue teoria conhecida de abertura (${bookName}).`, rawLoss, effectiveExpectedLoss);

  // 6. Pequenas variações de distância de mate não são tratadas como erros
  if (beforePlayerCp >= MATE_THRESHOLD && afterPlayerCp >= MATE_THRESHOLD) {
    return makeResult('Excelente', 'Mantém a sequência de xeque-mate forçado.', rawLoss, 0, false);
  }
  if (beforePlayerCp <= -MATE_THRESHOLD && afterPlayerCp <= -MATE_THRESHOLD) {
    return makeResult('Bom', 'A posição já estava sob mate forçado contra você.', rawLoss, 0, false);
  }

  // 7. Chance perdida
  if (missedMate) {
    return makeResult('Chance perdida', 'Havia uma sequência de xeque-mate forçado disponível.', rawLoss, rawExpectedLoss, false);
  }
  if (missedPunishment) {
    return makeResult('Chance perdida', 'Deixou escapar a chance clara criada pelo último lance do adversário.', rawLoss, rawExpectedLoss, false);
  }

  // 8. Classificação por perda de pontos esperados (referência 0.02 / 0.05 / 0.10 / 0.20)
  if (rawExpectedLoss < 0.02) {
    const reason = beforePlayerCp >= 500 && afterPlayerCp >= 400
      ? 'Mantém a posição completamente ganha sem dar contrajogo.'
      : 'Quase tão forte quanto a primeira escolha do motor.';
    return makeResult('Excelente', reason, rawLoss, rawExpectedLoss, false);
  }
  if (rawExpectedLoss < 0.05) {
    const reason = beforePlayerCp >= 500 && afterPlayerCp >= 350
      ? 'Mantém a vitória sob controle, mesmo não sendo a linha mais direta.'
      : 'Lance sólido que mantém a avaliação estável.';
    return makeResult('Bom', reason, rawLoss, rawExpectedLoss, false);
  }
  if (rawExpectedLoss < 0.10) {
    return makeResult('Imprecisão', 'Havia uma opção mais precisa para melhorar a posição.', rawLoss, rawExpectedLoss, false);
  }
  if (rawExpectedLoss < 0.20) {
    return makeResult('Erro', 'Perda relevante na posição que abre espaço para o adversário.', rawLoss, rawExpectedLoss, false);
  }
  return makeResult('Erro grave', 'O lance compromete seriamente a partida ou permite uma virada decisiva.', rawLoss, rawExpectedLoss, false);
}
