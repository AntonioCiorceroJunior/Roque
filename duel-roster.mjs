import credits from './portraits/credits.json' with { type: 'json' };
/**
 * Elenco estendido e seletor avançado para o Duelo de Mestres do Roque.
 * Une os 26 perfis clássicos de legends.mjs (kind === 'legend') ao elenco
 * adicional em duel-roster.json, sem alterar a galeria principal nem os
 * selects nativos #duelWhite e #duelBlack.
 */

import { LEGENDS } from './legends.mjs';
import roster from './duel-roster.json' with { type: 'json' };

const RENDER_BATCH_SIZE = 150;

const COUNTRY_OVERRIDES_PT = Object.freeze({
  US: 'EUA',
  GB: 'Reino Unido',
  RU: 'Rússia',
  CN: 'China',
  IN: 'Índia',
  BR: 'Brasil',
  FR: 'França',
  DE: 'Alemanha',
  NO: 'Noruega',
  NL: 'Países Baixos',
  PL: 'Polônia',
  UZ: 'Uzbequistão',
  AZ: 'Azerbaijão',
  AM: 'Armênia',
  UA: 'Ucrânia',
  ES: 'Espanha',
  IT: 'Itália',
  HU: 'Hungria',
  CZ: 'República Tcheca',
  AR: 'Argentina',
  CU: 'Cuba',
  LV: 'Letônia',
  IR: 'Irã',
  VN: 'Vietnã',
  TR: 'Turquia',
  RO: 'Romênia',
  RS: 'Sérvia',
  SE: 'Suécia',
  CH: 'Suíça',
  CA: 'Canadá',
  AU: 'Austrália',
  IL: 'Israel',
  BG: 'Bulgária',
  GE: 'Geórgia',
  KZ: 'Cazaquistão',
  FID: 'FIDE'
});

const MONOGRAM_PALETTES = Object.freeze([
  ['#1f3a52', '#122230', '#5bc0cb'],
  ['#2b3448', '#171d29', '#eab308'],
  ['#1b4642', '#0f2927', '#34d399'],
  ['#4b2838', '#2a151f', '#f472b6'],
  ['#3c3424', '#221d14', '#e9c983'],
  ['#2d2b4f', '#19172e', '#a5b4fc'],
  ['#4a2a1d', '#2b1810', '#fb923c'],
  ['#223c42', '#132327', '#7dd3fc']
]);

let regionDisplayNames = null;
try {
  if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
    regionDisplayNames = new Intl.DisplayNames(['pt-BR'], { type: 'region' });
  }
} catch {
  regionDisplayNames = null;
}

export const ORIGINAL_PORTRAIT_IDS = new Set(
  (Array.isArray(LEGENDS) ? LEGENDS : [])
    .filter(p => Array.isArray(p) && p[7]?.kind === 'legend' && p[7]?.id)
    .map(p => String(p[7].id).trim().toLowerCase())
);

export function normalizeSearchText(value) {
  return String(value ?? '')
    .replace(/[łŁ]/g, 'l')
    .replace(/[øØ]/g, 'o')
    .replace(/[đĐ]/g, 'd')
    .replace(/ß/g, 'ss')
    .replace(/[æÆ]/g, 'ae')
    .replace(/[œŒ]/g, 'oe')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]+/gu, ' ')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function computeRosterDepth(rating) {
  const num = Number(rating);
  if (!Number.isFinite(num) || num <= 0) return 12;
  return Math.max(12, Math.min(17, Math.round(12 + (num - 2450) / 100)));
}

export function countryCodeToFlag(iso2) {
  const code = String(iso2 ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return '';
  return String.fromCodePoint(
    0x1F1E6 + (code.charCodeAt(0) - 65),
    0x1F1E6 + (code.charCodeAt(1) - 65)
  );
}

function intlCountryName(code) {
  if (!regionDisplayNames || !/^[A-Z]{2}$/.test(code)) return '';
  try {
    const label = regionDisplayNames.of(code);
    return label && label.toUpperCase() !== code ? label : '';
  } catch {
    return '';
  }
}

export function countryLabelForCode(iso2) {
  const code = String(iso2 ?? '').trim().toUpperCase();
  if (!code) return '';
  if (Object.prototype.hasOwnProperty.call(COUNTRY_OVERRIDES_PT, code)) {
    return COUNTRY_OVERRIDES_PT[code];
  }
  return intlCountryName(code) || code;
}

function buildMonogram(name) {
  const parts = String(name ?? '')
    .trim()
    .split(/[\s-]+/)
    .map(part => part.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
    .filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return 'GM';
}

function buildPalette(id, country = '') {
  const seed = `${id}:${country}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return [...MONOGRAM_PALETTES[Math.abs(hash) % MONOGRAM_PALETTES.length]];
}

function normalizeEventsList(rawEvents) {
  if (!Array.isArray(rawEvents)) return [];
  const seen = new Set();
  const out = [];
  for (const item of rawEvents) {
    const text = String(item ?? '').trim();
    if (!text) continue;
    const key = normalizeSearchText(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out;
}

function mergeEventsLists(existing, incoming) {
  return normalizeEventsList([...(Array.isArray(existing) ? existing : []), ...(Array.isArray(incoming) ? incoming : [])]);
}

function normalizeGamesCount(value) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.trunc(num) : 0;
}

function cloneLegendProfile(profile) {
  const details = profile[7] && typeof profile[7] === 'object' ? profile[7] : {};
  const clonedDetails = {
    ...details,
    ...(details.fide && typeof details.fide === 'object' ? { fide: { ...details.fide } } : {}),
    ...(Array.isArray(details.palette) ? { palette: [...details.palette] } : {}),
    ...(Array.isArray(details.aliases) ? { aliases: [...details.aliases] } : {}),
    events: normalizeEventsList(details.events),
    games: normalizeGamesCount(details.games)
  };
  return [
    profile[0],
    profile[1],
    profile[2],
    profile[3],
    profile[4],
    profile[5],
    profile[6],
    clonedDetails
  ];
}

export function buildDuelProfiles(baseLegends = [], rosterRecords = []) {
  const ordered = [];
  const byId = new Map();

  if (Array.isArray(baseLegends)) {
    for (const profile of baseLegends) {
      if (!Array.isArray(profile) || profile[7]?.kind !== 'legend') continue;
      const rawId = String(profile[7]?.id ?? '').trim();
      if (!rawId) continue;
      const normId = rawId.toLowerCase();
      if (byId.has(normId)) continue;
      const cloned = cloneLegendProfile(profile);
      byId.set(normId, cloned);
      ordered.push(cloned);
    }
  }

  if (Array.isArray(rosterRecords)) {
    for (const entry of rosterRecords) {
      if (!entry || typeof entry !== 'object') continue;
      const rawId = String(entry.id ?? '').trim();
      if (!rawId) continue;
      const normId = rawId.toLowerCase();
      const incomingEvents = normalizeEventsList(entry.events);
      const incomingGames = normalizeGamesCount(entry.games);
      const source = typeof entry.source === 'string' ? entry.source.trim() : '';

      if (byId.has(normId)) {
        const existing = byId.get(normId);
        const details = existing[7];
        details.events = mergeEventsLists(details.events, incomingEvents);
        details.games = Math.max(normalizeGamesCount(details.games), incomingGames);
        if (source && !details.source) {
          details.source = source;
        }
        continue;
      }

      const name = String(entry.name ?? '').trim();
      if (!name) continue;

      const rawRating = Number(entry.rating);
      const hasRealRating = Number.isFinite(rawRating) && rawRating > 0;
      const rating = hasRealRating ? Math.round(rawRating) : 2400;
      const depth = computeRosterDepth(rating);
      const country = String(entry.country ?? '').trim().toUpperCase();
      const countryLabel = countryLabelForCode(country);
      const period = entry.period != null ? String(entry.period).trim() : '';

      const fide = {
        rating: hasRealRating ? rating : null,
        period,
        ...(source ? { url: source } : {})
      };

      const details = {
        id: normId,
        kind: 'legend',
        country,
        countryLabel,
        monogram: buildMonogram(name),
        palette: buildPalette(normId, country),
        rosterOnly: true,
        fide,
        events: incomingEvents,
        games: incomingGames,
        ...(source ? { source } : {})
      };

      const profile = [name, rating, 20, depth, 0, 0, 1, details];
      byId.set(normId, profile);
      ordered.push(profile);
    }
  }

  return ordered;
}

export const DUEL_PROFILES = buildDuelProfiles(LEGENDS, roster);
import { applyRatings } from './duel-ratings.mjs';
applyRatings(DUEL_PROFILES);

export function hasBuiltInPortrait(profile) {
  const details = profile?.[7];
  if (!details) return false;
  const id = String(details.id ?? '').trim().toLowerCase();
  return Boolean(id && (ORIGINAL_PORTRAIT_IDS.has(id) || roster.some(p => p.id === id)));
}

function getProfileSortRating(profile) {
  const fideRating = Number(profile?.[7]?.fide?.rating);
  if (Number.isFinite(fideRating) && fideRating > 0) return Math.round(fideRating);
  const elo = Number(profile?.[1]);
  return Number.isFinite(elo) && elo > 0 ? Math.round(elo) : 0;
}

function formatProfileRating(profile) {
  const [, elo, , , , , , details] = profile;
  const fide = details?.fide;
  const fideNum = fide && fide.rating != null ? Number(fide.rating) : NaN;
  if (Number.isFinite(fideNum) && fideNum > 0) {
    const val = Math.round(fideNum);
    return {
      short: `FIDE ${val}`,
      period: fide.period || '',
      label: fide.period ? `FIDE ${val} · ${fide.current ? '#' + fide.rank : details.rosterOnly ? 'Ref.' : 'Pico'} · ${fide.period}` : `FIDE ${val}`
    };
  }
  const approx = Math.round(Number(elo) || 2000);
  if (details?.fictional) {
    return { short: `~${approx}`, period: 'Livre', label: `~${approx} · Livre` };
  }
  const period = fide?.period ? `Pré-FIDE (${fide.period})` : 'Ref. estimada';
  return { short: `~${approx}`, period, label: `~${approx} · ${period}` };
}

function formatIntPt(n) {
  return Number(n || 0).toLocaleString('pt-BR');
}

function buildSearchMeta(profile) {
  const [name, , , , , , , details = {}] = profile;
  const country = String(details.country ?? '').trim().toUpperCase();
  const label = details.countryLabel || countryLabelForCode(country);
  const fullCountry = intlCountryName(country);
  const aliases = Array.isArray(details.aliases) ? details.aliases : [];
  const events = Array.isArray(details.events) ? details.events : [];
  const normName = normalizeSearchText(name);
  const normBlob = normalizeSearchText([
    name,
    details.id || '',
    country,
    label,
    fullCountry,
    ...aliases,
    ...events
  ].join(' '));
  return { normName, normBlob };
}

export function extractRosterEvents(profiles = DUEL_PROFILES) {
  const counts = new Map();
  for (const profile of profiles) {
    const events = profile?.[7]?.events;
    if (!Array.isArray(events)) continue;
    for (const ev of events) {
      const text = String(ev ?? '').trim();
      if (!text) continue;
      counts.set(text, (counts.get(text) || 0) + 1);
    }
  }
  const yearOf = label => {
    const match = /(19|20)\d{2}/.exec(label);
    return match ? Number(match[0]) : 0;
  };
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) =>
      yearOf(b.name) - yearOf(a.name) ||
      b.count - a.count ||
      a.name.localeCompare(b.name, 'pt-BR')
    );
}

export function filterRosterProfiles(profiles = DUEL_PROFILES, { query = '', event = '' } = {}) {
  const normQuery = normalizeSearchText(query);
  const tokens = normQuery ? normQuery.split(' ').filter(Boolean) : [];
  const targetEvent = String(event ?? '').trim();

  const matched = [];
  for (const profile of profiles) {
    const details = profile?.[7];
    if (!details?.id) continue;
    if (targetEvent) {
      const evs = Array.isArray(details.events) ? details.events : [];
      if (!evs.includes(targetEvent)) continue;
    }
    const meta = buildSearchMeta(profile);
    if (tokens.length > 0 && !tokens.every(tok => meta.normBlob.includes(tok))) {
      continue;
    }
    let rank = 2;
    if (normQuery) {
      if (meta.normName === normQuery) rank = 0;
      else if (meta.normName.startsWith(normQuery)) rank = 1;
      else if (meta.normName.includes(normQuery)) rank = 2;
      else rank = 3;
    }
    matched.push({ profile, rank, rating: getProfileSortRating(profile) });
  }

  matched.sort((a, b) =>
    a.rank - b.rank ||
    b.rating - a.rating ||
    String(a.profile[0]).localeCompare(String(b.profile[0]), 'pt-BR')
  );
  return matched.map(item => item.profile);
}

function createAvatarEl(doc, profile, compact = false) {
  const [name, , , , , , , details = {}] = profile;
  const id = String(details.id ?? '').trim().toLowerCase();
  const [bg1, bg2] = Array.isArray(details.palette) && details.palette.length >= 2
    ? details.palette
    : buildPalette(id, details.country);

  const box = doc.createElement('div');
  box.className = compact ? 'dr-avatar dr-avatar-sm' : 'dr-avatar';
  box.style.background = `linear-gradient(145deg, ${bg1} 0%, ${bg2} 100%)`;
  box.setAttribute('aria-hidden', 'true');

  const mono = doc.createElement('span');
  mono.className = 'dr-avatar-mono';
  mono.textContent = details.monogram || buildMonogram(name);
  box.appendChild(mono);

  if (hasBuiltInPortrait(profile)) {
    const img = doc.createElement('img');
    box.title = portraitCredit(id);
    img.src = `portraits/${encodeURIComponent(id)}.jpg`;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', () => {
      box.classList.add('is-fallback');
    }, { once: true });
    box.appendChild(img);
  } else {
    box.classList.add('is-monogram-only');
  }

  return box;
}

function ensureStylesheet(doc) {
  if (!doc?.head || typeof doc.querySelector !== 'function') return;
  if (doc.querySelector('link[href*="duel-roster.css"]')) return;
  const link = doc.createElement('link');
  link.rel = 'stylesheet';
  link.href = 'duel-roster.css';
  doc.head.appendChild(link);
}

let mountedDialogRef = null;
let mountedController = null;

export function mountRosterPicker(options = {}) {
  const doc = options.doc || (typeof document !== 'undefined' ? document : null);
  if (!doc) return null;

  const duelDialog = doc.getElementById('duelDialog');
  const whiteSel = doc.getElementById('duelWhite');
  const blackSel = doc.getElementById('duelBlack');
  if (!duelDialog || !whiteSel || !blackSel) return null;

  if (mountedController && mountedDialogRef === duelDialog && doc.getElementById('duelRosterDialog')) {
    mountedController.sync();
    return mountedController;
  }

  ensureStylesheet(doc);

  const profiles = Array.isArray(options.profiles) ? options.profiles : DUEL_PROFILES;
  const profileById = new Map(profiles.map(p => [String(p[7].id).toLowerCase(), p]));
  const eventsList = extractRosterEvents(profiles);

  // Botão compacto destacado dentro do card de configuração do duelo
  const setupCard = duelDialog.querySelector('.duel-setup-card') || whiteSel.closest('.duel-card');
  const matchupGrid = setupCard?.querySelector('.duel-matchup-grid') || null;

  const triggerRow = doc.createElement('div');
  triggerRow.className = 'dr-trigger-row';

  const triggerBtn = doc.createElement('button');
  triggerBtn.type = 'button';
  triggerBtn.id = 'duelRosterOpen';
  triggerBtn.className = 'dr-trigger-btn';
  triggerBtn.setAttribute('aria-haspopup', 'dialog');
  triggerBtn.setAttribute('aria-controls', 'duelRosterDialog');
  triggerBtn.innerHTML =
    '<span class="dr-trigger-main">' +
      '<svg class="dr-trigger-ico" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' +
        '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>' +
      '</svg>' +
      '<span class="dr-trigger-label">Escolher mestres</span>' +
    '</span>' +
    `<span class="dr-trigger-badge">${formatIntPt(profiles.length)} mestres</span>`;

  triggerRow.appendChild(triggerBtn);

  if (matchupGrid && matchupGrid.parentNode) {
    matchupGrid.insertAdjacentElement('afterend', triggerRow);
  } else if (setupCard) {
    setupCard.prepend(triggerRow);
  }

  // Dialog filho dentro de #duelDialog
  const rosterDialog = doc.createElement('dialog');
  rosterDialog.id = 'duelRosterDialog';
  rosterDialog.className = 'dr-dialog';
  rosterDialog.setAttribute('aria-labelledby', 'duelRosterTitle');

  const shell = doc.createElement('div');
  shell.className = 'dr-shell';

  // Cabeçalho
  const head = doc.createElement('div');
  head.className = 'dr-head';

  const headTitles = doc.createElement('div');
  headTitles.className = 'dr-head-title';

  const eyebrow = doc.createElement('span');
  eyebrow.className = 'dr-eyebrow';
  eyebrow.textContent = 'Circuito e Clássicos';

  const titleRow = doc.createElement('div');
  titleRow.className = 'dr-title-row';

  const title = doc.createElement('h3');
  title.id = 'duelRosterTitle';
  title.textContent = 'Escolher mestres';

  const countPill = doc.createElement('span');
  countPill.id = 'duelRosterCount';
  countPill.className = 'dr-count-pill';
  countPill.setAttribute('aria-live', 'polite');

  titleRow.append(title, countPill);
  headTitles.append(eyebrow, titleRow);

  const closeBtn = doc.createElement('button');
  closeBtn.type = 'button';
  closeBtn.id = 'duelRosterClose';
  closeBtn.className = 'dr-close-btn';
  closeBtn.setAttribute('aria-label', 'Fechar seletor de mestres');
  closeBtn.textContent = 'Fechar';

  head.append(headTitles, closeBtn);

  // Barra de seleção atual (Brancas x Pretas + Trocar)
  const matchupBar = doc.createElement('div');
  matchupBar.className = 'dr-matchup';
  matchupBar.setAttribute('aria-label', 'Seleção atual do duelo');

  const whiteSummary = doc.createElement('div');
  whiteSummary.id = 'duelRosterWhiteSummary';
  whiteSummary.className = 'dr-slot dr-slot-w';

  const swapBtn = doc.createElement('button');
  swapBtn.type = 'button';
  swapBtn.id = 'duelRosterSwap';
  swapBtn.className = 'dr-swap-btn';
  swapBtn.title = 'Trocar cores entre os mestres';
  swapBtn.setAttribute('aria-label', 'Trocar cores entre os mestres');
  swapBtn.innerHTML =
    '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">' +
      '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/>' +
      '<path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>' +
    '</svg>';

  const blackSummary = doc.createElement('div');
  blackSummary.id = 'duelRosterBlackSummary';
  blackSummary.className = 'dr-slot dr-slot-b';

  matchupBar.append(whiteSummary, swapBtn, blackSummary);

  // Barra de busca e filtro por torneio
  const toolbar = doc.createElement('div');
  toolbar.className = 'dr-toolbar';

  const searchWrap = doc.createElement('div');
  searchWrap.className = 'dr-search-wrap';

  const searchInput = doc.createElement('input');
  searchInput.type = 'search';
  searchInput.id = 'duelRosterSearch';
  searchInput.className = 'dr-search';
  searchInput.placeholder = 'Buscar por nome ou país (ex.: Brasil, Carlsen, Índia)…';
  searchInput.setAttribute('aria-label', 'Buscar mestre por nome ou país');
  searchInput.autocomplete = 'off';
  searchInput.spellcheck = false;

  searchWrap.appendChild(searchInput);

  const eventSelect = doc.createElement('select');
  eventSelect.id = 'duelRosterEvent';
  eventSelect.className = 'dr-event-select';
  eventSelect.setAttribute('aria-label', 'Filtrar por torneio');

  const allEventsOpt = doc.createElement('option');
  allEventsOpt.value = '';
  allEventsOpt.textContent = eventsList.length
    ? `Todos os torneios (${formatIntPt(eventsList.length)})`
    : 'Todos os torneios';
  eventSelect.appendChild(allEventsOpt);

  for (const ev of eventsList) {
    const opt = doc.createElement('option');
    opt.value = ev.name;
    opt.textContent = `${ev.name} (${formatIntPt(ev.count)})`;
    eventSelect.appendChild(opt);
  }

  const clearBtn = doc.createElement('button');
  clearBtn.type = 'button';
  clearBtn.id = 'duelRosterClear';
  clearBtn.className = 'dr-clear-btn';
  clearBtn.textContent = 'Limpar';
  clearBtn.disabled = true;

  toolbar.append(searchWrap, eventSelect, clearBtn);

  // Lista selecionável
  const listEl = doc.createElement('div');
  listEl.id = 'duelRosterList';
  listEl.className = 'dr-list';
  listEl.setAttribute('role', 'list');
  listEl.setAttribute('aria-label', 'Lista de mestres disponíveis');

  // Rodapé
  const foot = doc.createElement('div');
  foot.className = 'dr-foot';

  const footNote = doc.createElement('span');
  footNote.className = 'dr-foot-note';
  footNote.textContent = 'Fotos do Wikimedia Commons e ilustrações de IA. Passe o mouse sobre o retrato para ver os créditos.';

  const doneBtn = doc.createElement('button');
  doneBtn.type = 'button';
  doneBtn.id = 'duelRosterDone';
  doneBtn.className = 'dr-done-btn';
  doneBtn.textContent = 'Concluir';

  foot.append(footNote, doneBtn);

  shell.append(head, matchupBar, toolbar, listEl, foot);
  rosterDialog.appendChild(shell);
  duelDialog.appendChild(rosterDialog);

  let currentQuery = '';
  let currentEvent = '';
  let visibleLimit = RENDER_BATCH_SIZE;
  let lastFiltered = profiles;

  function getSelectedIds() {
    return {
      whiteId: String(whiteSel.value || '').trim().toLowerCase(),
      blackId: String(blackSel.value || '').trim().toLowerCase()
    };
  }

  function renderSideSummary(container, side, id) {
    const profile = profileById.get(id) || profiles[0];
    container.replaceChildren();
    if (!profile) return;

    const details = profile[7] || {};
    const flag = countryCodeToFlag(details.country);
    const countryText = details.countryLabel || countryLabelForCode(details.country);
    const rate = formatProfileRating(profile);

    const avatar = createAvatarEl(doc, profile, true);

    const info = doc.createElement('div');
    info.className = 'dr-slot-info';

    const tag = doc.createElement('span');
    tag.className = 'dr-slot-tag';
    const dot = doc.createElement('i');
    dot.className = side === 'w' ? 'dr-dot dr-dot-w' : 'dr-dot dr-dot-b';
    dot.setAttribute('aria-hidden', 'true');
    tag.append(dot, doc.createTextNode(side === 'w' ? 'Brancas' : 'Pretas'));

    const nameEl = doc.createElement('strong');
    nameEl.className = 'dr-slot-name';
    nameEl.textContent = profile[0];
    nameEl.title = profile[0];

    const sub = doc.createElement('span');
    sub.className = 'dr-slot-sub';
    const subParts = [];
    if (countryText) {
      subParts.push(flag ? `${flag} ${countryText}` : countryText);
    }
    subParts.push(rate.short);
    sub.textContent = subParts.join(' · ');

    info.append(tag, nameEl, sub);
    container.append(avatar, info);
  }

  function syncMatchupBar() {
    const { whiteId, blackId } = getSelectedIds();
    renderSideSummary(whiteSummary, 'w', whiteId);
    renderSideSummary(blackSummary, 'b', blackId);
  }

  function syncRowSelections() {
    const { whiteId, blackId } = getSelectedIds();
    for (const row of listEl.querySelectorAll('.dr-row')) {
      const id = row.dataset.playerId;
      const isW = id === whiteId;
      const isB = id === blackId;
      row.dataset.white = String(isW);
      row.dataset.black = String(isB);
      const btnW = row.querySelector('button[data-pick-side="w"]');
      const btnB = row.querySelector('button[data-pick-side="b"]');
      if (btnW) btnW.setAttribute('aria-pressed', String(isW));
      if (btnB) btnB.setAttribute('aria-pressed', String(isB));
    }
  }

  function createRowEl(profile, whiteId, blackId) {
    const [name, , , , , , , details = {}] = profile;
    const id = String(details.id || '').toLowerCase();
    const isWhite = id === whiteId;
    const isBlack = id === blackId;
    const flag = countryCodeToFlag(details.country);
    const countryText = details.countryLabel || countryLabelForCode(details.country);
    const rate = formatProfileRating(profile);
    const games = normalizeGamesCount(details.games);
    const events = Array.isArray(details.events) ? details.events : [];

    const row = doc.createElement('div');
    row.className = 'dr-row';
    row.setAttribute('role', 'listitem');
    row.dataset.playerId = id;
    row.dataset.white = String(isWhite);
    row.dataset.black = String(isBlack);
    if (details.rosterOnly) row.dataset.rosterOnly = 'true';

    const avatar = createAvatarEl(doc, profile, false);

    const info = doc.createElement('div');
    info.className = 'dr-info';

    const topLine = doc.createElement('div');
    topLine.className = 'dr-top-line';

    const nameEl = doc.createElement('strong');
    nameEl.className = 'dr-name';
    nameEl.textContent = name;
    topLine.appendChild(nameEl);

    if (countryText || details.country) {
      const countryBadge = doc.createElement('span');
      countryBadge.className = 'dr-country';
      if (flag) {
        const flagEl = doc.createElement('span');
        flagEl.className = 'dr-flag';
        flagEl.setAttribute('aria-hidden', 'true');
        flagEl.textContent = flag;
        countryBadge.appendChild(flagEl);
      }
      const countryLabelEl = doc.createElement('span');
      countryLabelEl.textContent = countryText || details.country;
      countryBadge.appendChild(countryLabelEl);
      if (details.country) countryBadge.title = `${countryText || details.country} (${details.country})`;
      topLine.appendChild(countryBadge);
    }

    const metaLine = doc.createElement('div');
    metaLine.className = 'dr-meta';

    const ratingSpan = doc.createElement('span');
    ratingSpan.className = 'dr-rating';
    ratingSpan.textContent = rate.label;
    metaLine.appendChild(ratingSpan);

    if (games > 0) {
      const gamesSpan = doc.createElement('span');
      gamesSpan.className = 'dr-games';
      gamesSpan.textContent = `${formatIntPt(games)} ${games === 1 ? 'partida' : 'partidas'}`;
      metaLine.appendChild(gamesSpan);
    }

    info.append(topLine, metaLine);

    if (events.length > 0) {
      const eventsLine = doc.createElement('div');
      eventsLine.className = 'dr-events';
      eventsLine.title = events.join(' · ');
      const shown = events.slice(0, 2);
      for (const ev of shown) {
        const chip = doc.createElement('span');
        chip.className = 'dr-event-chip';
        chip.textContent = ev;
        eventsLine.appendChild(chip);
      }
      if (events.length > shown.length) {
        const moreChip = doc.createElement('span');
        moreChip.className = 'dr-event-chip dr-event-more';
        moreChip.textContent = `+${events.length - shown.length}`;
        eventsLine.appendChild(moreChip);
      }
      info.appendChild(eventsLine);
    }

    const actions = doc.createElement('div');
    actions.className = 'dr-pick-actions';

    const btnW = doc.createElement('button');
    btnW.type = 'button';
    btnW.className = 'dr-side-btn dr-side-w';
    btnW.dataset.pickSide = 'w';
    btnW.dataset.playerId = id;
    btnW.setAttribute('aria-pressed', String(isWhite));
    btnW.setAttribute('aria-label', `Escolher ${name} para as brancas`);
    btnW.innerHTML = '<i class="dr-dot dr-dot-w" aria-hidden="true"></i><span>Brancas</span>';

    const btnB = doc.createElement('button');
    btnB.type = 'button';
    btnB.className = 'dr-side-btn dr-side-b';
    btnB.dataset.pickSide = 'b';
    btnB.dataset.playerId = id;
    btnB.setAttribute('aria-pressed', String(isBlack));
    btnB.setAttribute('aria-label', `Escolher ${name} para as pretas`);
    btnB.innerHTML = '<i class="dr-dot dr-dot-b" aria-hidden="true"></i><span>Pretas</span>';

    actions.append(btnW, btnB);
    row.append(avatar, info, actions);
    return row;
  }

  function renderList(resetScroll = false) {
    lastFiltered = filterRosterProfiles(profiles, {
      query: currentQuery,
      event: currentEvent
    });

    const total = profiles.length;
    const shownCount = lastFiltered.length;
    const hasFilter = Boolean(currentQuery.trim() || currentEvent);

    clearBtn.disabled = !hasFilter;
    countPill.textContent = hasFilter
      ? `${formatIntPt(shownCount)} de ${formatIntPt(total)} mestres`
      : `${formatIntPt(total)} mestres`;

    const { whiteId, blackId } = getSelectedIds();
    listEl.replaceChildren();

    if (shownCount === 0) {
      const empty = doc.createElement('div');
      empty.className = 'dr-empty';

      const msg = doc.createElement('p');
      msg.textContent = 'Nenhum mestre encontrado com os filtros atuais.';

      const resetFiltersBtn = doc.createElement('button');
      resetFiltersBtn.type = 'button';
      resetFiltersBtn.className = 'dr-empty-reset';
      resetFiltersBtn.textContent = 'Limpar filtros';
      resetFiltersBtn.addEventListener('click', clearFilters);

      empty.append(msg, resetFiltersBtn);
      listEl.appendChild(empty);
      return;
    }

    const sliceEnd = Math.min(shownCount, visibleLimit);
    const frag = doc.createDocumentFragment();
    for (let i = 0; i < sliceEnd; i++) {
      frag.appendChild(createRowEl(lastFiltered[i], whiteId, blackId));
    }

    if (sliceEnd < shownCount) {
      const remaining = shownCount - sliceEnd;
      const moreWrap = doc.createElement('div');
      moreWrap.className = 'dr-more-wrap';
      const moreBtn = doc.createElement('button');
      moreBtn.type = 'button';
      moreBtn.className = 'dr-more-btn';
      moreBtn.textContent = `Mostrar mais (+${formatIntPt(remaining)})`;
      moreBtn.addEventListener('click', () => {
        visibleLimit += RENDER_BATCH_SIZE;
        renderList(false);
      });
      moreWrap.appendChild(moreBtn);
      frag.appendChild(moreWrap);
    }

    listEl.appendChild(frag);
    if (resetScroll) listEl.scrollTop = 0;
  }

  function clearFilters() {
    currentQuery = '';
    currentEvent = '';
    visibleLimit = RENDER_BATCH_SIZE;
    searchInput.value = '';
    eventSelect.value = '';
    renderList(true);
    searchInput.focus();
  }

  function applySelection(side, id) {
    const targetSel = side === 'w' ? whiteSel : blackSel;
    if (!targetSel || targetSel.disabled) return;
    const hasOption = Array.from(targetSel.options || []).some(opt => opt.value === id);
    if (!hasOption) return;
    if (targetSel.value !== id) {
      targetSel.value = id;
      targetSel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    syncMatchupBar();
    syncRowSelections();
  }

  function openPicker() {
    if (whiteSel.disabled || blackSel.disabled) return;
    syncMatchupBar();
    visibleLimit = RENDER_BATCH_SIZE;
    renderList(true);
    if (!rosterDialog.open) {
      if (typeof rosterDialog.showModal === 'function') {
        rosterDialog.showModal();
      } else {
        rosterDialog.setAttribute('open', '');
      }
    }
    searchInput.focus();
  }

  function closePicker(restoreFocus = true) {
    if (rosterDialog.open) {
      if (typeof rosterDialog.close === 'function') {
        rosterDialog.close();
      } else {
        rosterDialog.removeAttribute('open');
      }
    }
    if (restoreFocus && !triggerBtn.disabled && !triggerRow.hidden) {
      triggerBtn.focus();
    }
  }

  function syncDisabledState() {
    const locked = Boolean(whiteSel.disabled || blackSel.disabled);
    triggerRow.hidden = locked;
    triggerBtn.disabled = locked;
    if (locked && rosterDialog.open) {
      closePicker(false);
    }
  }

  // Eventos do gatilho e do dialog filho
  triggerBtn.addEventListener('click', openPicker);
  closeBtn.addEventListener('click', () => closePicker(true));
  doneBtn.addEventListener('click', () => closePicker(true));

  rosterDialog.addEventListener('cancel', e => {
    e.stopPropagation();
  });

  rosterDialog.addEventListener('close', e => {
    e.stopPropagation();
  });

  rosterDialog.addEventListener('click', e => {
    if (e.target === rosterDialog) {
      closePicker(true);
    }
  });

  swapBtn.addEventListener('click', () => {
    if (whiteSel.disabled || blackSel.disabled) return;
    const nativeSwap = doc.getElementById('duelSwap');
    if (nativeSwap && !nativeSwap.disabled) {
      nativeSwap.click();
    } else {
      const prevWhite = whiteSel.value;
      whiteSel.value = blackSel.value;
      blackSel.value = prevWhite;
      whiteSel.dispatchEvent(new Event('change', { bubbles: true }));
      blackSel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    syncMatchupBar();
    syncRowSelections();
  });

  searchInput.addEventListener('input', () => {
    currentQuery = searchInput.value;
    visibleLimit = RENDER_BATCH_SIZE;
    renderList(true);
  });

  eventSelect.addEventListener('change', () => {
    currentEvent = eventSelect.value;
    visibleLimit = RENDER_BATCH_SIZE;
    renderList(true);
  });

  clearBtn.addEventListener('click', clearFilters);

  listEl.addEventListener('click', e => {
    const btn = e.target?.closest?.('button[data-pick-side]');
    if (!btn) return;
    const side = btn.dataset.pickSide;
    const id = btn.dataset.playerId;
    if ((side === 'w' || side === 'b') && id) {
      applySelection(side, id);
    }
  });

  // Mantém sincronizado com os selects nativos, swap e ciclo da partida
  const syncSelectionFromNative = () => {
    syncMatchupBar();
    if (rosterDialog.open) syncRowSelections();
  };

  whiteSel.addEventListener('change', syncSelectionFromNative);
  blackSel.addEventListener('change', syncSelectionFromNative);
  doc.getElementById('duelSwap')?.addEventListener('click', () => {
    queueMicrotask(syncSelectionFromNative);
  });

  duelDialog.addEventListener('close', () => {
    if (rosterDialog.open) closePicker(false);
  });

  for (const btnId of ['duelStart', 'duelStep', 'duelReset', 'duelPause']) {
    doc.getElementById(btnId)?.addEventListener('click', () => {
      queueMicrotask(syncDisabledState);
    });
  }

  if (typeof MutationObserver === 'function') {
    const observer = new MutationObserver(syncDisabledState);
    observer.observe(whiteSel, { attributes: true, attributeFilter: ['disabled'] });
    observer.observe(blackSel, { attributes: true, attributeFilter: ['disabled'] });
  }

  syncDisabledState();
  syncMatchupBar();

  mountedDialogRef = duelDialog;
  mountedController = {
    open: openPicker,
    close: () => closePicker(true),
    sync() {
      syncDisabledState();
      syncSelectionFromNative();
    },
    dialog: rosterDialog,
    trigger: triggerBtn
  };
  return mountedController;
}

export function portraitCredit(id) {
  const photo = credits[id];
  return photo
    ? [photo.author, photo.license, photo.source, photo.link].filter(Boolean).join(' · ')
    : 'Ilustração de IA · aparência aproximada';
}
