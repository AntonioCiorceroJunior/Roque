import book from './openings.json' with {type:'json'};
import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import { best } from './engine.mjs';

export async function evaluate(fen) {
  const chess = new Chess(fen);
  if (chess.isGameOver()) {
    if (chess.isCheckmate()) {
      return { cp: chess.turn() === 'w' ? -10000 : 10000, move: '' };
    } else {
      return { cp: 0, move: '' };
    }
  }
  const result = await best(fen, 20, 11, true);
  return result;
}

export function classify(m, before, after, prior) {
  const sign = m.color === 'w' ? 1 : -1;
  const loss = Math.max(0, sign * (before.cp - after.cp));

  if(loss<50 && book[m.after.split(' ').slice(0,4).join(' ')] && book[m.after.split(' ').slice(0,4).join(' ')]!==book[m.before.split(' ').slice(0,4).join(' ')])
    return {label:'Lance de livro',reason:'A posição aparece no repertório de aberturas.',loss:0};
  if(m.lan===before.move){
    const values={p:1,n:3,b:3,r:5,q:9,k:0};
    const position=new Chess(m.after);
    const offered=values[m.piece]-(values[m.captured]||0);
    const sacrifice=offered>=3 && position.moves({verbose:true}).some(reply=>{
      if(reply.to!==m.to) return false;
      const retake=new Chess(reply.after).moves({verbose:true}).some(x=>x.to===m.to);
      return !retake || offered-values[reply.piece]>=2 && reply.piece!=='k';
    });
    if(sacrifice && sign*after.cp>=-30 && sign*before.cp<400 && loss<50)
      return {label:'Genial',reason:'O lance oferece material e mantém uma posição pelo menos equilibrada.',loss:0};
    if(sign*(before.cp-before.second)>=150 && sign*before.second<=50 && sign*before.cp>=-50)
      return {label:'Grande lance',reason:'A segunda opção avaliada deixaria uma posição bem pior.',loss:0};
    return {label:'Melhor lance',reason:'Primeira escolha do Stockfish nesta posição.',loss:0};
  }
  if(sign*before.cp>9000 && sign*after.cp<9000 || prior && sign*(before.cp-prior.cp)>=120 && sign*before.cp>=150 && sign*after.cp<60)
    return {label:'Chance perdida',reason:sign*before.cp>9000?'Havia uma sequência de mate forçado.':'A resposta deixou escapar a vantagem oferecida pelo último lance.',loss};

  if (loss < 20) {
    return { label: 'Excelente', reason: 'Quase tão forte quanto a primeira escolha do motor.', loss };
  } else if (loss < 50) {
    return { label: 'Bom', reason: 'A posição mudou pouco.', loss };
  } else if (loss < 100) {
    return { label: 'Imprecisão', reason: 'Havia uma opção um pouco mais forte.', loss };
  } else if (loss < 200) {
    return { label: 'Erro', reason: 'A avaliação caiu pelo menos um peão.', loss };
  } else {
    return { label: 'Erro grave', reason: 'O lance custou uma vantagem importante ou permitiu um ataque decisivo.', loss };
  }
}
