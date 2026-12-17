import {Chess} from './node_modules/chess.js/dist/esm/chess.js';
import {Chessground} from './node_modules/@lichess-org/chessground/dist/chessground.js';
import book from './openings.json' with {type:'json'};
import {evaluate,classify} from './analysis.mjs';

const cache=new Map();
const $=id=>document.getElementById(id);
export async function review({pgn,side}){
  const game=new Chess();
  game.loadPgn(pgn);
  const moves=game.history({verbose:true}), positions=[new Chess().fen(),...moves.map(m=>m.after)];
  const modal=$('modal'), panel=$('content');
  panel.innerHTML=`<div class="review-head"><h2>Revisão</h2><span id="progress"></span></div>
    <div id="line"></div><div class="practice" id="replay"></div>
    <div class="review-head"><strong id="verdict"></strong><span id="eval"></span></div>
    <div id="reason"></div><div id="suggest"></div>
    <div class="controls"><button id="first" title="Início">|‹</button><button id="back" title="Anterior">←</button><button id="step" title="Próximo">→</button><button id="last" title="Fim">›|</button></div>
    <div class="controls"><button id="worst">Maior erro</button><button id="mistake">Próximo erro</button></div>`;
  if(!modal.open) modal.showModal();
  const board=Chessground($('replay'),{orientation:side==='w'?'white':'black',viewOnly:true});
  const scores=[],results=[],names=[];
  let index=Math.min(1,moves.length),closed=false;
  positions.forEach((fen,i)=>names.push(book[fen.split(' ').slice(0,4).join(' ')]||names[i-1]||'Posição inicial'));
  const mistakes=()=>results.map((r,i)=>r && moves[i-1].color===side && (r.loss>=50||r.label==='Chance perdida')?i:0).filter(Boolean);
  function show(i){
    index=Math.max(0,Math.min(i,moves.length));
    const m=moves[index-1],r=results[index],score=scores[index]?.cp;
    board.set({fen:positions[index],lastMove:m?[m.from,m.to]:undefined});
    $('line').textContent=names[index];
    $('verdict').textContent=m?Math.ceil(index/2)+(m.color==='w'?'. ':'… ')+m.san+' · '+(r?.label||'Analisando…'):'Posição inicial';
    $('verdict').style.color=!r?'white':r.label==='Genial'?'#59dcf5':r.loss>=100?'#ff927d':r.loss>=50?'#f8cb75':'#99dca8';
    $('eval').textContent=score===undefined?'':Math.abs(score)>9000?'Mate · '+(score>0?'brancas':'pretas'):(score>0?'+':'')+(score/100).toFixed(2);
    if(index>0 && r){
      const previous=scores[index-1].cp;
      if(Math.abs(previous)<9000 && Math.abs(score)<9000)
        $('eval').textContent=(previous>0?'+':'')+(previous/100).toFixed(2)+' → '+$('eval').textContent;
    }
    $('reason').textContent=r?.reason||'';
    $('suggest').textContent='';
    if(r && scores[index-1].move!==m.lan){
      const alt=new Chess(m.before).move(scores[index-1].move);
      $('suggest').textContent='Melhor opção · '+alt.san+'  ('+alt.from+' → '+alt.to+')';
    }
    $('first').disabled=$('back').disabled=index===0;
    $('last').disabled=$('step').disabled=index===moves.length;
    $('worst').disabled=$('mistake').disabled=!mistakes().length;
  }
  $('first').onclick=()=>show(0);
  $('last').onclick=()=>show(moves.length);
  $('back').onclick=()=>show(index-1);
  $('step').onclick=()=>show(index+1);
  $('mistake').onclick=()=>show(mistakes().find(i=>i>index)||mistakes()[0]);
  $('worst').onclick=()=>show(mistakes().sort((a,b)=>results[b].loss-results[a].loss)[0]);
  const keydown=e=>{
    const id={ArrowLeft:'back',ArrowRight:'step',Home:'first',End:'last'}[e.key];
    if(id){e.preventDefault();$(id).click()}
  };
  window.addEventListener('keydown',keydown);
  modal.addEventListener('close',()=>{closed=true;window.removeEventListener('keydown',keydown);board.destroy()},{once:true});
  show(index);
  try{
    for(const [i,fen] of positions.entries()){
      $('progress').textContent='Analisando · '+i+'/'+moves.length;
      scores[i]=cache.get(fen) || await evaluate(fen);
      cache.set(fen,scores[i]);
      if(closed) return;
      if(i) results[i]=classify(moves[i-1],scores[i-1],scores[i],scores[i-2]);
      show(index);
    }
    $('progress').textContent='Concluída · '+mistakes().length+' a rever';
  }catch(error){if(!closed) $('progress').textContent='Análise interrompida';console.error(error)}
}
