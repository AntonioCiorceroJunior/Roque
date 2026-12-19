import { getBotMeta, botAvatarSvg } from './bots.mjs';
import { buildDailyPlan } from './study.mjs';

let activeController = null;
let clockInterval = null;

const ICONS = {
  crownKnight: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M6 20h12"/><path d="M7.5 17h9l.8-5.2c.3-2.1-.6-4.3-2.4-5.4L12 4.6 9.5 6.4 7.8 9.2l2.4 1.1-1.6 3.5z"/><circle cx="11.6" cy="8.2" r=".7" fill="currentColor" stroke="none"/></svg>`,
  playBots: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="6.5 4.5 19.5 12 6.5 19.5 6.5 4.5" fill="currentColor" stroke="none"/></svg>`,
  resume: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="10.2 8.6 15.8 12 10.2 15.4 10.2 8.6" fill="currentColor" stroke="none"/></svg>`,
  clock: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.6 1.6"/><path d="M9 2h6"/></svg>`,
  lan: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="7" height="6" rx="1.5"/><rect x="14" y="14" width="7" height="6" rx="1.5"/><path d="M10 7h3a2 2 0 0 1 2 2v5"/><path d="M6.5 10v4a2 2 0 0 0 2 2H14"/></svg>`,
  globe: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8"/><path d="M3.6 15h16.8"/><path d="M12 3a13 13 0 0 1 0 18"/><path d="M12 3a13 13 0 0 0 0 18"/></svg>`,
  grid: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>`,
  compass: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polygon points="15.8 8.2 13.7 13.7 8.2 15.8 10.3 10.3 15.8 8.2"/></svg>`,
  teacher: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.5 12 5l9 4.5-9 4.5-9-4.5Z"/><path d="M6.5 11.4V16c0 1.4 2.5 2.8 5.5 2.8s5.5-1.4 5.5-2.8v-4.6"/><path d="M21 10v5.5"/></svg>`,
  tactics: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 2v3"/><path d="M12 19v3"/><path d="M2 12h3"/><path d="M19 12h3"/></svg>`,
  chevron: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="m9 6 6 6-6 6"/></svg>`,
  chart: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/></svg>`,
  flame: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3c1.6 2.8 5 4.8 5 9a5 5 0 1 1-10 0c0-2.1 1-4.1 2.5-5.6.2 1.4 1 2.4 2 2.9-.5-2.1-.3-4.2.5-6.3Z"/></svg>`,
  emptyBoard: `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M12 3.5v17"/><path d="M3.5 12h17"/><rect x="12" y="3.5" width="8.5" height="8.5" fill="currentColor" opacity="0.18" stroke="none"/><rect x="3.5" y="12" width="8.5" height="8.5" fill="currentColor" opacity="0.18" stroke="none"/></svg>`
};

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function formatRelativeDate(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const diffDays = Math.round((startToday - startDate) / 86400000);
  if (diffDays === 0) return 'Hoje';
  if (diffDays === 1) return 'Ontem';
  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function formatOutcome(score) {
  if (score === 1) return { label: 'Vitória', cls: 'is-win' };
  if (score === 0.5) return { label: 'Empate', cls: 'is-draw' };
  return { label: 'Derrota', cls: 'is-loss' };
}

function formatDelta(entry) {
  if (entry?.assisted) return { text: 'Treino', cls: '' };
  const delta = Number(entry?.delta);
  if (!Number.isFinite(delta)) return { text: '', cls: '' };
  if (delta > 0) return { text: `+${delta}`, cls: 'is-pos' };
  if (delta < 0) return { text: `${delta}`, cls: 'is-neg' };
  return { text: '0', cls: '' };
}

function readMentorStats() {
  const progress = safeJson('mentorProgress', {});
  if (!progress || typeof progress !== 'object') return { completed: 0, started: 0 };
  const entries = Object.values(progress).filter(item => item && typeof item === 'object');
  const completed = entries.filter(item => item.completed).length;
  return { completed, started: entries.length };
}

function readTacticsStats() {
  const rating = Number(localStorage.getItem('tacticRating') || 600);
  const solved = Number(localStorage.getItem('solved') || 0);
  return {
    rating: Number.isFinite(rating) ? rating : 600,
    solved: Number.isFinite(solved) && solved > 0 ? solved : 0
  };
}

function readClockState(gameActive) {
  if (!gameActive) return { running: false, text: '' };
  const bottom = document.querySelector('#bottom + span')?.textContent?.trim() || '';
  const top = document.querySelector('#top + span')?.textContent?.trim() || '';
  const w = document.getElementById('clockw')?.textContent?.trim() || '';
  const b = document.getElementById('clockb')?.textContent?.trim() || '';
  const clockPattern = /^\d{1,2}:\d{2}$/;
  const validBottom = clockPattern.test(bottom) ? bottom : '';
  const validTop = clockPattern.test(top) ? top : '';
  const validW = clockPattern.test(w) ? w : '';
  const validB = clockPattern.test(b) ? b : '';
  const running = Boolean(validBottom || validTop || validW || validB);
  return {
    running,
    text: validBottom || validTop || validW || validB
  };
}

function pickBotsAroundRating(bots, rating) {
  if (!Array.isArray(bots) || !bots.length) return { items: [], matchIdx: -1 };
  const all = bots.map((profile, idx) => ({
    idx,
    name: profile[0],
    elo: Number(profile[1]) || 800,
    meta: getBotMeta(idx, bots)
  }));

  const normalOnly = all.filter(b => b.meta.kind === 'bot');
  const pool = rating < 1950 && normalOnly.length >= 6 ? normalOnly : all;

  if (pool.length <= 6) {
    const sorted = [...pool].sort((a, b) => a.elo - b.elo || a.idx - b.idx);
    const closest = sorted.reduce((best, cur) =>
      Math.abs(cur.elo - rating) < Math.abs(best.elo - rating) ? cur : best, sorted[0]);
    return { items: sorted, matchIdx: closest ? closest.idx : -1 };
  }

  const minElo = Math.min(...pool.map(b => b.elo));
  const maxElo = Math.max(...pool.map(b => b.elo));
  const offsets = [-180, -80, 0, 80, 160, 260];

  let shift = 0;
  if (rating + offsets[0] < minElo) shift = minElo - (rating + offsets[0]);
  else if (rating + offsets[offsets.length - 1] > maxElo) shift = maxElo - (rating + offsets[offsets.length - 1]);

  const used = new Set();
  const picked = [];

  for (const offset of offsets) {
    const target = rating + offset + shift;
    let best = null;
    let bestScore = Infinity;
    for (const candidate of pool) {
      if (used.has(candidate.idx)) continue;
      const dist = Math.abs(candidate.elo - target);
      const maiaTieBreak = candidate.meta.kind === 'bot' && candidate.meta.engineKey === 'maia' ? -3 : 0;
      const score = dist + maiaTieBreak;
      if (score < bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    if (best) {
      used.add(best.idx);
      picked.push(best);
    }
  }

  picked.sort((a, b) => a.elo - b.elo || a.idx - b.idx);
  const closest = picked.reduce((best, cur) =>
    Math.abs(cur.elo - rating) < Math.abs(best.elo - rating) ? cur : best, picked[0]);

  return { items: picked, matchIdx: closest ? closest.idx : -1 };
}

export function initHome({ bots = [], getRating, getHistory, onReview, hasGame, getBot } = {}) {
  const root = document.getElementById('homeView');
  const mainEl = document.querySelector('main');
  const homeNav = document.getElementById('homeNav');
  const modal = document.getElementById('modal');

  if (!root) return null;

  if (activeController) activeController.abort();
  if (clockInterval) {
    clearInterval(clockInterval);
    clockInterval = null;
  }

  const controller = new AbortController();
  activeController = controller;
  const { signal } = controller;

  let isHomeVisible = true;
  let lastRenderedActive = false;

  const readRating = () => {
    const val = typeof getRating === 'function' ? Number(getRating()) : Number(localStorage.getItem('rating') || 800);
    return Number.isFinite(val) ? val : 800;
  };

  const readHistory = () => {
    const list = typeof getHistory === 'function' ? getHistory() : safeJson('games', []);
    return Array.isArray(list) ? list : [];
  };

  const readHasGame = () => Boolean(typeof hasGame === 'function' ? hasGame() : false);

  const readBotIdx = () => {
    const raw = typeof getBot === 'function' ? Number(getBot()) : Number(document.getElementById('bot')?.value);
    if (Number.isInteger(raw) && raw >= 0 && raw < bots.length) return raw;
    return bots.length > 1 ? 1 : 0;
  };

  function stopClockWatcher() {
    if (clockInterval) {
      clearInterval(clockInterval);
      clockInterval = null;
    }
  }

  function startClockWatcher() {
    stopClockWatcher();
    if (!isHomeVisible) return;
    const active = readHasGame();
    const clockState = readClockState(active);
    if (!active || !clockState.running) return;

    clockInterval = setInterval(() => {
      if (!isHomeVisible) {
        stopClockWatcher();
        return;
      }
      const stillActive = readHasGame();
      if (!stillActive) {
        stopClockWatcher();
        render();
        return;
      }
      const nextClock = readClockState(stillActive);
      const readout = root.querySelector('#homeClockReadout');
      if (readout && nextClock.text) {
        readout.textContent = nextClock.text;
      } else if (!nextClock.running) {
        stopClockWatcher();
        render();
      }
    }, 500);
  }

  function scheduleBoardResize() {
    if (mainEl) void mainEl.offsetWidth;
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'));
      requestAnimationFrame(() => {
        window.dispatchEvent(new Event('resize'));
      });
    });
  }

  function showHome() {
    isHomeVisible = true;
    root.hidden = false;
    if (mainEl) mainEl.hidden = true;
    document.body.classList.add('roque-view-home');
    document.body.classList.remove('roque-view-board');
    if (homeNav) homeNav.setAttribute('aria-current', 'page');
    render();
    startClockWatcher();
  }

  function showBoard() {
    isHomeVisible = false;
    stopClockWatcher();
    root.hidden = true;
    if (mainEl) mainEl.hidden = false;
    document.body.classList.remove('roque-view-home');
    document.body.classList.add('roque-view-board');
    if (homeNav) homeNav.removeAttribute('aria-current');
    scheduleBoardResize();
  }

  function render() {
    const rating = readRating();
    const history = readHistory();
    const activeGame = readHasGame();
    const currentBotIdx = readBotIdx();
    const activeBot = bots[currentBotIdx] || bots[0] || ['Bot', 800];
    const clockState = readClockState(activeGame);
    const plan = buildDailyPlan({ rating, historyList: history });
    const mentorStats = readMentorStats();
    const tacticsStats = readTacticsStats();
    const { items: featuredBots, matchIdx } = pickBotsAroundRating(bots, rating);

    lastRenderedActive = activeGame;

    const wins = history.filter(g => g?.score === 1).length;
    const draws = history.filter(g => g?.score === 0.5).length;
    const losses = history.filter(g => g?.score === 0).length;
    const totalGames = history.length;

    const recordText = totalGames
      ? `${wins}V · ${draws}E · ${losses}D`
      : 'Sem partidas ainda';

    const subtitleText = totalGames
      ? `${totalGames} ${totalGames === 1 ? 'partida registrada' : 'partidas registradas'} neste dispositivo`
      : 'Tudo pronto para sua próxima partida offline';

    const teacherDesc = mentorStats.completed > 0
      ? `${mentorStats.completed} ${mentorStats.completed === 1 ? 'linha concluída' : 'linhas concluídas'}`
      : mentorStats.started > 0
        ? `${mentorStats.started} ${mentorStats.started === 1 ? 'linha iniciada' : 'linhas iniciadas'}`
        : 'Aberturas guiadas';

    const teacherBadge = mentorStats.completed > 0
      ? `${mentorStats.completed} ✓`
      : 'Com IA';

    const tacticsDesc = tacticsStats.solved > 0
      ? `${tacticsStats.solved} ${tacticsStats.solved === 1 ? 'exercício resolvido' : 'exercícios resolvidos'}`
      : 'Treine combinações';

    const planDesc = plan.allDone
      ? `Concluído hoje${plan.streak > 0 ? ` · ${plan.streak} ${plan.streak === 1 ? 'dia seguido' : 'dias seguidos'}` : ''}`
      : (plan.nextStep?.title || 'Próxima etapa do seu treino');

    const recentGames = history.slice(0, 4);

    const resumeBtnMarkup = activeGame ? `
      <button type="button" id="homeResume">
        ${ICONS.resume}
        <span>Continuar com ${esc(activeBot[0])}</span>
        <span class="home-resume-elo">${esc(activeBot[1])}</span>
      </button>
    ` : '';

    const clockWarnMarkup = activeGame && clockState.running ? `
      <div class="home-clock-warn" role="status">
        <span class="home-clock-dot" aria-hidden="true"></span>
        ${ICONS.clock}
        <span>Relógio rodando ·</span>
        <strong id="homeClockReadout" class="home-clock-readout">${esc(clockState.text)}</strong>
      </div>
    ` : '';

    const botsMarkup = featuredBots.map(item => {
      const isMatch = item.idx === matchIdx;
      const isCurrent = activeGame && item.idx === currentBotIdx;
      const tagHtml = isCurrent
        ? '<span class="home-bot-tag is-current-tag">Em jogo</span>'
        : isMatch
          ? '<span class="home-bot-tag">Seu nível</span>'
          : '';
      return `
        <button
          type="button"
          class="home-bot-card${isMatch ? ' is-match' : ''}${isCurrent ? ' is-current' : ''}"
          data-bot-index="${item.idx}"
          aria-label="Jogar contra ${esc(item.name)}, rating ${esc(item.elo)}, ${esc(item.meta.style)}"
        >
          ${tagHtml}
          <span class="home-bot-face">${botAvatarSvg(item.idx, bots)}</span>
          <span class="home-bot-info">
            <strong class="home-bot-name">${esc(item.name)}</strong>
            <span class="home-bot-meta">
              <span class="home-bot-elo">${esc(item.elo)}</span>
            </span>
            <span class="home-bot-style">${esc(item.meta.style)}</span>
          </span>
        </button>
      `;
    }).join('');

    const recentMarkup = recentGames.length
      ? `<div class="home-games-list">${recentGames.map((entry, idx) => {
          const botIdx = Number.isInteger(entry?.bot) && bots[entry.bot] ? entry.bot : 0;
          const rivalName = bots[botIdx]?.[0] || entry?.rival || 'Bot';
          const outcome = formatOutcome(entry?.score);
          const delta = formatDelta(entry);
          const dateLabel = formatRelativeDate(entry?.date);
          const metaParts = [dateLabel];
          if (Number.isFinite(entry?.accuracy)) metaParts.push(`${entry.accuracy}% precisão`);
          else if (entry?.opening) metaParts.push(String(entry.opening).split(':')[0]);
          const subLine = metaParts.filter(Boolean).join(' · ') || 'Clique para revisar';
          return `
            <button type="button" class="home-game-row" data-recent-index="${idx}" aria-label="Revisar partida contra ${esc(rivalName)}, ${outcome.label}">
              <span class="home-game-avatar">${botAvatarSvg(botIdx, bots)}</span>
              <span class="home-game-main">
                <span class="home-game-top">
                  <strong class="home-game-rival">${esc(rivalName)}</strong>
                  <span class="home-game-outcome ${outcome.cls}">${outcome.label}</span>
                </span>
                <span class="home-game-sub">${esc(subLine)}</span>
              </span>
              <span class="home-game-right">
                ${delta.text ? `<span class="home-game-delta ${delta.cls}">${esc(delta.text)}</span>` : ''}
                <span class="home-study-chevron">${ICONS.chevron}</span>
              </span>
            </button>
          `;
        }).join('')}</div>`
      : `
        <div class="home-empty">
          <div class="home-empty-icon">${ICONS.emptyBoard}</div>
          <p class="home-empty-title">Nenhuma partida encerrada ainda</p>
          <p class="home-empty-copy">Jogue sua primeira partida para revisar cada lance e acompanhar sua evolução aqui.</p>
          <button type="button" id="homeEmptyPlay" class="home-empty-btn">Começar primeira partida</button>
        </div>
      `;

    root.innerHTML = `
      <div class="home-shell">
        <div class="home-topbar">
          <div class="home-heading">
            <h1 class="home-title">Início</h1>
            <p class="home-subtitle">${esc(subtitleText)}</p>
          </div>
          <button type="button" id="homeProfileStats" class="home-profile" aria-label="Abrir estatísticas pessoais · Você · Rating ${esc(rating)}">
            <span class="home-profile-id">
              <span class="home-profile-badge">${ICONS.crownKnight}</span>
              <span class="home-profile-meta">
                <span class="home-profile-name">Você</span>
                <span class="home-profile-record">${esc(recordText)}</span>
              </span>
            </span>
            <span class="home-profile-divider" aria-hidden="true"></span>
            <span class="home-rating-box">
              <span class="home-rating-label">Rating</span>
              <strong class="home-rating-value">${esc(rating)}</strong>
            </span>
            ${plan.streak > 0 ? `
              <span class="home-streak-pill" title="Sequência de dias no roteiro">
                ${ICONS.flame}
                <span>${plan.streak}d</span>
              </span>
            ` : ''}
            <span class="home-profile-cta">
              ${ICONS.chart}
              <span>Estatísticas</span>
              <span class="home-profile-chevron" aria-hidden="true">${ICONS.chevron}</span>
            </span>
          </button>
        </div>

        <div class="home-grid">
          <section class="home-hero" aria-label="Começar a jogar">
            <div class="home-hero-art" aria-hidden="true">
              <img class="home-hero-img" src="./ui/home-knight.png" alt="">
            </div>
            <div class="home-hero-content">
              <span class="home-hero-eyebrow">
                <span class="home-hero-eyebrow-dot" aria-hidden="true"></span>
                Roque · Xadrez offline
              </span>
              <div class="home-hero-copy">
                <h2 class="home-hero-title">Vamos jogar?</h2>
                <p class="home-hero-lead">Escolha um adversário, sua cor e o tempo de partida.</p>
              </div>
              <div class="home-hero-actions">
                ${resumeBtnMarkup}
                <button type="button" id="homeBots">
                  ${ICONS.playBots}
                  <span>Jogar contra bots</span>
                </button>
              </div>
              ${clockWarnMarkup}
              <div class="home-hero-multi" aria-label="Jogar com amigos">
                <span class="home-multi-label">Com amigos:</span>
                <button type="button" id="homeLan" class="home-ghost-btn">
                  ${ICONS.lan}
                  <span>Amigos LAN</span>
                </button>
                <button type="button" id="homeOnline" class="home-ghost-btn">
                  ${ICONS.globe}
                  <span>Internet</span>
                </button>
              </div>
            </div>
          </section>

          <section class="home-panel home-rivals" aria-label="Escolha seu adversário">
            <div class="home-section-head">
              <div class="home-section-titles">
                <h2 class="home-section-title">Escolha seu adversário</h2>
                <p class="home-section-sub">Sugestões ao redor do seu rating (${esc(rating)})</p>
              </div>
              <button type="button" id="homeAllBots" class="home-link-btn" aria-label="Ver todos os adversários">
                ${ICONS.grid}
                <span>Ver todos (${bots.length})</span>
              </button>
            </div>
            <div class="home-bots-grid">
              ${botsMarkup}
            </div>
          </section>

          <div class="home-side">
            <section class="home-panel" aria-label="Atalhos de estudo">
              <div class="home-section-head">
                <div class="home-section-titles">
                  <h2 class="home-section-title">Estudo e treino</h2>
                  <p class="home-section-sub">Evolua no seu ritmo</p>
                </div>
              </div>
              <div class="home-study-list">
                <button type="button" id="homeCourses" class="home-study-item">
                  <span class="home-study-icon is-amber">${ICONS.tactics}</span>
                  <span class="home-study-body">
                    <span class="home-study-name">Cursos e desafio diário</span>
                    <span class="home-study-desc">Aprenda uma ideia e treine com as duas cores</span>
                  </span>
                  <span class="home-study-chevron">${ICONS.chevron}</span>
                </button>
                <button type="button" id="homeStudyPlan" class="home-study-item is-plan">
                  <span class="home-study-icon">${ICONS.compass}</span>
                  <span class="home-study-body">
                    <span class="home-study-top">
                      <span class="home-study-name">Roteiro de hoje</span>
                      <span class="home-study-badge${plan.allDone ? ' is-done' : ''}">${plan.allDone ? '✓ Feito' : `${plan.completedCount}/${plan.totalCount}`}</span>
                    </span>
                    <span class="home-study-desc">${esc(planDesc)}</span>
                    <span class="home-progress-track" aria-hidden="true">
                      <span class="home-progress-fill" style="width:${Math.max(0, Math.min(100, plan.percent || 0))}%"></span>
                    </span>
                  </span>
                  <span class="home-study-chevron">${ICONS.chevron}</span>
                </button>

                <button type="button" id="homeStudyTeachers" class="home-study-item">
                  <span class="home-study-icon is-amber">${ICONS.teacher}</span>
                  <span class="home-study-body">
                    <span class="home-study-top">
                      <span class="home-study-name">Professores</span>
                      <span class="home-study-badge">${esc(teacherBadge)}</span>
                    </span>
                    <span class="home-study-desc">${esc(teacherDesc)}</span>
                  </span>
                  <span class="home-study-chevron">${ICONS.chevron}</span>
                </button>

                <button type="button" id="homeStudyTactics" class="home-study-item">
                  <span class="home-study-icon">${ICONS.tactics}</span>
                  <span class="home-study-body">
                    <span class="home-study-top">
                      <span class="home-study-name">Táticas</span>
                      <span class="home-study-badge">${esc(tacticsStats.rating)}</span>
                    </span>
                    <span class="home-study-desc">${esc(tacticsDesc)}</span>
                  </span>
                  <span class="home-study-chevron">${ICONS.chevron}</span>
                </button>
              </div>
            </section>

            <section class="home-panel" aria-label="Partidas recentes">
              <div class="home-section-head">
                <div class="home-section-titles">
                  <h2 class="home-section-title">Partidas recentes</h2>
                  <p class="home-section-sub">${totalGames ? 'Clique para revisar lances' : 'Seu histórico local'}</p>
                </div>
                ${totalGames > 0 ? `
                  <button type="button" id="homeAllGames" class="home-link-btn">
                    <span>Histórico</span>
                  </button>
                ` : ''}
              </div>
              ${recentMarkup}
            </section>
          </div>
        </div>
      </div>
    `;

    // Oculta imagem suavemente caso o asset ainda não esteja disponível
    const heroImg = root.querySelector('.home-hero-img');
    if (heroImg) {
      heroImg.addEventListener('error', () => { heroImg.hidden = true; }, { once: true });
    }

    // Bind de ações da Home
    root.querySelector('#homeProfileStats')?.addEventListener('click', () => {
      document.getElementById('insights')?.click();
    });

    root.querySelector('#homeBots')?.addEventListener('click', () => {
      document.getElementById('play')?.click();
    });

    root.querySelector('#homeResume')?.addEventListener('click', () => {
      window.dispatchEvent(new CustomEvent('roque:board'));
    });

    root.querySelector('#homeLan')?.addEventListener('click', () => {
      document.getElementById('friends')?.click();
    });

    root.querySelector('#homeOnline')?.addEventListener('click', () => {
      document.getElementById('online')?.click();
    });

    root.querySelector('#homeAllBots')?.addEventListener('click', () => {
      document.getElementById('openBots')?.click();
    });

    root.querySelector('#homeCourses')?.addEventListener('click', () => document.getElementById('coursesNav').click());
    root.querySelector('#homeStudyPlan')?.addEventListener('click', () => {
      document.getElementById('plan')?.click();
    });

    root.querySelector('#homeStudyTeachers')?.addEventListener('click', () => {
      document.getElementById('teachers')?.click();
    });

    root.querySelector('#homeStudyTactics')?.addEventListener('click', () => {
      document.getElementById('puzzles')?.click();
    });

    root.querySelector('#homeAllGames')?.addEventListener('click', () => {
      document.getElementById('stats')?.click();
    });

    root.querySelector('#homeEmptyPlay')?.addEventListener('click', () => {
      document.getElementById('play')?.click();
    });

    for (const card of root.querySelectorAll('.home-bot-card')) {
      card.addEventListener('click', () => {
        const idx = Number.parseInt(card.dataset.botIndex, 10);
        if (Number.isInteger(idx)) {
          window.dispatchEvent(new CustomEvent('roque:chooseBot', { detail: idx }));
        }
      });
    }

    for (const row of root.querySelectorAll('.home-game-row')) {
      row.addEventListener('click', () => {
        const recentIdx = Number.parseInt(row.dataset.recentIndex, 10);
        const entry = recentGames[recentIdx];
        if (entry && typeof onReview === 'function') {
          onReview(entry);
        }
      });
    }
  }

  function refreshIfVisible() {
    if (!isHomeVisible) return;
    render();
    startClockWatcher();
  }

  // Navegação e sincronização
  if (homeNav) {
    homeNav.addEventListener('click', () => {
      showHome();
    }, { signal });
  }

  window.addEventListener('roque:board', () => {
    showBoard();
  }, { signal });

  if (modal) {
    modal.addEventListener('close', () => {
      refreshIfVisible();
    }, { signal });
  }

  window.addEventListener('study-updated', refreshIfVisible, { signal });
  window.addEventListener('reviewed', refreshIfVisible, { signal });
  window.addEventListener('storage', refreshIfVisible, { signal });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isHomeVisible && lastRenderedActive !== readHasGame()) {
      refreshIfVisible();
    }
  }, { signal });

  // Inicializa mostrando a tela de Início no lugar de main
  showHome();

  return { showHome, showBoard, refresh: refreshIfVisible };
}
