import { playBoardSound } from './board-audio.mjs';
import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import { Chessground } from './node_modules/@lichess-org/chessground/dist/chessground.js';
import book from './openings.json' with { type: 'json' };
import { markKings } from './marks.mjs';
import { mountDuelScout } from './duel-scout.mjs';
import { DUEL_PROFILES, mountRosterPicker, portraitCredit, hasBuiltInPortrait } from './duel-roster.mjs';
import { mountDuelExplorer } from './duel-explore.mjs';
import { chooseDuelMove } from './duel-engine.mjs';
import { createLiveEval } from './live-eval.mjs';
import { mountDuelClock } from './duel-clock.mjs';

const $ = id => document.getElementById(id);

const MASTER_PROFILES = DUEL_PROFILES.filter(profile => profile?.[7]?.kind === 'legend');
const MASTER_BY_ID = new Map(MASTER_PROFILES.map(profile => [profile[7].id, profile]));

const DEFAULT_WHITE_ID = MASTER_BY_ID.has('carlsen') ? 'carlsen' : (MASTER_PROFILES[0]?.[7]?.id || '');
const DEFAULT_BLACK_ID = MASTER_BY_ID.has('supi') ? 'supi' : (MASTER_PROFILES[1]?.[7]?.id || DEFAULT_WHITE_ID);

const PIECE_NAMES = {
  p: 'Peão',
  n: 'Cavalo',
  b: 'Bispo',
  r: 'Torre',
  q: 'Dama',
  k: 'Rei'
};

const MODE_LEGENDS = {
  frequent: 'Simulação de repertório: prioriza os lances mais jogados na base histórica de cada mestre. Ratings são referência aproximada.',
  best: 'Simulação de repertório: escolhe os lances mais fortes dentro do repertório de cada mestre. Ratings são referência aproximada.',
  varied: 'Simulação de repertório: varia entre linhas conforme a frequência histórica de cada mestre. Ratings são referência aproximada.'
};

const SOURCE_LABELS = {
  history: 'Histórico',
  style: 'Estilo',
  engine: 'Cálculo',
  forced: 'Forçado',
  fallback: 'Reserva'
};

let game = new Chess();
let board = null;
let clock = null;
let clockStarted = false;
import { LEGENDS } from './legends.mjs';
import { watchRatings } from './duel-ratings.mjs';
import { mountTournament } from './duel-tournament.mjs';
let tournament;
let state = 'idle'; // 'idle' | 'running' | 'paused' | 'finished'
let thinking = false;
let runId = 0;
let timerId = null;
let pendingWait = null; // { run, startedAt, baseDelay, finish }
let activeAbort = null;
let currentOpening = '';
let lastMoveRecord = null; // { move, decision, playerName }
let timeOutcome = null; // { over, ending, pgnResult, reason, label } | null

function formatInt(n) {
  return Number(n || 0).toLocaleString('pt-BR');
}

function getProfile(id, fallbackId) {
  return MASTER_BY_ID.get(id) || MASTER_BY_ID.get(fallbackId) || MASTER_PROFILES[0];
}

function ratingMeta(profile) {
  const [, elo, , , , , , details] = profile;
  const fide = details?.fide;
  const fideNum = fide && fide.rating != null ? Number(fide.rating) : NaN;
  if (Number.isFinite(fideNum) && fideNum > 0) {
    const period = fide.period ? ` (${fide.period})` : '';
    return {
      short: `FIDE ${Math.round(fideNum)}`,
      sub: fide.period ? `${fide.current ? "#"+fide.rank : details.rosterOnly ? "Ref." : "Pico"} ${fide.period}` : 'Ref. FIDE',
      optionTag: `FIDE ${Math.round(fideNum)}`,
      pgnElo: String(Math.round(fideNum)),
      title: `${fide.current ? "FIDE clássico" : details.rosterOnly ? "Referência FIDE" : 'Pico clássico FIDE'} · ${Math.round(fideNum)}${period} · simulação de estilo com força aproximada`
    };
  }
  const approx = Math.round(Number(elo) || 2000);
  if (details?.fictional) {
    return {
      short: `~${approx}`,
      sub: 'Livre (est.)',
      optionTag: `~${approx} livre`,
      pgnElo: String(approx),
      title: `Interpretação livre em faixa estimada ~${approx}`
    };
  }
  return {
    short: `~${approx}`,
    sub: fide?.period ? `Pré-FIDE (${fide.period})` : 'Ref. estimada',
    optionTag: `~${approx} hist.`,
    pgnElo: String(approx),
    title: `Anterior à lista FIDE · nível de referência estimado ~${approx}`
  };
}

function renderPortrait(container, profile) {
  if (!container || !profile) return;
  const [name, , , , , , , details] = profile;
  const id = details?.id || '';
  const [bg1, bg2] = Array.isArray(details?.palette) && details.palette.length >= 2
    ? details.palette
    : ['#1f364d', '#11202e'];
  const monogram = details?.monogram || name.slice(0, 2).toUpperCase();

  container.classList.remove('is-fallback');
  container.style.background = `linear-gradient(145deg, ${bg1} 0%, ${bg2} 100%)`;
  container.replaceChildren();

  const mono = document.createElement('span');
  mono.className = 'duel-portrait-mono';
  mono.textContent = monogram;
  container.appendChild(mono);

  container.title = portraitCredit(id);
  if (hasBuiltInPortrait(profile) && /^[a-z0-9_-]+$/i.test(id)) {
    const img = document.createElement('img');
    img.src = `portraits/${encodeURIComponent(id)}.jpg`;
    img.alt = `Retrato de ${name}`;
    img.decoding = 'async';
    img.addEventListener('error', () => {
      container.classList.add('is-fallback');
    }, { once: true });
    container.appendChild(img);
  } else {
    container.classList.add('is-fallback');
  }
}

function getWhiteProfile() {
  return getProfile($('duelWhite')?.value, DEFAULT_WHITE_ID);
}

function getBlackProfile() {
  return getProfile($('duelBlack')?.value, DEFAULT_BLACK_ID);
}

function isGameFinished() {
  return Boolean(timeOutcome) || game.isGameOver();
}

function hasMatingMaterial(chessGame, side) {
  const opponent = side === 'w' ? 'b' : 'w';
  const rows = chessGame.board();
  const mine = { p: 0, n: 0, b: 0, r: 0, q: 0, lightB: 0, darkB: 0 };
  let oppNonKing = 0;

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    for (let c = 0; c < row.length; c++) {
      const piece = row[c];
      if (!piece || piece.type === 'k') continue;
      if (piece.color === side) {
        if (piece.type in mine) mine[piece.type]++;
        if (piece.type === 'b') {
          if ((r + c) % 2 === 0) mine.lightB++;
          else mine.darkB++;
        }
      } else if (piece.color === opponent) {
        oppNonKing++;
      }
    }
  }

  if (mine.p > 0 || mine.r > 0 || mine.q > 0) return true;
  const minors = mine.n + mine.b;
  if (minors <= 1) return false; // Rei sozinho ou Rei + peça menor única
  if (mine.n === 0 && (mine.lightB === 0 || mine.darkB === 0)) return false; // Apenas bispos na mesma cor
  if (mine.b === 0 && mine.n === 2 && oppNonKing === 0) return false; // Dois cavalos contra rei sozinho
  return true;
}

function getOutcome() {
  if (timeOutcome) {
    return timeOutcome;
  }
  if (!game.isGameOver()) {
    return { over: false, ending: '', pgnResult: '*', reason: '', label: '' };
  }
  if (game.isCheckmate()) {
    const winner = game.turn() === 'w' ? 'b' : 'w';
    const winnerProfile = winner === 'w' ? getWhiteProfile() : getBlackProfile();
    const sideText = winner === 'w' ? 'brancas' : 'pretas';
    const pgnResult = winner === 'w' ? '1-0' : '0-1';
    return {
      over: true,
      ending: winner,
      pgnResult,
      reason: 'Xeque-mate',
      label: `${pgnResult} · Vitória das ${sideText} (${winnerProfile[0]}) por xeque-mate`
    };
  }
  if (game.isStalemate()) {
    return {
      over: true,
      ending: 'draw',
      pgnResult: '1/2-1/2',
      reason: 'Afogamento',
      label: '1/2-1/2 · Empate por afogamento'
    };
  }
  if (game.isThreefoldRepetition()) {
    return {
      over: true,
      ending: 'draw',
      pgnResult: '1/2-1/2',
      reason: 'Tripla repetição',
      label: '1/2-1/2 · Empate por tripla repetição'
    };
  }
  if (game.isInsufficientMaterial()) {
    return {
      over: true,
      ending: 'draw',
      pgnResult: '1/2-1/2',
      reason: 'Material insuficiente',
      label: '1/2-1/2 · Empate por material insuficiente'
    };
  }
  if (typeof game.isDrawByFiftyMoves === 'function' && game.isDrawByFiftyMoves()) {
    return {
      over: true,
      ending: 'draw',
      pgnResult: '1/2-1/2',
      reason: 'Regra dos 50 lances',
      label: '1/2-1/2 · Empate pela regra dos 50 lances'
    };
  }
  return {
    over: true,
    ending: 'draw',
    pgnResult: '1/2-1/2',
    reason: 'Empate',
    label: '1/2-1/2 · Empate'
  };
}

function updatePlayerCards() {
  const white = getWhiteProfile();
  const black = getBlackProfile();
  const whiteRate = ratingMeta(white);
  const blackRate = ratingMeta(black);

  const wNameEl = $('duelWhiteName');
  const bNameEl = $('duelBlackName');
  if (wNameEl) wNameEl.textContent = white[0];
  if (bNameEl) bNameEl.textContent = black[0];

  const wRatingEl = $('duelWhiteRating');
  if (wRatingEl) {
    wRatingEl.title = whiteRate.title;
    wRatingEl.innerHTML = `<span class="duel-rating-val">${whiteRate.short}</span><span class="duel-rating-sub">${whiteRate.sub}</span>`;
  }
  const bRatingEl = $('duelBlackRating');
  if (bRatingEl) {
    bRatingEl.title = blackRate.title;
    bRatingEl.innerHTML = `<span class="duel-rating-val">${blackRate.short}</span><span class="duel-rating-sub">${blackRate.sub}</span>`;
  }

  renderPortrait($('duelWhitePortrait'), white);
  renderPortrait($('duelBlackPortrait'), black);
  updateTurnHighlight();
}

function updateTurnHighlight() {
  const over = isGameFinished();
  const turn = game.turn();
  const wCard = $('duelWhiteCard');
  const bCard = $('duelBlackCard');
  if (wCard) wCard.dataset.turn = String(!over && turn === 'w');
  if (bCard) bCard.dataset.turn = String(!over && turn === 'b');
}

const duelEval = createLiveEval({ root: $('duelEval'), valueEl: $('duelEvalValue') });
function syncBoard() {
  const boardEl = $('duelBoard');
  if (!boardEl || !board) return;
  const moves = game.history({ verbose: true });
  const last = moves.at(-1);
  const outcome = getOutcome();
  board.set({
    fen: game.fen(),
    orientation: 'white',
    viewOnly: true,
    turnColor: game.turn() === 'w' ? 'white' : 'black',
    check: game.inCheck(),
    lastMove: last ? [last.from, last.to] : undefined
  });
  markKings(boardEl, game.fen(), outcome.ending);
  if (timeOutcome) duelEval.cancel();
  else duelEval.update(game, 'w');
}

function onWindowResize() {
  if (board && $('duelDialog')?.open) {
    board.redrawAll();
  }
}

function mountBoard() {
  const boardEl = $('duelBoard');
  if (!boardEl) return;
  if (board) {
    syncBoard();
    return;
  }
  boardEl.replaceChildren();
  board = Chessground(boardEl, {
    orientation: 'white',
    viewOnly: true,
    coordinates: true,
    animation: { enabled: true, duration: 180 }
  });
  window.addEventListener('resize', onWindowResize);
  syncBoard();
  requestAnimationFrame(() => {
    if (board && $('duelDialog')?.open) board.redrawAll();
  });
}

function unmountBoard() {
  window.removeEventListener('resize', onWindowResize);
  const boardEl = $('duelBoard');
  if (board) {
    try { board.destroy(); } catch {}
    board = null;
  }
  if (boardEl) {
    boardEl.querySelectorAll('.kingMark').forEach(el => el.remove());
    boardEl.replaceChildren();
  }
}

function updateMovesList() {
  const listEl = $('duelMoves');
  if (!listEl) return;
  const history = game.history();
  listEl.replaceChildren();
  if (!history.length) {
    const empty = document.createElement('div');
    empty.className = 'duel-moves-empty';
    empty.textContent = 'Nenhum lance ainda. Clique em Iniciar ou 1 lance.';
    listEl.appendChild(empty);
    return;
  }
  const frag = document.createDocumentFragment();
  for (let i = 0; i < history.length; i += 2) {
    const row = document.createElement('div');
    row.className = 'duel-move-row';

    const num = document.createElement('span');
    num.className = 'duel-move-num';
    num.textContent = `${Math.floor(i / 2) + 1}.`;

    const wSan = document.createElement('span');
    wSan.className = 'duel-move-san' + (i === history.length - 1 ? ' is-last' : '');
    wSan.textContent = history[i];

    const bSan = document.createElement('span');
    bSan.className = 'duel-move-san' + (i + 1 === history.length - 1 ? ' is-last' : '');
    bSan.textContent = history[i + 1] || '';

    row.append(num, wSan, bSan);
    frag.appendChild(row);
  }
  listEl.appendChild(frag);
  listEl.scrollTop = listEl.scrollHeight;
}

function describePieceMove(move) {
  const pieceName = PIECE_NAMES[move.piece] || 'Peça';
  if (move.flags?.includes('k')) return `Roque pequeno (${pieceName})`;
  if (move.flags?.includes('q')) return `Roque grande (${pieceName})`;
  const parts = [pieceName];
  if (move.captured) {
    const capName = PIECE_NAMES[move.captured] || 'peça';
    parts.push(`captura de ${capName}`);
  }
  if (move.promotion) {
    const promoName = PIECE_NAMES[move.promotion] || 'Dama';
    parts.push(`promoção a ${promoName}`);
  }
  return parts.join(' · ');
}

function updateSourcePanel(errorText = '') {
  const box = $('duelSource');
  if (!box) return;
  box.replaceChildren();

  if (errorText) {
    box.dataset.source = 'fallback';
    const top = document.createElement('div');
    top.className = 'duel-source-top';
    const badge = document.createElement('span');
    badge.className = 'duel-source-badge';
    badge.textContent = 'Aviso';
    const title = document.createElement('span');
    title.className = 'duel-source-move';
    title.textContent = 'Pausado automaticamente';
    top.append(badge, title);

    const detail = document.createElement('div');
    detail.className = 'duel-source-detail';
    detail.textContent = errorText;
    box.append(top, detail);
    return;
  }

  if (!lastMoveRecord) {
    box.dataset.source = 'idle';
    const top = document.createElement('div');
    top.className = 'duel-source-top';
    const badge = document.createElement('span');
    badge.className = 'duel-source-badge';
    badge.textContent = 'Origem do lance';
    top.append(badge);

    const detail = document.createElement('div');
    detail.className = 'duel-source-detail';
    detail.textContent = 'Aqui aparece se cada lance veio do histórico do mestre, do estilo ou do cálculo local.';
    box.append(top, detail);
    return;
  }

  const { move, decision, playerName, ply } = lastMoveRecord;
  const source = SOURCE_LABELS[decision?.source] ? decision.source : 'engine';
  box.dataset.source = source;

  const moveNum = Math.ceil(ply / 2);
  const sidePrefix = move.color === 'b' ? 'Defesa das pretas' : 'Brancas';
  const notation = `${moveNum}${move.color === 'b' ? '…' : '.'} ${move.san}`;
  const pieceInfo = describePieceMove(move);

  const top = document.createElement('div');
  top.className = 'duel-source-top';

  const badge = document.createElement('span');
  badge.className = 'duel-source-badge';
  badge.textContent = SOURCE_LABELS[source];

  const moveLabel = document.createElement('span');
  moveLabel.className = 'duel-source-move';
  moveLabel.textContent = `${sidePrefix} · ${notation} (${pieceInfo})`;

  top.append(badge, moveLabel);

  const count = Number(decision?.count || 0);
  const total = Number(decision?.total || 0);
  const games = Number(decision?.games || 0);
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;

  let detailText = '';
  if (source === 'history') {
    const frac = total > 0 ? `${formatInt(count)}/${formatInt(total)} na posição${total < 5 ? ' (poucos registros)' : ` (${pct}%)`}` : 'posição encontrada na base';
    const sample = games > 0 ? ` · amostra de ${formatInt(games)} ${games === 1 ? 'partida' : 'partidas'}` : '';
    detailText = `Histórico de ${playerName}: ${frac}${sample}.`;
  } else if (source === 'style') {
    const frac = total > 0 && count > 0 ? ` (${formatInt(count)}/${formatInt(total)} na posição)` : '';
    detailText = `Estilo de ${playerName}: escolha do repertório estilístico${frac}.`;
  } else if (source === 'engine') {
    detailText = `Cálculo local: lance calculado pelo motor para ${playerName} (fora do histórico).`;
  } else if (source === 'forced') {
    detailText = `Lance único legal para ${playerName} nesta posição.`;
  } else {
    detailText = `Lance reserva selecionado para ${playerName} nesta posição.`;
  }

  const detail = document.createElement('div');
  detail.className = 'duel-source-detail';
  detail.textContent = detailText;

  box.append(top, detail);
}

function updateUI(errorText = '') {
  const outcome = getOutcome();
  const ply = game.history().length;

  const plyEl = $('duelPlyCount');
  if (plyEl) {
    plyEl.textContent = ply === 1 ? '1 lance' : `${ply} lances`;
  }

  const openEl = $('duelOpening');
  if (openEl) {
    openEl.textContent = ply === 0
      ? 'Posição inicial'
      : (currentOpening || 'Abertura fora do livro');
  }

  const statusEl = $('duelStatus');
  if (statusEl) {
    statusEl.dataset.state = outcome.over ? 'finished' : state;
    if (outcome.over) {
      statusEl.textContent = outcome.label;
    } else if (thinking) {
      const turn = game.turn();
      const activeName = (turn === 'w' ? getWhiteProfile() : getBlackProfile())[0];
      statusEl.textContent = turn === 'b'
        ? `Pensando · Pretas (${activeName})…`
        : `Pensando · Brancas (${activeName})…`;
    } else if (state === 'running') {
      const turn = game.turn();
      const activeName = (turn === 'w' ? getWhiteProfile() : getBlackProfile())[0];
      statusEl.textContent = turn === 'b'
        ? `Vez das pretas · ${activeName}`
        : `Vez das brancas · ${activeName}`;
    } else if (state === 'paused') {
      const turn = game.turn();
      const activeName = (turn === 'w' ? getWhiteProfile() : getBlackProfile())[0];
      statusEl.textContent = `Pausado · vez de ${activeName}`;
    } else {
      statusEl.textContent = 'Pronto para iniciar';
    }
  }

  for (const id of ['duelWhite','duelBlack','duelSwap','duelMode']) $(id).disabled = state !== 'idle';
  const startBtn = $('duelStart');
  const pauseBtn = $('duelPause');
  const stepBtn = $('duelStep');
  const pgnBtn = $('duelPgn');

  if (startBtn) {
    startBtn.disabled = state === 'running' || state === 'paused';
    if (tournament?.active() && state === 'finished') { startBtn.textContent='Placar'; startBtn.disabled=false; } else
    startBtn.textContent = state === 'finished' ? 'Novo duelo' : 'Iniciar';
  }
  if (pauseBtn) {
    const canTogglePause = state === 'running' || state === 'paused';
    pauseBtn.disabled = !canTogglePause;
    pauseBtn.textContent = state === 'paused' ? 'Continuar' : 'Pausar';
  }
  if (stepBtn) {
    stepBtn.disabled = state === 'running' || state === 'finished' || thinking;
  }
  if (pgnBtn) {
    pgnBtn.disabled = ply === 0 && !outcome.over;
  }

  updateTurnHighlight();
  updateSourcePanel(errorText);
}

function cancelPending() {
  runId++;
  if (timerId !== null) {
    window.clearTimeout(timerId);
    timerId = null;
  }
  if (pendingWait) {
    const finish = pendingWait.finish;
    pendingWait = null;
    finish(false);
  }
  if (activeAbort) {
    try { activeAbort.abort(); } catch {}
    activeAbort = null;
  }
  thinking = false;
}

function getDelayMs() {
  const val = Number($('duelSpeed')?.value);
  return Number.isFinite(val) && val >= 0 ? val : 650;
}

function getSpeedScale() {
  const val = Number($('duelSpeed')?.value);
  if (!Number.isFinite(val)) return 1;
  if (val <= 0) return 0;
  if (val <= 250) return 0.4;
  if (val <= 700) return 1;
  if (val <= 1400) return 1.4;
  return 1.8;
}

function getBaseReflectionMs(currentGame, decision) {
  const base = clock && typeof clock.delay === 'function'
    ? Number(clock.delay(currentGame, decision))
    : getDelayMs();
  return Number.isFinite(base) && base > 0 ? base : 0;
}

function waitReflection(ms, myRun, startedAt, baseDelay) {
  if (ms <= 0) return Promise.resolve(true);
  return new Promise(resolve => {
    let settled = false;
    const finish = ok => {
      if (settled) return;
      settled = true;
      if (pendingWait && pendingWait.finish === finish) {
        pendingWait = null;
      }
      resolve(ok);
    };

    pendingWait = { run: myRun, startedAt, baseDelay, finish };
    timerId = window.setTimeout(() => {
      timerId = null;
      finish(myRun === runId && state === 'running' && !timeOutcome && Boolean($('duelDialog')?.open));
    }, ms);
  });
}

function resolveLegalMove(decision) {
  const legal = game.moves({ verbose: true });
  if (!legal.length) return null;

  const raw = String(decision?.move || '').trim();
  if (raw) {
    if (/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(raw)) {
      const from = raw.slice(0, 2).toLowerCase();
      const to = raw.slice(2, 4).toLowerCase();
      const promo = raw.length === 5 ? raw[4].toLowerCase() : undefined;
      const match = legal.find(m =>
        m.from === from &&
        m.to === to &&
        (promo ? m.promotion === promo : !m.promotion)
      );
      if (match) {
        return { moveObj: match, decision };
      }
      if (!promo) {
        const promoMatch = legal.find(m => m.from === from && m.to === to && m.promotion === 'q');
        if (promoMatch) {
          return { moveObj: promoMatch, decision };
        }
      }
    } else {
      const norm = s => s.replace(/[+#?!]+$/g, '');
      const match = legal.find(m => m.san === raw) || legal.find(m => norm(m.san) === norm(raw));
      if (match) {
        return { moveObj: match, decision };
      }
    }
  }

  const fallback = legal[0];
  return {
    moveObj: fallback,
    decision: {
      move: fallback.lan || (fallback.from + fallback.to + (fallback.promotion || '')),
      source: 'fallback',
      count: 0,
      total: 0,
      games: 0
    }
  };
}

function handleFlag(flaggedColor) {
  if (state === 'finished' || timeOutcome) return;
  if (flaggedColor !== 'w' && flaggedColor !== 'b') return;

  cancelPending();
  state = 'finished';
  clock?.finish();

  const winner = flaggedColor === 'w' ? 'b' : 'w';
  if (hasMatingMaterial(game, winner)) {
    const winnerProfile = winner === 'w' ? getWhiteProfile() : getBlackProfile();
    const sideText = winner === 'w' ? 'brancas' : 'pretas';
    const pgnResult = winner === 'w' ? '1-0' : '0-1';
    timeOutcome = {
      over: true,
      ending: winner,
      pgnResult,
      reason: 'Tempo esgotado',
      label: `${pgnResult} · Vitória das ${sideText} (${winnerProfile[0]}) por tempo`
    };
  } else {
    timeOutcome = {
      over: true,
      ending: 'draw',
      pgnResult: '1/2-1/2',
      reason: 'Tempo esgotado (material insuficiente)',
      label: '1/2-1/2 · Empate por tempo (material insuficiente para mate)'
    };
  }

  syncBoard();
  updateMovesList();
  updateUI();
  tournament?.record(getOutcome().pgnResult);
}

async function executeOneMove({ autoContinue }) {
  const dialog = $('duelDialog');
  if (!dialog?.open) return;
  if (isGameFinished()) {
    state = 'finished';
    clock?.finish();
    syncBoard();
    updateUI();
    return;
  }

  const myRun = runId;
  const colorToMove = game.turn();
  const activeProfile = colorToMove === 'w' ? getWhiteProfile() : getBlackProfile();
  const mode = $('duelMode')?.value || 'frequent';
  const startedAt = performance.now();

  const controller = new AbortController();
  activeAbort = controller;
  thinking = true;
  updateUI();

  try {
    const decision = await chooseDuelMove(game, activeProfile, {
      mode,
      remainingMs: clock?.remaining(colorToMove),
      signal: controller.signal
    });

    if (myRun !== runId || controller.signal.aborted || !dialog.open || state === 'finished' || timeOutcome) {
      return;
    }

    activeAbort = null;

    const resolved = resolveLegalMove(decision);
    if (!resolved) {
      thinking = false;
      state = 'paused';
      clock?.pause();
      updateUI('Não foi possível aplicar o lance retornado.');
      return;
    }

    const effectiveDecision = resolved.decision;

    if (autoContinue) {
      const baseDelay = getBaseReflectionMs(game, { ...effectiveDecision, playerId: activeProfile[7].id });
      const targetMs = Math.max(0, Math.round(baseDelay * getSpeedScale()));
      const elapsedMs = performance.now() - startedAt;
      const waitMs = Math.max(0, Math.round(targetMs - elapsedMs));
      if (waitMs > 0) {
        const ok = await waitReflection(waitMs, myRun, startedAt, baseDelay);
        if (!ok || myRun !== runId || state !== 'running' || !dialog.open || timeOutcome) {
          return;
        }
      }
    }

    thinking = false;

    if (myRun !== runId || !dialog.open || state === 'finished' || timeOutcome) {
      return;
    }
    if (autoContinue && state !== 'running') {
      return;
    }
    if (game.turn() !== colorToMove) {
      return;
    }

    if (clock) {
      if (!autoContinue) {
        clock.pause();
        if (state === 'finished' || timeOutcome) return;
      }
      const switched = clock.switchAfterMove(colorToMove);
      if (!switched) {
        handleFlag(colorToMove);
        return;
      }
      if (state === 'finished' || timeOutcome) {
        return;
      }
    }

    const applied = game.move({
      from: resolved.moveObj.from,
      to: resolved.moveObj.to,
      ...(resolved.moveObj.promotion ? { promotion: resolved.moveObj.promotion } : {})
    });

    if (!applied) {
      state = 'paused';
      clock?.pause();
      updateUI('Não foi possível aplicar o lance retornado.');
      return;
    }

    playBoardSound(applied);
    const fenKey = game.fen().split(' ').slice(0, 4).join(' ');
    if (book[fenKey]) {
      currentOpening = book[fenKey];
    }

    lastMoveRecord = {
      move: applied,
      decision: effectiveDecision,
      playerName: activeProfile[0],
      ply: game.history().length
    };

    if (game.isGameOver()) {
      state = 'finished';
      clock?.finish();
      tournament?.record(getOutcome().pgnResult);
      syncBoard();
      updateMovesList();
      updateUI();
      return;
    }

    syncBoard();
    updateMovesList();

    if (autoContinue && state === 'running' && myRun === runId && dialog.open && !timeOutcome) {
      updateUI();
      timerId = window.setTimeout(() => {
        timerId = null;
        if (myRun !== runId || state !== 'running' || !dialog.open || timeOutcome) return;
        executeOneMove({ autoContinue: true });
      }, 0);
    } else {
      updateUI();
    }
  } catch (err) {
    if (myRun !== runId || controller.signal.aborted || err?.name === 'AbortError' || state === 'finished' || timeOutcome) {
      return;
    }
    activeAbort = null;
    thinking = false;
    state = 'paused';
    clock?.pause();
    console.error('[Duelo] Erro ao escolher lance:', err);
    updateUI('Ocorreu um erro ao calcular o próximo lance. Clique em Continuar ou 1 lance para tentar novamente.');
  }
}

function resetDuel() {
  cancelPending();
  game = new Chess();
  state = 'idle';
  clockStarted = false;
  timeOutcome = null;
  currentOpening = '';
  lastMoveRecord = null;
  clock?.reset();
  updatePlayerCards();
  syncBoard();
  updateMovesList();
  updateUI();
}

function startDuel() {
  if (state === 'running') return;
  if (state === 'finished' || isGameFinished()) {
    resetDuel();
  }
  cancelPending();
  state = 'running';
  if (clock) {
    if (!clockStarted) {
      clockStarted = true;
      clock.start(game.turn());
    } else {
      clock.resume();
    }
  }
  if (state === 'finished' || timeOutcome) return;
  updateUI();
  executeOneMove({ autoContinue: true });
}

function togglePause() {
  if (state === 'running') {
    cancelPending();
    state = 'paused';
    clock?.pause();
    updateUI();
  } else if (state === 'paused' && !isGameFinished()) {
    cancelPending();
    state = 'running';
    if (clock) {
      if (!clockStarted) {
        clockStarted = true;
        clock.start(game.turn());
      } else {
        clock.resume();
      }
    }
    if (state === 'finished' || timeOutcome) return;
    updateUI();
    executeOneMove({ autoContinue: true });
  }
}

function stepDuel() {
  if (state === 'running' || state === 'finished' || thinking || isGameFinished()) return;
  cancelPending();
  state = 'paused';
  if (clock) {
    if (!clockStarted) {
      clockStarted = true;
      clock.start(game.turn());
    } else {
      clock.resume();
    }
  }
  if (state === 'finished' || timeOutcome) return;
  executeOneMove({ autoContinue: false });
}

function swapSides() {
  const whiteSel = $('duelWhite');
  const blackSel = $('duelBlack');
  if (!whiteSel || !blackSel) return;
  const prevWhite = whiteSel.value;
  whiteSel.value = blackSel.value;
  blackSel.value = prevWhite;
  resetDuel();
}

function escapePgnTag(val) {
  return String(val ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

function buildPgn() {
  const white = getWhiteProfile();
  const black = getBlackProfile();
  const whiteRate = ratingMeta(white);
  const blackRate = ratingMeta(black);
  const outcome = getOutcome();
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const dateStr = `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}`;

  const headers = [
    `[Event "Duelo de Mestres — Roque"]`,
    `[Site "Roque (simulação offline)"]`,
    `[Date "${dateStr}"]`,
    `[Round "-"]`,
    `[White "${escapePgnTag(white[0])}"]`,
    `[Black "${escapePgnTag(black[0])}"]`,
    `[Result "${outcome.pgnResult}"]`,
    `[WhiteElo "${escapePgnTag(whiteRate.pgnElo)}"]`,
    `[BlackElo "${escapePgnTag(blackRate.pgnElo)}"]`
  ];
  const timeControl = clock && typeof clock.pgnControl === 'function'
    ? String(clock.pgnControl() || '').trim()
    : '';
  if (timeControl) {
    headers.push(`[TimeControl "${escapePgnTag(timeControl)}"]`);
  }
  if (currentOpening) {
    headers.push(`[Opening "${escapePgnTag(currentOpening)}"]`);
  }
  if (outcome.over && outcome.reason) {
    headers.push(`[Termination "${escapePgnTag(outcome.reason)}"]`);
  }

  const history = game.history();
  const tokens = [];
  for (let i = 0; i < history.length; i += 2) {
    const moveNum = `${Math.floor(i / 2) + 1}.`;
    const pair = history[i + 1] ? `${moveNum} ${history[i]} ${history[i + 1]}` : `${moveNum} ${history[i]}`;
    tokens.push(pair);
  }
  tokens.push(outcome.pgnResult);

  return `${headers.join('\n')}\n\n${tokens.join(' ')}\n`;
}

function downloadPgn() {
  if (!game.history().length && !getOutcome().over) return;
  const whiteId = getWhiteProfile()[7]?.id || 'brancas';
  const blackId = getBlackProfile()[7]?.id || 'pretas';
  const pgn = buildPgn();
  const blob = new Blob([pgn], { type: 'application/x-chess-pgn;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `duelo-${whiteId}-vs-${blackId}.pgn`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function updateModeLegend() {
  const legendEl = $('duelModeLegend');
  const mode = $('duelMode')?.value || 'frequent';
  if (legendEl) {
    legendEl.textContent = MODE_LEGENDS[mode] || MODE_LEGENDS.frequent;
  }
}

function suspendOnClose() {
  cancelPending();
  if (state === 'running') {
    state = 'paused';
  }
  if (clock) {
    if (state === 'finished' || timeOutcome) {
      clock.finish();
    } else if (clockStarted) {
      clock.pause();
    } else {
      clock.reset();
    }
  }
}

function handleDialogClose() {
  duelEval.reset();
  suspendOnClose();
  unmountBoard();
}

function openDuelDialog() {
  const dialog = $('duelDialog');
  if (!dialog) return;
  if (!dialog.open) {
    dialog.showModal();
  }
  updatePlayerCards();
  mountBoard();
  updateMovesList();
  updateModeLegend();
  updateUI();
}

function populateSelectors() {
  const whiteSel = $('duelWhite');
  const blackSel = $('duelBlack');
  if (!whiteSel || !blackSel) return;

  const buildOptions = () => {
    const frag = document.createDocumentFragment();
    for (const profile of MASTER_PROFILES) {
      const id = profile[7].id;
      const rate = ratingMeta(profile);
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = profile[0];
      opt.title = rate.optionTag;
      frag.appendChild(opt);
    }
    return frag;
  };

  whiteSel.replaceChildren(buildOptions());
  blackSel.replaceChildren(buildOptions());
  whiteSel.value = DEFAULT_WHITE_ID;
  blackSel.value = DEFAULT_BLACK_ID;
}

function initDuel() {
  const navBtn = $('duelNav');
  const dialog = $('duelDialog');
  if (!navBtn || !dialog) return;

  const clockEl = $('duelClock');
  if (clockEl) {
    clock = mountDuelClock(clockEl, handleFlag);
  }

  populateSelectors();
  const rosterPicker = mountRosterPicker();
  tournament = mountTournament(MASTER_PROFILES, (w,b) => {
    $('duelWhite').value=w;
    $('duelBlack').value=b;
    resetDuel();
    startDuel();
  }, resetDuel);
  watchRatings([...LEGENDS,...MASTER_PROFILES], () => state === 'idle' && !tournament.active(), updatePlayerCards);
  mountDuelScout({getWhiteProfile, getBlackProfile});
  mountDuelExplorer({dialog, getGame: () => game, getStatus: () => $('duelStatus').textContent});
  updatePlayerCards();
  updateModeLegend();
  updateMovesList();
  updateUI();

  navBtn.addEventListener('click', () => {
    openDuelDialog();
    if (state === 'idle' && !tournament.active()) rosterPicker?.open();
  });

  $('duelClose')?.addEventListener('click', () => {
    duelEval.reset();
    suspendOnClose();
    if (dialog.open) dialog.close();
  });

  dialog.addEventListener('cancel', () => {
    duelEval.reset();
    suspendOnClose();
  });

  dialog.addEventListener('close', handleDialogClose);

  $('duelWhite')?.addEventListener('change', resetDuel);
  $('duelBlack')?.addEventListener('change', resetDuel);
  $('duelSwap')?.addEventListener('click', swapSides);
  $('duelMode')?.addEventListener('change', updateModeLegend);

  $('duelSpeed')?.addEventListener('change', () => {
    if (state === 'running' && pendingWait && timerId !== null) {
      const currentWait = pendingWait;
      const currentRun = currentWait.run;
      window.clearTimeout(timerId);
      const targetMs = Math.max(0, Math.round(currentWait.baseDelay * getSpeedScale()));
      const remainingMs = Math.max(0, Math.round(targetMs - (performance.now() - currentWait.startedAt)));
      timerId = window.setTimeout(() => {
        timerId = null;
        currentWait.finish(currentRun === runId && state === 'running' && !timeOutcome && Boolean(dialog.open));
      }, remainingMs);
    }
  });

  $('duelStart')?.addEventListener('click', () => tournament?.active() ? $('createTournament').click() : startDuel());
  $('duelPause')?.addEventListener('click', togglePause);
  $('duelStep')?.addEventListener('click', stepDuel);
  $('duelReset')?.addEventListener('click', () => {
    if (tournament?.active() && !confirm('Encerrar o torneio e reiniciar o duelo?')) return;
    tournament?.cancel(); resetDuel();
  });
  $('duelPgn')?.addEventListener('click', downloadPgn);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initDuel, { once: true });
} else {
  initDuel();
}
