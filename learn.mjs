import {Chess} from './node_modules/chess.js/dist/esm/chess.js';
import {Chessground} from './node_modules/@lichess-org/chessground/dist/chessground.js';
import lessons from './lessons.json' with {type:'json'};
import book from './openings.json' with {type:'json'};

const $=id=>document.getElementById(id);
$('learn').onclick=()=>{
  const modal=$('modal');
  $('content').innerHTML='<h2 id="title"></h2><p id="lesson"></p><div class="practice" id="practice"></div><p id="feedback"></p><div class="controls"><button id="prev">Anterior</button><button id="next">Próxima</button></div>';
  modal.showModal();
  let index=0, board;
  function load(i){
    index=i;
    const [title,text,fen,solution,hint]=lessons[i],game=new Chess(fen);
    const dests=new Map();
    for(const m of game.moves({verbose:true})) dests.set(m.from,[...(dests.get(m.from)||[]),m.to]);
    $('title').textContent=(i+1)+' / '+lessons.length+' · '+title;
    $('lesson').textContent=text;
    $('prev').disabled=i===0;
    $('next').disabled=i===lessons.length-1;
    $('feedback').textContent=(localStorage['lesson'+i]?'✓ Concluída · ':'')+(book[fen.split(' ').slice(0,4).join(' ')]||'Brancas jogam');
    const after=(from,to)=>{
      if(from+to!==solution){
        $('feedback').textContent=hint;
        loadPosition();
        return;
      }
      const move=game.move({from,to});
      board.set({fen:game.fen(),lastMove:[from,to],turnColor:'black',check:game.inCheck(),movable:{color:undefined}});
      localStorage['lesson'+i]='1';
      $('feedback').textContent='✓ '+move.san+' · '+(book[game.fen().split(' ').slice(0,4).join(' ')]||'Muito bem!');
    };
    function loadPosition(){
      const config={fen,turnColor:'white',lastMove:undefined,check:false,premovable:{enabled:false},movable:{free:false,color:'white',dests,events:{after}}};
      if(board) board.set(config);
      else board=Chessground($('practice'),config);
    }
    loadPosition();
  }
  $('prev').onclick=()=>load(index-1);
  $('next').onclick=()=>load(index+1);
  modal.addEventListener('close',()=>board.destroy(),{once:true});
  load(0);
};
