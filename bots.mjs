export const BASE_BOTS = [
  ['Pingo', 400, 0, 3, 0.7],
  ['Luna', 800, 1, 5, 0.32],
  ['Bento', 1200, 4, 8, 0.12],
  ['Iara', 1600, 9, 10, 0],
  ['Atlas', 2100, 20, 13, 0]
];

export const STYLES = [
  'Equilibrado',
  'Procura xeques',
  'Gosta de capturar',
  'Disputa o centro',
  'Desenvolve as peças'
];

export const STOCKFISH_LABELS = [
  'Primeiros passos',
  'Casual',
  'Intermediário',
  'Avançado',
  'Especialista'
];

export const TIERS = [
  { id: 'all', label: 'Todos', min: 0, max: 9999 },
  { id: 'iniciante', label: 'Iniciante', min: 0, max: 700 },
  { id: 'casual', label: 'Casual', min: 701, max: 1100 },
  { id: 'intermediario', label: 'Intermediário', min: 1101, max: 1500 },
  { id: 'avancado', label: 'Avançado', min: 1501, max: 1850 },
  { id: 'especialista', label: 'Especialista', min: 1851, max: 9999 }
];

const STOCKFISH_NOTES = [
  'Mistura muitos lances livres com respostas simples do motor; ótimo para aprender sem pressão.',
  'Ritmo calmo com aberturas ocasionais; bom degrau para praticar capturas e atenção básica.',
  'Já pune peças deixadas sem defesa e testa sua concentração no meio-jogo.',
  'Calcula sequências limpas com o Stockfish e aproveita imprecisões táticas.',
  'Perfil mais exigente do Stockfish, buscando respostas fortes em maior profundidade.'
];

const STYLE_NOTES = [
  'Joga de forma equilibrada, sem puxar demais para um único tipo de lance.',
  'Dá preferência a xeques e pressão direta sobre o rei quando há abertura.',
  'Busca trocas e capturas com frequência, gerando posições mais abertas.',
  'Valoriza casas centrais como d4, d5, e4 e e5 para ganhar espaço.',
  'Prioriza desenvolver cavalos, bispos e proteger o rei com o roque.'
];

const PALETTES = [
  { bg: '#263a35', accent: '#79c9a6', cloth: '#3b6457', skin: '#f1dec5', trim: '#b7db7c' },
  { bg: '#373225', accent: '#e4be6c', cloth: '#645232', skin: '#edd2b3', trim: '#f2d98c' },
  { bg: '#273445', accent: '#7cb5e8', cloth: '#395270', skin: '#f3e1cb', trim: '#9fd0f7' },
  { bg: '#3d2c2b', accent: '#e08d79', cloth: '#6e4540', skin: '#e6c5a3', trim: '#f0b19e' },
  { bg: '#2c3530', accent: '#98c977', cloth: '#455b42', skin: '#efd8be', trim: '#c2e39a' },
  { bg: '#332d40', accent: '#b79de8', cloth: '#54466e', skin: '#f1dfd0', trim: '#d2c0f5' },
  { bg: '#23383e', accent: '#6ec7d4', cloth: '#345c66', skin: '#e8caa8', trim: '#9be1eb' },
  { bg: '#3b332c', accent: '#d9a46c', cloth: '#66503d', skin: '#f0dac2', trim: '#edc393' }
];

const HAIR_COLORS = ['#1d2428', '#3c2c24', '#564134', '#2b3440', '#694e38', '#443547', '#2f3d35'];

export function tierForElo(elo) {
  return TIERS.find(t => t.id !== 'all' && elo >= t.min && elo <= t.max) || TIERS[1];
}

export function getBotMeta(index, bots) {
  const profile = bots[index] || bots[0];
  const [name, elo, , , randomChance = 0, styleIndex, temperature] = profile;
  const isMaia = profile.length > 5;
  const tier = tierForElo(elo);
  const style = isMaia ? STYLES[styleIndex] : STOCKFISH_LABELS[index] || tier.label;

  let pace = '';
  let personality = '';
  if (!isMaia) {
    pace = randomChance >= 0.5 ? 'Lances muito livres' : randomChance > 0 ? 'Oscilações ocasionais' : 'Cálculo direto';
    personality = STOCKFISH_NOTES[index] || 'Joga com o motor Stockfish na faixa indicada.';
  } else {
    const nuance = randomChance >= 0.25
      ? 'Escolhas bem livres e imprevisíveis.'
      : randomChance > 0
        ? 'Ainda varia bastante e oferece chances táticas.'
        : temperature >= 1.15
          ? 'Padrão humano variado e criativo.'
          : temperature <= 0.92
            ? 'Padrão humano mais firme e consistente.'
            : 'Padrão humano equilibrado para a faixa.';
    pace = randomChance > 0 ? 'Mais variado' : temperature >= 1.15 ? 'Criativo' : temperature <= 0.92 ? 'Consistente' : 'Ritmo estável';
    personality = `${STYLE_NOTES[styleIndex]} ${nuance}`;
  }

  return {
    index,
    name,
    elo,
    engine: isMaia ? 'Maia-3' : 'Stockfish',
    engineKey: isMaia ? 'maia' : 'stockfish',
    tier: tier.id,
    tierLabel: tier.label,
    style,
    styleIndex: isMaia ? styleIndex : -1,
    pace,
    summary: isMaia ? `Maia-3 · ${style}` : `Stockfish · ${style}`,
    personality,
    traits: [isMaia ? 'Maia-3' : 'Stockfish', style, pace]
  };
}

function tierCrownSvg(tierId, color) {
  if (tierId === 'iniciante') {
    return `<circle cx="32" cy="11" r="4.2" fill="${color}"/><rect x="27" y="14.5" width="10" height="2.4" rx="1.2" fill="${color}"/>`;
  }
  if (tierId === 'casual') {
    return `<path d="M25 17c1-5 5-8 10-8 2.5 0 4 1.6 4 3.5-2.2.3-3.6 1.5-3.6 3.5v1z" fill="${color}"/>`;
  }
  if (tierId === 'intermediario') {
    return `<path d="M32 7.5c3.2 2.4 5.2 5.4 5.2 8.5H26.8c0-3.1 2-6.1 5.2-8.5z" fill="${color}"/><circle cx="32" cy="6.8" r="1.8" fill="${color}"/>`;
  }
  if (tierId === 'avancado') {
    return `<path d="M24 16.5V10h3.5v2.4h2.8V10h3.4v2.4h2.8V10H40v6.5z" fill="${color}"/>`;
  }
  return `<path d="M23 16.5 25 9.5l5 3.6L32 7.5l2 5.6 5-3.6 2 7z" fill="${color}"/><circle cx="32" cy="6.8" r="1.6" fill="${color}"/>`;
}

function bgPatternSvg(styleIndex, accent) {
  const s = styleIndex < 0 ? 5 : styleIndex;
  if (s === 0) return `<circle cx="52" cy="14" r="13" fill="${accent}" opacity="0.14"/><circle cx="12" cy="52" r="10" fill="${accent}" opacity="0.1"/>`;
  if (s === 1) return `<path d="M46 6 58 18M40 6 58 24M52 6 58 12" stroke="${accent}" stroke-width="2" opacity="0.22" stroke-linecap="round"/>`;
  if (s === 2) return `<polygon points="52,8 58,14 52,20 46,14" fill="${accent}" opacity="0.18"/><polygon points="12,12 16,16 12,20 8,16" fill="${accent}" opacity="0.14"/>`;
  if (s === 3) return `<rect x="44" y="8" width="12" height="12" rx="2" fill="none" stroke="${accent}" stroke-width="1.8" opacity="0.22"/><rect x="8" y="44" width="10" height="10" rx="2" fill="${accent}" opacity="0.12"/>`;
  if (s === 4) return `<path d="M8 18Q18 8 28 18M38 14Q48 4 58 14" fill="none" stroke="${accent}" stroke-width="2" opacity="0.2" stroke-linecap="round"/>`;
  return `<circle cx="32" cy="32" r="25" fill="none" stroke="${accent}" stroke-width="1.5" stroke-dasharray="3 4" opacity="0.22"/>`;
}

export function botAvatarSvg(index, bots) {
  const meta = getBotMeta(index, bots);
  const hash = (index * 37 + meta.name.charCodeAt(0) * 13 + meta.elo) >>> 0;
  const pal = PALETTES[index < 5 ? index : hash % PALETTES.length];
  const hair = HAIR_COLORS[(hash >> 2) % HAIR_COLORS.length];
  const ring = meta.engineKey === 'stockfish' ? '#e8c67c' : '#85d6b5';
  const glasses = hash % 4 === 1;
  const smileType = hash % 3;
  const hairType = (index + (hash >> 3)) % 4;

  const hairSvg = hairType === 0
    ? `<path d="M20 31c0-8 5.2-13 12-13s12 5 12 13c-3-3.2-7-4.8-12-4.8S23 27.8 20 31z" fill="${hair}"/>`
    : hairType === 1
      ? `<path d="M19 33c0-9 5.5-15 13-15s13 6 13 15c-2.5-4.5-6-7-13-7s-10.5 2.5-13 7z" fill="${hair}"/>`
      : hairType === 2
        ? `<path d="M21 30c0-7.5 4.8-12.5 11-12.5 6.8 0 11 5 11 12.5-3.2-2-7.5-4.5-14-3.8-3.4.4-6 1.8-8 3.8z" fill="${hair}"/>`
        : `<path d="M20 32c.5-8.5 5.4-14 12-14s11.5 5.5 12 14c-1.8-2.6-4.5-4.4-8.2-5.1L32 23.8l-3.8 3.1c-3.7.7-6.4 2.5-8.2 5.1z" fill="${hair}"/>`;

  const mouthSvg = smileType === 0
    ? `<path d="M27.8 39.2c1.2 1.8 7.2 1.8 8.4 0" fill="none" stroke="#5b3d2e" stroke-width="1.8" stroke-linecap="round"/>`
    : smileType === 1
      ? `<path d="M28.5 39.6h7" fill="none" stroke="#5b3d2e" stroke-width="1.8" stroke-linecap="round"/>`
      : `<path d="M28.2 38.8c1.6 2.5 6 2.5 7.6 0" fill="none" stroke="#5b3d2e" stroke-width="1.8" stroke-linecap="round"/>`;

  const glassesSvg = glasses
    ? `<rect x="23.4" y="30.6" width="6.8" height="4.8" rx="2" fill="none" stroke="${pal.trim}" stroke-width="1.5"/><rect x="33.8" y="30.6" width="6.8" height="4.8" rx="2" fill="none" stroke="${pal.trim}" stroke-width="1.5"/><line x1="30.2" y1="33" x2="33.8" y2="33" stroke="${pal.trim}" stroke-width="1.5"/>`
    : '';

  return `<svg class="bot-avatar-svg" viewBox="0 0 64 64" role="img" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <rect x="2" y="2" width="60" height="60" rx="16" fill="${pal.bg}" stroke="${ring}" stroke-width="2.2"/>
    ${bgPatternSvg(meta.styleIndex, pal.accent)}
    <path d="M12 60c2.5-10.5 10.2-15.5 20-15.5S49.5 49.5 52 60z" fill="${pal.cloth}"/>
    <path d="M25.5 44.8 32 51l6.5-6.2" fill="none" stroke="${pal.trim}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="28.5" y="41" width="7" height="6" rx="3" fill="${pal.skin}"/>
    <circle cx="32" cy="32.5" r="11.5" fill="${pal.skin}"/>
    ${hairSvg}
    ${tierCrownSvg(meta.tier, pal.accent)}
    <circle cx="27.2" cy="33" r="1.65" fill="#1d252a"/>
    <circle cx="36.8" cy="33" r="1.65" fill="#1d252a"/>
    ${glassesSvg}
    ${mouthSvg}
    <circle cx="52" cy="52" r="5" fill="${pal.bg}" stroke="${ring}" stroke-width="1.8"/>
    <circle cx="52" cy="52" r="2.2" fill="${ring}"/>
  </svg>`;
}

export function playerAvatarSvg() {
  return `<svg class="bot-avatar-svg" viewBox="0 0 64 64" role="img" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <rect x="2" y="2" width="60" height="60" rx="16" fill="#243129" stroke="#b7db7c" stroke-width="2.2"/>
    <circle cx="32" cy="32" r="22" fill="#b7db7c" opacity="0.1"/>
    <path d="M20 49c0-2.2 1.8-4 4-4h16c2.2 0 4 1.8 4 4v2H20z" fill="#b7db7c"/>
    <path d="M40.5 44c1.6-4.2 3.3-9 3.3-15.2 0-7.7-5.8-13.3-13.6-13.3h-4.6l2.4 5.2-5 9.2c-.8 1.5-.2 3.3 1.3 4.1l5.2 2.4-2.5 7.6z" fill="#eef4df"/>
    <circle cx="30" cy="24.5" r="1.8" fill="#1d281f"/>
  </svg>`;
}

export function recommendBots(rating, bots) {
  const metas = bots.map((_, i) => getBotMeta(i, bots));
  const pickClosest = (target, exclude = new Set()) => {
    let best = null;
    let bestScore = Infinity;
    for (const m of metas) {
      if (exclude.has(m.index)) continue;
      const diff = Math.abs(m.elo - target);
      const maiaBonus = m.engineKey === 'maia' ? -8 : 0;
      const score = diff + maiaBonus;
      if (score < bestScore) {
        bestScore = score;
        best = m;
      }
    }
    return best;
  };

  const used = new Set();
  const match = pickClosest(rating, used);
  if (match) used.add(match.index);
  const challenge = pickClosest(Math.min(2180, rating + 140), used);
  if (challenge) used.add(challenge.index);
  const comfort = pickClosest(Math.max(300, rating - 160), used);

  return [
    comfort && { tag: 'Treino tranquilo', reason: 'Bom para testar aberturas e ganhar confiança', bot: comfort },
    match && { tag: 'Na sua faixa', reason: 'Equilibrado para o seu rating atual', bot: match },
    challenge && { tag: 'Desafio leve', reason: 'Um degrau acima para evoluir no cálculo', bot: challenge }
  ].filter(Boolean);
}

const normalize = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export function openBotGallery({ bots, currentBot, rating, onSelect, onPlay }) {
  const modal = document.getElementById('modal');
  const content = document.getElementById('content');
  const metas = bots.map((_, i) => getBotMeta(i, bots));
  const recs = recommendBots(rating, bots);
  const recIndexes = new Set(recs.map(r => r.bot.index));

  let selected = Number.isInteger(currentBot) && bots[currentBot] ? currentBot : 1;
  let activeTier = 'all';
  let activeEngine = 'all';
  let query = '';

  content.innerHTML = `
    <div id="botGallery">
      <div class="gallery-head">
        <div>
          <span class="eyebrow">Adversários offline</span>
          <h2>Galeria de bots</h2>
          <p class="gallery-sub">53 perfis locais: 5 com Stockfish e 48 com Maia-3. O rating segue a escala interna do Roque.</p>
        </div>
        <div class="rating-pill"><span>Seu rating</span><strong>${rating}</strong></div>
      </div>

      <section class="rec-strip" aria-label="Recomendações para o seu rating">
        <div class="section-label">Recomendados para você</div>
        <div id="botRecs" class="rec-grid"></div>
      </section>

      <div class="gallery-filters">
        <input id="botSearch" type="search" placeholder="Buscar por nome, estilo, motor ou rating…" aria-label="Buscar adversário">
        <div id="botEngines" class="chip-row" role="group" aria-label="Filtrar por motor"></div>
      </div>
      <div class="gallery-subfilters">
        <div id="botTiers" class="chip-row" role="group" aria-label="Filtrar por nível"></div>
        <span id="botCount" class="gallery-count" role="status"></span>
      </div>

      <div id="botGrid" class="bot-grid" role="list"></div>

      <div id="botSelectedBar" class="gallery-footer"></div>
    </div>
  `;

  const recBox = document.getElementById('botRecs');
  const searchEl = document.getElementById('botSearch');
  const tiersEl = document.getElementById('botTiers');
  const enginesEl = document.getElementById('botEngines');
  const countEl = document.getElementById('botCount');
  const gridEl = document.getElementById('botGrid');
  const footerEl = document.getElementById('botSelectedBar');

  function selectBot(idx, sync = true) {
    selected = idx;
    if (sync && onSelect) onSelect(idx);
    renderRecs();
    renderGrid();
    renderFooter();
  }

  function renderRecs() {
    recBox.replaceChildren();
    for (const rec of recs) {
      const m = rec.bot;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'rec-card' + (selected === m.index ? ' active' : '');
      btn.dataset.botIndex = String(m.index);
      btn.setAttribute('aria-pressed', String(selected === m.index));
      btn.innerHTML = `
        <span class="rec-avatar">${botAvatarSvg(m.index, bots)}</span>
        <span class="rec-body">
          <span class="rec-tag">${rec.tag}</span>
          <strong>${m.name} <em>${m.elo}</em></strong>
          <small>${m.engine} · ${m.style}</small>
        </span>
      `;
      btn.onclick = () => selectBot(m.index, true);
      btn.ondblclick = () => { selectBot(m.index, true); if (onPlay) onPlay(m.index); };
      recBox.append(btn);
    }
  }

  function renderFilters() {
    enginesEl.replaceChildren();
    for (const [key, label] of [['all', 'Todos (53)'], ['maia', 'Maia-3 (48)'], ['stockfish', 'Stockfish (5)']]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (activeEngine === key ? ' active' : '');
      b.dataset.engine = key;
      b.setAttribute('aria-pressed', String(activeEngine === key));
      b.textContent = label;
      b.onclick = () => { activeEngine = key; renderFilters(); renderGrid(); };
      enginesEl.append(b);
    }

    tiersEl.replaceChildren();
    for (const tier of TIERS) {
      const total = tier.id === 'all' ? metas.length : metas.filter(m => m.tier === tier.id).length;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip' + (activeTier === tier.id ? ' active' : '');
      b.dataset.tier = tier.id;
      b.setAttribute('aria-pressed', String(activeTier === tier.id));
      b.textContent = `${tier.label} (${total})`;
      b.onclick = () => { activeTier = tier.id; renderFilters(); renderGrid(); };
      tiersEl.append(b);
    }
  }

  function renderGrid() {
    const q = normalize(query);
    const filtered = metas.filter(m => {
      if (activeTier !== 'all' && m.tier !== activeTier) return false;
      if (activeEngine !== 'all' && m.engineKey !== activeEngine) return false;
      if (!q) return true;
      const hay = normalize(`${m.name} ${m.elo} ${m.engine} ${m.style} ${m.tierLabel} ${m.personality}`);
      return hay.includes(q);
    });

    countEl.textContent = `${filtered.length} de ${metas.length} adversários`;
    gridEl.replaceChildren();

    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'gallery-empty';
      empty.textContent = 'Nenhum adversário encontrado com esses filtros.';
      gridEl.append(empty);
      return;
    }

    for (const m of filtered) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'bot-card' + (selected === m.index ? ' active' : '');
      card.dataset.botIndex = String(m.index);
      card.setAttribute('role', 'listitem');
      card.setAttribute('aria-pressed', String(selected === m.index));
      const badge = selected === m.index
        ? '<span class="bot-flag selected">Selecionado</span>'
        : recIndexes.has(m.index)
          ? '<span class="bot-flag rec">Recomendado</span>'
          : '';
      card.innerHTML = `
        <div class="bot-card-top">
          <span class="bot-card-avatar">${botAvatarSvg(m.index, bots)}</span>
          <div class="bot-card-id">
            <div class="bot-card-name"><strong>${m.name}</strong><span class="bot-elo">${m.elo}</span></div>
            <div class="bot-tags">
              <span class="tag engine-${m.engineKey}">${m.engine}</span>
              <span class="tag">${m.style}</span>
            </div>
          </div>
          ${badge}
        </div>
        <p class="bot-card-note">${m.personality}</p>
      `;
      card.onclick = () => selectBot(m.index, true);
      card.ondblclick = () => { selectBot(m.index, true); if (onPlay) onPlay(m.index); };
      gridEl.append(card);
    }
  }

  function renderFooter() {
    const m = metas[selected] || metas[0];
    footerEl.innerHTML = `
      <div class="selected-preview">
        <span class="selected-avatar">${botAvatarSvg(m.index, bots)}</span>
        <div class="selected-info">
          <div class="selected-title"><strong>${m.name}</strong> · <span>${m.elo}</span> · <em>${m.tierLabel}</em></div>
          <p>${m.personality}</p>
        </div>
      </div>
      <div class="selected-actions">
        <button type="button" id="botConfirm">Usar adversário</button>
        <button type="button" id="botStartMatch" class="primary">Selecionar e jogar</button>
      </div>
    `;
    document.getElementById('botConfirm').onclick = () => {
      if (onSelect) onSelect(selected);
      modal.close();
    };
    document.getElementById('botStartMatch').onclick = () => {
      if (onSelect) onSelect(selected);
      modal.close();
      if (onPlay) onPlay(selected);
    };
  }

  searchEl.oninput = () => {
    query = searchEl.value;
    renderGrid();
  };

  renderFilters();
  renderRecs();
  renderGrid();
  renderFooter();
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
