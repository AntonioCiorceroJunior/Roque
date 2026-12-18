import { Chess } from './node_modules/chess.js/dist/esm/chess.js';

export function bindDuelGestures(boardEl, capture, explore) {
  if (!boardEl) return () => {};
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let snap = null;
  let from = null;

  boardEl.style.touchAction = 'none';

  boardEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    boardEl.setPointerCapture(e.pointerId);
    snap = capture();
    if (snap) {
      const rect = boardEl.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      from = getSquareFromClient(x, y, rect.width, rect.height);
    }
  }, options);

  boardEl.addEventListener('pointerup', (e) => {
    if (!snap || !from) return;
    const rect = boardEl.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const target = getSquareFromClient(x, y, rect.width, rect.height);
    if (isValidMove(snap.baseFen, from, target)) {
      explore(snap, from, from === target ? null : target);
    }
    snap = null;
    from = null;
  }, options);

  boardEl.addEventListener('pointercancel', () => {
    snap = null;
    from = null;
  }, options);

  return () => controller.abort();

  function getSquareFromClient(x, y, width, height) {
    const size = Math.min(width, height) / 8;
    const file = Math.floor(x / size);
    const rank = 7 - Math.floor(y / size);
    return String.fromCharCode(97 + file) + (rank + 1);
  }

  function isValidMove(baseFen, from, to) {
    const chess = new Chess(baseFen);
    if (chess.get(from)?.color !== chess.turn()) return false;
    const moves = chess.moves({ square: from, verbose: true });
    return from === to ? moves.length > 0 : moves.some(move => move.to === to);
  }
}
