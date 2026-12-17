import {Chess} from './node_modules/chess.js/dist/esm/chess.js';
import {Chessground} from './node_modules/@lichess-org/chessground/dist/chessground.js';
import lessons from './lessons.json' with {type:'json'};
import extra from './extra.json' with {type:'json'};
import {dueTasks} from './spacing.mjs';
import {practice} from './tactics.mjs';
import puzzles from './puzzles.json' with {type:'json'};

const $=id=>document.getElementById(id);
$('learn').onclick=()=>{
  const modal=$('modal');
  const all=lessons.concat(extra);
  $('content').innerHTML=`
    <div id="academy"><div class="atelier"><div class="caption">
      <span class="caption">Academia Roque</span>
      <span id="count"></span></div><div class="practice" id="practice"></div>
    </div>
    <div class="guide">
      <select id="course" aria-label="Módulo">
        <option value="0">Primeiros passos</option>
        <option value="4">Tática essencial</option>
        <option value="8">Defesa</option>
        <option value="12">Finais</option>
        <option value="16">De pretas</option>
      </select>
    <div class="rail" id="rail"></div>
    <h2 id="title"></h2>
    <p id="lesson"></p>
    <div id="feedback" role="status"></div>
    <div class="actions">
      <button id="demo">Ver ideia</button>
      <button id="similar">Praticar tema</button>
    </div>
    <div class="controls">
      <button id="prev">Anterior</button>
      <button id="next" class="primary">Próxima</button>
    </div><button id="due" hidden></button></div></div>
  `;
  modal.showModal();
  let index=0, board;
  const rail=$('rail');
  const courseSelect=$('course');
  const count=$('count');
  const total=all.length;

  function load(i){
    index=i;
    const [title,text,fen,solution,hint,why,theme]=all[i],game=new Chess(fen);
    const dests=new Map();
    for(const m of game.moves({verbose:true})) dests.set(m.from,[...(dests.get(m.from)||[]),m.to]);
    const color=game.turn()==='w'?'white':'black';
    courseSelect.value=String(i-i%4);
    $('demo').disabled=false;
    $('demo').textContent='Ver ideia';
    $('title').textContent=title;
    $('lesson').textContent=text;
    $('prev').disabled=i===0;
    $('next').disabled=i===total-1;
    $('feedback').textContent=(localStorage['lesson'+i]?'✓ Concluída · ':'')+(color==='white'?'Brancas':'Pretas')+' jogam';
    const after=(from,to)=>{
      if(from+to!==solution.slice(0,4)){
        $('feedback').textContent=hint;
        loadPosition();
        return;
      }
      const move=game.move(solution);
      board.set({fen:game.fen(),lastMove:[from,to],turnColor:color==='white'?'black':'white',check:game.inCheck(),movable:{color:undefined}});
      localStorage['lesson'+i]='1';
      $('feedback').textContent='✓ '+move.san+' · '+why;
      $('demo').disabled=true;
      board.setAutoShapes([]);
      updateCount();
    };
    function loadPosition(){
      const config={fen,orientation:color,turnColor:color,lastMove:undefined,check:game.inCheck(),premovable:{enabled:false},movable:{free:false,color,dests,events:{after}}};
      if(board) board.set(config);
      else board=Chessground($('practice'),config);
    }
    loadPosition();
    board.setAutoShapes([]);
    updateCount();
  }

  function updateCount(){
    const completed=Array.from({length:total},(_,i)=>localStorage['lesson'+i]).filter(Boolean).length;
    count.textContent=completed+' / '+total+' concluídas';
    rail.replaceChildren();
    for(let i=index-index%4;i<index-index%4+4;i++){
      const b=document.createElement('button'), done=!!localStorage['lesson'+i];
      b.textContent=(done?'✓ ':'')+(i%4+1);
      b.title=all[i][0];
      b.className=(done?'done ':'')+(index===i?'current':'');
      b.onclick=()=>load(i);
      rail.append(b);
    }
  }

  function toggleDemo(){
    if($('demo').textContent==='Ocultar')return load(index);
    const [,,,uci,hint]=all[index];
    board.setAutoShapes([{orig:uci.slice(0,2),dest:uci.slice(2,4),brush:'green'}]);
    $('feedback').textContent=hint;
    $('demo').textContent='Ocultar';
  }

  function train(pool,mode){
    modal.addEventListener('close',()=>practice(pool,mode),{once:true});
    modal.close();
  }
  const due=dueTasks(JSON.parse(localStorage.missed||'{}'),JSON.parse(localStorage.intervals||'{}'));
  $('due').hidden=!due.length;
  $('due').textContent='Meus erros · '+due.length+' para hoje →';
  $('due').onclick=()=>train(due,'review');

  $('prev').onclick=()=>load(index-1);
  $('next').onclick=()=>load(index+1);
  $('demo').onclick=toggleDemo;
  $('similar').onclick=()=>train(puzzles.filter(p=>p[3]===all[index][6]));
  courseSelect.onchange=()=>load(parseInt(courseSelect.value));
  modal.addEventListener('close',()=>board.destroy(),{once:true});
  load(Math.max(0,all.findIndex((_,i)=>!localStorage['lesson'+i])));
};
