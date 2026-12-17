import { Chess, Chessground } from '/assets/lib.js';

let audioCtx = null;

function ensureAudio() {
  if (!audioCtx && typeof window !== 'undefined') {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function playTone(kind, enabled = true) {
  if (!enabled) return;
  try {
    const ctx = ensureAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === 'capture') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.09);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (kind === 'check') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(660, now + 0.06);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (kind === 'end') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554, now + 0.09);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.start(now);
      osc.stop(now + 0.3);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.055);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
      osc.start(now);
      osc.stop(now + 0.07);
    }
  } catch {
    // áudio opcional
  }
}

function computeDests(chess) {
  const dests = new Map();
  const verboseMoves = chess.moves({ verbose: true });
  for (const m of verboseMoves) {
    let list = dests.get(m.from);
    if (!list) {
      list = [];
      dests.set(m.from, list);
    }
    if (!list.includes(m.to)) list.push(m.to);
  }
  return dests;
}

function needsPromotion(chess, from, to) {
  const piece = chess.get(from);
  if (!piece || piece.type !== 'p') return false;
  return (piece.color === 'w' && to[1] === '8') || (piece.color === 'b' && to[1] === '1');
}

export function createBoardController(boardEl, { onMove, askPromotion }) {
  let ground = null;
  let currentFen = new Chess().fen();
  let orientation = 'white';
  let myColor = null;
  let interactive = false;
  let lastBoundsKey = '';
  let pendingResizeRaf = null;
  let pendingResizeForce = false;
  let layoutObserver = null;

  function readBoundsKey() {
    if (!boardEl || typeof boardEl.getBoundingClientRect !== 'function') return '';
    const r = boardEl.getBoundingClientRect();
    return `${Math.round(r.left)}:${Math.round(r.top)}:${Math.round(r.width)}:${Math.round(r.height)}`;
  }

  function refreshBounds(force = false) {
    if (typeof window === 'undefined' || typeof requestAnimationFrame !== 'function') return;
    pendingResizeForce = pendingResizeForce || Boolean(force);
    if (pendingResizeRaf !== null) return;
    pendingResizeRaf = requestAnimationFrame(() => {
      pendingResizeRaf = null;
      const shouldForce = pendingResizeForce;
      pendingResizeForce = false;
      if (!ground || !boardEl || !boardEl.isConnected) return;
      const nextKey = readBoundsKey();
      if (!shouldForce && nextKey === lastBoundsKey) return;
      lastBoundsKey = nextKey;
      window.dispatchEvent(new Event('resize'));
    });
  }

  function bindGeometryObserver() {
    if (layoutObserver || typeof ResizeObserver !== 'function' || !boardEl) return;
    layoutObserver = new ResizeObserver(() => {
      if (!ground || !boardEl.isConnected) return;
      if (readBoundsKey() !== lastBoundsKey) {
        refreshBounds(false);
      }
    });
    layoutObserver.observe(boardEl);
    const columnEl = typeof boardEl.closest === 'function' ? boardEl.closest('.board-column') : null;
    if (columnEl && columnEl !== boardEl) {
      layoutObserver.observe(columnEl);
    }
  }

  function ensureGround() {
    if (ground) return ground;
    ground = Chessground(boardEl, {
      fen: currentFen,
      orientation,
      viewOnly: false,
      coordinates: true,
      animation: { enabled: true, duration: 180 },
      highlight: { lastMove: true, check: true },
      movable: {
        free: false,
        color: undefined,
        dests: new Map(),
        showDests: true,
        events: {
          after: async (orig, dest) => {
            const chess = new Chess(currentFen);
            let promotion = null;
            if (needsPromotion(chess, orig, dest)) {
              promotion = await askPromotion();
              if (!promotion) {
                syncGround(currentFen, null, false, myColor, interactive);
                return;
              }
            }
            onMove({ from: orig, to: dest, promotion });
          },
        },
      },
      draggable: { showGhost: true },
      selectable: { enabled: true },
    });
    bindGeometryObserver();
    return ground;
  }

  function syncGround(fen, lastMove, inCheck, playerColor, canMoveNow) {
    currentFen = fen;
    myColor = playerColor;
    interactive = canMoveNow;

    const chess = new Chess(fen);
    const turnColor = chess.turn() === 'w' ? 'white' : 'black';
    const dests = canMoveNow ? computeDests(chess) : new Map();
    const movableColor = canMoveNow ? (playerColor === 'w' ? 'white' : 'black') : undefined;

    const isFirstRender = !ground;
    const cg = ensureGround();
    cg.set({
      fen,
      orientation,
      turnColor,
      check: inCheck ? turnColor : false,
      lastMove: lastMove ? [lastMove.from, lastMove.to] : undefined,
      viewOnly: false,
      movable: {
        free: false,
        color: movableColor,
        dests,
      },
    });
    refreshBounds(isFirstRender);
  }

  function setOrientation(nextOrientation) {
    orientation = nextOrientation === 'black' ? 'black' : 'white';
    if (ground) {
      ground.set({ orientation });
    }
  }

  function flip() {
    setOrientation(orientation === 'white' ? 'black' : 'white');
    return orientation;
  }

  function destroy() {
    if (pendingResizeRaf !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(pendingResizeRaf);
      pendingResizeRaf = null;
    }
    pendingResizeForce = false;
    lastBoundsKey = '';
    if (layoutObserver) {
      layoutObserver.disconnect();
      layoutObserver = null;
    }
    if (ground && typeof ground.destroy === 'function') {
      ground.destroy();
    }
    ground = null;
  }

  return {
    sync: syncGround,
    setOrientation,
    flip,
    refreshBounds,
    destroy,
  };
}
