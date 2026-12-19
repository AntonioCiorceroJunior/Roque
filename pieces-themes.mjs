const STORAGE_KEY = 'roque.pieces';
const THEMES = { classic: 'Clássico', medieval: 'Medieval', national: 'Seleções nacionais' };

export const DEFAULT_SETTINGS = Object.freeze({ theme: 'classic', white: 'IN', black: 'US' });

// Flags use a 15 × 9 coordinate space and appear in the base of each piece.
export const COUNTRIES = {
  BR: { label: 'Brasil', ink: '#398a5b', flag: '<path fill="#138845" d="M0 0h15v9H0z"/><path fill="#ffdb43" d="m7.5 1 6 3.5-6 3.5-6-3.5z"/><circle cx="7.5" cy="4.5" r="2" fill="#29478a"/><path d="m5.7 4 3.6 1" stroke="#fff" stroke-width=".55"/>' },
  CN: { label: 'China', ink: '#ce544a', flag: '<path fill="#de2910" d="M0 0h15v9H0z"/><path fill="#ffde00" d="m3 1 .5 1.3 1.4.1-1.1.9.4 1.4L3 3.9l-1.2.8.4-1.4-1.1-.9 1.4-.1z"/><path stroke="#ffde00" stroke-linecap="round" d="M5.5 1h.1m.9 1.2h.1m-.1 1.6h.1m-1.1 1h.1"/>' },
  US: { label: 'Estados Unidos', ink: '#6883b6', flag: '<path fill="#fff" d="M0 0h15v9H0z"/><path stroke="#bd384c" stroke-width=".7" d="M0 .35h15m-15 1.38h15m-15 1.38h15m-15 1.39h15m-15 1.38h15m-15 1.39h15m-15 1.38h15"/><path fill="#314b83" d="M0 0h6.5v4.85H0z"/><path stroke="#fff" stroke-width=".55" stroke-dasharray=".55 1.1" d="M.65 1h5.5m-5 1.35h5m-5.5 1.35h5.5"/>' },
  FR: { label: 'França', ink: '#5879bf', flag: '<path fill="#20458d" d="M0 0h5v9H0z"/><path fill="#fff" d="M5 0h5v9H5z"/><path fill="#e2394b" d="M10 0h5v9h-5z"/>' },
  IN: { label: 'Índia', ink: '#d27c36', flag: '<path fill="#ff943f" d="M0 0h15v3H0z"/><path fill="#fff" d="M0 3h15v3H0z"/><path fill="#168a43" d="M0 6h15v3H0z"/><circle cx="7.5" cy="4.5" r="1.04" fill="none" stroke="#26427f" stroke-width=".38"/><path stroke="#26427f" stroke-width=".25" d="M6.45 4.5h2.1m-1.05-1.05v2.1m-.74-.31 1.48-1.48m-1.48 0 1.48 1.48"/>' },
  NO: { label: 'Noruega', ink: '#bd5662', flag: '<path fill="#ba2142" d="M0 0h15v9H0z"/><path stroke="#fff" stroke-width="2.6" d="M0 4.5h15M5 0v9"/><path stroke="#173560" stroke-width="1.3" d="M0 4.5h15M5 0v9"/>' },
};

// Each role has its own silhouette and engraved detail.
const ROLES = {
  pawn: ['M20 46c2-9 5-13 8-17-5-2-7-6-7-10a11 11 0 0 1 22 0c0 4-2 8-7 10 3 4 6 8 8 17z', 'M26 32h12m-12 8h12'],
  knight: ['M15 46c2-9 12-12 16-21l-8 4-9-3 2-8 9-6 1-8 8 4c12 1 18 10 17 24l-3 14z', 'm20 22 9-6m7-3c9 5 11 17 7 28'],
  bishop: ['M18 46c2-6 7-9 9-12-12-4-11-14 5-29 16 15 17 25 5 29 2 3 7 6 9 12z', 'm36 15-9 11m0 8h10'],
  rook: ['M15 46v-6l6-5 1-13-7-5V8h8v7h5V8h8v7h5V8h8v9l-7 5 1 13 6 5v6z', 'M22 22h20m-19 13h18m-12-7h6'],
  queen: ['M18 46v-5l4-8-9-20 12 6 7-14 7 14 12-6-9 20 4 8v5z', 'M22 33h20m-21 7h22m-14-15 3-4 3 4-3 4z'],
  king: ['M17 46v-6l6-7c-12-9-6-20 6-16v-5h-7V7h7V2h6v5h7v5h-7v5c12-4 18 7 6 16l6 7v6z', 'M23 33h18m-20 7h22m-11-20v9'],
};

export function normalizePieceSettings(input) {
  const own = key => input != null && Object.hasOwn(input, key) ? input[key] : undefined;
  const theme = own('theme');
  const white = own('white');
  const black = own('black');
  return {
    theme: typeof theme === 'string' && Object.hasOwn(THEMES, theme) ? theme : DEFAULT_SETTINGS.theme,
    white: typeof white === 'string' && Object.hasOwn(COUNTRIES, white) ? white : DEFAULT_SETTINGS.white,
    black: typeof black === 'string' && Object.hasOwn(COUNTRIES, black) ? black : DEFAULT_SETTINGS.black,
  };
}

export function pieceSvg(role, side, input) {
  const settings = normalizePieceSettings(input);
  const [silhouette, engraving] = ROLES[role];
  const white = side === 'white';
  const medieval = settings.theme === 'medieval';
  const country = settings.theme === 'national' ? COUNTRIES[settings[side]] : null;
  const fill = white ? (medieval ? '#f3deb1' : '#f4f1e9') : (medieval ? '#482c3b' : '#202c3a');
  const outline = white ? '#402c27' : '#0d1720';
  const accent = country?.ink ?? (white ? '#85582e' : '#e4b768');
  const rim = white ? '#fff4d9' : '#a4a7ab';
  const badge = country
    ? `<g transform="translate(24.5 46)">${country.flag}<path d="M0 0h15v9H0z" fill="none" stroke="${outline}" stroke-width=".75"/></g>`
    : `<path d="M11 51h12m18 0h12m-23-3h4v4l-2 2-2-2z" fill="none" stroke="${accent}" stroke-width="1.2"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="${silhouette}" fill="${fill}" stroke="${rim}" stroke-width="5" stroke-linejoin="round"/>
    <path d="${silhouette}" fill="${fill}" stroke="${outline}" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="${engraving}" fill="none" stroke="${accent}" stroke-width="2.25" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M13 45h38l4 5 2 6-5 2H12l-5-2 2-6z" fill="${fill}" stroke="${rim}" stroke-width="5" stroke-linejoin="round"/>
    <path d="M13 45h38l4 5 2 6-5 2H12l-5-2 2-6z" fill="${fill}" stroke="${outline}" stroke-width="2.5" stroke-linejoin="round"/>
    ${badge}
  </svg>`;
}

function setupSelect(doc, id, label, options) {
  const row = doc.createElement('label');
  row.htmlFor = id;
  row.className = 'roque-piece-option';
  const caption = doc.createElement('span');
  caption.textContent = label;
  const select = doc.createElement('select');
  select.id = id;
  for (const [value, name] of options) {
    const option = doc.createElement('option');
    option.value = value;
    option.textContent = name;
    select.append(option);
  }
  row.append(caption, select);
  return { row, select };
}

export function mountPieceSettings(root, storage) {
  const doc = root.ownerDocument;
  const style = doc.createElement('style');
  doc.head.append(style);
  const theme = setupSelect(doc, 'roquePieceTheme', 'Estilo das peças', Object.entries(THEMES));
  const countries = Object.entries(COUNTRIES).map(([code, country]) => [code, country.label]);
  const white = setupSelect(doc, 'roqueWhiteCountry', 'Seleção das brancas', countries);
  const black = setupSelect(doc, 'roqueBlackCountry', 'Seleção das pretas', countries);
  root.append(theme.row, white.row, black.row);

  let settings = normalizePieceSettings();
  try {
    settings = normalizePieceSettings(JSON.parse(storage.getItem(STORAGE_KEY)));
  } catch {
    // Settings remain usable when storage is unavailable.
  }

  function apply() {
    theme.select.value = settings.theme;
    white.select.value = settings.white;
    black.select.value = settings.black;
    white.row.hidden = black.row.hidden = settings.theme !== 'national';
    const rules = [
      '.roque-piece-option:not([hidden]) { display: grid; grid-template-columns: minmax(8rem, 1fr) minmax(7rem, 1fr); align-items: center; gap: .6rem; margin: .6rem 0; }',
      '.roque-piece-option select { width: 100%; min-width: 0; }',
    ];
    if (settings.theme !== 'classic') {
      for (const side of ['white', 'black']) {
        for (const role of Object.keys(ROLES)) {
          const svg = encodeURIComponent(pieceSvg(role, side, settings));
          rules.push(`.cg-wrap piece.${role}.${side} { background-image: url("data:image/svg+xml,${svg}"); }`);
        }
      }
    }
    style.textContent = rules.join('\n');
  }

  root.addEventListener('change', () => {
    settings = normalizePieceSettings({
      theme: theme.select.value,
      white: white.select.value,
      black: black.select.value,
    });
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // The current theme can still change without persistence.
    }
    apply();
  });
  apply();
}

if (typeof document !== 'undefined') {
  const root = document.getElementById('roquePieceSettings');
  if (root) {
    let storage;
    try { storage = window.localStorage; } catch { /* Storage is optional. */ }
    mountPieceSettings(root, storage);
  }
}
