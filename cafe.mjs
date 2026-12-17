/* Roque — Controle de tema da interface (Café padrão / Escuro original)
 * Persistido em localStorage separado de localStorage.palette (#theme do tabuleiro).
 */

export const UI_THEME_STORAGE_KEY = 'roqueUiTheme';

const CAFE_ICON = '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/></svg>';

const DARK_ICON = '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>';

export function readUiTheme() {
  try {
    return localStorage.getItem(UI_THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'cafe';
  } catch {
    return 'cafe';
  }
}

function writeUiTheme(theme) {
  try {
    localStorage.setItem(UI_THEME_STORAGE_KEY, theme);
  } catch {}
}

function updateToggleButton(btn, theme) {
  if (!btn) return;
  const isCafe = theme !== 'dark';
  btn.setAttribute('aria-pressed', String(isCafe));
  btn.setAttribute(
    'aria-label',
    isCafe
      ? 'Visual Café ativo. Alternar para interface escura original'
      : 'Visual escuro original ativo. Alternar para interface Café'
  );
  btn.title = isCafe
    ? 'Interface: Café (clique para alternar para Escuro original)'
    : 'Interface: Escuro original (clique para alternar para Café)';
  btn.innerHTML = `<span class="ui-theme-label">${isCafe ? CAFE_ICON : DARK_ICON}<span class="word">${isCafe ? 'Café' : 'Escuro'}</span></span><span class="ui-theme-track" aria-hidden="true"><span class="ui-theme-thumb"></span></span>`;
}

export function applyUiTheme(theme, { persist = true } = {}) {
  const next = theme === 'dark' ? 'dark' : 'cafe';
  document.documentElement.dataset.uiTheme = next;
  if (document.body) document.body.dataset.uiTheme = next;
  document.documentElement.style.colorScheme = next === 'dark' ? 'dark' : 'light';
  if (persist) writeUiTheme(next);
  updateToggleButton(document.getElementById('uiThemeToggle'), next);
  window.dispatchEvent(new CustomEvent('roque-ui-theme-change', { detail: { theme: next } }));
  return next;
}

function mountUiThemeToggle() {
  const container = document.querySelector('.nav-utils') || document.querySelector('header nav');
  if (!container) return null;

  let btn = document.getElementById('uiThemeToggle');
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'uiThemeToggle';
    btn.className = 'ui-theme-toggle';
    container.append(btn);
  }

  btn.onclick = () => {
    const current = document.documentElement.dataset.uiTheme === 'dark' ? 'dark' : 'cafe';
    applyUiTheme(current === 'cafe' ? 'dark' : 'cafe', { persist: true });
  };

  return btn;
}

function initCafeTheme() {
  mountUiThemeToggle();
  applyUiTheme(readUiTheme(), { persist: false });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initCafeTheme, { once: true });
} else {
  initCafeTheme();
}

window.addEventListener('storage', (event) => {
  if (event.key === UI_THEME_STORAGE_KEY) {
    applyUiTheme(readUiTheme(), { persist: false });
  }
});
