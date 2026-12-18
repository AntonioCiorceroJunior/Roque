import { bindDuelGestures } from './duel-gesture.mjs';
import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import book from './openings.json' with { type: 'json' };
import { describeMove } from './notation.mjs';
import { openVariationExplorer } from './variation.mjs';

const LIVE_SYNC_MS = 250;
const MOUNTED_BY_DIALOG = new WeakMap();

const STATE_LABELS = {
  running: 'Ao vivo',
  paused: 'Pausado',
  finished: 'Encerrado',
  idle: 'Pronto'
};

function openingKey(fen) {
  return String(fen || '').trim().split(/\s+/).slice(0, 4).join(' ');
}

function resolveOpeningAtPly(verboseMoves, ply, fallbackFen) {
  let opening = '';
  const startFen = verboseMoves[0]?.before || fallbackFen;
  const startKey = openingKey(startFen);
  if (book[startKey]) opening = book[startKey];
  const limit = Math.min(ply, verboseMoves.length);
  for (let i = 0; i < limit; i++) {
    const fen = verboseMoves[i]?.after;
    if (!fen) continue;
    const key = openingKey(fen);
    if (book[key]) opening = book[key];
  }
  return opening;
}

function replayFenAtPly(verboseMoves, ply, fallbackFen) {
  const startFen = verboseMoves[0]?.before || fallbackFen;
  const copy = startFen ? new Chess(startFen) : new Chess();
  const limit = Math.min(ply, verboseMoves.length);
  for (let i = 0; i < limit; i++) {
    const m = verboseMoves[i];
    if (!m) break;
    copy.move({
      from: m.from,
      to: m.to,
      ...(m.promotion ? { promotion: m.promotion } : {})
    });
  }
  return copy.fen();
}

function buildSnapshotFromHistory(verboseMoves, ply, fallbackFen) {
  const safePly = Math.max(0, Math.min(Number.isInteger(ply) ? ply : verboseMoves.length, verboseMoves.length));
  let rawFen = '';
  if (safePly === 0) {
    rawFen = verboseMoves[0]?.before || fallbackFen || new Chess().fen();
  } else if (verboseMoves[safePly - 1]?.after) {
    rawFen = verboseMoves[safePly - 1].after;
  } else {
    rawFen = replayFenAtPly(verboseMoves, safePly, fallbackFen);
  }

  let copy;
  try {
    copy = new Chess(rawFen);
  } catch {
    copy = new Chess();
  }

  const baseFen = copy.fen();
  const legalMovesCount = copy.moves().length;
  const isTerminal = legalMovesCount === 0 || copy.isGameOver();
  const originMove = safePly > 0 && verboseMoves[safePly - 1]
    ? { ...verboseMoves[safePly - 1] }
    : null;
  const originLastMove = originMove?.from && originMove?.to
    ? [originMove.from, originMove.to]
    : undefined;
  const originOpening = resolveOpeningAtPly(verboseMoves, safePly, baseFen);

  return {
    baseFen,
    originPly: safePly,
    originMove,
    originLastMove,
    originOpening,
    legalMovesCount,
    isTerminal,
    historySlice: verboseMoves.slice(0, safePly).map(m => ({ ...m }))
  };
}

/**
 * Extrai um snapshot FEN totalmente isolado de uma instância Chess sem mutá-la.
 * @param {object} game Instância Chess do duelo ao vivo
 * @param {number|null} [targetPly=null] Ply 0..N desejado (null usa a posição atual)
 */
export function snapshotDuelPosition(game, targetPly = null) {
  let verboseMoves = [];
  if (typeof game?.history === 'function') {
    try {
      const list = game.history({ verbose: true });
      if (Array.isArray(list)) verboseMoves = list;
    } catch {}
  }

  let fallbackFen = '';
  if (typeof game?.fen === 'function') {
    try {
      fallbackFen = String(game.fen() || '');
    } catch {}
  }

  const ply = Number.isInteger(targetPly) && targetPly >= 0
    ? Math.min(targetPly, verboseMoves.length)
    : verboseMoves.length;

  return buildSnapshotFromHistory(verboseMoves, ply, fallbackFen);
}

/**
 * Formata o rótulo curto de origem exibido no cabeçalho da exploração.
 */
export function describeExploreOrigin(originPly, originMove, opening = '') {
  const parts = [];
  if (originMove) {
    const info = describeMove(originMove);
    parts.push(`Origem: ${info.numberedSan} (lance ${originPly})`);
  } else {
    parts.push('Origem: Posição inicial');
  }
  if (opening && opening !== 'Posição inicial') {
    parts.push(opening);
  }
  return parts.join(' · ');
}

function createExploreDialog(doc) {
  const existing = doc.getElementById('duelExploreDialog');
  if (existing) {
    try {
      if (existing.open) existing.close();
    } catch {}
    existing.remove();
  }

  const el = doc.createElement('dialog');
  el.id = 'duelExploreDialog';
  el.className = 'dex-dialog';
  el.setAttribute('aria-labelledby', 'duelExploreTitle');
  el.innerHTML = `
    <div class="dex-shell">
      <div class="dex-head">
        <button type="button" id="duelBackLive" class="dex-back-btn">
          <svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
          <span>Voltar ao vivo</span>
        </button>
        <div class="dex-origin-wrap">
          <div class="dex-title-row">
            <h2 id="duelExploreTitle">Explorar duelo</h2>
            <span class="dex-copy-pill">Cópia isolada</span>
          </div>
          <div id="duelExploreOrigin" class="dex-origin-meta"></div>
        </div>
        <div id="duelLiveTicker" class="dex-live-ticker" data-state="idle" role="status" aria-live="off">
          <div class="dex-live-top">
            <span class="dex-live-pill">
              <i class="dex-live-dot" aria-hidden="true"></i>
              <span id="duelLiveStateLabel">Pronto</span>
            </span>
            <span id="duelLivePlies" class="dex-live-plies">0 lances</span>
            <div id="duelLiveClocks" class="dex-live-clocks" hidden>
              <span id="duelLiveClockW" class="dex-clock-chip" data-active="false" data-low="false" data-flagged="false">
                <i class="dex-clock-dot dex-clock-dot-w" aria-hidden="true"></i>
                <span class="dex-clock-val">∞</span>
              </span>
              <span id="duelLiveClockB" class="dex-clock-chip" data-active="false" data-low="false" data-flagged="false">
                <i class="dex-clock-dot dex-clock-dot-b" aria-hidden="true"></i>
                <span class="dex-clock-val">∞</span>
              </span>
            </div>
          </div>
          <div id="duelLiveStatus" class="dex-live-status"></div>
        </div>
      </div>
      <div id="duelExploreTerminalNote" class="dex-terminal-note" role="alert" hidden>
        <span class="dex-terminal-text" id="duelExploreTerminalText"></span>
        <button type="button" id="duelExplorePrevMove" class="dex-terminal-btn" hidden>Explorar lance anterior</button>
      </div>
      <div id="duelExploreBody" class="dex-body"></div>
    </div>
  `;

  doc.body.appendChild(el);
  return el;
}

/**
 * Monta o explorador isolado do espectador sobre o diálogo de duelo (#duelDialog).
 * Não pausa nem altera o jogo, relógio, PGN, rating, histórico ou DOM da partida viva.
 * @param {{ dialog: HTMLDialogElement, getGame: () => object, getStatus?: () => string }} params
 */
export function mountDuelExplorer({ dialog, getGame, getStatus } = {}) {
  if (!dialog || typeof getGame !== 'function') {
    return null;
  }

  const prevMount = MOUNTED_BY_DIALOG.get(dialog);
  if (prevMount) {
    prevMount.destroy();
  }

  const doc = dialog.ownerDocument || document;
  const win = doc.defaultView || window;

  const actionsContainer =
    dialog.querySelector('.duel-actions-sub') ||
    dialog.querySelector('.duel-actions');

  const existingBtn = dialog.querySelector('#duelExplore');
  if (existingBtn) existingBtn.remove();

  const exploreBtn = doc.createElement('button');
  exploreBtn.type = 'button';
  exploreBtn.id = 'duelExplore';
  exploreBtn.className = 'duel-btn duel-explore-btn';
  exploreBtn.title = 'Explorar variações a partir da posição atual sem interromper o duelo';
  exploreBtn.setAttribute('aria-label', 'Explorar posição em tabuleiro interativo');
  exploreBtn.innerHTML = `<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg><span>Explorar</span>`;

  if (actionsContainer) {
    actionsContainer.appendChild(exploreBtn);
  }

  const movesEl = dialog.querySelector('#duelMoves');
  const exploreDialog = createExploreDialog(doc);

  const q = id => exploreDialog.querySelector('#' + id);
  const backLiveBtn = q('duelBackLive');
  const originEl = q('duelExploreOrigin');
  const tickerEl = q('duelLiveTicker');
  const liveStateLabelEl = q('duelLiveStateLabel');
  const livePliesEl = q('duelLivePlies');
  const liveStatusEl = q('duelLiveStatus');
  const liveClocksEl = q('duelLiveClocks');
  const liveClockWEl = q('duelLiveClockW');
  const liveClockBEl = q('duelLiveClockB');
  const liveClockWValEl = liveClockWEl?.querySelector('.dex-clock-val');
  const liveClockBValEl = liveClockBEl?.querySelector('.dex-clock-val');
  const terminalNoteEl = q('duelExploreTerminalNote');
  const terminalTextEl = q('duelExploreTerminalText');
  const prevMoveBtn = q('duelExplorePrevMove');
  const bodyEl = q('duelExploreBody');

  let variationSession = null;
  let liveTimerId = null;
  let activeOriginPly = 0;
  let activeHistorySlice = [];
  let mounted = true;

  function safeGetGame() {
    try {
      return getGame();
    } catch {
      return null;
    }
  }

  function safeGetStatus() {
    try {
      if (typeof getStatus === 'function') {
        const text = getStatus();
        if (text != null) return String(text).trim();
      }
    } catch {}
    return String(dialog.querySelector('#duelStatus')?.textContent || '').trim();
  }

  function inferLiveState(liveGame, statusText) {
    const domState = dialog.querySelector('#duelStatus')?.dataset?.state || '';
    if (domState && domState in STATE_LABELS) {
      return domState;
    }
    if (typeof liveGame?.isGameOver === 'function' && liveGame.isGameOver()) {
      return 'finished';
    }
    if (/pausad/i.test(statusText)) return 'paused';
    if (/vez|pensando/i.test(statusText)) return 'running';
    return 'idle';
  }

  function syncLiveTicker() {
    if (!mounted || !exploreDialog.open) return;

    const liveGame = safeGetGame();
    let livePlies = 0;
    if (typeof liveGame?.history === 'function') {
      try {
        const hist = liveGame.history();
        if (Array.isArray(hist)) livePlies = hist.length;
      } catch {}
    }

    const statusText = safeGetStatus() || 'Duelo pronto';
    const liveState = inferLiveState(liveGame, statusText);

    if (tickerEl) tickerEl.dataset.state = liveState;
    if (liveStateLabelEl) liveStateLabelEl.textContent = STATE_LABELS[liveState] || 'Ao vivo';
    if (livePliesEl) {
      livePliesEl.textContent = livePlies === 1 ? '1 lance' : `${livePlies} lances`;
      const delta = livePlies - activeOriginPly;
      livePliesEl.title = delta > 0
        ? `Duelo avançou +${delta} ${delta === 1 ? 'lance' : 'lances'} desde a origem desta exploração`
        : 'Contagem atual de lances do duelo';
    }
    if (liveStatusEl) {
      liveStatusEl.textContent = statusText;
      liveStatusEl.title = statusText;
    }

    const wClock = dialog.querySelector('#duelClockWhite');
    const bClock = dialog.querySelector('#duelClockBlack');
    const clocksEnabled =
      wClock?.dataset?.enabled === 'true' || bClock?.dataset?.enabled === 'true';

    if (liveClocksEl) {
      liveClocksEl.hidden = !clocksEnabled;
      if (clocksEnabled) {
        if (liveClockWValEl) {
          liveClockWValEl.textContent = wClock?.querySelector('.dc-time')?.textContent?.trim() || '—';
        }
        if (liveClockBValEl) {
          liveClockBValEl.textContent = bClock?.querySelector('.dc-time')?.textContent?.trim() || '—';
        }
        if (liveClockWEl && wClock) {
          liveClockWEl.dataset.active = wClock.dataset.active || 'false';
          liveClockWEl.dataset.low = wClock.dataset.low || 'false';
          liveClockWEl.dataset.flagged = wClock.dataset.flagged || 'false';
        }
        if (liveClockBEl && bClock) {
          liveClockBEl.dataset.active = bClock.dataset.active || 'false';
          liveClockBEl.dataset.low = bClock.dataset.low || 'false';
          liveClockBEl.dataset.flagged = bClock.dataset.flagged || 'false';
        }
      }
    }
  }

  function handleWindowResize() {
    if (mounted && exploreDialog.open) {
      variationSession?.redraw?.();
    }
  }

  function cleanupSession() {
    if (liveTimerId !== null) {
      win.clearInterval(liveTimerId);
      liveTimerId = null;
    }
    win.removeEventListener('resize', handleWindowResize);
    if (variationSession) {
      try {
        variationSession.destroy();
      } catch {}
      variationSession = null;
    }
    if (bodyEl) {
      bodyEl.replaceChildren();
    }
    if (terminalNoteEl) {
      terminalNoteEl.hidden = true;
    }
    if (prevMoveBtn) {
      prevMoveBtn.hidden = true;
      prevMoveBtn.onclick = null;
    }
    delete exploreDialog.dataset.terminal;
    activeHistorySlice = [];
  }

  function restoreDuelFocus() {
    if (!mounted || !dialog.open) return;
    try {
      exploreBtn.focus({ preventScroll: true });
    } catch {}
  }

  function closeExplorer({ restoreFocus = true } = {}) {
    const wasOpen = exploreDialog.open;
    cleanupSession();
    if (wasOpen) {
      try {
        exploreDialog.close();
      } catch {}
    }
    if (restoreFocus) {
      restoreDuelFocus();
    }
  }

  function mountSnapshot(snap) {
    if (!mounted || !snap) return;

    cleanupSession();

    activeOriginPly = snap.originPly;
    activeHistorySlice = snap.historySlice || [];

    if (originEl) {
      const originSummary = describeExploreOrigin(snap.originPly, snap.originMove, snap.originOpening);
      originEl.textContent = originSummary;
      originEl.title = originSummary;
    }

    if (snap.isTerminal) {
      exploreDialog.dataset.terminal = 'true';
      if (terminalNoteEl && terminalTextEl) {
        terminalNoteEl.hidden = false;
        terminalTextEl.textContent = snap.legalMovesCount === 0
          ? 'Posição final sem lances legais. Volte ao duelo e escolha um lance anterior na notação para explorar alternativas.'
          : 'Posição encerrada sem continuação jogável. Volte ao duelo e escolha um lance anterior na notação para explorar alternativas.';
      }
      if (prevMoveBtn) {
        if (snap.originPly > 0) {
          prevMoveBtn.hidden = false;
          const prevTargetPly = snap.originPly - 1;
          const historyForPrev = activeHistorySlice.slice();
          const fallbackForPrev = snap.baseFen;
          prevMoveBtn.onclick = () => {
            if (!mounted || !exploreDialog.open) return;
            const prevSnap = buildSnapshotFromHistory(historyForPrev, prevTargetPly, fallbackForPrev);
            mountSnapshot(prevSnap);
          };
        } else {
          prevMoveBtn.hidden = true;
          prevMoveBtn.onclick = null;
        }
      }
    } else {
      delete exploreDialog.dataset.terminal;
      if (terminalNoteEl) terminalNoteEl.hidden = true;
      if (prevMoveBtn) {
        prevMoveBtn.hidden = true;
        prevMoveBtn.onclick = null;
      }
    }

    if (!exploreDialog.open) {
      exploreDialog.showModal();
    }

    variationSession = openVariationExplorer({
      container: bodyEl,
      baseFen: snap.baseFen,
      orientation: 'white',
      originPly: snap.originPly,
      originMove: snap.originMove,
      originOpening: snap.originOpening,
      originLastMove: snap.originLastMove,
      hideHeader: true,
      resetLabel: 'Reiniciar linha',
      resetTitle: 'Voltar para a posição de origem desta exploração',
      rootMoveLabel: 'Posição de origem',
      rootHint: 'Jogue livremente por Brancas e Pretas nesta cópia. O duelo real continua independente.',
      terminalRootHint: snap.legalMovesCount === 0
        ? 'Não há lances legais nesta posição final. Volte ao duelo e clique em um lance anterior na notação para testar alternativas.'
        : 'Posição encerrada sem continuação jogável. Volte ao duelo e clique em um lance anterior na notação para testar alternativas.',
      onReturn: () => closeExplorer({ restoreFocus: true })
    });

    syncLiveTicker();
    liveTimerId = win.setInterval(syncLiveTicker, LIVE_SYNC_MS);
    win.addEventListener('resize', handleWindowResize);

    win.requestAnimationFrame(() => {
      if (mounted && exploreDialog.open) {
        variationSession?.redraw?.();
      }
    });
  }

  function openExplorer(targetPly = null) {
    if (!mounted || !dialog.open) return;
    const liveGame = safeGetGame();
    if (!liveGame) return;
    const snap = snapshotDuelPosition(liveGame, targetPly);
    mountSnapshot(snap);
  }

  function handleExploreBtnClick() {
    openExplorer(null);
  }

  function handleMovesClick(event) {
    if (!mounted || !movesEl || !dialog.open) return;
    const sanEl = event.target?.closest?.('.duel-move-san');
    if (!sanEl || !movesEl.contains(sanEl)) return;
    const sanText = sanEl.textContent?.trim();
    if (!sanText) return;

    const rowEl = sanEl.closest('.duel-move-row');
    if (!rowEl || !movesEl.contains(rowEl)) return;

    const rows = Array.from(movesEl.querySelectorAll('.duel-move-row'));
    const rowIdx = rows.indexOf(rowEl);
    if (rowIdx < 0) return;

    const sans = Array.from(rowEl.querySelectorAll('.duel-move-san'));
    const colIdx = sans.indexOf(sanEl);
    if (colIdx < 0 || colIdx > 1) return;

    const ply = rowIdx * 2 + colIdx + 1;
    const liveGame = safeGetGame();
    let totalPlies = 0;
    if (typeof liveGame?.history === 'function') {
      try {
        totalPlies = liveGame.history().length;
      } catch {}
    }
    if (ply < 1 || ply > totalPlies) return;

    openExplorer(ply);
  }

  function handleBackLiveClick() {
    closeExplorer({ restoreFocus: true });
  }

  function handleExploreClose() {
    cleanupSession();
    restoreDuelFocus();
  }

  function handleParentDialogClose() {
    closeExplorer({ restoreFocus: false });
  }

  const unbindGestures = bindDuelGestures(dialog.querySelector('#duelBoard'),
    () => snapshotDuelPosition(safeGetGame()),
    (snap, from, to) => {
      if (!mounted || exploreDialog.open) return;
      mountSnapshot(snap);
      variationSession?.playFromBoard(from, to);
    });
  exploreBtn.addEventListener('click', handleExploreBtnClick);
  movesEl?.addEventListener('click', handleMovesClick);
  backLiveBtn?.addEventListener('click', handleBackLiveClick);
  exploreDialog.addEventListener('close', handleExploreClose);
  dialog.addEventListener('close', handleParentDialogClose);

  const api = {
    open: openExplorer,
    close: () => closeExplorer({ restoreFocus: true }),
    isOpen: () => mounted && exploreDialog.open,
    destroy() {
      if (!mounted) return;
      mounted = false; unbindGestures();
      closeExplorer({ restoreFocus: false });
      exploreBtn.removeEventListener('click', handleExploreBtnClick);
      movesEl?.removeEventListener('click', handleMovesClick);
      backLiveBtn?.removeEventListener('click', handleBackLiveClick);
      exploreDialog.removeEventListener('close', handleExploreClose);
      dialog.removeEventListener('close', handleParentDialogClose);
      exploreBtn.remove();
      exploreDialog.remove();
      if (MOUNTED_BY_DIALOG.get(dialog) === api) {
        MOUNTED_BY_DIALOG.delete(dialog);
      }
    }
  };

  MOUNTED_BY_DIALOG.set(dialog, api);
  return api;
}
