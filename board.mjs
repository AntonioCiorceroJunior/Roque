import {markKings} from './marks.mjs';
import { Chess, Chessground } from './lib.js';

const $ = selector => document.querySelector(selector);

let token = location.hash.slice(1);
let state = null;
let busy=false,board,redraw=true;

async function sync(action = 'poll', move) {
  if(busy){
    if(action!=='poll')setTimeout(()=>sync(action,move),90);
    return;
  }
  if(!state)action='join';
  busy = true;
  try {
    const response = await fetch('/sync', {
      method: 'POST',signal:AbortSignal.timeout(4500),
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ action, move, rev: state?.revision })
    });
    if (response.status === 409) {
      redraw=true;
      updateState(await response.json());
      if(action==='rematch' && state.result && !state.voted)setTimeout(()=>sync('rematch'),100);
    } else if (response.status === 403) {
      $('#status').textContent = 'Convite inválido';
    } else {
      const data = await response.json();
      updateState(data);
    }
  } catch (e) {
    redraw=true;
    $('#presence').textContent='Sem conexão · tentando novamente…';
    board?.stop();
  } finally {
    busy = false;
  }
}

async function init() {
  await sync('join');
  setInterval(() => sync(), 1100);
}

function updateState(data) {
  const changed=redraw||state?.revision!==data.revision;
  state=data;
  $('#presence').textContent = data.opponentOnline ? '● Adversário conectado' : '○ Aguardando conexão';
  if(!changed)return;
  redraw=false;
  $('#invite').value = data.invite || '';
  $('#invite').readOnly = true;
  $('#share').hidden = !data.invite;
  const mine=data.side===data.turn;
  $('#status').textContent=data.result||(!data.joined?'Convide alguém':mine?'Sua vez':'Vez do adversário');
  $('#again').textContent=data.voted?'Aguardando revanche…':'Revanche';
  $('#color').textContent=data.side==='w'?'Você joga de brancas':'Você joga de pretas';
  $('#moves').textContent = data.moves.map((m,i)=>(i%2?'':(i/2+1)+'. ')+m).join('  ');
  $('#resign').disabled = !data.joined || !!data.result;
  $('#again').hidden = !data.result;
  $('#again').disabled = data.voted;

  const chess = new Chess(data.fen);
  const turnColor = data.turn === 'w' ? 'white' : 'black';
  const dests = new Map();
  if (data.joined && !data.result) {
    for(const m of chess.moves({verbose:true}))dests.set(m.from,[...(dests.get(m.from)||[]),m.to]);
  }
  if(chess.inCheck()&&!data.result)$('#status').textContent+=' · Xeque!';
  const cfg={
    fen:data.fen,orientation:data.side==='w'?'white':'black',turnColor,check:chess.inCheck(),
    lastMove:data.last?[data.last.slice(0,2),data.last.slice(2,4)]:undefined,
    movable:{free:false,color:data.joined&&!data.result&&mine?turnColor:undefined,dests,events:{after:play}},
    premovable:{enabled:false}
  };
  if(board)board.set(cfg);
  else board=Chessground($('#board'),cfg);
  markKings($('#board'),data.fen,data.ending);
  $('#moves').scrollTop=$('#moves').scrollHeight;
}

function play(from,to){
  if(new Chess(state.fen).get(from)?.type!=='p'||!/[18]$/.test(to))return sync('move',from+to);
  const dialog=$('#promo');
  dialog.returnValue='';
  dialog.onclose=()=>{
    if(dialog.returnValue)sync('move',from+to+dialog.returnValue);
    else {redraw=true;updateState(state)}
  };
  dialog.showModal();
}

$('#resign').addEventListener('click', () => {
  if (confirm('Você realmente deseja desistir?')) {
    sync('resign');
  }
});

$('#again').addEventListener('click', () => {
  sync('rematch');
});

$('#copy').addEventListener('click', () => {
  const input = $('#invite');
  input.select();
  input.setSelectionRange(0, 99999);
  $('#copy').textContent=document.execCommand('copy')?'Convite copiado ✓':'Selecione e copie o link';
});

init();
