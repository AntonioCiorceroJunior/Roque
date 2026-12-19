import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import { analyzeCandidates } from './engine.mjs';
import { formatMoveText } from './notation.mjs';

const names = {p:'peão', n:'cavalo', b:'bispo', r:'torre', q:'dama', k:'rei'};

function describe(board, move) {
  if (board.isCheckmate()) return 'É xeque-mate. O rei não tem defesa legal.';
  if (board.isDraw()) return 'Essa posição termina em empate.';
  const facts = [];
  if (move.captured) facts.push('captura '+names[move.captured]+(move.isEnPassant()?' en passant':''));
  if (move.promotion) facts.push('promove o peão a '+names[move.promotion]);
  if (board.inCheck()) facts.push('dá xeque e obriga uma defesa');
  if (move.isKingsideCastle() || move.isQueensideCastle()) facts.push('faz o roque e aproxima a torre do centro');
  const center = ['d4','e4','d5','e5'].filter(s => board.attackers(s,move.color).includes(move.to));
  if (center.length) facts.push('controla '+center.join(' e '));
  if (!facts.length) {
    const targets = board.board().flat().filter(p => p && p.color !== move.color &&
      board.attackers(p.square,move.color).includes(move.to));
    if (targets.length) facts.push('ataca '+names[targets[0].type]+' em '+targets[0].square);
  }
  if (!facts.length) return 'Observe como o adversário pode responder.';
  const text = facts.join(' e ');
  return text[0].toUpperCase()+text.slice(1)+'.';
}

// Cada variante começa na mesma posição. Não misture as respostas de duas linhas.
function readLine(fen, uci, candidate, mode, limit) {
  const board = new Chess(fen);
  const first = board.move(uci);
  const fact = describe(board,first);
  const moves = [formatMoveText(first,mode)];
  if (candidate?.pv?.[0] === uci) {
    for (const reply of candidate.pv.slice(1,limit)) {
      if (board.isGameOver()) break;
      try { moves.push(formatMoveText(board.move(reply),mode)); }
      catch { break; }
    }
  }
  return {moves,fact};
}

export async function teachPosition(fen, {target='',played='',mode='beginner',signal,analyze=analyzeCandidates}={}) {
  signal?.throwIfAborted();
  const game = new Chess(fen);
  if (game.isGameOver()) return {move:'',text:game.isCheckmate()?'Xeque-mate.':'Empate.'};
  const extras = [...new Set([target,played].filter(Boolean))];
  for (const uci of extras) new Chess(fen).move(uci);
  const result = await analyze(fen, {multipv:2,depth:12,movetime:650,extraMoves:extras,
    extraDepth:12,extraMovetime:350,signal});
  signal?.throwIfAborted();
  const exact = result.candidates.filter(c => !c.bound);
  const root = exact.filter(c => c.source==='root');
  const main = root.find(c => c.multipv===1) ?? root[0];
  if (!main) throw new Error('Sem linha principal válida');
  const {moves,fact} = readLine(fen,main.move,main,mode,3);
  const lines = ['Sugestão · '+moves[0]+'. '+fact];
  if (moves.length>1) lines.push('Uma continuação possível · '+moves.slice(1).join(' → '));
  for (const uci of extras) {
    const label = uci===played ? 'Sua tentativa' : 'Linha da aula';
    if (uci===main.move) {
      lines.push(label+' coincide com a sugestão do motor.');
      continue;
    }
    const other = readLine(fen,uci,exact.find(c=>c.move===uci),mode,2);
    lines.push(label+' · '+other.moves[0]+'. '+other.fact);
    if (other.moves[1]) lines.push('Resposta possível · '+other.moves[1]);
  }
  return {move:main.move,text:lines.join('\n')};
}
