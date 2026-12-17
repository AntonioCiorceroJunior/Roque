import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import { Chessground } from './node_modules/@lichess-org/chessground/dist/chessground.js';
import lessons from './lessons.json' with { type: 'json' };
import extra from './extra.json' with { type: 'json' };
import { dueTasks } from './spacing.mjs';
import { practice } from './tactics.mjs';
import puzzles from './puzzles.json' with { type: 'json' };
import { didacticThemeTip, recordStudyActivity, ACADEMY_TRACKS, trackForLesson } from './study.mjs';

const $ = id => document.getElementById(id);

export function openAcademy(startIndex = null) {
  const modal = $('modal');
  const all = lessons.concat(extra);
  $('content').innerHTML = `
    <div id="academy"><div class="atelier"><div class="caption">
      <span class="caption">Academia Roque</span>
      <span id="count"></span></div>
      <div class="academy-progress" aria-hidden="true"><span id="academyBar"></span></div>
      <div id="academyTracks" class="academy-tracks" role="group" aria-label="Trilhas da Academia"></div>
      <div class="practice" id="practice"></div>
    </div>
    <div class="guide">
      <div id="trackBanner" class="track-banner"></div>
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
    <div id="lessonTip" class="lesson-tip"></div>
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
  if (!modal.open) modal.showModal();
  let index = 0, board;
  const rail = $('rail');
  const courseSelect = $('course');
  const count = $('count');
  const total = all.length;

  function load(i) {
    index = Math.max(0, Math.min(i, total - 1));
    const [title, text, fen, solution, hint, why, theme] = all[index], game = new Chess(fen);
    const dests = new Map();
    for (const m of game.moves({ verbose: true })) dests.set(m.from, [...(dests.get(m.from) || []), m.to]);
    const color = game.turn() === 'w' ? 'white' : 'black';
    courseSelect.value = String(index - index % 4);
    $('demo').disabled = false;
    $('demo').textContent = 'Ver ideia';
    $('title').textContent = title;
    $('lesson').textContent = text;
    $('lessonTip').textContent = `Conceito · ${theme}: ${didacticThemeTip(theme)}`;
    $('prev').disabled = index === 0;
    $('next').disabled = index === total - 1;
    $('feedback').textContent = (localStorage['lesson' + index] ? '✓ Concluída · ' : '') + (color === 'white' ? 'Brancas' : 'Pretas') + ' jogam';
    const after = (from, to) => {
      if (from + to !== solution.slice(0, 4)) {
        $('feedback').textContent = hint;
        loadPosition();
        return;
      }
      const move = game.move(solution);
      board.set({ fen: game.fen(), lastMove: [from, to], turnColor: color === 'white' ? 'black' : 'white', check: game.inCheck(), movable: { color: undefined } });
      localStorage['lesson' + index] = '1';
      recordStudyActivity('lesson', { index, theme });
      $('feedback').textContent = '✓ ' + move.san + ' · ' + why;
      $('demo').disabled = true;
      board.setAutoShapes([]);
      updateCount();
    };
    function loadPosition() {
      const config = { fen, orientation: color, turnColor: color, lastMove: undefined, check: game.inCheck(), premovable: { enabled: false }, movable: { free: false, color, dests, events: { after } } };
      if (board) board.set(config);
      else board = Chessground($('practice'), config);
    }
    loadPosition();
    board.setAutoShapes([]);
    updateCount();
  }

  function updateCount() {
    const completed = Array.from({ length: total }, (_, i) => localStorage['lesson' + i]).filter(Boolean).length;
    count.textContent = completed + ' / ' + total + ' concluídas';
    const bar = $('academyBar');
    if (bar) bar.style.width = Math.round((completed / total) * 100) + '%';

    const activeTrack = trackForLesson(index);
    const tracksEl = $('academyTracks');
    if (tracksEl) {
      tracksEl.replaceChildren();
      for (const tr of ACADEMY_TRACKS) {
        const trDone = tr.lessonIndexes.filter(i => localStorage['lesson' + i] === '1').length;
        const trTotal = tr.lessonIndexes.length;
        const isCurrent = tr.id === activeTrack.id;
        const pct = Math.round((trDone / trTotal) * 100);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'track-pill' + (isCurrent ? ' active' : '') + (trDone === trTotal ? ' done' : '');
        btn.dataset.track = tr.id;
        btn.setAttribute('aria-pressed', String(isCurrent));
        btn.title = tr.summary;
        btn.innerHTML = `
          <span class="track-pill-top"><strong>${tr.title}</strong><em>${trDone}/${trTotal}</em></span>
          <span class="track-pill-sub">${tr.level}</span>
          <span class="track-pill-bar"><i style="width:${pct}%"></i></span>
        `;
        btn.onclick = () => {
          const nextPending = tr.lessonIndexes.find(i => localStorage['lesson' + i] !== '1');
          load(nextPending ?? tr.lessonIndexes[0]);
        };
        tracksEl.append(btn);
      }
    }

    const banner = $('trackBanner');
    if (banner) {
      const posInTrack = activeTrack.lessonIndexes.indexOf(index) + 1;
      banner.textContent = `${activeTrack.title} · Etapa ${posInTrack} de ${activeTrack.lessonIndexes.length} · ${activeTrack.summary}`;
    }

    rail.replaceChildren();
    for (let i = index - index % 4; i < index - index % 4 + 4; i++) {
      const b = document.createElement('button'), done = !!localStorage['lesson' + i];
      b.textContent = (done ? '✓ ' : '') + (i % 4 + 1);
      b.title = all[i][0];
      b.className = (done ? 'done ' : '') + (index === i ? 'current' : '');
      b.onclick = () => load(i);
      rail.append(b);
    }
  }

  function toggleDemo() {
    if ($('demo').textContent === 'Ocultar') return load(index);
    const [, , , uci, hint] = all[index];
    board.setAutoShapes([{ orig: uci.slice(0, 2), dest: uci.slice(2, 4), brush: 'green' }]);
    $('feedback').textContent = hint;
    $('demo').textContent = 'Ocultar';
  }

  function train(pool, mode) {
    modal.addEventListener('close', () => practice(pool, mode), { once: true });
    modal.close();
  }

  const due = dueTasks(JSON.parse(localStorage.missed || '{}'), JSON.parse(localStorage.intervals || '{}'));
  $('due').hidden = !due.length;
  $('due').textContent = 'Meus erros · ' + due.length + ' para hoje →';
  $('due').onclick = () => train(due, 'review');

  $('prev').onclick = () => load(index - 1);
  $('next').onclick = () => load(index + 1);
  $('demo').onclick = toggleDemo;
  $('similar').onclick = () => train(puzzles.filter(p => p[3] === all[index][6]));
  courseSelect.onchange = () => load(parseInt(courseSelect.value));
  modal.addEventListener('close', () => board?.destroy(), { once: true });

  const initial = Number.isInteger(startIndex)
    ? startIndex
    : Math.max(0, all.findIndex((_, i) => !localStorage['lesson' + i]));
  load(initial);
}

$('learn').onclick = () => openAcademy();
