import { compareMoves } from './compare-moves.mjs';
import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import { Chessground } from './node_modules/@lichess-org/chessground/dist/chessground.js';
import book from './openings.json' with { type: 'json' };
import { evaluate, classify } from './analysis.mjs';
import { summary, graph } from './metrics.mjs';
import { grades, icon, compare } from './report.mjs';
import { markKings } from './marks.mjs';
import { recordStudyActivity, recommendPostGameAction } from './study.mjs';

const cache = new Map();
const $ = id => document.getElementById(id);

export async function review(entry) {
  const { pgn, side } = entry;
  const game = new Chess();
  game.loadPgn(pgn);
  const moves = game.history({ verbose: true }), positions = [moves[0]?.before || game.fen(), ...moves.map(m => m.after)];
  const them = side === 'w' ? 'b' : 'w';
  const ending = game.isDraw() || entry.score === .5 ? 'draw' : game.isCheckmate() ? (game.turn() === 'w' ? 'b' : 'w') : entry.score === 1 ? side : entry.score === 0 ? them : '';
  const modal = $('modal'), panel = $('content');
  panel.innerHTML = `<div class="review-head"><h2 id="outcome"></h2><span id="progress"></span></div>
    <div id="reviewGrid"><div class="stage"><div id="line"></div><div id="position"><div class="practice" id="replay"></div><span id="badge"></span><div id="balance"></div></div><div id="curve" title="Clique para ir ao lance"></div></div>
    <div class="insight"><div id="tabs"><button data-pane="grade">Resumo</button><button data-pane="walk">Lances</button><button data-pane="numbers">Estatísticas</button></div>
    <div id="grade"><div id="scores"></div><div id="classes"></div><button class="primary" id="begin">Rever a partida →</button><div id="postGameStudy" class="post-game-study" hidden></div></div>
    <div id="numbers" hidden></div><div id="walk" hidden>
    <div class="review-head"><strong id="verdict"></strong><span id="eval"></span></div>
    <div id="reason"></div><div id="suggest"></div><div id="walkTip" class="walk-tip"></div><div id="compareMoves" class="controls"></div>
    <div class="controls"><button id="first" title="Início">|‹</button><button id="back" title="Anterior">←</button><button id="step" title="Próximo">→</button><button id="last" title="Fim">›|</button></div>
    <div class="controls"><button id="worst">Maior erro</button><button id="mistake">Próximo erro</button></div><button id="retry" class="primary">Refazer este lance</button><div id="notation"></div></div></div></div>`;
  $('outcome').textContent = (ending === 'draw' ? 'Empate' : !ending ? 'Revisão' : ending === side ? 'Vitória' : 'Derrota') + (game.isCheckmate() ? ' por xeque-mate' : game.isStalemate() ? ' por afogamento' : game.isThreefoldRepetition() ? ' por repetição' : game.isInsufficientMaterial() ? ' por material insuficiente' : entry.cause ? ' por ' + entry.cause : '');
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  const board = Chessground($('replay'), { orientation: side === 'w' ? 'white' : 'black', viewOnly: true });
  const scores = [], results = [], names = [];
  let index = moves.length, closed = false;
  positions.forEach((fen, i) => names.push(book[fen.split(' ').slice(0, 4).join(' ')] || names[i - 1] || 'Posição inicial'));
  const mistakes = () => results.map((r, i) => r && moves[i - 1].color === side && (r.loss >= 50 || r.label === 'Chance perdida') ? i : 0).filter(Boolean);
  const rival = String(entry.rival || 'Bot').replace(/[^\p{L}0-9 -]/gu, '').slice(0, 20);
  const pct = n => n == null ? '—' : n + '%';
  const row = (title, a, b) => `<div class="duo"><b>${a}</b><span>${title}</span><b>${b}</b></div>`;
  function scorecard() {
    const [a, b] = [side, them].map(c => summary(moves, scores, results, c));
    const teams = row('Jogadores', 'Você', rival);
    const estimate = n => n.rating == null ? '—' : '≈ ' + n.rating + (n.sample < 8 ? '*' : '');
    $('scores').innerHTML = teams + row('Precisão', pct(a.accuracy), pct(b.accuracy)) + row('Rating da partida', estimate(a), estimate(b));
    const short = [a, b].some(t => t.sample > 0 && t.sample < 8);
    if (short) $('scores').insertAdjacentHTML('beforeend', '<small class="provisional">* Estimativa com poucos lances</small>');
    $('classes').innerHTML = compare(a, b);
    $('numbers').innerHTML = teams + ['Abertura', 'Meio-jogo', 'Final'].map((name, i) => row(name, pct(a.phases[i]), pct(b.phases[i]))).join('') +
      row('Lances', a.count, b.count) + row('Capturas', a.captures, b.captures) + row('Xeques', a.checks, b.checks) + row('Fora da teoria', a.sample, b.sample) +
      '<p>* Estimativa pouco confiável com menos de oito lances fora da teoria. Sem esses lances, o rating fica em branco.</p><p>A precisão usa as perdas avaliadas pelo Stockfish. O rating é uma estimativa interna de desempenho e não altera seus pontos. As fases usam os primeiros 8 pares de lances, os 22 seguintes e o restante.</p>';
  }
  function tab(name) {
    if ($('compareMoves').querySelector('[data-preview]')) show(index);
    for (const button of $('tabs').children) {
      const active = button.dataset.pane === name;
      $(button.dataset.pane).hidden = !active;
      button.setAttribute('aria-pressed', String(active));
    }
  }
  for (const button of $('tabs').children) button.onclick = () => tab(button.dataset.pane);
  $('notation').innerHTML = moves.map((m, i) => `<button data-ply="${i + 1}">${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'} ${m.san}</button>`).join('');
  tab('grade');
  scorecard();
  $('begin').onclick = () => { tab('walk'); show(mistakes()[0] || 1); };
  $('classes').onclick = e => {
    const label = e.target.closest('button')?.dataset.label;
    const col = e.target.closest('b');
    const selected = col?.textContent > 0 ? (col === col.parentElement.firstElementChild ? side : them) : null;
    const hits = results.flatMap((r, i) => r?.label === label && (!selected || moves[i - 1].color === selected) ? [i] : []);
    if (hits.length) {
      const own = hits.filter(i => moves[i - 1].color === side);
      const targets = own.length ? own : hits;
      tab('walk'); show(targets.find(i => i > index) || targets[0]);
    }
  };
  $('notation').onclick = e => { const b = e.target.closest('button'); if (b) show(Number(b.dataset.ply)); };
  function show(i) {
    index = Math.max(0, Math.min(i, moves.length));
    const current = $('notation').children[index - 1];
    $('notation').querySelector('.active')?.classList.remove('active');
    if (current) {
      current.classList.add('active');
      if (!$('walk').hidden) $('notation').scrollTop = Math.max(0, current.offsetTop - 52);
    }
    const m = moves[index - 1], r = results[index], score = scores[index]?.cp;
    $('retry').disabled = !r || m.color !== side || scores[index - 1].move === m.lan;
    $('curve').style.setProperty('--cursor', 100 * index / Math.max(1, moves.length) + '%');
    $('curve').innerHTML = graph(scores);
    const pos = new Chess(positions[index]);
    board.set({ fen: positions[index], turnColor: pos.turn() === 'w' ? 'white' : 'black', check: pos.inCheck(), lastMove: m ? [m.from, m.to] : undefined });
    markKings($('replay'), positions[index], index === moves.length ? ending : '');
    const badge = $('badge');
    badge.hidden = !r;
    if (r) {
      const x = m.to.charCodeAt(0) - 97, y = 8 - Number(m.to[1]);
      badge.style.left = ((side === 'w' ? x : 7 - x) + .91) * 12.5 + '%';
      badge.style.top = ((side === 'w' ? y : 7 - y) + .1) * 12.5 + '%';
      badge.innerHTML = icon(r.label);
      badge.title = grades[r.label][2];
      badge.hidden = index === moves.length && !!ending && m.piece === 'k';
    }
    $('balance').style.setProperty('--edge', 50 + 49 * Math.tanh((score || 0) / 350) + '%');
    $('line').textContent = names[index];
    $('verdict').textContent = m ? Math.ceil(index / 2) + (m.color === 'w' ? '. ' : '… ') + m.san + ' · ' + (r ? grades[r.label][2] : 'Analisando…') : 'Posição inicial';
    $('verdict').style.color = r ? 'color-mix(in srgb, ' + grades[r.label][1] + ' 68%, white)' : 'white';
    $('eval').textContent = score === undefined ? '' : Math.abs(score) > 9000 ? 'Mate · ' + (score > 0 ? 'brancas' : 'pretas') : (score > 0 ? '+' : '') + (score / 100).toFixed(2);
    if (index > 0 && r) {
      const previous = scores[index - 1].cp;
      if (Math.abs(previous) < 9000 && Math.abs(score) < 9000)
        $('eval').textContent = (previous > 0 ? '+' : '') + (previous / 100).toFixed(2) + ' → ' + $('eval').textContent;
    }
    $('reason').textContent = r?.reason || '';
    if (m?.san.endsWith('#')) $('reason').textContent = 'Xeque-mate. O rei não tem como escapar, bloquear o ataque ou capturar a peça atacante.';
    if (r?.loss >= 50 && scores[index].move) {
      const reply = new Chess(m.after).move(scores[index].move);
      const piece = { p: 'peão', n: 'cavalo', b: 'bispo', r: 'torre', q: 'dama' };
      if (reply.san.endsWith('#')) $('reason').textContent = 'O adversário pode dar mate imediato com ' + reply.san + '.';
      else if (reply.captured) $('reason').textContent = 'Com ' + reply.san + ', o adversário captura ' + (reply.captured === 'q' || reply.captured === 'r' ? 'uma ' : 'um ') + piece[reply.captured] + '.';
      else if (reply.san.endsWith('+')) $('reason').textContent = 'A resposta ' + reply.san + ' dá xeque e força uma defesa.';
    }
    $('suggest').textContent = '';
    const walkTip = $('walkTip');
    if (walkTip) {
      if (r && m?.color === side && (r.loss >= 50 || r.label === 'Chance perdida')) {
        walkTip.textContent = r.label === 'Chance perdida'
          ? 'Dica didática: antes de mover, verifique todos os xeques e capturas forçadas disponíveis.'
          : 'Dica didática: use Comparar para ver o lance alternativo no tabuleiro e depois clique em Refazer este lance.';
      } else {
        walkTip.textContent = '';
      }
    }
    compareMoves(board, m, null);
    if (r && scores[index - 1].move !== m.lan) {
      const alt = new Chess(m.before).move(scores[index - 1].move);
      const reply = scores[index].move && new Chess(m.after).move(scores[index].move);
      compareMoves(board, m, alt, reply, () => show(index));
      $('suggest').textContent = 'Melhor opção · ' + alt.san + '  (' + alt.from + ' → ' + alt.to + ')';
    }
    $('first').disabled = $('back').disabled = index === 0;
    $('last').disabled = $('step').disabled = index === moves.length;
    $('worst').disabled = $('mistake').disabled = !mistakes().length;
  }
  $('curve').onclick = e => { tab('walk'); show(Math.round((e.clientX - $('curve').getBoundingClientRect().left) * moves.length / $('curve').clientWidth)); };
  $('retry').onclick = async () => {
    const { practice } = await import('./tactics.mjs');
    if (closed) return;
    const task = [positions[index - 1], scores[index - 1].move, 600, 'Encontre uma opção melhor'];
    modal.addEventListener('close', () => practice([task], 'review'), { once: true });
    modal.close();
  };
  $('first').onclick = () => show(0);
  $('last').onclick = () => show(moves.length);
  $('back').onclick = () => show(index - 1);
  $('step').onclick = () => show(index + 1);
  $('mistake').onclick = () => show(mistakes().find(i => i > index) || mistakes()[0]);
  $('worst').onclick = () => show(mistakes().sort((a, b) => results[b].loss - results[a].loss)[0]);
  const keydown = e => {
    const id = { ArrowLeft: 'back', ArrowRight: 'step', Home: 'first', End: 'last' }[e.key];
    if (id) { tab('walk'); e.preventDefault(); $(id).click(); }
  };
  window.addEventListener('keydown', keydown);
  modal.addEventListener('close', () => { closed = true; window.removeEventListener('keydown', keydown); board.destroy(); }, { once: true });
  show(index);
  try {
    for (const [i, fen] of positions.entries()) {
      $('progress').textContent = 'Analisando · ' + i + '/' + moves.length;
      if (i === moves.length && game.isDraw()) scores[i] = { cp: 0, move: '' };
      else {
        scores[i] = cache.get(fen) || await evaluate(fen);
        cache.set(fen, scores[i]);
      }
      if (closed) return;
      if (i) results[i] = classify(moves[i - 1], scores[i - 1], scores[i], scores[i - 2]);
      if (i) {
        $('notation').children[i - 1].innerHTML += ' ' + icon(results[i].label);
        scorecard();
      }
      if (!$('compareMoves').querySelector('[data-preview]')) show(index);
    }
    const mine = summary(moves, scores, results, side);
    entry.accuracy = mine.accuracy;
    entry.opening = names.at(-1);
    const gameMistakes = mistakes();
    const queue = JSON.parse(localStorage.missed || '{}');
    const gameTasks = [];
    for (const i of gameMistakes) {
      const task = [positions[i - 1], scores[i - 1].move, 600, 'Revisão · ' + results[i].label];
      queue[positions[i - 1]] = task;
      gameTasks.push(task);
    }
    const saved = Object.fromEntries(Object.entries(queue).slice(-250));
    localStorage.missed = JSON.stringify(saved);
    const records = JSON.parse(localStorage.intervals || '{}');
    localStorage.intervals = JSON.stringify(Object.fromEntries(Object.entries(records).filter(([key]) => saved[key])));
    window.dispatchEvent(new Event('reviewed'));
    recordStudyActivity('review', { accuracy: mine.accuracy, mistakes: gameMistakes.length, opening: entry.opening });
    $('progress').textContent = 'Concluída · ' + gameMistakes.length + ' a rever';

    const bridge = $('postGameStudy');
    if (bridge && !closed) {
      const rec = recommendPostGameAction({
        phases: mine.phases,
        mistakesCount: gameMistakes.length,
        accuracy: mine.accuracy,
        opening: entry.opening
      });
      bridge.hidden = false;
      bridge.innerHTML = `
        <div class="post-study-head">
          <span class="eyebrow">Conexão pós-jogo</span>
          <strong>${rec.focusTitle}</strong>
        </div>
        <p>${rec.summaryLine} ${rec.explanation}</p>
        <div class="post-study-actions">
          ${gameTasks.length ? '<button type="button" id="reviewTrainErrors">Treinar erros desta partida</button>' : ''}
          <button type="button" id="reviewOpenLesson">Aula · ${rec.lessonTitle}</button>
          <button type="button" id="reviewOpenPlan">Roteiro de hoje</button>
        </div>
      `;
      if (gameTasks.length) {
        $('reviewTrainErrors').onclick = async () => {
          const { practice } = await import('./tactics.mjs');
          modal.addEventListener('close', () => practice(gameTasks, 'review'), { once: true });
          modal.close();
        };
      }
      $('reviewOpenLesson').onclick = async () => {
        const { openAcademy } = await import('./learn.mjs');
        modal.addEventListener('close', () => openAcademy(rec.lessonIndex), { once: true });
        modal.close();
      };
      $('reviewOpenPlan').onclick = () => {
        modal.addEventListener('close', () => window.dispatchEvent(new Event('open-daily-plan')), { once: true });
        modal.close();
      };
    }
  } catch (error) { if (!closed) $('progress').textContent = 'Análise interrompida'; console.error(error); }
}
