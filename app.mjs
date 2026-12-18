import { dueTasks } from './spacing.mjs';
import { markKings } from './marks.mjs';
import book from './openings.json' with { type: 'json' };
import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import { Chessground } from './node_modules/@lichess-org/chessground/dist/chessground.js';
import { best } from './engine.mjs';
import { timer } from './clock.mjs';
import extra from './rivals.json' with { type: 'json' };
import { LEGENDS } from './legends.mjs';
import { chooseDetailed } from './rivals.mjs';
import { inspectProfile } from './strength.mjs';
import { safeHeuristicMove } from './strength-tactics.mjs';
import { BASE_BOTS, getBotMeta, botAvatarSvg, playerAvatarSvg, openBotGallery, botContextualLine } from './bots.mjs';
import { buildDailyPlan, openDailyPlan } from './study.mjs';
import { openAcademy } from './learn.mjs';
import { initHome } from './home.mjs';
import { createLiveEval } from './live-eval.mjs';

const $ = id => document.getElementById(id);

const clock = timer(flag => {
  bumpEpoch();
  $('promote').onclose = null;
  $('promote').close();
  finish(flag === side ? 0 : 1, true, 'tempo');
  $('status').textContent += ' · Tempo';
});

const bots = [...BASE_BOTS, ...extra, ...LEGENDS];
let game = new Chess(), side = 'w', bot = 1, matchTime = 0, finished = false, assisted = false, engineDegraded = false, epoch = 0, rating = Number(localStorage.rating || 800), historyList = JSON.parse(localStorage.games || '[]');
let announcedOpening = false, lastSpeechPly = -10, speechDismissed = false, lastBotDecision = null, activeBotAbort = null;
let ground = Chessground($('board'), { movable: { free: false, events: { after: human } }, premovable: { enabled: false } });
const liveEval = createLiveEval({ root: $('liveEval'), valueEl: $('liveEvalValue') });

function bumpEpoch() {
  epoch++;
  if (activeBotAbort) {
    try { activeBotAbort.abort(); } catch {}
    activeBotAbort = null;
  }
  return epoch;
}

function currentBotInfo(idx = bot) {
  return inspectProfile(bots[idx] || bots[0]);
}

function updateMatchNotice() {
  const msg = $('message');
  if (!msg || finished) return;
  const info = currentBotInfo(bot);
  if (engineDegraded) {
    msg.textContent = 'Motor principal indisponível em um lance · resposta reserva usada e rating preservado.';
    return;
  }
  if (lastBotDecision?.source === 'players-book') {
    const gamesInfo = lastBotDecision.bookGames ? ` (${lastBotDecision.bookGames} partidas)` : '';
    msg.textContent = `Livro histórico ativo · base de partidas de ${info.name}${gamesInfo} · simulação sem equivalência oficial de rating.`;
    return;
  }
  if (lastBotDecision?.source === 'style-book') {
    msg.textContent = `Repertório estilístico ativo · simulação inspirada em ${info.name} · sem equivalência oficial de rating.`;
    return;
  }
  if (info.kind === 'legend') {
    msg.textContent = `Partida de simulação de estilo · inspirada em ${info.name}, sem equivalência oficial de rating.`;
    return;
  }
  msg.textContent = '';
}

function sayBot(event, detail = {}, force = false) {
  const box = $('botSpeech');
  if (!box) return;
  if (speechDismissed && !force) return;
  const line = botContextualLine(bot, bots, event, detail);
  if (!line) return;
  speechDismissed = false;
  lastSpeechPly = detail.ply ?? game.history().length;
  box.hidden = false;
  box.replaceChildren();
  const speaker = document.createElement('span');
  speaker.className = 'bot-speech-name';
  speaker.textContent = bots[bot][0];
  const quote = document.createElement('span');
  quote.className = 'bot-speech-text';
  quote.textContent = line;
  const dismiss = document.createElement('button');
  dismiss.type = 'button';
  dismiss.className = 'bot-speech-close';
  dismiss.setAttribute('aria-label', 'Ocultar fala do bot');
  dismiss.title = 'Ocultar fala';
  dismiss.textContent = '×';
  dismiss.onclick = () => { speechDismissed = true; box.hidden = true; };
  box.append(speaker, quote, dismiss);
}

function render() {
  const color = c => c === 'w' ? 'white' : 'black', dests = new Map(), moves = game.history({ verbose: true }), last = moves.at(-1);
  for (const m of game.moves({ verbose: true })) dests.set(m.from, [...(dests.get(m.from) || []), m.to]);
  ground.setAutoShapes([]);
  ground.set({
    fen: game.fen(), orientation: color(side), turnColor: color(game.turn()), check: game.inCheck(),
    lastMove: last ? [last.from, last.to] : undefined, movable: { color: game.turn() === side && !finished ? color(side) : undefined, dests }
  });
  markKings($('board'), game.fen());
  if ($('topAvatar')) $('topAvatar').innerHTML = botAvatarSvg(bot, bots);
  if ($('bottomAvatar')) $('bottomAvatar').innerHTML = playerAvatarSvg();
  const botInfo = currentBotInfo(bot);
  const isLegend = botInfo.kind === 'legend';
  const topLabel = isLegend
    ? `${bots[bot][0]}  ·  Simulação de estilo`
    : botInfo.kind === 'engine'
      ? `${bots[bot][0]}  ·  Motor offline`
      : `${bots[bot][0]}  ·  ${bots[bot][1]}`;
  const bottomSuffix = assisted
    ? '  ·  Treino sem pontos'
    : engineDegraded
      ? '  ·  Motor reserva (sem pontos)'
      : isLegend
        ? '  ·  Simulação (sem pontos)'
        : '';
  $('top').textContent = topLabel;
  $('top').dataset.simulation = String(isLegend);
  $('top').dataset.bookActive = String(Boolean(lastBotDecision?.bookActive));
  $('bottom').textContent = 'Você  ·  ' + rating + bottomSuffix;
  const captured = { w: [], b: [] }, pieces = { q: '♛', r: '♜', n: '♞', b: '♝', p: '♟' };
  for (const m of moves) if (m.captured) captured[m.color].push(pieces[m.captured]);
  for (const id of ['top', 'bottom']) {
    const c = id === 'bottom' ? side : side === 'w' ? 'b' : 'w';
    const el = $(id).parentElement;
    el.dataset.turn = String(c === game.turn() && !finished);
    const captures = document.createElement('small');
    captures.title = 'Peças capturadas';
    captures.textContent = captured[c].sort().join('');
    $(id).append(captures);
  }
  $('status').textContent = (game.inCheck() ? 'Xeque!  ' : '') + (game.turn() === side ? 'Sua vez' : bots[bot][0] + ' está pensando…');
  $('moves').textContent = moves.map((m, i) => (i % 2 ? '' : (1 + i / 2) + '. ') + m.san).join('  ');
  $('moves').scrollTop = $('moves').scrollHeight;
  $('opening').textContent = moves.map(m => book[m.after.split(' ').slice(0, 4).join(' ')]).filter(Boolean).at(-1) || '';
  $('review').hidden = !finished;
  for (const id of ['hint', 'coach']) $(id).disabled = finished || game.turn() !== side;
  $('undo').disabled = finished || moves.length <= (side === 'w' ? 0 : 1);
  $('give').disabled = finished || !moves.length;
  $('board').closest('section').setAttribute('aria-label', 'Tabuleiro de xadrez');
}

function human(from, to) {
  if (game.get(from)?.type === 'p' && /[18]$/.test(to)) {
    const dialog = $('promote');
    dialog.returnValue = '';
    dialog.onclose = () => {
      if (!dialog.returnValue) return render();
      game.move({ from, to, promotion: dialog.returnValue });
      advance();
    };
    return dialog.showModal();
  }
  game.move({ from, to });
  advance();
}

let audio;
function moveSound() {
  if (localStorage.sound !== '1') return;
  audio ??= new AudioContext();
  const oscillator = audio.createOscillator(), gain = audio.createGain();
  oscillator.frequency.value = game.inCheck() ? 720 : game.history({ verbose: true }).at(-1)?.captured ? 350 : 490;
  gain.gain.setValueAtTime(.12, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(.001, audio.currentTime + .10);
  oscillator.connect(gain).connect(audio.destination); oscillator.start(); oscillator.stop(audio.currentTime + .11);
}

async function advance() {
  if (game.history().length) moveSound();
  clock.switchTo(game.turn());
  if (finished) return;
  const ticket = bumpEpoch();
  $('message').textContent = '';
  render();
  liveEval.update(game, side);
  updateMatchNotice();
  const moves = game.history({ verbose: true });
  const last = moves.at(-1);
  if (last && !game.isGameOver()) {
    const openingName = $('opening').textContent;
    if (!announcedOpening && openingName && moves.length >= 2) {
      announcedOpening = true;
      sayBot('opening', { opening: openingName, ply: moves.length });
    } else if (last.color === side && (last.san === 'O-O' || last.san === 'O-O-O')) {
      sayBot('castle', { ply: moves.length });
    } else if (game.inCheck() && moves.length - lastSpeechPly >= 4) {
      sayBot(last.color === side ? 'playerCheck' : 'botCheck', { ply: moves.length });
    } else if (last.captured && ['q', 'r', 'b', 'n'].includes(last.captured) && moves.length - lastSpeechPly >= 4) {
      sayBot(last.color === side ? 'playerCapture' : 'botCapture', { ply: moves.length });
    }
  }
  if (game.isGameOver()) {
    finish(game.isCheckmate() ? (side === game.turn() ? 0 : 1) : 0.5);
  } else if (game.turn() !== side) {
    await new Promise(resolve => setTimeout(resolve, 350));
    if (ticket !== epoch || finished) return;
    const controller = new AbortController();
    activeBotAbort = controller;
    let decision = null;
    try {
      decision = await chooseDetailed(game, bots[bot], rating, { signal: controller.signal });
    } catch (err) {
      if (ticket !== epoch || finished || err?.name === 'AbortError') return;
      decision = null;
    } finally {
      if (activeBotAbort === controller) activeBotAbort = null;
    }
    if (ticket !== epoch || finished) return;

    const applyUci = (uci) => {
      if (typeof uci !== 'string' || uci.length < 4) return null;
      try {
        return game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || undefined });
      } catch {
        return null;
      }
    };

    let applied = decision?.move ? applyUci(decision.move) : null;
    if (!applied) {
      engineDegraded = true;
      const fallbackUci = safeHeuristicMove(game, { style: currentBotInfo(bot).style });
      if (!fallbackUci) return;
      applied = applyUci(fallbackUci);
      decision = {
        move: fallbackUci,
        source: 'heuristic-fallback',
        bookActive: false,
        simulated: currentBotInfo(bot).simulated,
        degraded: true,
        fallback: true
      };
    } else if (decision.degraded) {
      engineDegraded = true;
    }

    if (ticket === epoch && !finished && applied) {
      lastBotDecision = decision;
      advance();
    }
  }
}

function finish(score, reviewNow = true, cause = '') {
  if (finished) return;
  clock.stop();
  finished = true;
  if (activeBotAbort) {
    try { activeBotAbort.abort(); } catch {}
    activeBotAbort = null;
  }
  if (!game.isGameOver()) liveEval.cancel();
  const initial = rating;
  const isLegend = currentBotInfo(bot).kind === 'legend';
  const unrated = assisted || engineDegraded || isLegend;
  if (!unrated) {
    const K = 32;
    const expected = 1 / (1 + Math.pow(10, (bots[bot][1] - rating) / 400));
    rating += Math.round(K * (score - expected));
  }
  historyList.unshift({
    playerRating: initial, botRating: bots[bot][1],
    cause,
    pgn: game.pgn(),
    bot,
    side,
    score,
    assisted: unrated,
    simulated: isLegend,
    engineDegraded,
    date: Date.now(),
    delta: rating - initial
  });
  localStorage.rating = rating;
  localStorage.games = JSON.stringify(historyList);
  render();
  refreshStudyUI();
  const delta = rating - initial;
  markKings($('board'), game.fen(), score === .5 ? 'draw' : score === 1 ? side : (side === 'w' ? 'b' : 'w'));
  sayBot(score === 1 ? 'win' : score === 0.5 ? 'draw' : 'loss', { ply: game.history().length }, true);
  if (reviewNow && !$('modal').open) openReview(historyList[0]);
  const endTag = assisted
    ? ' · Treino'
    : engineDegraded
      ? ' · Sem pontos (motor reserva)'
      : isLegend
        ? ' · Simulação'
        : ' · ' + (delta > 0 ? '+' : '') + delta + ' pontos';
  $('status').textContent = (score === 1 ? 'Vitória' : score === 0.5 ? 'Empate' : 'Derrota') + endTag;
}

function syncBotPreview(idx = bot) {
  const safeIdx = Number.isInteger(idx) && bots[idx] ? idx : bot;
  const meta = getBotMeta(safeIdx, bots);
  const info = currentBotInfo(safeIdx);
  const isLegend = info.kind === 'legend';
  const isEngine = info.kind === 'engine';
  if (isLegend) {
    const prefix = info.fictional ? 'Interpretação livre' : 'Simulação de estilo';
    $('bio').textContent = bots[safeIdx][7].fide?.rating ? (bots[safeIdx][7].fide.current ? 'FIDE clássico' : 'Pico FIDE clássico') + ' · Força simulada' : `${prefix} · Nível estimado`;
  } else if (isEngine) {
    $('bio').textContent = info.meta?.description || (meta.summary + ' · ' + meta.pace);
  } else {
    $('bio').textContent = meta.summary + ' · ' + meta.pace;
  }
  if ($('botAvatarBtn')) $('botAvatarBtn').innerHTML = botAvatarSvg(safeIdx, bots);
  if ($('botNameBtn')) {
    $('botNameBtn').replaceChildren();
    const nameEl = document.createElement('span');
    nameEl.className = 'bot-name-label';
    nameEl.textContent = meta.name;
    const eloEl = document.createElement('span');
    eloEl.className = 'bot-name-elo';
    eloEl.textContent = isLegend ? String(bots[safeIdx][1]) : isEngine ? 'Motor' : String(meta.elo);
    $('botNameBtn').append(nameEl, eloEl);
    $('botNameBtn').title = isLegend
      ? `Trocar adversário (atual: ${meta.name} · Simulação de estilo)`
      : `Trocar adversário (atual: ${meta.name} · ${meta.elo})`;
  }
  if ($('botCard')) $('botCard').title = info.meta?.description || meta.personality;
}

function startMatch({ nextBot = Number($('bot').value), nextSide = $('side').value, nextTime = $('time').value } = {}) {
  const parsedBot = Number(nextBot);
  const targetBot = Number.isInteger(parsedBot) && bots[parsedBot] ? parsedBot : bot;
  const targetSide = nextSide === 'b' ? 'b' : 'w';
  const parsedTime = Number(nextTime);
  const targetTime = Number.isFinite(parsedTime) && parsedTime >= 0 ? parsedTime : 0;

  if (!finished && game.history().length) {
    if (!confirm('Encerrar a partida atual como desistência?')) {
      $('bot').value = String(bot);
      $('side').value = side;
      $('time').value = String(matchTime);
      syncBotPreview(bot);
      return false;
    }
    finish(0, false, 'desistência');
  }

  side = targetSide;
  bot = targetBot;
  matchTime = targetTime;
  $('bot').value = String(bot);
  $('side').value = side;
  $('time').value = String(matchTime);
  syncBotPreview(bot);

  game = new Chess();
  liveEval.reset(side);
  assisted = finished = engineDegraded = false;
  lastBotDecision = null;
  announcedOpening = false;
  lastSpeechPly = -10;
  speechDismissed = false;
  document.querySelector('#bottom + span').id = 'clock' + side;
  document.querySelector('#top + span').id = 'clock' + (side === 'w' ? 'b' : 'w');
  clock.reset(matchTime, 'w');
  sayBot('start', { ply: 0 }, true);
  advance();
  window.dispatchEvent(new Event('roque:board'));
  return true;
}

function openGallery(highlightBot = bot) {
  const initialBot = Number.isInteger(highlightBot) && bots[highlightBot] ? highlightBot : bot;
  openBotGallery({
    bots,
    currentBot: initialBot,
    rating,
    currentSide: $('side').value,
    currentTime: $('time').value,
    onPlay(idx, opts = {}) {
      startMatch({
        nextBot: idx,
        nextSide: opts.side ?? $('side').value,
        nextTime: opts.time ?? $('time').value
      });
    }
  });
}

function openPlan() {
  openDailyPlan({
    rating,
    historyList,
    onOpenLesson: idx => openAcademy(idx),
    onOpenTactics: async () => (await import('./tactics.mjs')).practice(),
    onOpenErrors: () => $('errors').click(),
    onOpenReview: entry => openReview(entry),
    onOpenBots: () => openGallery()
  });
}

function refreshStudyUI() {
  const plan = buildDailyPlan({ rating, historyList });
  const badge = $('planBadge');
  if (badge) {
    badge.textContent = plan.allDone ? '✓' : `${plan.completedCount}/${plan.totalCount}`;
    badge.className = plan.allDone ? 'done' : '';
  }
  const strip = $('dailyStrip');
  if (strip) {
    strip.innerHTML = `
      <span class="daily-strip-top">
        <strong>Roteiro de hoje</strong>
        <em>${plan.allDone ? '✓ Concluído' : `${plan.completedCount}/${plan.totalCount}`}</em>
      </span>
      <span class="daily-strip-next">${plan.allDone ? `Sequência ativa: ${plan.streak} ${plan.streak === 1 ? 'dia' : 'dias'}` : plan.nextStep.title}</span>
      <span class="daily-strip-bar"><i style="width:${plan.percent}%"></i></span>
    `;
  }
}

advance();
sayBot('start', { ply: 0 }, true);

bots.forEach(([name, elo], i) => {
  const info = inspectProfile(bots[i]);
  const tag = info.kind === 'legend' ? 'Simulação' : info.kind === 'engine' ? 'Motor' : elo;
  $('bot').add(new Option(name + ' · ' + tag, i, false, i === bot));
});
syncBotPreview(bot);
refreshStudyUI();

if ($('openBots')) $('openBots').onclick = () => openGallery();
if ($('botAvatarBtn')) $('botAvatarBtn').onclick = () => openGallery();
if ($('botNameBtn')) $('botNameBtn').onclick = () => openGallery();
if ($('plan')) $('plan').onclick = openPlan;
if ($('dailyStrip')) $('dailyStrip').onclick = openPlan;
window.addEventListener('open-daily-plan', openPlan);
window.addEventListener('study-updated', refreshStudyUI);
window.addEventListener('roque:chooseBot', (event) => {
  const idx = event?.detail;
  openGallery(Number.isInteger(idx) && bots[idx] ? idx : bot);
});
window.addEventListener('roque:board', () => {
  requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
});

$('play').onclick = () => openGallery();
$('close').onclick = () => $('modal').close();
$('new').onclick = () => startMatch();
$('give').onclick = () => {
  if (!finished && game.history().length && confirm('Desistir desta partida?')) {
    bumpEpoch();
    finish(0, true, 'desistência');
  }
};
$('undo').onclick = () => {
  if (finished || !game.history().some((_, i) => i % 2 === (side === 'w' ? 0 : 1))) return;
  do { game.undo(); } while (game.turn() !== side && game.history().length);
  assisted = true;
  lastBotDecision = null;
  advance();
};
for (const id of ['hint', 'coach']) $(id).onclick = async () => {
  if (finished || game.turn() !== side) return;
  const ticket = bumpEpoch(), msg = $('message');
  assisted = true;
  render();
  msg.textContent = 'Calculando…';
  let hint = '';
  try {
    const move = await best(game.fen());
    if (ticket !== epoch) return;
    const from = move.slice(0, 2), to = move.slice(2, 4);
    ground.setAutoShapes([{ orig: from, dest: to, brush: 'green' }]);
    hint = 'Sugestão · ' + from + ' → ' + to;
    msg.textContent = hint + ' · Treino sem pontos';
    if (id === 'coach') {
      msg.textContent = hint + ' · Consultando o Ollama…';
      const explanation = await window.coach.explain(game.fen(), game.history().slice(-8).join(' '), move);
      if (ticket === epoch) msg.textContent = hint + ' · ' + explanation;
    }
  } catch {
    if (ticket === epoch) msg.textContent = hint ? hint + ' · Abra o Ollama com um modelo local para ler a explicação.' : 'Motor indisponível. Tente novamente.';
  }
};

async function openReview(entry) {
  const { review } = await import('./replay.mjs');
  if (!entry) return;
  entry.rival = bots[entry.bot]?.[0] || 'Bot';
  await review(entry);
}
$('review').onclick = () => openReview(historyList[0]);

$('stats').onclick = () => {
  const count = score => historyList.filter(g => g.score === score).length;
  const content = $('content');
  const reviewed = historyList.filter(g => Number.isFinite(g.accuracy));
  const mean = reviewed.reduce((s, g) => s + g.accuracy, 0) / reviewed.length;
  const record = color => {
    const games = historyList.filter(g => g.side === color);
    return games.length ? Math.round(100 * games.filter(g => g.score === 1).length / games.length) + '%' : '—';
  };
  const plan = buildDailyPlan({ rating, historyList });
  content.innerHTML = `
    <div id="statsModal">
      <div class="modal-head">
        <span class="eyebrow">Resumo local</span>
        <h2>Histórico e estatísticas</h2>
      </div>
      <div class="stats-grid">
        <div class="stat-card"><span>Rating pessoal</span><strong>${rating}</strong><small>${count(1)} vitórias · ${count(.5)} empates · ${count(0)} derrotas</small></div>
        <div class="stat-card"><span>Precisão média</span><strong>${reviewed.length ? Math.round(mean) + '%' : '—'}</strong><small>${reviewed.length} partidas revisadas</small></div>
        <div class="stat-card"><span>Táticas</span><strong>${localStorage.tacticRating || 600}</strong><small>${localStorage.solved || 0} resolvidas</small></div>
        <div class="stat-card"><span>Vitórias por cor</span><strong>${record('w')} / ${record('b')}</strong><small>Brancas / Pretas · Roteiro ${plan.completedCount}/${plan.totalCount}</small></div>
      </div>
      <div class="section-label">Partidas recentes</div>
      <div id="gamesList" class="games-list"></div>
    </div>
  `;
  const list = $('gamesList');
  if (!historyList.length) {
    const empty = document.createElement('p');
    empty.className = 'muted-note';
    empty.textContent = 'Nenhuma partida encerrada ainda. Jogue contra um bot para começar seu histórico.';
    list.append(empty);
  }
  for (const entry of historyList) {
    const row = document.createElement('button');
    row.className = 'game-row';
    const rivalName = bots[entry.bot]?.[0] || 'Bot';
    const outcome = ['Derrota', 'Empate', 'Vitória'][entry.score * 2];
    const deltaLabel = entry.assisted ? 'Treino' : (entry.delta > 0 ? '+' : '') + entry.delta;
    row.textContent = new Date(entry.date).toLocaleDateString('pt-BR') + ' · ' + rivalName + ' · ' + outcome + ' · ' + deltaLabel + (entry.accuracy != null ? ' · ' + entry.accuracy + '% · ' + (entry.opening || '') : '') + '  ›';
    row.onclick = () => openReview(entry);
    list.append(row);
  }
  $('modal').showModal();
};

if ($('insights')) {
  $('insights').onclick = async () => {
    const { openInsights } = await import('./insights.mjs');
    await openInsights({ bots, historyList, rating, onReview: openReview });
  };
}

window.addEventListener('reviewed', () => {
  localStorage.games = JSON.stringify(historyList);
  refreshStudyUI();
});

$('puzzles').onclick = async () => (await import('./tactics.mjs')).practice();
$('errors').onclick = async () => {
  const queue = JSON.parse(localStorage.missed || '{}'), pool = dueTasks(queue, JSON.parse(localStorage.intervals || '{}'));
  if (pool.length) return (await import('./tactics.mjs')).practice(pool, 'review');
  $('content').innerHTML = `
    <div class="modal-head">
      <span class="eyebrow">Revisão espaçada</span>
      <h2>Meus erros</h2>
    </div>
    <p class="muted-note">${Object.keys(queue).length ? 'Tudo em dia! As posições voltam automaticamente na próxima data de revisão.' : 'Ainda sem erros para treinar. Revise uma partida até o fim para guardar as posições que merecem outra tentativa.'}</p>
  `;
  $('modal').showModal();
};

$('repertoire').onclick = async () => {
  const { default: lines } = await import('./lines.json', { with: { type: 'json' } });
  $('content').innerHTML = `
    <div class="modal-head">
      <span class="eyebrow">Repertório offline</span>
      <h2>Treinar aberturas</h2>
      <p class="muted-note">Escolha uma linha para praticar com as brancas ou pretas.</p>
    </div>
    <div class="repertoire-bar">
      <input id="query" placeholder="Nome ou código ECO (ex.: C50)" aria-label="Pesquisar abertura">
      <select id="as" aria-label="Cor para treinar"><option value="w">Brancas</option><option value="b">Pretas</option></select>
    </div>
    <div id="matches"></div>
  `;
  const normalize = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  $('query').oninput = () => {
    $('matches').replaceChildren();
    for (const [name, line] of lines.filter(([n]) => normalize(n).includes(normalize($('query').value)))) {
      const button = document.createElement('button');
      button.textContent = name + ' · ' + line.length + ' lances individuais';
      button.onclick = () => drillLine(name, line, $('as').value);
      $('matches').append(button);
    }
  };
  $('query').oninput(); $('modal').showModal();
};

async function drillLine(name, line, color) {
  const g = new Chess(), sequence = [...line];
  if (color === 'b') g.move(sequence.shift());
  if (sequence.length % 2 === 0) sequence.pop();
  (await import('./tactics.mjs')).practice([[g.fen(), sequence.join(' '), 0, name]]);
}

$('theme').onclick = () => document.body.dataset.palette = localStorage.palette = (Number(localStorage.palette || 0) + 1) % 3;
document.body.dataset.palette = localStorage.palette || '0';
$('sound').onclick = () => { localStorage.sound = localStorage.sound === '1' ? '0' : '1'; $('sound').querySelector('.word').textContent = localStorage.sound === '1' ? 'Som ✓' : 'Som'; };
if (localStorage.sound === '1') $('sound').querySelector('.word').textContent = 'Som ✓';

$('friends').onclick = async () => {
  const ips = await window.rooms.networks();
  $('content').innerHTML = `
    <div class="modal-head">
      <span class="eyebrow">Rede local (LAN)</span>
      <h2>Amigos na rede local</h2>
      <p class="muted-note">Para jogar com quem está no mesmo Wi-Fi ou rede privada. Quem receber o convite joga com as pretas pelo navegador, sem criar conta. A conexão local usa HTTP sem criptografia.</p>
    </div>
    <select id="network" aria-label="Rede da sala"></select>
    <button id="host" class="primary">Abrir sala</button>
    <p id="notice" class="muted-note">Fechar a janela da sala encerra a partida. A mesa funciona sem relógio e sem pontos. Para partidas entre redes diferentes, use o botão Internet.</p>
  `;
  for (const ip of ips) $('network').add(new Option('Rede local · ' + ip, ip));
  $('network').add(new Option('Só neste computador', '127.0.0.1'));
  $('host').onclick = async () => {
    try { if (await window.rooms.open($('network').value)) return $('modal').close(); } catch {}
    $('notice').textContent = 'Não foi possível abrir a sala. Confira a rede selecionada.';
  };
  $('modal').showModal();
};

function openOnlineModal(status, initialError = '') {
  const savedHost = localStorage.onlineHostUrl || '';
  const localActive = Boolean(status?.loopbackActive);
  $('content').innerHTML = `
    <div id="onlinePanel">
      <div class="modal-head">
        <span class="eyebrow">Portal web separado · Navegador padrão</span>
        <h2>Jogar pela Internet</h2>
        <p class="muted-note">O Roque desktop continua offline e não embute login nem senhas no Electron. O modo Internet abre o portal web separado diretamente no seu navegador padrão.</p>
      </div>
      ${status?.envInvalid ? '<div class="online-alert">A variável <code>ROQUE_ONLINE_URL</code> foi ignorada porque aceita apenas endereços <strong>HTTPS</strong> válidos.</div>' : ''}
      <div class="online-card">
        <div class="online-card-top">
          <strong>1. Servidor separado neste computador</strong>
          <span class="online-status ${localActive ? 'active' : ''}">${localActive ? '● Ativo em 127.0.0.1:8787' : '○ Não iniciado'}</span>
        </div>
        <p class="muted-note">Para iniciar o portal separado localmente sem expor nada publicamente, abra um terminal na pasta do Roque e execute:</p>
        <pre class="online-cmd"><code>npm run online</code></pre>
        <p class="muted-note">Depois de iniciado, o portal fica disponível apenas neste computador em <code>http://127.0.0.1:8787</code>.</p>
        <button type="button" id="openLocalPortal" class="${localActive ? 'primary' : ''}">Abrir portal local (127.0.0.1:8787)</button>
      </div>
      <form id="onlineHostForm" class="online-card">
        <div class="online-card-top">
          <strong>2. Endereço HTTPS do servidor do anfitrião (opcional)</strong>
        </div>
        <p class="muted-note">Se um anfitrião já hospedou o servidor separado com HTTPS, informe o endereço abaixo (validado no processo principal) ou configure <code>ROQUE_ONLINE_URL</code> ao iniciar o app.</p>
        <div class="online-host-row">
          <input id="onlineHostInput" type="url" placeholder="https://roque.seu-anfitriao.com" aria-label="Endereço HTTPS do servidor do anfitrião">
          <button type="submit" id="openHostPortal" class="primary">Abrir HTTPS</button>
        </div>
      </form>
      <p id="onlineFeedback" class="online-feedback" role="status"></p>
      <div class="online-lan-bridge">
        <span>Está no mesmo Wi-Fi que seu amigo?</span>
        <button type="button" id="switchToLan">Abrir Amigos LAN</button>
      </div>
    </div>
  `;
  const input = $('onlineHostInput');
  const feedback = $('onlineFeedback');
  if (input && savedHost) input.value = savedHost;
  if (feedback && initialError) feedback.textContent = initialError;

  $('openLocalPortal').onclick = async () => {
    feedback.textContent = 'Verificando servidor local em 127.0.0.1:8787…';
    const res = await window.onlinePortal.openLoopback().catch(() => ({ ok: false, error: 'Falha ao consultar o processo principal.' }));
    if (res?.ok) {
      feedback.textContent = 'Portal local aberto no navegador padrão.';
      $('modal').close();
      $('message').textContent = 'Portal online local aberto no navegador padrão.';
    } else {
      feedback.textContent = res?.error || 'Inicie o servidor separado com "npm run online" e tente novamente.';
    }
  };

  $('onlineHostForm').onsubmit = async (e) => {
    e.preventDefault();
    const candidate = input.value.trim();
    if (!candidate) {
      feedback.textContent = 'Digite um endereço HTTPS (ex.: https://roque.exemplo.com) ou use o servidor local acima.';
      return;
    }
    const res = await window.onlinePortal.openHost(candidate).catch(() => ({ ok: false, error: 'Falha ao validar endereço.' }));
    if (res?.ok) {
      try { localStorage.onlineHostUrl = res.url; } catch {}
      $('modal').close();
      $('message').textContent = 'Portal do anfitrião aberto no navegador padrão.';
    } else {
      feedback.textContent = res?.error || 'Endereço inválido. Use apenas URL HTTPS completa.';
    }
  };

  $('switchToLan').onclick = () => {
    $('modal').close();
    $('friends').click();
  };

  $('modal').showModal();
}

if ($('online')) {
  $('online').onclick = async () => {
    const portal = window.onlinePortal;
    if (!portal) return openOnlineModal(null, 'Canal IPC do portal online indisponível neste ambiente.');
    const status = await portal.status().catch(() => null);
    if (status?.configured) {
      const res = await portal.openEnv().catch(() => ({ ok: false, error: 'Não foi possível abrir o portal online.' }));
      if (res?.ok) {
        $('message').textContent = 'Portal online aberto no navegador padrão.';
        return;
      }
      return openOnlineModal(status, res?.error || 'Não foi possível abrir o portal configurado.');
    }
    openOnlineModal(status);
  };
}

for (const item of document.querySelectorAll('nav button')) item.title = item.title || item.getAttribute('aria-label');

initHome({
  bots,
  getRating: () => rating,
  getHistory: () => historyList,
  onReview: entry => openReview(entry),
  hasGame: () => !finished && game.history().length > 0,
  getBot: () => bot
});
