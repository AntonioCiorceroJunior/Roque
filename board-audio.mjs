const STORAGE_KEY = 'roque.boardAudio';
const defaults = { enabled: true, material: 'madeira', volume: 0.45 };

function readPreferences() {
  try {
    const raw = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!raw) {
      const legacy = globalThis.localStorage?.getItem('sound');
      return { ...defaults, enabled: legacy === '0' ? false : defaults.enabled };
    }
    const saved = JSON.parse(raw);
    return {
      enabled: typeof saved?.enabled === 'boolean' ? saved.enabled : defaults.enabled,
      material: ['madeira', 'proximo', 'sala'].includes(saved?.material) ? saved.material : defaults.material,
      volume: Number.isFinite(saved?.volume) ? Math.max(0, Math.min(1, saved.volume)) : defaults.volume
    };
  } catch {
    return { ...defaults };
  }
}

let preferences = readPreferences();

function audible() {
  return preferences.enabled && preferences.volume > 0;
}

const soundPool = new Map();

function getSound(material, type) {
  const key = `${material}-${type}`;
  if (soundPool.has(key)) {
    return soundPool.get(key);
  }
  const audio = new Audio(new URL(`./sounds/${material}-${type}.wav`, import.meta.url).href);
  audio.preload = 'auto';
  soundPool.set(key, audio);
  return audio;
}

export async function playBoardSound(move) {
  try {
    if (!audible()) return;
    const capture = Boolean(move?.captured);
    const type = capture ? 'capture' : 'move';
    const audio = getSound(preferences.material, type);
    audio.volume = preferences.volume;
    audio.currentTime = 0;
    await audio.play();
  } catch {
    // Audio failures must not interrupt the chessboard.
  }
}

export function mountBoardAudio(container) {
  if (!container || container.dataset.audioMounted) return;
  container.dataset.audioMounted = 'true';
  container.innerHTML = `
    <label><input type="checkbox" name="board-sound"> Som do tabuleiro</label>
    <label>Gravação
      <select name="board-material">
        <option value="madeira">Madeira</option>
        <option value="proximo">Microfone próximo</option>
        <option value="sala">Sala</option>
      </select>
    </label>
    <label>Volume <input type="range" name="board-volume" min="0" max="100" step="1"></label>
    <button type="button">Ouvir lance</button>
    <button type="button">Ouvir captura</button>
  `;
  const enabled = container.querySelector('[name="board-sound"]');
  const material = container.querySelector('[name="board-material"]');
  const volume = container.querySelector('[name="board-volume"]');
  const [preview, capture] = container.querySelectorAll('button');
  enabled.checked = preferences.enabled;
  material.value = preferences.material;
  volume.value = String(Math.round(preferences.volume * 100));
  preview.disabled = capture.disabled = !audible();
  container.addEventListener('input', () => {
    preferences = { enabled: enabled.checked, material: material.value, volume: volume.valueAsNumber / 100 };
    preview.disabled = capture.disabled = !audible();
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Keep settings available for the current session.
    }
  });
  preview.addEventListener('click', () => playBoardSound());

  capture.addEventListener('click', () => playBoardSound({captured: 'p'}));
  for (const type of ['move', 'capture']) getSound(preferences.material, type);
}
