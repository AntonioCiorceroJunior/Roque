import {schedule,today} from './spacing.mjs';
import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import { Chessground } from './node_modules/@lichess-org/chessground/dist/chessground.js';
import puzzles from './puzzles.json' with {type:'json'};

export function practice(pool = puzzles, mode='free') {
  const modal = document.getElementById('modal');
  const content = document.getElementById('content');
  const rated=pool===puzzles;
  content.innerHTML='<h2 id="task"></h2><div class="practice" id="drill"></div><p id="feedback"></p><div class="controls"><button id="solveHint">Dica</button><button id="another">Próximo</button></div>';
  let cursor=0;
  function remember(clean){
    if(mode!=='review')return '';
    const records=JSON.parse(localStorage.intervals||'{}'), day=today(), key=currentPuzzle[0];
    records[key]=schedule(records[key],clean,day);
    localStorage.intervals=JSON.stringify(records);
    const days=records[key].due-day;
    return days===1?' · Revise amanhã':' · Revise em '+days+' dias';
  }
  let remaining,failed,color;
  const task = document.getElementById('task');
  const drill = document.getElementById('drill');
  const feedback = document.getElementById('feedback');
  const solveHint = document.getElementById('solveHint');
  const another = document.getElementById('another');

  let game;
  let cg;
  let currentPuzzle;
  let solved = false;

  function selectPuzzle() {
    if(mode==='review'){currentPuzzle=pool[cursor++%pool.length];return}
    const targetRating = Number(localStorage.tacticRating || 600);
    const filteredPuzzles = pool.filter(p => Math.abs(p[2] - targetRating) <= 130);
    currentPuzzle = filteredPuzzles.length ? filteredPuzzles[Math.floor(Math.random() * filteredPuzzles.length)] : pool[Math.floor(Math.random()*pool.length)];
  }

function setupBoard() {
  const dests = new Map();
  game.moves({ verbose: true }).forEach(m => {
    if (!dests.has(m.from)) dests.set(m.from, []);
    dests.get(m.from).push(m.to);
  });

  const config = {
    fen: game.fen(),
    orientation: color,
    turnColor: game.turn() === 'w' ? 'white' : 'black',
    check: game.inCheck(),
    premovable: { enabled: false },
    movable: {
      free: false,
      color: solved ? undefined : color,
      dests: dests,
      events: { after: answer }
    }
  };

  if (cg) cg.set(config);
  else cg = Chessground(drill, config);
  cg.redrawAll();
}

function answer(orig, dest) {
  if (orig + dest !== remaining[0].slice(0, 4)) {
    remember(false);failed = true;
    const tips={'Garfo':'Procure um lance que ataque dois alvos.','Defesa':'O que o adversário ameaça capturar ou atacar?','Peça solta':'Verifique quais peças estão sem defesa.','Cravada':'Procure uma peça que não pode sair da frente de outra.','Espeto':'Ataque a peça mais valiosa para que ela deixe a outra exposta.','Mate em 1':'Procure um xeque que tire todas as fugas do rei.'};
    feedback.textContent = tips[currentPuzzle[3]]||'Tente outra vez. Observe os xeques, as capturas e as ameaças.';
    setupBoard();
    return;
  }

  game.move(remaining.shift());
  if (remaining.length) {
    game.move(remaining.shift()); // Auto move opponent
  } else {
    solved = true;
    finishPuzzle();
  }

  if(!solved)feedback.textContent='Continue.';
  setupBoard();
}

  function showPuzzle() {
    selectPuzzle();
    const [fen,line,elo,theme]=currentPuzzle;
    game=new Chess(fen);
    color=game.turn()==='w'?'white':'black';
    remaining=line.split(' ');
    failed=solved=solveHint.disabled=false;
    task.textContent=theme+(rated?' · '+elo:'');
    feedback.textContent=(color==='white'?'Brancas':'Pretas')+' jogam'+(rated?' · Seu rating tático '+(localStorage.tacticRating||600):'');
    another.textContent=pool.length===1?'Repetir':'Próximo';
    if(mode==='review'&&pool.length>1)task.textContent+=' · '+((cursor-1)%pool.length+1)+' de '+pool.length;
    setupBoard();
  }
  function finishPuzzle(){
    solveHint.disabled=true;
    if(rated){
      localStorage.solved=Number(localStorage.solved||0)+1;
      localStorage.tacticRating=Math.max(300,Math.min(2400,Number(localStorage.tacticRating||600)+(failed?-5:10)));
    }
    feedback.textContent='✓ Resolvido!'+(rated?' · '+localStorage.tacticRating+' pontos':remember(!failed));
  }
  solveHint.onclick=()=>{remember(false);failed=true;feedback.textContent='Tente '+remaining[0].slice(0,2)+' → '+remaining[0].slice(2,4)};
  another.onclick=showPuzzle;
  modal.addEventListener('close',()=>cg.destroy(),{once:true});
  if(!modal.open)modal.showModal();
  showPuzzle();
}
