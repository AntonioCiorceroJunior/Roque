import { populateCountrySelect } from '/public/countries.mjs';
import { compressAvatarFile, renderAvatarInto } from '/public/avatar.mjs';
import { createBoardController, playTone } from '/public/board.mjs';

const $ = (id) => document.getElementById(id);

const state = {
  config: { googleOAuthEnabled: false },
  user: null,
  authMode: 'login',
  pendingRoomToken: null,
  onboardingAvatar: null,
  editAvatar: undefined,
  room: null,
  roomToken: null,
  eventSource: null,
  board: null,
  clockTimer: null,
  lastClockSyncAt: 0,
  lastMoveCount: 0,
  lastStatus: null,
  timeoutRequested: false,
  soundEnabled: localStorage.getItem('roque_online_sound') !== '0',
};

let toastTimer = null;

function showToast(message, isError = false) {
  const el = $('globalToast');
  el.textContent = message;
  el.classList.toggle('error', isError);
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 3600);
}

async function api(url, { method = 'GET', body } = {}) {
  const headers = { Accept: 'application/json' };
  const opts = { method, credentials: 'same-origin', headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const resp = await fetch(url, opts);
  let data = {};
  try {
    data = await resp.json();
  } catch {
    data = {};
  }
  if (!resp.ok) {
    const err = new Error(data.error || 'Ocorreu um erro inesperado.');
    err.status = resp.status;
    err.data = data;
    throw err;
  }
  return data;
}

function parseRoomTokenFromLocation() {
  const m = /^\/sala\/([A-Za-z0-9_-]{16,80})$/.exec(window.location.pathname);
  return m ? m[1] : null;
}

function extractTokenFromInput(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  const direct = /^[A-Za-z0-9_-]{16,80}$/.exec(text);
  if (direct) return direct[0];
  try {
    const u = new URL(text);
    const m = /^\/sala\/([A-Za-z0-9_-]{16,80})/.exec(u.pathname);
    return m ? m[1] : null;
  } catch {
    const m = /\/sala\/([A-Za-z0-9_-]{16,80})/.exec(text);
    return m ? m[1] : null;
  }
}

function formatTimeControl(sec, inc) {
  if (!sec) return 'Sem relógio';
  const min = Math.round(sec / 60);
  return inc ? `${min} min + ${inc}s` : `${min} min`;
}

function formatClock(ms) {
  const safe = Math.max(0, Math.ceil(ms / 1000));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatReasonPt(reason) {
  const map = {
    checkmate: 'Xeque-mate',
    stalemate: 'Afogamento (empate)',
    threefold: 'Repetição tripla (empate)',
    insufficient: 'Material insuficiente (empate)',
    fifty_moves: 'Regra dos 50 lances (empate)',
    resign: 'Desistência',
    timeout: 'Tempo esgotado',
    draw_agreed: 'Empate por acordo',
  };
  return map[reason] || 'Partida encerrada';
}

const PIECE_MATERIAL_VALUES = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
};

function computeMaterialFromFen(fen) {
  if (typeof fen !== 'string') return null;
  const placement = fen.trim().split(/\s+/)[0];
  if (!placement) return null;
  const ranks = placement.split('/');
  if (ranks.length !== 8) return null;

  let white = 0;
  let black = 0;

  for (const rank of ranks) {
    let files = 0;
    for (const ch of rank) {
      if (ch >= '1' && ch <= '8') {
        files += Number(ch);
      } else if (/^[prnbqkPRNBQK]$/.test(ch)) {
        files += 1;
        const val = PIECE_MATERIAL_VALUES[ch.toLowerCase()] || 0;
        if (ch === ch.toUpperCase()) white += val;
        else black += val;
      } else {
        return null;
      }
    }
    if (files !== 8) return null;
  }

  return { white, black, diff: white - black };
}

function renderFinalMaterial(room) {
  const box = $('matchMaterialBox');
  const badge = $('matchMaterialBadge');
  const detail = $('matchMaterialDetail');
  if (!box || !badge || !detail) return;

  if (!room || room.status !== 'finished') {
    box.hidden = true;
    return;
  }

  const material = computeMaterialFromFen(room.fen);
  if (!material) {
    box.hidden = true;
    return;
  }

  badge.classList.remove('is-white', 'is-black', 'is-equal');
  if (material.diff > 0) {
    const unit = material.diff === 1 ? 'pt' : 'pts';
    badge.classList.add('is-white');
    badge.textContent = `♔ Brancas +${material.diff} ${unit}`;
  } else if (material.diff < 0) {
    const lead = Math.abs(material.diff);
    const unit = lead === 1 ? 'pt' : 'pts';
    badge.classList.add('is-black');
    badge.textContent = `♚ Pretas +${lead} ${unit}`;
  } else {
    badge.classList.add('is-equal');
    badge.textContent = 'Igualdade · 0 pts';
  }

  detail.textContent = `Peças restantes: Brancas ${material.white} · Pretas ${material.black}`;
  box.hidden = false;
}

function showOnlyView(viewId) {
  for (const id of ['viewAuth', 'viewProfile', 'viewLobby', 'viewRoom']) {
    $(id).hidden = id !== viewId;
  }
}

function renderTopbar() {
  const bar = $('topbarUser');
  if (!state.user) {
    bar.hidden = true;
    return;
  }
  bar.hidden = false;
  renderAvatarInto($('topAvatar'), state.user);
  const flag = state.user.countryFlag ? `${state.user.countryFlag} ` : '';
  $('topName').textContent = `${flag}${state.user.displayName || state.user.username || 'Jogador'}`;
  $('topRating').textContent = state.user.initialRating
    ? `${state.user.initialRating}? · Provisório`
    : 'Complete seu perfil';
  $('openProfileBtn').disabled = !state.user.profileCompleted;
}

function updateGoogleLink() {
  const btn = $('googleLoginBtn');
  const nextPath = state.pendingRoomToken ? `/sala/${state.pendingRoomToken}` : '/';
  btn.href = `/auth/google?next=${encodeURIComponent(nextPath)}`;
}

function showAuthView() {
  disconnectRoom();
  renderTopbar();
  showOnlyView('viewAuth');

  $('authInviteBanner').hidden = !state.pendingRoomToken;
  const googleOn = Boolean(state.config.googleOAuthEnabled);
  $('oauthDivider').hidden = !googleOn;
  $('googleLoginBtn').hidden = !googleOn;
  $('oauthDisabledNote').hidden = googleOn;
  updateGoogleLink();
}

function setAuthMode(mode) {
  state.authMode = mode;
  const isRegister = mode === 'register';
  $('tabLogin').classList.toggle('active', !isRegister);
  $('tabRegister').classList.toggle('active', isRegister);
  $('tabLogin').setAttribute('aria-selected', String(!isRegister));
  $('tabRegister').setAttribute('aria-selected', String(isRegister));
  $('authUsernameHint').hidden = !isRegister;
  $('authPassword').setAttribute('autocomplete', isRegister ? 'new-password' : 'current-password');
  $('authSubmitBtn').textContent = isRegister ? 'Criar conta' : 'Entrar';
  $('authError').hidden = true;
}

function showOnboardingView() {
  disconnectRoom();
  renderTopbar();
  showOnlyView('viewProfile');

  $('onboardingInviteNote').hidden = !state.pendingRoomToken;
  $('onbDisplayName').value = state.user?.displayName || state.user?.username || '';
  $('onbCountrySearch').value = '';
  populateCountrySelect($('onbCountry'), state.user?.countryCode || 'BR');
  state.onboardingAvatar = state.user?.avatarData || null;
  renderAvatarInto($('onbAvatarPreview'), {
    displayName: $('onbDisplayName').value || 'J',
    avatarData: state.onboardingAvatar,
  });
  $('onbAvatarRemove').hidden = !state.onboardingAvatar;
  $('onbRating').value = '800';
  $('onbRatingRange').value = '800';
  syncPresetChips(800);
  $('onbError').hidden = true;
}

function syncPresetChips(value) {
  document.querySelectorAll('#viewProfile .chip').forEach((chip) => {
    chip.classList.toggle('active', Number(chip.dataset.rating) === Number(value));
  });
}

async function showLobbyView(pushHistory = false) {
  disconnectRoom();
  if (pushHistory && window.location.pathname !== '/') {
    window.history.pushState({}, '', '/');
  }
  renderTopbar();
  showOnlyView('viewLobby');
  await refreshMyRooms();
}

async function refreshMyRooms() {
  const listEl = $('myRoomsList');
  try {
    const { rooms } = await api('/api/rooms');
    if (!rooms || rooms.length === 0) {
      listEl.innerHTML = '<p class="muted">Nenhuma partida ainda. Crie uma sala privada para começar.</p>';
      return;
    }
    listEl.innerHTML = '';
    for (const r of rooms) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'room-item';

      const left = document.createElement('div');
      left.className = 'room-item-left';

      const av = document.createElement('div');
      av.className = 'avatar-circle sm';
      renderAvatarInto(av, r.opponent || { displayName: '?' });

      const info = document.createElement('div');
      const title = document.createElement('span');
      title.className = 'room-item-title';
      if (r.opponent) {
        const flag = r.opponent.countryFlag ? `${r.opponent.countryFlag} ` : '';
        title.textContent = `vs ${flag}${r.opponent.displayName}`;
      } else {
        title.textContent = 'Aguardando amigo entrar...';
      }

      const sub = document.createElement('span');
      sub.className = 'room-item-sub';
      const sideLabel = r.myColor === 'w' ? 'Brancas' : 'Pretas';
      sub.textContent = `${sideLabel} · ${formatTimeControl(r.timeControlSec, r.incrementSec)} · ${r.moveCount} lances`;

      info.appendChild(title);
      info.appendChild(sub);
      left.appendChild(av);
      left.appendChild(info);

      const badge = document.createElement('span');
      if (r.status === 'waiting') {
        badge.className = 'badge-wait';
        badge.textContent = 'Convite aberto';
      } else if (r.status === 'active') {
        badge.className = r.isMyTurn ? 'badge-turn' : 'badge-wait';
        badge.textContent = r.isMyTurn ? 'Sua vez' : 'Vez do amigo';
      } else {
        badge.className = 'badge-done';
        badge.textContent = r.result || 'Encerrada';
      }

      btn.appendChild(left);
      btn.appendChild(badge);
      btn.addEventListener('click', () => openRoom(r.inviteToken, true));
      listEl.appendChild(btn);
    }
  } catch (err) {
    listEl.innerHTML = `<p class="muted">${err.message}</p>`;
  }
}

function disconnectRoom() {
  if (state.eventSource) {
    state.eventSource.close();
    state.eventSource = null;
  }
  if (state.clockTimer) {
    clearInterval(state.clockTimer);
    state.clockTimer = null;
  }
  if (state.board) {
    state.board.destroy();
    state.board = null;
  }
  state.room = null;
  state.roomToken = null;
  state.lastMoveCount = 0;
  state.lastStatus = null;
  state.timeoutRequested = false;
  const materialBox = $('matchMaterialBox');
  if (materialBox) materialBox.hidden = true;
}

async function openRoom(inviteToken, pushHistory = false) {
  disconnectRoom();
  state.roomToken = inviteToken;
  if (pushHistory && window.location.pathname !== `/sala/${inviteToken}`) {
    window.history.pushState({}, '', `/sala/${inviteToken}`);
  }
  renderTopbar();
  showOnlyView('viewRoom');
  $('invitePreviewCard').hidden = true;
  $('roomArena').hidden = true;

  try {
    const { room } = await api(`/api/rooms/${inviteToken}`);
    if (room.canJoin && !room.myColor) {
      renderInvitePreview(room);
      return;
    }
    enterRoomArena(room);
  } catch (err) {
    showToast(err.message, true);
    await showLobbyView(true);
  }
}

function renderInvitePreview(room) {
  const host = room.white || room.black;
  const hostEl = $('inviteHostSummary');
  hostEl.innerHTML = '';

  const av = document.createElement('div');
  av.className = 'avatar-circle lg';
  renderAvatarInto(av, host || { displayName: 'Amigo' });

  const meta = document.createElement('div');
  const flag = host?.countryFlag ? `${host.countryFlag} ` : '';
  const name = document.createElement('strong');
  name.textContent = `${flag}${host?.displayName || 'Amigo'}`;
  const rating = document.createElement('div');
  rating.className = 'muted';
  rating.textContent = host?.initialRating
    ? `Rating inicial ${host.initialRating}? (Provisório)`
    : 'Rating provisório';
  meta.appendChild(name);
  meta.appendChild(rating);
  hostEl.appendChild(av);
  hostEl.appendChild(meta);

  const yourColor = room.white ? 'Pretas' : 'Brancas';
  $('inviteMatchMeta').textContent = `Você jogará de ${yourColor} · Ritmo: ${formatTimeControl(
    room.timeControlSec,
    room.incrementSec
  )}`;

  $('invitePreviewCard').hidden = false;
  $('roomArena').hidden = true;
}

function askPromotionDialog() {
  const dialog = $('promoteDialog');
  return new Promise((resolve) => {
    const cleanup = () => {
      dialog.querySelectorAll('[data-promo]').forEach((b) => b.removeEventListener('click', onPick));
      $('promoCancelBtn').removeEventListener('click', onCancel);
      dialog.removeEventListener('cancel', onCancel);
    };
    const onPick = (e) => {
      const val = e.currentTarget.dataset.promo;
      cleanup();
      dialog.close();
      resolve(val);
    };
    const onCancel = () => {
      cleanup();
      if (dialog.open) dialog.close();
      resolve(null);
    };
    dialog.querySelectorAll('[data-promo]').forEach((b) => b.addEventListener('click', onPick));
    $('promoCancelBtn').addEventListener('click', onCancel);
    dialog.addEventListener('cancel', onCancel);
    dialog.showModal();
  });
}

function enterRoomArena(initialRoom) {
  $('invitePreviewCard').hidden = true;
  $('roomArena').hidden = false;

  state.board = createBoardController($('chessboard'), {
    onMove: submitBoardMove,
    askPromotion: askPromotionDialog,
  });
  state.board.setOrientation(initialRoom.myColor === 'b' ? 'black' : 'white');
  $('soundToggleBtn').textContent = state.soundEnabled ? '🔊 Som' : '🔇 Mudo';

  state.lastMoveCount = initialRoom.moveCount || 0;
  state.lastStatus = initialRoom.status;
  applyRoomState(initialRoom, false);
  state.board.refreshBounds(true);
  connectRoomEvents(initialRoom.inviteToken);
  startClockTicker();
}

function connectRoomEvents(inviteToken) {
  if (state.eventSource) {
    state.eventSource.close();
  }
  const pill = $('connStatus');
  pill.textContent = '◌ Conectando...';
  pill.classList.add('offline');

  const es = new EventSource(`/api/rooms/${inviteToken}/events`, { withCredentials: true });
  state.eventSource = es;

  es.addEventListener('open', () => {
    pill.textContent = '● Conectado';
    pill.classList.remove('offline');
  });

  es.addEventListener('state', (evt) => {
    pill.textContent = '● Conectado';
    pill.classList.remove('offline');
    try {
      const nextRoom = JSON.parse(evt.data);
      applyRoomState(nextRoom, true);
    } catch {
      // ignora evento malformado
    }
  });

  es.addEventListener('error', () => {
    pill.textContent = '◌ Reconectando...';
    pill.classList.add('offline');
  });
}

async function submitBoardMove({ from, to, promotion }) {
  if (!state.room) return;
  try {
    const payload = { from, to };
    if (promotion) payload.promotion = promotion;
    const { room } = await api(`/api/rooms/${state.room.inviteToken}/move`, {
      method: 'POST',
      body: payload,
    });
    applyRoomState(room, true);
  } catch (err) {
    showToast(err.message, true);
    if (err.data?.room) {
      applyRoomState(err.data.room, false);
    } else if (state.room) {
      applyRoomState(state.room, false);
    }
  }
}

function applyRoomState(room, allowSoundAndAutoRedirect = true) {
  const prevMoves = state.lastMoveCount;
  const prevStatus = state.lastStatus;

  state.room = room;
  state.lastClockSyncAt = Date.now();
  state.lastMoveCount = room.moveCount || 0;
  state.lastStatus = room.status;
  if (room.status !== 'active') {
    state.timeoutRequested = false;
  }

  // Se revanche foi aceita, navega automaticamente para a nova sala
  if (allowSoundAndAutoRedirect && room.rematchRoomToken && room.rematchRoomToken !== room.inviteToken) {
    showToast('Revanche aceita! Abrindo nova partida com cores trocadas...');
    openRoom(room.rematchRoomToken, true);
    return;
  }

  // Sons sutis para novos lances ou fim da partida
  if (allowSoundAndAutoRedirect && room.moveCount > prevMoves) {
    const latest = room.moves[room.moves.length - 1];
    if (room.status === 'finished') {
      playTone('end', state.soundEnabled);
    } else if (room.inCheck) {
      playTone('check', state.soundEnabled);
    } else if (latest && String(latest.san || '').includes('x')) {
      playTone('capture', state.soundEnabled);
    } else {
      playTone('move', state.soundEnabled);
    }
  } else if (allowSoundAndAutoRedirect && prevStatus === 'active' && room.status === 'finished') {
    playTone('end', state.soundEnabled);
  }

  // Caixa de convite enquanto espera segundo jogador
  const waitingBox = $('waitingInviteBox');
  const wasWaitingBoxHidden = waitingBox.hidden;
  if (room.status === 'waiting') {
    waitingBox.hidden = false;
    $('inviteUrlField').value = `${window.location.origin}/sala/${room.inviteToken}`;
    $('shareInviteBtn').hidden = typeof navigator.share !== 'function';
  } else {
    waitingBox.hidden = true;
  }
  const waitingVisibilityChanged = waitingBox.hidden !== wasWaitingBoxHidden;

  // Barras de jogadores (topo = adversário, base = você)
  const myColor = room.myColor || 'w';
  const topColor = myColor === 'w' ? 'b' : 'w';
  const bottomPlayer = myColor === 'w' ? room.white : room.black;
  const topPlayer = topColor === 'w' ? room.white : room.black;

  renderPlayerStrip('top', topPlayer, topColor, room);
  renderPlayerStrip('bottom', bottomPlayer, myColor, room);
  updateClocksUI();

  // Sincroniza tabuleiro
  const canMoveNow = room.status === 'active' && room.turn === myColor;
  if (state.board) {
    state.board.sync(room.fen, room.lastMove, room.inCheck, myColor, canMoveNow);
  }

  // Status da partida
  renderMatchStatus(room);
  renderMoveList(room.moves || []);
  renderRoomControls(room);

  // Recalcula bounds do Chessground após sync e mudanças de layout (ex.: waiting -> active ao ocultar #waitingInviteBox)
  if (state.board) {
    const transitionedToActive = prevStatus === 'waiting' && room.status === 'active';
    state.board.refreshBounds(transitionedToActive || waitingVisibilityChanged);
  }
}

function renderPlayerStrip(position, player, color, room) {
  const bar = $(`${position}PlayerBar`);
  const avatarEl = $(`${position}PlayerAvatar`);
  const flagEl = $(`${position}PlayerFlag`);
  const nameEl = $(`${position}PlayerName`);
  const ratingEl = $(`${position}PlayerRating`);
  const dotEl = $(`${position}OnlineDot`);

  const isTurn = room.status === 'active' && room.turn === color;
  bar.classList.toggle('active-turn', isTurn);

  if (!player) {
    renderAvatarInto(avatarEl, { displayName: '?' });
    flagEl.textContent = '';
    nameEl.textContent = 'Aguardando amigo...';
    ratingEl.textContent = color === 'w' ? 'Brancas' : 'Pretas';
    dotEl.hidden = true;
    return;
  }

  renderAvatarInto(avatarEl, player);
  flagEl.textContent = player.countryFlag || '';
  nameEl.textContent = player.displayName;
  const sideText = color === 'w' ? 'Brancas' : 'Pretas';
  const ratingText = player.initialRating ? `${player.initialRating}? (Provisório)` : 'Provisório';
  ratingEl.textContent = `${sideText} · ${ratingText}`;
  dotEl.hidden = false;
  dotEl.classList.toggle('away', !player.online);
  dotEl.title = player.online ? 'Conectado na sala' : 'Reconectando ou fora da aba';
}

function renderMatchStatus(room) {
  const titleEl = $('matchStatusTitle');
  const subEl = $('matchStatusSub');
  $('matchMetaLabel').textContent = formatTimeControl(room.timeControlSec, room.incrementSec);

  if (room.status === 'waiting') {
    titleEl.textContent = 'Aguardando adversário';
    subEl.textContent = 'Envie o link de convite para um amigo entrar na sala.';
    renderFinalMaterial(room);
    return;
  }

  if (room.status === 'active') {
    const isMyTurn = room.turn === room.myColor;
    titleEl.textContent = isMyTurn ? 'Sua vez de jogar' : 'Vez do adversário';
    subEl.textContent = room.inCheck
      ? 'Xeque! Proteja o rei.'
      : isMyTurn
        ? 'Arraste ou toque em uma peça para ver os lances legais.'
        : 'Aguarde o lance do seu amigo em tempo real.';
    renderFinalMaterial(room);
    return;
  }

  // Finalizada
  let headline = 'Empate';
  if (room.result === '1-0') headline = 'Vitória das Brancas (1-0)';
  else if (room.result === '0-1') headline = 'Vitória das Pretas (0-1)';
  else if (room.result === '1/2-1/2') headline = 'Empate (½-½)';

  if (room.winnerUserId && state.user) {
    headline = room.winnerUserId === state.user.id ? 'Você venceu!' : 'Você perdeu';
  }
  titleEl.textContent = headline;
  subEl.textContent = `${formatReasonPt(room.resultReason)} · Placar ${room.result || ''}`;
  renderFinalMaterial(room);
}

function renderMoveList(moves) {
  const el = $('movesList');
  if (!moves || moves.length === 0) {
    el.innerHTML = '<p class="muted">Os lances da partida aparecerão aqui.</p>';
    return;
  }
  el.innerHTML = '';
  for (let i = 0; i < moves.length; i += 2) {
    const row = document.createElement('div');
    row.className = 'move-row';
    const num = document.createElement('span');
    num.className = 'move-num';
    num.textContent = `${Math.floor(i / 2) + 1}.`;
    const wMove = document.createElement('span');
    wMove.textContent = moves[i]?.san || '';
    const bMove = document.createElement('span');
    bMove.textContent = moves[i + 1]?.san || '';
    row.appendChild(num);
    row.appendChild(wMove);
    row.appendChild(bMove);
    el.appendChild(row);
  }
  el.scrollTop = el.scrollHeight;
}

function renderRoomControls(room) {
  const myId = state.user?.id;
  const active = room.status === 'active';
  const finished = room.status === 'finished';

  $('activeControls').hidden = !active;
  $('finishedControls').hidden = !finished;
  if (!active) $('resignConfirmBox').hidden = true;

  // Oferta de empate
  const opponentOfferedDraw = active && room.drawOfferBy && room.drawOfferBy !== myId;
  const iOfferedDraw = active && room.drawOfferBy === myId;
  $('drawOfferBanner').hidden = !opponentOfferedDraw;
  $('offerDrawBtn').disabled = iOfferedDraw;
  $('offerDrawBtn').textContent = iOfferedDraw ? 'Empate oferecido...' : 'Oferecer empate';

  // Revanche
  const opponentOfferedRematch = finished && room.rematchOfferBy && room.rematchOfferBy !== myId;
  const iOfferedRematch = finished && room.rematchOfferBy === myId;
  $('rematchBanner').hidden = !opponentOfferedRematch;
  $('rematchBtn').disabled = iOfferedRematch;
  $('rematchBtn').textContent = iOfferedRematch
    ? 'Aguardando revanche...'
    : opponentOfferedRematch
      ? 'Aceitar revanche'
      : 'Pedir revanche';
}

function updateClocksUI() {
  const room = state.room;
  const topClock = $('topClock');
  const bottomClock = $('bottomClock');
  if (!room || !room.timeControlSec) {
    topClock.hidden = true;
    bottomClock.hidden = true;
    return;
  }
  topClock.hidden = false;
  bottomClock.hidden = false;

  const elapsed = room.status === 'active' ? Math.max(0, Date.now() - state.lastClockSyncAt) : 0;
  let whiteMs = room.whiteTimeMs;
  let blackMs = room.blackTimeMs;
  if (room.status === 'active') {
    if (room.turn === 'w') whiteMs = Math.max(0, whiteMs - elapsed);
    else blackMs = Math.max(0, blackMs - elapsed);
  }

  const myColor = room.myColor || 'w';
  const topMs = myColor === 'w' ? blackMs : whiteMs;
  const bottomMs = myColor === 'w' ? whiteMs : blackMs;
  const topRunning = room.status === 'active' && room.turn !== myColor;
  const bottomRunning = room.status === 'active' && room.turn === myColor;

  topClock.textContent = formatClock(topMs);
  bottomClock.textContent = formatClock(bottomMs);
  topClock.classList.toggle('running', topRunning);
  bottomClock.classList.toggle('running', bottomRunning);
  topClock.classList.toggle('low', topMs <= 20_000 && topMs > 0);
  bottomClock.classList.toggle('low', bottomMs <= 20_000 && bottomMs > 0);

  if (room.status === 'active' && (whiteMs <= 0 || blackMs <= 0) && !state.timeoutRequested) {
    state.timeoutRequested = true;
    api(`/api/rooms/${room.inviteToken}/timeout`, { method: 'POST', body: {} })
      .then(({ room: updated }) => applyRoomState(updated, true))
      .catch(() => {
        state.timeoutRequested = false;
      });
  }
}

function startClockTicker() {
  if (state.clockTimer) clearInterval(state.clockTimer);
  state.clockTimer = setInterval(updateClocksUI, 250);
}

// Modal de edição de perfil
function openEditProfileModal() {
  if (!state.user || !state.user.profileCompleted) return;
  $('editDisplayName').value = state.user.displayName || '';
  $('editCountrySearch').value = '';
  populateCountrySelect($('editCountry'), state.user.countryCode || 'BR');
  $('editLockedRating').textContent = `${state.user.initialRating}?`;
  state.editAvatar = undefined; // inalterado até usuário escolher/remover
  renderAvatarInto($('editAvatarPreview'), state.user);
  $('editAvatarRemove').hidden = !state.user.avatarData;
  $('editProfileError').hidden = true;
  $('profileModal').showModal();
}

async function routeCurrentUser() {
  if (!state.user) {
    showAuthView();
    return;
  }
  if (!state.user.profileCompleted) {
    showOnboardingView();
    return;
  }
  const targetToken = state.pendingRoomToken || parseRoomTokenFromLocation();
  state.pendingRoomToken = null;
  if (targetToken) {
    await openRoom(targetToken, true);
  } else {
    await showLobbyView(false);
  }
}

function bindEvents() {
  $('brandLink').addEventListener('click', (e) => {
    e.preventDefault();
    if (state.user?.profileCompleted) {
      showLobbyView(true);
    }
  });

  // Tabs login/cadastro
  $('tabLogin').addEventListener('click', () => setAuthMode('login'));
  $('tabRegister').addEventListener('click', () => setAuthMode('register'));

  // Envio de login/cadastro
  $('authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = $('authError');
    errEl.hidden = true;
    const btn = $('authSubmitBtn');
    btn.disabled = true;

    try {
      const endpoint = state.authMode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const { user } = await api(endpoint, {
        method: 'POST',
        body: {
          username: $('authUsername').value,
          password: $('authPassword').value,
        },
      });
      state.user = user;
      $('authPassword').value = '';
      await routeCurrentUser();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    } finally {
      btn.disabled = false;
    }
  });

  // Logout
  $('logoutBtn').addEventListener('click', async () => {
    try {
      await api('/api/auth/logout', { method: 'POST', body: {} });
    } catch {
      // ignora erro de rede ao sair
    }
    state.user = null;
    state.pendingRoomToken = null;
    window.history.pushState({}, '', '/');
    showAuthView();
    showToast('Você saiu da sua conta.');
  });

  // Onboarding: busca país, foto, rating inicial
  $('onbCountrySearch').addEventListener('input', (e) => {
    populateCountrySelect($('onbCountry'), $('onbCountry').value || 'BR', e.target.value);
  });

  $('onbDisplayName').addEventListener('input', () => {
    if (!state.onboardingAvatar) {
      renderAvatarInto($('onbAvatarPreview'), { displayName: $('onbDisplayName').value || 'J' });
    }
  });

  $('onbAvatarInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    $('onbError').hidden = true;
    try {
      const compressed = await compressAvatarFile(file);
      state.onboardingAvatar = compressed;
      renderAvatarInto($('onbAvatarPreview'), {
        displayName: $('onbDisplayName').value,
        avatarData: compressed,
      });
      $('onbAvatarRemove').hidden = false;
    } catch (err) {
      $('onbError').textContent = err.message;
      $('onbError').hidden = false;
    } finally {
      e.target.value = '';
    }
  });

  $('onbAvatarRemove').addEventListener('click', () => {
    state.onboardingAvatar = null;
    renderAvatarInto($('onbAvatarPreview'), { displayName: $('onbDisplayName').value || 'J' });
    $('onbAvatarRemove').hidden = true;
  });

  $('onbRatingRange').addEventListener('input', (e) => {
    $('onbRating').value = e.target.value;
    syncPresetChips(e.target.value);
  });

  $('onbRating').addEventListener('input', (e) => {
    const v = Number(e.target.value);
    if (Number.isFinite(v)) {
      $('onbRatingRange').value = String(Math.min(2500, Math.max(200, v)));
      syncPresetChips(v);
    }
  });

  document.querySelectorAll('#viewProfile .chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const val = chip.dataset.rating;
      $('onbRating').value = val;
      $('onbRatingRange').value = val;
      syncPresetChips(val);
    });
  });

  $('onboardingForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = $('onbError');
    errEl.hidden = true;
    const btn = $('onbSubmitBtn');
    btn.disabled = true;

    try {
      const { user } = await api('/api/profile', {
        method: 'PUT',
        body: {
          displayName: $('onbDisplayName').value,
          countryCode: $('onbCountry').value,
          avatarData: state.onboardingAvatar,
          initialRating: Number($('onbRating').value),
        },
      });
      state.user = user;
      showToast('Perfil criado com sucesso!');
      await routeCurrentUser();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    } finally {
      btn.disabled = false;
    }
  });

  // Edição de perfil (modal)
  $('openProfileBtn').addEventListener('click', openEditProfileModal);
  $('closeProfileModalBtn').addEventListener('click', () => $('profileModal').close());
  $('cancelProfileModalBtn').addEventListener('click', () => $('profileModal').close());

  $('editCountrySearch').addEventListener('input', (e) => {
    populateCountrySelect($('editCountry'), $('editCountry').value || 'BR', e.target.value);
  });

  $('editAvatarInput').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    $('editProfileError').hidden = true;
    try {
      const compressed = await compressAvatarFile(file);
      state.editAvatar = compressed;
      renderAvatarInto($('editAvatarPreview'), {
        displayName: $('editDisplayName').value,
        avatarData: compressed,
      });
      $('editAvatarRemove').hidden = false;
    } catch (err) {
      $('editProfileError').textContent = err.message;
      $('editProfileError').hidden = false;
    } finally {
      e.target.value = '';
    }
  });

  $('editAvatarRemove').addEventListener('click', () => {
    state.editAvatar = null;
    renderAvatarInto($('editAvatarPreview'), { displayName: $('editDisplayName').value || 'J' });
    $('editAvatarRemove').hidden = true;
  });

  $('editProfileForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = $('editProfileError');
    errEl.hidden = true;
    const btn = $('saveProfileBtn');
    btn.disabled = true;
    try {
      const body = {
        displayName: $('editDisplayName').value,
        countryCode: $('editCountry').value,
      };
      if (state.editAvatar !== undefined) {
        body.avatarData = state.editAvatar;
      }
      const { user } = await api('/api/profile', { method: 'PATCH', body });
      state.user = user;
      renderTopbar();
      $('profileModal').close();
      showToast('Perfil atualizado.');
    } catch (err) {
      errEl.textContent = err.message;
      errEl.hidden = false;
    } finally {
      btn.disabled = false;
    }
  });

  // Lobby: criar sala e entrar por link
  $('roomTime').addEventListener('change', (e) => {
    const noClock = Number(e.target.value) === 0;
    $('roomInc').disabled = noClock;
    if (noClock) $('roomInc').value = '0';
  });

  $('createRoomForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('createRoomBtn');
    btn.disabled = true;
    try {
      const color = document.querySelector('input[name="color"]:checked')?.value || 'random';
      const timeControlSec = Number($('roomTime').value);
      const incrementSec = timeControlSec === 0 ? 0 : Number($('roomInc').value);
      const { room } = await api('/api/rooms', {
        method: 'POST',
        body: { color, timeControlSec, incrementSec },
      });
      await openRoom(room.inviteToken, true);
    } catch (err) {
      showToast(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  $('joinByLinkForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const token = extractTokenFromInput($('joinLinkInput').value);
    if (!token) {
      showToast('Cole um link de convite válido do Roque Online.', true);
      return;
    }
    $('joinLinkInput').value = '';
    await openRoom(token, true);
  });

  $('refreshRoomsBtn').addEventListener('click', refreshMyRooms);

  // Sala: aceitar convite, copiar/compartilhar link, controles da partida
  $('acceptInviteBtn').addEventListener('click', async () => {
    if (!state.roomToken) return;
    const btn = $('acceptInviteBtn');
    btn.disabled = true;
    try {
      const { room } = await api(`/api/rooms/${state.roomToken}/join`, { method: 'POST', body: {} });
      enterRoomArena(room);
    } catch (err) {
      showToast(err.message, true);
    } finally {
      btn.disabled = false;
    }
  });

  $('cancelInviteBtn').addEventListener('click', () => showLobbyView(true));
  $('backToLobbyBtn').addEventListener('click', () => showLobbyView(true));

  $('flipBoardBtn').addEventListener('click', () => {
    if (state.board) state.board.flip();
  });

  $('soundToggleBtn').addEventListener('click', () => {
    state.soundEnabled = !state.soundEnabled;
    localStorage.setItem('roque_online_sound', state.soundEnabled ? '1' : '0');
    $('soundToggleBtn').textContent = state.soundEnabled ? '🔊 Som' : '🔇 Mudo';
  });

  $('copyInviteBtn').addEventListener('click', async () => {
    const field = $('inviteUrlField');
    try {
      await navigator.clipboard.writeText(field.value);
      showToast('Link de convite copiado!');
    } catch {
      field.select();
      document.execCommand('copy');
      showToast('Link de convite copiado!');
    }
  });

  $('shareInviteBtn').addEventListener('click', async () => {
    if (typeof navigator.share !== 'function') return;
    try {
      await navigator.share({
        title: 'Convite de Xadrez · Roque Online',
        text: 'Vamos jogar uma partida privada de xadrez no Roque Online!',
        url: $('inviteUrlField').value,
      });
    } catch {
      // usuário cancelou compartilhamento
    }
  });

  $('offerDrawBtn').addEventListener('click', async () => {
    if (!state.room) return;
    try {
      const { room } = await api(`/api/rooms/${state.room.inviteToken}/draw`, {
        method: 'POST',
        body: { action: 'offer' },
      });
      applyRoomState(room, true);
      showToast('Oferta de empate enviada.');
    } catch (err) {
      showToast(err.message, true);
    }
  });

  $('acceptDrawBtn').addEventListener('click', async () => {
    if (!state.room) return;
    try {
      const { room } = await api(`/api/rooms/${state.room.inviteToken}/draw`, {
        method: 'POST',
        body: { action: 'accept' },
      });
      applyRoomState(room, true);
    } catch (err) {
      showToast(err.message, true);
    }
  });

  $('declineDrawBtn').addEventListener('click', async () => {
    if (!state.room) return;
    try {
      const { room } = await api(`/api/rooms/${state.room.inviteToken}/draw`, {
        method: 'POST',
        body: { action: 'decline' },
      });
      applyRoomState(room, false);
    } catch (err) {
      showToast(err.message, true);
    }
  });

  $('resignBtn').addEventListener('click', () => {
    $('resignConfirmBox').hidden = false;
  });

  $('cancelResignBtn').addEventListener('click', () => {
    $('resignConfirmBox').hidden = true;
  });

  $('confirmResignBtn').addEventListener('click', async () => {
    if (!state.room) return;
    $('resignConfirmBox').hidden = true;
    try {
      const { room } = await api(`/api/rooms/${state.room.inviteToken}/resign`, {
        method: 'POST',
        body: {},
      });
      applyRoomState(room, true);
    } catch (err) {
      showToast(err.message, true);
    }
  });

  const sendRematch = async () => {
    if (!state.room) return;
    try {
      const { room, rematchRoom } = await api(`/api/rooms/${state.room.inviteToken}/rematch`, {
        method: 'POST',
        body: {},
      });
      if (rematchRoom) {
        await openRoom(rematchRoom.inviteToken, true);
      } else {
        applyRoomState(room, false);
        showToast('Pedido de revanche enviado ao adversário.');
      }
    } catch (err) {
      showToast(err.message, true);
    }
  };

  $('rematchBtn').addEventListener('click', sendRematch);
  $('acceptRematchBtn').addEventListener('click', sendRematch);
  $('newRoomAfterBtn').addEventListener('click', () => showLobbyView(true));

  // Reconexão ao voltar para a aba ou recuperar internet
  const refreshActiveRoom = async () => {
    if (!state.roomToken || !state.user?.profileCompleted) return;
    try {
      const { room } = await api(`/api/rooms/${state.roomToken}`);
      if (state.board) {
        applyRoomState(room, true);
      }
    } catch {
      // EventSource continuará tentando reconectar
    }
  };

  window.addEventListener('online', refreshActiveRoom);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshActiveRoom();
  });

  window.addEventListener('popstate', () => {
    if (!state.user?.profileCompleted) return;
    const token = parseRoomTokenFromLocation();
    if (token) openRoom(token, false);
    else showLobbyView(false);
  });
}

async function init() {
  bindEvents();

  const urlParams = new URLSearchParams(window.location.search);
  const nextParam = urlParams.get('next');
  const authErrParam = urlParams.get('authError');

  const routeToken = parseRoomTokenFromLocation();
  if (routeToken) {
    state.pendingRoomToken = routeToken;
  } else if (nextParam) {
    const extracted = extractTokenFromInput(nextParam);
    if (extracted) state.pendingRoomToken = extracted;
  }

  if (authErrParam) {
    showToast('Login com Google foi cancelado ou expirou. Tente novamente.', true);
    window.history.replaceState({}, '', window.location.pathname);
  }

  try {
    state.config = await api('/api/config');
  } catch {
    state.config = { googleOAuthEnabled: false };
  }

  try {
    const { user } = await api('/api/me');
    state.user = user;
  } catch {
    state.user = null;
  }

  await routeCurrentUser();
}

init();
