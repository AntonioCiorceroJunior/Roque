import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import { lookupDuelHistory } from './duel-engine.mjs';

const PIECE_PT = { p: 'Peão', n: 'Cavalo', b: 'Bispo', r: 'Torre', q: 'Dama', k: 'Rei' };
const SMALL_POS = 5, SMALL_GAMES = 25;
const BOOK_SVG = '<svg class="ds-book" aria-hidden="true" viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/></svg>';

const START_POS = new Chess();
const BLACK_QUERIES = [['1.e4', 'e4'], ['1.d4', 'd4'], ['1.Cf3', 'Nf3'], ['1.c4', 'c4']].map(([label, san]) => {
  const game = new Chess(); game.move(san); return { label, game };
});

const regionDisplay = typeof Intl?.DisplayNames === 'function' ? new Intl.DisplayNames(['pt-BR'], { type: 'region' }) : null;
const bookCache = { circuit: null, players: null };
let mounted = false, reqId = 0, lastTrigger = null;

const fmt = n => Number(n || 0).toLocaleString('pt-BR');
const el = (tag, cls, body, attrs) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (Array.isArray(body)) n.append(...body.filter(Boolean));
  else if (body != null) n.textContent = body;
  if (attrs) for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  return n;
};

function countryName(details) {
  if (details?.countryLabel) return String(details.countryLabel).trim();
  const code = String(details?.country || '').trim().toUpperCase();
  if (!code) return '';
  if (regionDisplay && /^[A-Z]{2}$/.test(code)) { try { return regionDisplay.of(code) || code; } catch {} }
  return code;
}

function loadBook(rosterOnly) {
  const key = rosterOnly ? 'circuit' : 'players';
  if (!bookCache[key]) {
    const req = rosterOnly ? import('./duel-book.json', { with: { type: 'json' } }) : import('./players-book.json', { with: { type: 'json' } });
    bookCache[key] = req.then(m => (m && typeof m === 'object' ? (m.default || m) : {})).catch(err => { bookCache[key] = null; throw err; });
  }
  return bookCache[key];
}

function renderMoveRow(cand, total, small) {
  const ratio = total > 0 ? cand.count / total : 0;
  const frac = `${fmt(cand.count)}/${fmt(total)}`;
  const fill = el('span', 'ds-fill');
  fill.style.width = `${Math.min(100, ratio * 100).toFixed(1)}%`;
  return el('div', 'ds-move', [
    el('div', 'ds-move-top', [
      el('span', 'ds-move-id', [el('strong', 'ds-san', cand.moveObj?.san || cand.uci), el('span', 'ds-piece', PIECE_PT[cand.moveObj?.piece] || 'Peça')]),
      el('span', 'ds-stat', small ? frac : `${Math.round(ratio * 100)}% · ${frac}`)
    ]),
    el('div', small ? 'ds-bar ds-bar-small' : 'ds-bar', [fill], { 'aria-hidden': 'true' })
  ]);
}

function renderSection(title, data, tone) {
  const small = data.total > 0 && data.total < SMALL_POS;
  const badge = data.total === 0
    ? el('span', 'ds-badge ds-badge-muted', 'Sem registro')
    : el('span', small ? 'ds-badge ds-badge-warn' : 'ds-badge', small ? `Amostra pequena (${fmt(data.total)})` : `${fmt(data.total)} lances`);
  const content = !data.candidates.length || data.total === 0
    ? el('p', 'ds-empty', 'Sem partidas registradas nesta posição.')
    : el('div', 'ds-moves', data.candidates.slice(0, 3).map(c => renderMoveRow(c, data.total, small)));
  return el('section', `ds-box ds-box-${tone}`, [el('div', 'ds-box-head', [el('h3', 'ds-box-title', title), badge]), content]);
}

function renderReport(body, profile, book) {
  const name = profile[0] || 'Jogador', details = profile[7] || {}, id = details.id || '';
  const whiteData = lookupDuelHistory(START_POS, id, book);
  const blackList = BLACK_QUERIES.map(q => ({ label: q.label, data: lookupDuelHistory(q.game, id, book) }));
  const games = Math.max(whiteData.games, ...blackList.map(i => i.data.games));
  const hasMoves = whiteData.total > 0 || blackList.some(i => i.data.total > 0);
  const isFree = Boolean(details.fictional || id === 'napoleon');

  const sampleText = games > 0
    ? `Amostra: ${fmt(games)} ${games === 1 ? 'partida' : 'partidas'}`
    : (isFree ? 'Sem amostra histórica · Interpretação livre' : 'Sem amostra registrada');
  const summaryRight = games > 0 && games < SMALL_GAMES
    ? el('span', 'ds-badge ds-badge-warn', 'Amostra pequena')
    : (games > 0 ? el('span', 'ds-note', 'Top 3 lances por posição') : null);
  const summary = el('div', 'ds-summary', [el('span', 'ds-sample', sampleText), summaryRight]);

  if (games === 0 && !hasMoves) {
    const notice = el('div', isFree ? 'ds-notice ds-notice-free' : 'ds-notice', [
      el('strong', 'ds-notice-title', isFree ? 'Interpretação livre' : 'Sem registros na base local'),
      el('p', 'ds-notice-text', isFree
        ? `Não há amostra histórica confiável de partidas para ${name}. No Duelo, este perfil usa interpretação livre em faixa casual, sem estatísticas reais de repertório.`
        : `Não há partidas registradas na base local para ${name}. No Duelo, as escolhas seguem o estilo e o cálculo local sem estatísticas históricas.`)
    ]);
    body.replaceChildren(summary, notice);
    return;
  }
  const grid = el('div', 'ds-grid', blackList.map(i => renderSection(`Contra ${i.label}`, i.data, 'black')));
  body.replaceChildren(summary, renderSection('De brancas · 1º lance', whiteData, 'white'), el('div', 'ds-group-label', 'Respostas de pretas'), grid);
}

function ensureDialog(host) {
  const existing = document.getElementById('duelScout');
  if (existing) return existing;
  const closeBtn = el('button', 'ds-close', 'Fechar', { type: 'button', id: 'duelScoutClose', 'aria-label': 'Fechar ficha de repertório' });
  const dialog = el('dialog', 'ds-dialog', [el('div', 'ds-shell', [
    el('div', 'ds-head', [
      el('div', 'ds-head-meta', [el('div', 'ds-eyebrow', [el('span', 'ds-kicker', 'Repertório'), el('span', 'ds-country')]), el('h2', 'ds-title', '', { id: 'duelScoutTitle' })]),
      closeBtn
    ]),
    el('div', 'ds-body', null, { id: 'duelScoutBody' })
  ])], { id: 'duelScout', 'aria-labelledby': 'duelScoutTitle' });
  (host || document.body).appendChild(dialog);

  const closeDialog = () => { if (dialog.open) typeof dialog.close === 'function' ? dialog.close() : dialog.removeAttribute('open'); };
  closeBtn.addEventListener('click', closeDialog);
  dialog.addEventListener('click', e => { if (e.target === dialog) closeDialog(); });
  dialog.addEventListener('cancel', e => { e.stopPropagation(); });
  dialog.addEventListener('close', e => {
    e.stopPropagation(); reqId++;
    const target = lastTrigger; lastTrigger = null;
    if (target?.isConnected && (!host || host.open !== false)) target.focus();
  });
  host?.addEventListener('close', closeDialog);
  return dialog;
}

function wireCard(cardId, triggerId, onOpen) {
  const card = document.getElementById(cardId);
  if (!card || card.querySelector(`#${triggerId}`)) return;
  const portrait = card.querySelector('.duel-portrait'), meta = card.querySelector('.duel-player-meta');
  if (!portrait || !meta) return;
  const btn = el('button', 'ds-trigger', null, {
    type: 'button', id: triggerId, title: 'Abrir ficha de repertório', 'aria-haspopup': 'dialog', 'aria-controls': 'duelScout'
  });
  const tag = meta.querySelector('.duel-color-tag');
  if (tag && !tag.querySelector('.ds-cue')) {
    const cue = el('span', 'ds-cue', [el('span', 'ds-cue-text', 'Repertório')]);
    cue.insertAdjacentHTML('afterbegin', BOOK_SVG);
    tag.appendChild(cue);
  }
  card.insertBefore(btn, portrait);
  btn.append(portrait, meta);
  btn.addEventListener('click', () => onOpen(btn));
}

export function mountDuelScout({ getWhiteProfile, getBlackProfile } = {}) {
  if (mounted || typeof document === 'undefined') return;
  const scout = ensureDialog(document.getElementById('duelDialog'));
  mounted = true;

  async function openScout(getProfile, trigger) {
    const profile = typeof getProfile === 'function' ? getProfile() : null;
    if (!profile) return;
    const myReq = ++reqId, details = profile[7] || {};
    lastTrigger = trigger || document.activeElement;
    scout.querySelector('#duelScoutTitle').textContent = profile[0] || 'Jogador';
    const countryEl = scout.querySelector('.ds-country'), cLabel = countryName(details);
    countryEl.textContent = cLabel;
    countryEl.hidden = !cLabel;
    const body = scout.querySelector('#duelScoutBody');
    body.replaceChildren(el('p', 'ds-loading', 'Carregando repertório…'));
    if (!scout.open) typeof scout.showModal === 'function' ? scout.showModal() : scout.setAttribute('open', '');
    scout.querySelector('#duelScoutClose')?.focus();
    try {
      const book = await loadBook(Boolean(details.rosterOnly));
      if (myReq === reqId && scout.open) renderReport(body, profile, book);
    } catch {
      if (myReq === reqId && scout.open) body.replaceChildren(el('p', 'ds-empty', 'Não foi possível carregar a base de repertório.'));
    }
  }

  wireCard('duelWhiteCard', 'duelScoutWhite', btn => openScout(getWhiteProfile, btn));
  wireCard('duelBlackCard', 'duelScoutBlack', btn => openScout(getBlackProfile, btn));
}
