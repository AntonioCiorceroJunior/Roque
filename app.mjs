import {dueTasks} from './spacing.mjs';
import {markKings} from './marks.mjs';
import book from './openings.json' with {type:'json'};
import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import { Chessground } from './node_modules/@lichess-org/chessground/dist/chessground.js';
import { best } from './engine.mjs';

const $ = id => document.getElementById(id);
import {timer} from './clock.mjs';
const clock=timer(flag=>{
  epoch++;
  $('promote').onclose=null;
  $('promote').close();
  finish(flag===side?0:1,true,'tempo');
  $('status').textContent+=' · Tempo';
});
const bots = [['Pingo', 400, 0, 3, 0.7], ['Luna', 800, 1, 5, 0.32], ['Bento', 1200, 4, 8, 0.12], ['Iara', 1600, 9, 10, 0], ['Atlas', 2100, 20, 13, 0]];
import extra from './rivals.json' with {type:'json'};
import {choose} from './rivals.mjs';
bots.push(...extra);
const styles=['Equilibrado','Procura xeques','Gosta de capturar','Disputa o centro','Desenvolve as peças'];
let game = new Chess(), side = 'w', bot = 1, finished = false, assisted = false, epoch = 0, rating = Number(localStorage.rating || 800), historyList = JSON.parse(localStorage.games || '[]');
let ground = Chessground($('board'), { movable: { free: false, events: { after: human } }, premovable: { enabled: false } });

function render() {
  const color=c=>c==='w'?'white':'black', dests=new Map(), moves=game.history({verbose:true}), last=moves.at(-1);
  for(const m of game.moves({verbose:true})) dests.set(m.from,[...(dests.get(m.from)||[]),m.to]);
  ground.setAutoShapes([]);
  ground.set({fen:game.fen(),orientation:color(side),turnColor:color(game.turn()),check:game.inCheck(),
    lastMove:last?[last.from,last.to]:undefined,movable:{color:game.turn()===side&&!finished?color(side):undefined,dests}});
  markKings($('board'),game.fen());
  $('top').textContent=bots[bot][0]+'  ·  '+bots[bot][1];
  $('bottom').textContent='Você  ·  '+rating+(assisted?'  ·  Treino sem pontos':'');
  const captured={w:[],b:[]},pieces={q:'♛',r:'♜',n:'♞',b:'♝',p:'♟'};
  for(const m of moves)if(m.captured)captured[m.color].push(pieces[m.captured]);
  for(const id of ['top','bottom']){
    const c=id==='bottom'?side:side==='w'?'b':'w';
    const el=$(id).parentElement;
    el.dataset.turn=String(c===game.turn()&&!finished);
    const captures=document.createElement('small');
    captures.title='Peças capturadas';
    captures.textContent=captured[c].sort().join('');
    $(id).append(captures);
  }
  $('status').textContent=(game.inCheck()?'Xeque!  ':'')+(game.turn()===side?'Sua vez':bots[bot][0]+' está pensando…');
  $('moves').textContent=moves.map((m,i)=>(i%2?'':(1+i/2)+'. ')+m.san).join('  ');
  $('moves').scrollTop=$('moves').scrollHeight;
  $('opening').textContent=moves.map(m=>book[m.after.split(' ').slice(0,4).join(' ')]).filter(Boolean).at(-1)||'';
  $('review').hidden=!finished;
  for(const id of ['hint','coach']) $(id).disabled=finished || game.turn()!==side;
  $('undo').disabled=finished || moves.length<=(side==='w'?0:1);
  $('give').disabled=finished || !moves.length;
  $('board').closest('section').setAttribute('aria-label','Tabuleiro de xadrez');
}

function human(from, to) {
  if(game.get(from)?.type==='p' && /[18]$/.test(to)){
    const dialog=$('promote');
    dialog.returnValue='';
    dialog.onclose=()=>{
      if(!dialog.returnValue) return render();
      game.move({from,to,promotion:dialog.returnValue});
      advance();
    };
    return dialog.showModal();
  }
  game.move({from,to});
  advance();
}

let audio;
function moveSound(){
  if(localStorage.sound!=='1')return;
  audio??=new AudioContext();
  const oscillator=audio.createOscillator(),gain=audio.createGain();
  oscillator.frequency.value=game.inCheck()?720:game.history({verbose:true}).at(-1)?.captured?350:490;
  gain.gain.setValueAtTime(.12,audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.10);
  oscillator.connect(gain).connect(audio.destination);oscillator.start();oscillator.stop(audio.currentTime+.11);
}
async function advance() {
  if(game.history().length)moveSound();
  clock.switchTo(game.turn());
  if(finished)return;
  const ticket=++epoch;
  $('message').textContent='';
  render();
  if (game.isGameOver()) {
    finish(game.isCheckmate() ? (side === game.turn() ? 0 : 1) : 0.5);
  } else if (game.turn() !== side) {
    await new Promise(resolve => setTimeout(resolve, 400));
    if(ticket!==epoch || finished) return;
    let move;
    if (Math.random() < bots[bot][4]) {
      move = game.moves()[Math.floor(Math.random() * game.moves().length)];
    } else if(bot>=5){
      move=await choose(game,bots[bot],rating).catch(()=>null);
      if(!move && ticket===epoch){
        assisted=true;
        move=await best(game.fen(),bots[bot][2],7).catch(()=>game.moves()[0]);
      }
    } else {
      move = await best(game.fen(), bots[bot][2], bots[bot][3]).catch(()=>null);
      if(!move && ticket===epoch) {
        assisted=true;
        move=game.moves()[0];
      }
    }
    if (ticket===epoch && !finished) {
      game.move(move);
      advance();
    }
  }
}

function finish(score,reviewNow=true,cause='') {
  if(finished) return;
  clock.stop();
  finished = true;
  const initial=rating;
  if (!assisted) {
    const K = 32;
    const expected = 1 / (1 + Math.pow(10, (bots[bot][1] - rating) / 400));
    rating += Math.round(K * (score - expected));
  }
  historyList.unshift({ cause, pgn: game.pgn(), bot, side, score, assisted, date: Date.now(), delta: rating-initial });
  localStorage.rating = rating;
  localStorage.games = JSON.stringify(historyList);
  render();
  const delta=rating-initial;
  markKings($('board'),game.fen(),score===.5?'draw':score===1?side:(side==='w'?'b':'w'));
  if(reviewNow && !$('modal').open)openReview(historyList[0]);
  $('status').textContent=(score===1?'Vitória':score===0.5?'Empate':'Derrota')+(assisted?' · Treino':' · '+(delta>0?'+':'')+delta+' pontos');
}
advance();

bots.forEach(([name,elo],i)=>$('bot').add(new Option(name+' · '+elo,i,false,i===bot)));
$('bot').onchange=()=>{
  const profile=bots[+$('bot').value];
  $('bio').textContent=profile.length>5?'Maia 3 · '+styles[profile[5]]:'Stockfish · '+['Primeiros passos','Casual','Intermediário','Avançado','Especialista'][+$('bot').value];
};
$('bot').onchange();
$('play').onclick=()=>$('bot').focus();
$('close').onclick=()=>$('modal').close();
$('new').onclick=()=>{
  if(!finished && game.history().length){
    if(!confirm('Encerrar a partida atual como desistência?')) return;
    finish(0,false,'desistência');
  }
  side=$('side').value;
  bot=Number($('bot').value);
  game=new Chess();
  assisted=finished=false;
  document.querySelector('#bottom + span').id='clock'+side;
  document.querySelector('#top + span').id='clock'+(side==='w'?'b':'w');
  clock.reset(Number($('time').value),'w');
  advance();
};
$('give').onclick=()=>{
  if(!finished && game.history().length && confirm('Desistir desta partida?')){
    epoch++;
    finish(0,true,'desistência');
  }
};
$('undo').onclick=()=>{
  if(finished || !game.history().some((_,i)=>i%2===(side==='w'?0:1))) return;
  do { game.undo() } while(game.turn()!==side && game.history().length);
  assisted=true;
  advance();
};
for(const id of ['hint','coach']) $(id).onclick=async()=>{
  if(finished || game.turn()!==side) return;
  const ticket=++epoch, msg=$('message');
  assisted=true;
  render();
  msg.textContent='Calculando…';
  let hint='';
  try{
    const move=await best(game.fen());
    if(ticket!==epoch) return;
    const from=move.slice(0,2),to=move.slice(2,4);
    ground.setAutoShapes([{orig:from,dest:to,brush:'green'}]);
    hint='Sugestão · '+from+' → '+to;
    msg.textContent=hint+' · Treino sem pontos';
    if(id==='coach'){
      msg.textContent=hint+' · Consultando o Ollama…';
      const explanation=await window.coach.explain(game.fen(),game.history().slice(-8).join(' '),move);
      if(ticket===epoch) msg.textContent=hint+' · '+explanation;
    }
  }catch{
    if(ticket===epoch) msg.textContent=hint?hint+' · Abra o Ollama com um modelo local para ler a explicação.':'Motor indisponível. Tente novamente.';
  }
};
async function openReview(entry){
  const {review}=await import('./replay.mjs');
  if(!entry)return;
  entry.rival=bots[entry.bot]?.[0]||'Bot';
  await review(entry);
}
$('review').onclick=()=>openReview(historyList[0]);
$('stats').onclick=()=>{
  const count=score=>historyList.filter(g=>g.score===score).length;
  const content=$('content');
  content.textContent='Rating pessoal · '+rating+'\n'+count(1)+' vitórias · '+count(.5)+' empates · '+count(0)+' derrotas\n';
  const reviewed=historyList.filter(g=>Number.isFinite(g.accuracy));
  const mean=reviewed.reduce((s,g)=>s+g.accuracy,0)/reviewed.length;
  const record=color=>{
    const games=historyList.filter(g=>g.side===color);
    return games.length?Math.round(100*games.filter(g=>g.score===1).length/games.length)+'%':'—';
  };
  content.append('Vitórias com brancas '+record('w')+' · Pretas '+record('b')+'\n'+
    'Precisão média '+(reviewed.length?Math.round(mean)+'%':'—')+' · '+reviewed.length+' revisadas\n'+
    'Táticas · '+(localStorage.tacticRating||600)+' pontos · '+(localStorage.solved||0)+' resolvidas\n');
  for(const entry of historyList){
    const row=document.createElement('button');
    row.textContent=new Date(entry.date).toLocaleDateString('pt-BR')+' · '+bots[entry.bot][0]+' · '+['Derrota','Empate','Vitória'][entry.score*2]+' · '+(entry.assisted?'Treino':(entry.delta>0?'+':'')+entry.delta)+'  ›';
    if(entry.accuracy!=null)row.textContent+=" "+entry.accuracy+"% · "+entry.opening;
    row.onclick=()=>openReview(entry);
    content.append(row);
  }
  $('modal').showModal();
};

window.addEventListener('reviewed',()=>localStorage.games=JSON.stringify(historyList));
$('puzzles').onclick=async()=> (await import('./tactics.mjs')).practice();
$('errors').onclick=async()=>{
  const queue=JSON.parse(localStorage.missed||'{}'),pool=dueTasks(queue,JSON.parse(localStorage.intervals||'{}'));
  if(pool.length) return (await import('./tactics.mjs')).practice(pool,'review');
  $('content').textContent=Object.keys(queue).length?'Tudo em dia! As posições voltam automaticamente na próxima data de revisão.':'Ainda sem erros para treinar. Revise uma partida até o fim para guardar as posições que merecem outra tentativa.';
  $('modal').showModal();
};

$('repertoire').onclick=async()=>{
  const {default:lines}=await import('./lines.json',{with:{type:'json'}});
  $('content').innerHTML='<h2>Treinar aberturas</h2><p>Escolha uma linha para praticar com as brancas ou pretas.</p><input id="query" placeholder="Nome ou código ECO" aria-label="Pesquisar abertura"><select id="as"><option value="w">Brancas</option><option value="b">Pretas</option></select><div id="matches"></div>';
  const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  $('query').oninput=()=>{
    $('matches').replaceChildren();
    for(const [name,line] of lines.filter(([n])=>normalize(n).includes(normalize($('query').value)))){
      const button=document.createElement('button');
      button.textContent=name+' · '+line.length+' lances individuais';
      button.onclick=()=>drillLine(name,line,$('as').value);
      $('matches').append(button);
    }
  };
  $('query').oninput();$('modal').showModal();
};
async function drillLine(name,line,color){
  const g=new Chess(),sequence=[...line];
  if(color==='b')g.move(sequence.shift());
  if(sequence.length%2===0)sequence.pop();
  (await import('./tactics.mjs')).practice([[g.fen(),sequence.join(' '),0,name]]);
}
$('theme').onclick=()=>document.body.dataset.palette=localStorage.palette=(Number(localStorage.palette||0)+1)%3;
document.body.dataset.palette=localStorage.palette||'0';
$('sound').onclick=()=>{localStorage.sound=localStorage.sound==='1'?'0':'1';$('sound').querySelector('.word').textContent=localStorage.sound==='1'?'Som ✓':'Som'};
if(localStorage.sound==='1')$('sound').querySelector('.word').textContent='Som ✓';

$('friends').onclick=async()=>{
  const ips=await window.rooms.networks();
  $('content').innerHTML='<h2>Jogar com amigos</h2><p>Use uma rede privada de confiança. Quem receber o convite poderá jogar com as pretas pelo navegador. A conexão local usa HTTP sem criptografia.</p><select id="network" aria-label="Rede da sala"></select><button id="host" class="primary">Abrir sala</button><p id="notice">Fechar a janela da sala encerra a partida. A mesa funciona sem relógio e sem pontos.</p>';
  for(const ip of ips)$('network').add(new Option('Rede local · '+ip,ip));
  $('network').add(new Option('Só neste computador','127.0.0.1'));
  $('host').onclick=async()=>{
    try{if(await window.rooms.open($('network').value))return $('modal').close()}catch{}
    $('notice').textContent='Não foi possível abrir a sala. Confira a rede selecionada.';
  };
  $('modal').showModal();
};

for(const item of document.querySelectorAll('nav button'))item.title=item.title||item.getAttribute('aria-label');
