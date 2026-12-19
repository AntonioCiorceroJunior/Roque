import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import { Chessground } from './node_modules/@lichess-org/chessground/dist/chessground.js';
import { courses } from './courses-data.mjs';
import puzzles from './puzzles.json' with { type: 'json' };
import { dayKey, streak, dailyPuzzle, mirrorLesson } from './course-core.mjs';
import { playBoardSound } from './board-audio.mjs';
import { teachPosition } from './stockfish-teacher.mjs';
import { recordStudyActivity, didacticMoveHint } from './study.mjs';
const $ = id => document.getElementById(id);
const hub = $('courseHub'), content = $('courseContent');
const storageKey = 'roque.courses.v1';
let state = {}, board, timer, teacher;
try { state = JSON.parse(localStorage.getItem(storageKey)) || {}; } catch {}
for (const key of ['days','done','echo']) if (!Array.isArray(state[key])) state[key] = [];

function dispose() {
  teacher?.abort();
  clearTimeout(timer);
  board?.destroy();
  board = null;
  content.replaceChildren();
  hub.scrollTop = 0;
}
function library() {
  dispose();
  const run = streak(state.days);
  const solved = state.days.includes(dayKey());
  content.innerHTML = `
    <div class="daily">
      <small>${new Date().toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'})}</small>
      <h2>Desafio diário</h2>
      <p>${run ? `${run} ${run===1?'dia seguido':'dias seguidos'}` : 'Resolva uma posição por dia para iniciar sua sequência.'}</p>
      <button id="openDaily">${solved ? '✓ Resolvido · jogar de novo' : 'Resolver desafio →'}</button>
    </div>
    <div class="catalog">${courses.map((c,i)=>{
      const count = c.lessons.filter((_,j)=>state.done.includes(c.id+'-'+j)).length;
      return `<article>
        <small>Curso 0${i+1} · ${count}/${c.lessons.length} aulas</small>
        <h3>${c.title}</h3>
        <progress aria-label="${c.title}" value="${count}" max="${c.lessons.length}"></progress>
        <p>${c.description}</p>
        ${c.lessons.map((l,j)=>{
          const id = c.id+'-'+j;
          return `<button class="unit" data-c="${i}" data-j="${j}"><b>${state.done.includes(id)?'✓':j+1}</b>${l.title}${state.echo.includes(id)?' · ↕':''}</button>`;
        }).join('')}
        <footer>${c.source}</footer></article>`;
    }).join('')}</div>
    <p class="echoNote">↕ Treino Espelho · Resolva uma aula e tente de novo com as cores trocadas.</p>`;
  $('openDaily').onclick = () => start(null,0,false,new Date());
  content.querySelectorAll('.unit').forEach(b => b.onclick = () => start(courses[b.dataset.c],Number(b.dataset.j)));
}

function start(course,index,echo=false,date=new Date()) {
  dispose();
  const original = course ? course.lessons[index] : dailyPuzzle(puzzles,date);
  const lesson = echo ? mirrorLesson(original) : original;
  const id = course ? course.id+'-'+index : dayKey(date);
  const game = new Chess(lesson.fen);
  const color = game.turn()==='w'?'white':'black';
  let step=0, hints=0, busy=false;
  const side = color==='white'?'brancas':'pretas';
  content.innerHTML = `<div class="classroom"><div id="courseBoard"></div>
    <div class="lessonPanel">
      <button id="libraryBack">← Todos os cursos</button>
      <small>${echo?'Treino Espelho':course?course.title:'Desafio diário'}</small>
      <h3>${lesson.title}</h3>
      <p>${echo?'A posição mudou de cor. Encontre a mesma ideia do outro lado.':lesson.intro}</p>
      <strong>Você joga com as ${side}</strong>
      <p id="feedback" aria-live="polite"></p>
      <button id="courseExplain">Consultar Stockfish</button>
      <p id="courseTeacherNote" aria-live="polite"></p>
      <div id="courseActions"><button id="courseHint">Dica</button> <button id="restartUnit">Recomeçar</button></div>
    </div></div>`;
  $('libraryBack').onclick = library;
  $('restartUnit').onclick = () => start(course,index,echo,date);
  const feedback = $('feedback');
  const explain = $('courseExplain'), note = $('courseTeacherNote');
  let attempt = '';
  explain.onclick = async () => {
    const controller = teacher = new AbortController();
    explain.disabled = true;
    note.textContent = 'Stockfish está calculando…';
    try {
      const result = await teachPosition(game.fen(), {target:lesson.line[step],played:attempt,signal:controller.signal});
      if (!controller.signal.aborted) note.textContent = result.text;
    } catch {
      if (!controller.signal.aborted) note.textContent = 'Stockfish indisponível. A dica da aula continua disponível.';
    } finally { if (!controller.signal.aborted) explain.disabled = false; }
  };
  $('courseHint').onclick = () => {
    if (busy) return;
    const u = lesson.line[step];
    const hint = step===0 && !echo && course ? lesson.hint : didacticMoveHint(game,u);
    feedback.textContent = hints++ ? `Jogue de ${u.slice(0,2)} para ${u.slice(2,4)}${u[4]?' e promova a dama':''}.` : hint;
    $('courseHint').textContent='Mostrar lance';
  };
  function sync(move) {
    $('courseBoard').dataset.ply = String(step);
    const dests = new Map();
    if (!busy) for (const m of game.moves({verbose:true})) {
      if (!dests.has(m.from)) dests.set(m.from,[]);
      dests.get(m.from).push(m.to);
    }
    board.set({fen:game.fen(),turnColor:game.turn()==='w'?'white':'black', check:game.inCheck(),
      lastMove:move?[move.from,move.to]:undefined,
      movable:{color:busy?undefined:color,dests}});
  }
  function advance() {
    teacher?.abort();
    attempt = note.textContent = '';
    const move = game.move(lesson.line[step++]);
    playBoardSound(move);
    busy = step===lesson.line.length || step%2===1;
    explain.hidden = busy;
    explain.disabled = false;
    sync(move);
    if (step===lesson.line.length) return complete();
    if (busy) {
      feedback.textContent='Veja a resposta…';
      timer=setTimeout(advance,440);
    } else {
      feedback.textContent='Sua vez. Como continuar?';
      hints=0;
      $('courseHint').textContent='Dica';
    }
  }
  function complete() {
    const list = echo ? state.echo : course ? state.done : state.days;
    if (!list.includes(id)) {
      list.push(id);
      localStorage.setItem(storageKey,JSON.stringify(state));
      if (!echo) recordStudyActivity(course?'lesson':'tactic',{fen:lesson.fen});
    }
    feedback.textContent = echo ? 'Você encontrou o mesmo padrão com as duas cores.' : 'Muito bem! '+lesson.explanation;
    const next = course?.lessons[index+1];
    $('courseActions').innerHTML = `${echo?'':'<button id="echoLesson">Treino Espelho ↕</button>'}
      <button id="nextUnit">${next?'Próxima aula →':'Voltar aos cursos'}</button>`;
    if (!echo) $('echoLesson').onclick = () => start(course,index,true,date);
    $('nextUnit').onclick = () => next ? start(course,index+1) : library();
  }
  board=Chessground($('courseBoard'),{orientation:color,fen:game.fen(),premovable:{enabled:false},
    movable:{free:false,events:{after:(from,to)=>{
      if (busy) return;
      if (from+to!==lesson.line[step].slice(0,4)) {
        teacher?.abort();
        attempt = from+to+(game.get(from)?.type==='p' && /[18]$/.test(to)?'q':'');
        explain.disabled = false;
        note.textContent = '';
        feedback.textContent='Essa jogada sai da linha proposta. Tente outra ou peça uma dica.';
        sync();
        return;
      }
      advance();
    }}}
  });
  sync();
}
hub.addEventListener('close',dispose);
$('coursesNav').onclick=()=>{hub.showModal();library();};
