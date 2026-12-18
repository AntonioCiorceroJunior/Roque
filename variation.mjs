import { Chessground } from './node_modules/@lichess-org/chessground/dist/chessground.js';
import { materialBalance } from './metrics.mjs';
import { markKings } from './marks.mjs';
import {
  normalizeNotationMode,
  describeMove,
  formatMoveText
} from './notation.mjs';
import { createVariationState } from './variation-state.mjs';
import {
  createVariationEvaluator,
  formatVariationEval,
  resolveSuggestedMove
} from './variation-engine.mjs';

const PROMO_PIECES = [
  { key: 'q', name: 'Dama', w: '♕', b: '♛' },
  { key: 'r', name: 'Torre', w: '♖', b: '♜' },
  { key: 'b', name: 'Bispo', w: '♗', b: '♝' },
  { key: 'n', name: 'Cavalo', w: '♘', b: '♞' }
];

function escHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildOriginSummary(originPly, originMove, originOpening) {
  const parts = [];
  if (originMove) {
    const info = describeMove(originMove);
    parts.push(`A partir de ${info.numberedSan} (lance ${originPly})`);
  } else {
    parts.push('A partir da posição inicial');
  }
  if (originOpening && originOpening !== 'Posição inicial') {
    parts.push(originOpening);
  }
  return parts.join(' · ');
}

export function openVariationExplorer({
  container,
  baseFen,
  orientation = 'white',
  originPly = 0,
  originMove = null,
  originOpening = '',
  originLastMove = undefined,
  initialScore = null,
  hideHeader = false,
  resetLabel = 'Nova sequência',
  resetTitle = 'Limpar lances e explorar nova sequência',
  rootMoveLabel = 'Ponto da partida',
  rootHint = 'Jogue livremente por Brancas e Pretas para testar alternativas. Nada aqui modifica sua partida nem seu histórico.',
  terminalRootHint = '',
  onReturn
}) {
  const state = createVariationState(baseFen, {
    orientation,
    originPly,
    originMove,
    originLastMove
  });
  const rootSnap = state.getSnapshot();

  const evaluator = createVariationEvaluator({
    seedFen: rootSnap.baseFen,
    seedScore: initialScore
  });

  let notationMode = 'beginner';
  let pendingPromotion = null;
  let currentScore = null;
  let evalPending = false;
  let evalError = '';
  let showBestArrow = false;
  let destroyed = false;

  const layer = document.createElement('section');
  layer.id = 'variationLayer';
  layer.className = 'variation-layer';
  layer.setAttribute('aria-label', 'Explorar posição hipotética');

  const headHtml = hideHeader ? '' : `
    <div class="var-head">
      <button type="button" id="varBackToGame" class="primary var-back-btn">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>
        <span>Voltar à partida</span>
      </button>
      <div class="var-head-copy">
        <h2>Explorar posição</h2>
        <span id="varOriginMeta" class="var-origin-meta"></span>
      </div>
      <span id="varSandboxBadge" class="var-sandbox-pill">Simulação livre · não altera a partida</span>
    </div>
  `;

  layer.innerHTML = `
    ${headHtml}

    <div class="var-grid">
      <div class="var-stage">
        <div class="var-board-meta">
          <div id="varTurnBadge" class="var-turn-badge" data-turn="w" role="status" aria-live="polite">
            <i class="var-turn-dot" aria-hidden="true"></i>
            <span id="varTurnText"></span>
          </div>
          <div class="var-orient-group">
            <span id="varOrientationBadge" class="var-orient-badge"></span>
            <button type="button" id="varFlip" class="var-flip-btn" aria-label="Inverter orientação do tabuleiro">
              <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>
              <span>Virar</span>
            </button>
          </div>
        </div>

        <div id="varPosition" class="var-position">
          <div class="practice var-board" id="varBoard"></div>
          <div id="varBalance" class="var-balance" role="img" aria-label="Barra de avaliação Stockfish"></div>
          <div id="varPromote" class="var-promote" role="dialog" aria-label="Escolher peça de promoção" hidden>
            <div class="var-promote-card">
              <strong id="varPromoteTitle">Promover peão</strong>
              <p class="var-promote-sub">Escolha a peça para concluir o lance</p>
              <div id="varPromoteGrid" class="var-promote-grid"></div>
              <button type="button" id="varPromoteCancel" class="var-promote-cancel">Cancelar</button>
            </div>
          </div>
        </div>

        <div id="varAdvantageBar" class="advantage-bar var-adv-bar" aria-live="polite">
          <div id="varStockfishMetric" class="adv-card adv-eval" data-tone="pending">
            <span class="adv-kicker">Stockfish · simulação</span>
            <div class="adv-main">
              <strong class="adv-value" id="varStockfishValue">—</strong>
              <span class="adv-label" id="varStockfishLabel">Calculando…</span>
            </div>
          </div>
          <div id="varMaterialMetric" class="adv-card adv-material" data-tone="even">
            <span class="adv-kicker">Material · pts</span>
            <div class="adv-main">
              <strong class="adv-value" id="varMaterialValue">0</strong>
              <span class="adv-label" id="varMaterialLabel">Igual</span>
            </div>
          </div>
        </div>

        <div class="var-best-row">
          <div id="varBestMove" class="var-best-move" aria-live="polite">Calculando sugestão do Stockfish…</div>
          <button type="button" id="varShowBestArrow" class="var-arrow-btn" aria-pressed="false" disabled>Ver seta</button>
        </div>
      </div>

      <div class="var-panel">
        <div id="varFocusCard" class="var-focus-card" aria-live="polite"></div>

        <div class="controls var-controls" role="group" aria-label="Controles da sequência">
          <button type="button" id="varUndo" title="Desfazer lance (seta esquerda)">← Desfazer</button>
          <button type="button" id="varRedo" title="Refazer lance (seta direita)">Refazer →</button>
          <button type="button" id="varReset" title="${escHtml(resetTitle)}">${escHtml(resetLabel)}</button>
        </div>

        <div class="var-not-bar" role="group" aria-label="Estilo de notação">
          <span class="var-not-label">Notação</span>
          <div class="var-not-modes">
            <button type="button" id="varNotBeginner" data-mode="beginner" aria-pressed="true">Iniciante</button>
            <button type="button" id="varNotIntermediate" data-mode="intermediate" aria-pressed="false">Intermediário</button>
            <button type="button" id="varNotAdvanced" data-mode="advanced" aria-pressed="false">SAN</button>
          </div>
        </div>

        <div class="var-seq-box">
          <div class="var-seq-head">
            <strong>Sequência explorada</strong>
            <span id="varMoveCount" class="var-move-count">0 lances</span>
          </div>
          <div id="varMoves" class="var-moves" aria-label="Lances da simulação"></div>
        </div>
      </div>
    </div>
  `;

  container.appendChild(layer);

  const q = id => layer.querySelector('#' + id);
  const boardEl = q('varBoard');
  const originMetaEl = q('varOriginMeta');
  const turnBadgeEl = q('varTurnBadge');
  const turnTextEl = q('varTurnText');
  const orientBadgeEl = q('varOrientationBadge');
  const flipBtn = q('varFlip');
  const backBtn = q('varBackToGame');
  const promoteEl = q('varPromote');
  const promoteTitleEl = q('varPromoteTitle');
  const promoteGridEl = q('varPromoteGrid');
  const promoteCancelBtn = q('varPromoteCancel');
  const balanceEl = q('varBalance');
  const sfMetricEl = q('varStockfishMetric');
  const sfValueEl = q('varStockfishValue');
  const sfLabelEl = q('varStockfishLabel');
  const matMetricEl = q('varMaterialMetric');
  const matValueEl = q('varMaterialValue');
  const matLabelEl = q('varMaterialLabel');
  const bestMoveEl = q('varBestMove');
  const arrowBtn = q('varShowBestArrow');
  const focusCardEl = q('varFocusCard');
  const undoBtn = q('varUndo');
  const redoBtn = q('varRedo');
  const resetBtn = q('varReset');
  const movesEl = q('varMoves');
  const moveCountEl = q('varMoveCount');
  const modeButtons = Array.from(layer.querySelectorAll('.var-not-modes button'));

  if (originMetaEl) {
    originMetaEl.textContent = buildOriginSummary(originPly, originMove, originOpening);
  }

  const board = Chessground(boardEl, {
    fen: rootSnap.fen,
    orientation: rootSnap.orientation,
    turnColor: rootSnap.turnColor,
    check: rootSnap.inCheck,
    lastMove: rootSnap.lastMove,
    premovable: { enabled: false },
    draggable: { enabled: true },
    selectable: { enabled: true },
    movable: {
      free: false,
      color: rootSnap.isGameOver ? undefined : rootSnap.turnColor,
      dests: rootSnap.dests,
      showDests: true,
      events: { after: handleBoardMove }
    }
  });

  function renderPromotionPicker(color) {
    promoteTitleEl.textContent = color === 'w' ? 'Promover peão das Brancas' : 'Promover peão das Pretas';
    promoteGridEl.innerHTML = PROMO_PIECES.map(p => `
      <button type="button" class="var-promo-btn" data-promo="${p.key}" aria-label="Promover para ${p.name}">
        <span class="var-promo-glyph" aria-hidden="true">${color === 'w' ? p.w : p.b}</span>
        <span>${p.name}</span>
      </button>
    `).join('');
  }

  function openPromotionPicker(from, to, color) {
    pendingPromotion = { from, to, color };
    renderPromotionPicker(color);
    promoteEl.hidden = false;
    board.set({ movable: { color: undefined, dests: new Map() } });
    promoteGridEl.querySelector('[data-promo="q"]')?.focus();
  }

  function closePromotionPicker(restoreBoard = true) {
    if (!pendingPromotion) return;
    pendingPromotion = null;
    promoteEl.hidden = true;
    if (restoreBoard && !destroyed) {
      syncBoard(state.getSnapshot());
    }
  }

  function handleBoardMove(orig, dest) {
    if (destroyed || pendingPromotion) return;
    if (state.needsPromotion(orig, dest)) {
      const snap = state.getSnapshot();
      openPromotionPicker(orig, dest, snap.turn);
      return;
    }
    const res = state.play(orig, dest);
    if (!res.ok) {
      syncBoard(res.snapshot);
      return;
    }
    renderAll(res.snapshot, { evaluate: true });
  }

  function syncBoard(snap) {
    board.set({
      fen: snap.fen,
      orientation: snap.orientation,
      turnColor: snap.turnColor,
      check: snap.inCheck,
      lastMove: snap.lastMove,
      movable: {
        free: false,
        color: snap.isGameOver || pendingPromotion ? undefined : snap.turnColor,
        dests: snap.isGameOver || pendingPromotion ? new Map() : snap.dests,
        showDests: true
      }
    });
    markKings(boardEl, snap.fen, snap.ending);
    updateBestArrow(snap);
  }

  function updateBestArrow(snap) {
    if (destroyed) return;
    const uci = !snap.isGameOver && !evalPending ? currentScore?.move : '';
    const hasArrow = Boolean(showBestArrow && uci && uci.length >= 4);
    if (hasArrow) {
      board.setAutoShapes([{ orig: uci.slice(0, 2), dest: uci.slice(2, 4), brush: 'green' }]);
    } else {
      board.setAutoShapes([]);
    }
    arrowBtn.disabled = !uci || snap.isGameOver || evalPending;
    arrowBtn.setAttribute('aria-pressed', String(showBestArrow));
    arrowBtn.textContent = showBestArrow ? 'Ocultar seta' : 'Ver seta';
  }

  function renderEvaluation(snap) {
    const scoreForFormat = evalPending ? null : currentScore;
    const evalInfo = formatVariationEval(scoreForFormat, snap);
    const mat = materialBalance(snap.fen);

    balanceEl.style.setProperty('--edge', evalInfo.edge + '%');
    balanceEl.classList.toggle('pending', evalInfo.pending);
    const evalTitle = `Avaliação Stockfish: ${evalInfo.value} · ${evalInfo.label}`;
    balanceEl.title = evalTitle;
    balanceEl.setAttribute('aria-label', evalTitle);

    sfMetricEl.dataset.tone = evalInfo.tone;
    sfMetricEl.title = evalTitle;
    sfValueEl.textContent = evalInfo.value;
    sfLabelEl.textContent = evalPending ? 'Calculando…' : (evalError || evalInfo.label);

    matMetricEl.dataset.tone = mat.tone;
    matMetricEl.title = mat.title;
    matValueEl.textContent = mat.value;
    matLabelEl.textContent = mat.label;

    if (snap.isGameOver) {
      bestMoveEl.textContent = snap.endingLabel;
    } else if (evalPending) {
      bestMoveEl.textContent = 'Calculando sugestão do Stockfish…';
    } else if (evalError) {
      bestMoveEl.textContent = evalError;
    } else if (currentScore?.move) {
      const suggested = resolveSuggestedMove(snap.fen, currentScore.move);
      if (suggested) {
        const text = formatMoveText(suggested, notationMode, { withOrigin: notationMode === 'beginner' });
        bestMoveEl.textContent = `Melhor continuação: ${text}`;
        bestMoveEl.title = describeMove(suggested).tooltip;
      } else {
        bestMoveEl.textContent = `Melhor continuação: ${currentScore.move}`;
        bestMoveEl.title = '';
      }
    } else {
      bestMoveEl.textContent = 'Sem sugestão adicional nesta posição.';
      bestMoveEl.title = '';
    }

    updateBestArrow(snap);
  }

  function renderHeaderAndMeta(snap) {
    turnBadgeEl.dataset.turn = snap.isGameOver ? 'over' : snap.turn;
    if (snap.isGameOver) {
      turnTextEl.textContent = snap.endingLabel;
    } else {
      const sideLabel = snap.turn === 'w' ? 'Vez das Brancas' : 'Vez das Pretas';
      turnTextEl.textContent = snap.inCheck ? `${sideLabel} · Xeque!` : sideLabel;
    }

    orientBadgeEl.textContent = snap.orientation === 'white' ? 'Vista: Brancas' : 'Vista: Pretas';
    orientBadgeEl.dataset.orientation = snap.orientation;
  }

  function renderFocusCard(snap) {
    focusCardEl.classList.toggle('is-terminal', snap.isGameOver);
    focusCardEl.replaceChildren();

    const kicker = document.createElement('span');
    kicker.className = 'var-focus-kicker';

    const title = document.createElement('strong');
    title.className = 'var-focus-title';

    const body = document.createElement('p');
    body.className = 'var-focus-body';

    if (snap.isGameOver) {
      kicker.textContent = snap.currentMove
        ? `Fim da sequência · lance ${snap.cursor} de ${snap.moveCount}`
        : 'Posição encerrada';
      if (snap.currentMove) {
        const info = describeMove(snap.currentMove);
        title.textContent = `${snap.endingLabel} · ${formatMoveText(snap.currentMove, notationMode)}`;
        body.textContent = `${snap.endingDetail}${info.originShort ? ` (${info.originShort})` : ''} Use Desfazer ou Nova sequência para testar outra continuação.`;
      } else {
        title.textContent = snap.endingLabel;
        body.textContent = terminalRootHint || `${snap.endingDetail} Volte à partida para escolher outro lance anterior.`;
      }
    } else if (snap.currentMove) {
      const info = describeMove(snap.currentMove);
      kicker.textContent = `Lance explorado · ${snap.cursor} de ${snap.moveCount}`;
      title.textContent = formatMoveText(snap.currentMove, notationMode);
      const parts = [];
      if (info.originSentence) parts.push(info.originSentence);
      else if (info.originShort) parts.push(`Movimento: ${info.originShort}.`);
      if (snap.inCheck) parts.push('Rei adversário em xeque.');
      body.textContent = parts.join(' ');
    } else {
      kicker.textContent = 'Posição original da partida';
      if (snap.originMove) {
        title.textContent = `Após ${formatMoveText(snap.originMove, notationMode)}`;
      } else {
        title.textContent = 'Posição inicial do tabuleiro';
      }
      body.textContent = rootHint;
    }

    focusCardEl.append(kicker, title, body);
  }

  function renderSequence(snap) {
    undoBtn.disabled = !snap.canUndo;
    redoBtn.disabled = !snap.canRedo;
    resetBtn.disabled = !snap.canReset;

    const total = snap.moveCount;
    moveCountEl.textContent = total === 1 ? '1 lance' : `${total} lances`;

    if (!total) {
      movesEl.innerHTML = '<p class="var-moves-empty">Nenhum lance hipotético ainda. Mova uma peça legal no tabuleiro para testar uma ideia.</p>';
      return;
    }

    const items = [];
    items.push(
      `<button type="button" class="var-move-btn var-move-root${snap.cursor === 0 ? ' active' : ''}" data-step="0">${escHtml(rootMoveLabel)}</button>`
    );

    snap.moves.forEach((mv, idx) => {
      const step = idx + 1;
      const info = describeMove(mv);
      const isCurrent = step === snap.cursor;
      const isFuture = step > snap.cursor;
      const cls = `var-move-btn${isCurrent ? ' active' : ''}${isFuture ? ' future' : ''}`;
      let labelHtml = '';
      if (notationMode === 'beginner') {
        labelHtml = `<code class="var-move-san">${escHtml(info.numberedSan)}</code><span class="var-move-pt">${escHtml(info.pt)}</span>`;
      } else {
        labelHtml = `<code class="var-move-san">${escHtml(info.numberedSan)}</code>`;
      }
      items.push(
        `<button type="button" class="${cls}" data-step="${step}" title="${escHtml(info.tooltip)}" aria-label="${escHtml(info.ariaLabel)}" aria-current="${isCurrent ? 'step' : 'false'}">${labelHtml}</button>`
      );
    });

    movesEl.innerHTML = items.join('');
    const activeBtn = movesEl.querySelector('.var-move-btn.active');
    if (activeBtn) {
      movesEl.scrollTop = Math.max(0, activeBtn.offsetTop - 44);
    }
  }

  function triggerEvaluation(snap) {
    currentScore = null;
    evalError = '';
    evalPending = !snap.isGameOver;
    renderEvaluation(snap);

    evaluator.evaluatePosition(snap.fen, snap, {
      onPending() {
        if (destroyed) return;
        evalPending = true;
        evalError = '';
        renderEvaluation(state.getSnapshot());
      },
      onResult(res) {
        if (destroyed) return;
        const latest = state.getSnapshot();
        if (latest.fen !== snap.fen) return;
        evalPending = false;
        evalError = '';
        currentScore = res;
        renderEvaluation(latest);
      },
      onError() {
        if (destroyed) return;
        const latest = state.getSnapshot();
        if (latest.fen !== snap.fen) return;
        evalPending = false;
        evalError = 'Avaliação indisponível';
        renderEvaluation(latest);
      }
    });
  }

  function renderAll(snap, { evaluate = false } = {}) {
    if (destroyed) return;
    syncBoard(snap);
    renderHeaderAndMeta(snap);
    renderFocusCard(snap);
    renderSequence(snap);
    if (evaluate) {
      triggerEvaluation(snap);
    } else {
      renderEvaluation(snap);
    }
  }

  promoteGridEl.onclick = (e) => {
    const btn = e.target.closest('button[data-promo]');
    if (!btn || !pendingPromotion) return;
    const { from, to } = pendingPromotion;
    const promo = btn.dataset.promo;
    closePromotionPicker(false);
    const res = state.play(from, to, promo);
    if (!res.ok) {
      syncBoard(res.snapshot);
      return;
    }
    renderAll(res.snapshot, { evaluate: true });
  };

  promoteCancelBtn.onclick = () => closePromotionPicker(true);

  undoBtn.onclick = () => {
    closePromotionPicker(false);
    const res = state.undo();
    if (res.changed) renderAll(res.snapshot, { evaluate: true });
  };

  redoBtn.onclick = () => {
    closePromotionPicker(false);
    const res = state.redo();
    if (res.changed) renderAll(res.snapshot, { evaluate: true });
  };

  resetBtn.onclick = () => {
    closePromotionPicker(false);
    const res = state.reset();
    if (res.changed) renderAll(res.snapshot, { evaluate: true });
  };

  flipBtn.onclick = () => {
    const snap = state.flipOrientation();
    syncBoard(snap);
    renderHeaderAndMeta(snap);
  };

  arrowBtn.onclick = () => {
    showBestArrow = !showBestArrow;
    updateBestArrow(state.getSnapshot());
  };

  movesEl.onclick = (e) => {
    const btn = e.target.closest('button[data-step]');
    if (!btn) return;
    closePromotionPicker(false);
    const res = state.jumpTo(Number(btn.dataset.step));
    if (res.changed) renderAll(res.snapshot, { evaluate: true });
  };

  for (const btn of modeButtons) {
    btn.onclick = () => {
      notationMode = normalizeNotationMode(btn.dataset.mode);
      for (const b of modeButtons) {
        b.setAttribute('aria-pressed', String(b.dataset.mode === notationMode));
      }
      const snap = state.getSnapshot();
      renderFocusCard(snap);
      renderSequence(snap);
      renderEvaluation(snap);
    };
  }

  function handleKeydown(e) {
    if (destroyed) return;
    if (pendingPromotion) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closePromotionPicker(true);
      }
      return;
    }
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      undoBtn.click();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      redoBtn.click();
    } else if (e.key === 'Home') {
      e.preventDefault();
      const res = state.jumpTo(0);
      if (res.changed) renderAll(res.snapshot, { evaluate: true });
    } else if (e.key === 'End') {
      e.preventDefault();
      const snap = state.getSnapshot();
      const res = state.jumpTo(snap.moveCount);
      if (res.changed) renderAll(res.snapshot, { evaluate: true });
    }
  }

  const dialog = container.closest('dialog');
  function handleDialogCancel(e) {
    if (pendingPromotion) {
      e.preventDefault();
      closePromotionPicker(true);
    }
  }

  window.addEventListener('keydown', handleKeydown);
  dialog?.addEventListener('cancel', handleDialogCancel);

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    pendingPromotion = null;
    window.removeEventListener('keydown', handleKeydown);
    dialog?.removeEventListener('cancel', handleDialogCancel);
    evaluator.dispose();
    try { board.destroy(); } catch {}
    layer.remove();
  }

  if (backBtn) {
    backBtn.onclick = () => {
      destroy();
      onReturn?.();
    };
  }

  renderAll(rootSnap, { evaluate: true });
  requestAnimationFrame(() => {
    if (!destroyed) board.redrawAll();
  });

  return {
    destroy,
    isOpen: () => !destroyed,
    redraw: () => { if (!destroyed) board.redrawAll(); },
    reset: () => resetBtn.click(),
    playFromBoard(from, to) {
      if (destroyed || pendingPromotion) return;
      if (to) handleBoardMove(from, to);
      else board.selectSquare(from);
    },
    getSnapshot: () => state.getSnapshot()
  };
}
