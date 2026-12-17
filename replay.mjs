import {Chess} from './node_modules/chess.js/dist/esm/chess.js';
import {Chessground} from './node_modules/@lichess-org/chessground/dist/chessground.js';
import book from './openings.json' with {type:'json'};
import {evaluate,classify} from './analysis.mjs';

import {summary,graph} from './metrics.mjs';
const cache=new Map();
const $=id=>document.getElementById(id);
export async function review(entry){
  const {pgn,side}=entry;
  const game=new Chess();
  game.loadPgn(pgn);
  const moves=game.history({verbose:true}), positions=[new Chess().fen(),...moves.map(m=>m.after)];
  const modal=$('modal'), panel=$('content');
  panel.innerHTML=`<div class="review-head"><h2>Revisão</h2><span id="progress"></span></div>
    <div id="line"></div><div id="reviewGrid"><div><div id="position"><div class="practice" id="replay"></div><span id="badge"></span><div id="balance"></div></div><div id="curve" title="Clique para ir ao lance"></div></div>
    <div class="insight"><div id="grade">Calculando a precisão…</div>
    <div class="review-head"><strong id="verdict"></strong><span id="eval"></span></div>
    <div id="reason"></div><div id="suggest"></div>
    <div class="controls"><button id="first" title="Início">|‹</button><button id="back" title="Anterior">←</button><button id="step" title="Próximo">→</button><button id="last" title="Fim">›|</button></div>
    <div class="controls"><button id="worst">Maior erro</button><button id="mistake">Próximo erro</button></div><button id="retry" class="primary">Refazer este lance</button></div></div>`;
  if(!modal.open) modal.showModal();
  const board=Chessground($('replay'),{orientation:side==='w'?'white':'black',viewOnly:true});
  const scores=[],results=[],names=[];
  let index=Math.min(1,moves.length),closed=false;
  positions.forEach((fen,i)=>names.push(book[fen.split(' ').slice(0,4).join(' ')]||names[i-1]||'Posição inicial'));
  const mistakes=()=>results.map((r,i)=>r && moves[i-1].color===side && (r.loss>=50||r.label==='Chance perdida')?i:0).filter(Boolean);
  function show(i){
    index=Math.max(0,Math.min(i,moves.length));
    const m=moves[index-1],r=results[index],score=scores[index]?.cp;
    $('retry').disabled=!r || m.color!==side || scores[index-1].move===m.lan;
    $('curve').style.setProperty('--cursor',100*index/Math.max(1,moves.length)+'%');
    $('curve').innerHTML=graph(scores);
    board.set({fen:positions[index],lastMove:m?[m.from,m.to]:undefined});
    const badge=$('badge');
    badge.hidden=!r;
    if(r){
      const x=m.to.charCodeAt(0)-97,y=8-Number(m.to[1]);
      badge.style.left=((side==='w'?x:7-x)+.91)*12.5+'%';
      badge.style.top=((side==='w'?y:7-y)+.1)*12.5+'%';
      badge.textContent=({'Genial':'!!','Grande lance':'!','Imprecisão':'?!','Erro':'?','Erro grave':'??','Lance de livro':'▤','Chance perdida':'×','Melhor lance':'★'})[r.label]||'✓';
      badge.style.background=r.loss>=100?'#b93d32':r.loss>=50?'#b27112':'#156d65';
    }
    $('balance').style.setProperty('--edge',50+49*Math.tanh((score||0)/350)+'%');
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
    if(r?.loss>=50 && scores[index].move){
      const reply=new Chess(m.after).move(scores[index].move);
      const piece={p:'peão',n:'cavalo',b:'bispo',r:'torre',q:'dama'};
      if(reply.san.endsWith('#')) $('reason').textContent='O adversário pode dar mate imediato com '+reply.san+'.';
      else if(reply.captured)$('reason').textContent='Com '+reply.san+', o adversário captura '+(reply.captured==='q'||reply.captured==='r'?'uma ':'um ')+piece[reply.captured]+'.';
      else if(reply.san.endsWith('+'))$('reason').textContent='A resposta '+reply.san+' dá xeque e força uma defesa.';
    }
    $('suggest').textContent='';
    if(r && scores[index-1].move!==m.lan){
      const alt=new Chess(m.before).move(scores[index-1].move);
      $('suggest').textContent='Melhor opção · '+alt.san+'  ('+alt.from+' → '+alt.to+')';
    }
    $('first').disabled=$('back').disabled=index===0;
    $('last').disabled=$('step').disabled=index===moves.length;
    $('worst').disabled=$('mistake').disabled=!mistakes().length;
  }
  $('curve').onclick=e=>show(Math.round((e.clientX-$('curve').getBoundingClientRect().left)*moves.length/$('curve').clientWidth));
  $('retry').onclick=async()=>{
    const {practice}=await import('./tactics.mjs');
    if(closed)return;
    const task=[positions[index-1],scores[index-1].move,600,'Encontre uma opção melhor'];
    modal.addEventListener('close',()=>practice([task]),{once:true});
    modal.close();
  };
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
    const mine=summary(moves,scores,results,side),other=summary(moves,scores,results,side==='w'?'b':'w');
    const pct=n=>n===null?'—':n+'%';
    $('grade').innerHTML='<small>PRECISÃO ESTIMADA</small><h2>Você '+pct(mine.accuracy)+' · Bot '+pct(other.accuracy)+'</h2>'+
      '<p>'+['Início','Meio','Fim'].map((name,i)=>name+' '+pct(mine.phases[i])).join(' · ')+'</p>'+
      '<details><summary>Seus lances</summary>'+Object.entries(mine.counts).map(([k,v])=>k+' · '+v).join('<br>')+'</details>';
    entry.accuracy=mine.accuracy;
    entry.opening=names.at(-1);
    const queue=JSON.parse(localStorage.missed||'{}');
    for(const i of mistakes())queue[positions[i-1]]=[positions[i-1],scores[i-1].move,600,'Revisão · '+results[i].label];
    localStorage.missed=JSON.stringify(Object.fromEntries(Object.entries(queue).slice(-250)));
    window.dispatchEvent(new Event('reviewed'));
    $('progress').textContent='Concluída · '+mistakes().length+' a rever';
  }catch(error){if(!closed) $('progress').textContent='Análise interrompida';console.error(error)}
}
