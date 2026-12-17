/* Roque — Controle de tema da interface (Névoa padrão / Escuro original)
 * Persistido em localStorage separado de localStorage.palette (#theme do tabuleiro).
 * Mantém compatibilidade total com a chave 'roqueUiTheme' e o valor salvo 'cafe'/'dark'.
 */

export const UI_THEME_STORAGE_KEY = 'roqueUiTheme';

const NEVOA_ICON = '<svg aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="M20 12h2"/><path d="m19.07 4.93-1.41 1.41"/><path d="M15.947 12.65a4 4 0 0 0-5.925-4.128"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6Z"/></svg>';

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
  const isLight = theme !== 'dark';
  btn.setAttribute('aria-pressed', String(isLight));
  btn.setAttribute(
    'aria-label',
    isLight
      ? 'Visual Névoa ativo. Alternar para interface escura original'
      : 'Visual escuro original ativo. Alternar para interface Névoa'
  );
  btn.title = isLight
    ? 'Interface: Névoa (clique para alternar para Escuro original)'
    : 'Interface: Escuro original (clique para alternar para Névoa)';
  btn.innerHTML = `<span class="ui-theme-label">${isLight ? NEVOA_ICON : DARK_ICON}<span class="word">${isLight ? 'Névoa' : 'Escuro'}</span></span><span class="ui-theme-track" aria-hidden="true"><span class="ui-theme-thumb"></span></span>`;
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
