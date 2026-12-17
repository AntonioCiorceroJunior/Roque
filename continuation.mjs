import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import { Chessground } from './node_modules/@lichess-org/chessground/dist/chessground.js';
import { best } from './engine.mjs';
import { markKings } from './marks.mjs';
import {
  normalizeNotationMode,
  formatMoveHtml
} from './notation.mjs';
import {
  DIFFICULTY_PRESETS,
  getTeacherProfile,
  getDifficultyPreset,
  uciToMoveObj,
  getActivePlan,
  getGameResultInfo,
  describeEvalStatus,
  analyzeContinuationPlayerMove,
  analyzeContinuationOpponentMove,
  buildContinuationHint
} from './continuation-coach.mjs';

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildInitialGame(fen, openingMoves = []) {
  if (Array.isArray(openingMoves) && openingMoves.length > 0) {
    const probe = new Chess();
    let ok = true;
    for (const m of openingMoves) {
      const moveArg = typeof m === 'string'
        ? uciToMoveObj(m)
        : { from: m.from, to: m.to, promotion: m.promotion };
      if (!moveArg || !probe.move(moveArg)) {
        ok = false;
        break;
      }
    }
    if (ok && (!fen || probe.fen() === fen)) {
      return { game: probe, basePly: probe.history().length };
    }
  }
  const game = fen ? new Chess(fen) : new Chess();
  return { game, basePly: 0 };
}

export function mountContinuation(container, options = {}) {
  const {
    fen,
    openingMoves = [],
    playerColor = 'w',
    teacher,
    teacherAvatarHtml = '',
    entry = null,
    notationMode: initialNotationMode = 'beginner',
    difficultyId: initialDifficultyId = null,
    onBackToLesson = () => {},
    onBackToExplorer = () => {},
    onGameChange = () => {},
    evalFn = (targetFen) => best(targetFen, 20, 9, true),
    botMoveFn = (targetFen, level, depth) => best(targetFen, level, depth)
  } = options;

  const profile = getTeacherProfile(teacher);
  let difficulty = getDifficultyPreset(initialDifficultyId, teacher);
  let notationMode = normalizeNotationMode(initialNotationMode);

  let destroyed = false;
  let opToken = 0;
  let pendingTimer = null;
  let board = null;

  let { game, basePly } = buildInitialGame(fen, openingMoves);
  const startFen = game.fen();
  const startTurn = game.turn();
  const minUndoPly = startTurn !== playerColor ? basePly + 1 : basePly;
  const initialMovesSnapshot = openingMoves.slice();

  let busy = false;
  let busyKind = '';
  let busyLabel = '';
  let finished = false;
  let gameResult = null;
  let hintLevel = 0;
  let hintLoading = false;
  let activeHint = null;
  let pendingPromotion = null;
  let pendingReview = null;
  let lastEvalCp = null;
  let lastFeedback = { kind: 'start', isBotTurn: game.turn() !== playerColor };
  let aiNote = '';
  let aiLoading = false;
  let coachLog = [];

  const evalCache = new Map();
  const inflightEvals = new Map();

  const orientation = playerColor === 'w' ? 'white' : 'black';
  const colorLabel = playerColor === 'w' ? 'Brancas' : 'Pretas';
  const teacherShort = teacher?.shortName || 'Professor';
  const teacherName = teacher?.name || 'Professor';
  const teacherTitle = teacher?.title || 'Treinador';
  const openingTitle = entry
    ? `${entry.family}${entry.variant && entry.variant !== 'Linha principal' ? ' · ' + entry.variant : ''}`
    : 'Partida guiada';

  container.innerHTML = `
    <div class="mentor-cont-layout" data-player-color="${esc(playerColor)}">
      <div class="mentor-board-col">
        <div class="mentor-session-head mentor-cont-head">
          <button type="button" id="mentorContBackLesson" class="mentor-back-btn">← Voltar à aula</button>
          <div class="mentor-line-meta">
            <span id="mentorContEco" class="mentor-eco-badge">${esc(entry?.eco || 'LIVE')}</span>
            <h3 id="mentorContTitle" title="${esc(openingTitle)}">${esc(openingTitle)}</h3>
          </div>
          <label class="mentor-cont-diff-wrap" aria-label="Nível do adversário">
            <select id="mentorContDifficulty" class="mentor-cont-diff-select" title="Força do adversário nesta continuação">
              ${Object.values(DIFFICULTY_PRESETS).map(p => (
                `<option value="${esc(p.id)}"${p.id === difficulty.id ? ' selected' : ''}>${esc(p.label)}</option>`
              )).join('')}
            </select>
          </label>
        </div>

        <div class="mentor-board-frame mentor-cont-board-frame">
          <div id="mentorContBoard" class="mentor-board"></div>
          <div id="mentorContPromote" class="mentor-cont-promote" role="dialog" aria-label="Escolher peça de promoção" hidden>
            <div class="mentor-cont-promote-card">
              <strong>Promover peão para:</strong>
              <div class="mentor-cont-promote-grid">
                <button type="button" data-promo="q">${playerColor === 'w' ? '♕' : '♛'} Dama</button>
                <button type="button" data-promo="r">${playerColor === 'w' ? '♖' : '♜'} Torre</button>
                <button type="button" data-promo="b">${playerColor === 'w' ? '♗' : '♝'} Bispo</button>
                <button type="button" data-promo="n">${playerColor === 'w' ? '♘' : '♞'} Cavalo</button>
              </div>
              <button type="button" id="mentorContPromoteCancel" class="mentor-cont-promote-cancel">Cancelar</button>
            </div>
          </div>
        </div>

        <div class="mentor-progress-strip">
          <div class="mentor-step-row">
            <span id="mentorContStatus" role="status"></span>
            <span id="mentorContEvalBadge" class="mentor-cont-eval neutral"></span>
          </div>
          <div id="mentorContMoves" class="mentor-move-trail" aria-label="Lances da partida"></div>
        </div>
      </div>

      <div class="mentor-coach-col">
        <div class="mentor-teacher-banner mentor-cont-banner">
          <span class="mentor-banner-avatar">${teacherAvatarHtml}</span>
          <div class="mentor-banner-copy">
            <strong>${esc(teacherName)}</strong>
            <span>${esc(teacherTitle)}</span>
          </div>
          <span class="mentor-cont-mode-pill">Jogando · ${esc(colorLabel)}</span>
        </div>

        <div id="mentorContPlan" class="mentor-guide-box mentor-cont-plan"></div>

        <div id="mentorContFeedback" class="mentor-feedback" role="status"></div>

        <div id="mentorContReviewTools" class="mentor-dev-tools" hidden>
          <button type="button" id="mentorContRetry" class="primary">Tentar de novo</button>
          <button type="button" id="mentorContContinue">Continuar assim</button>
          <button type="button" id="mentorContCompare">Comparar melhor lance</button>
          <button type="button" id="mentorContShowThreat">Ver ameaça</button>
        </div>

        <div id="mentorContEndTools" class="mentor-complete-tools" hidden>
          <button type="button" id="mentorContPlayAgain" class="primary">Jogar de novo daqui</button>
          <button type="button" id="mentorContEndBack">Voltar à aula</button>
          <button type="button" id="mentorContEndExplorer">Explorar aberturas</button>
        </div>

        <div id="mentorContAiBox" class="mentor-ai-box" hidden></div>

        <div id="mentorContLogWrap" class="mentor-cont-log-wrap" hidden>
          <div class="mentor-cont-log-head">Últimos comentários de ${esc(teacherShort)}</div>
          <ul id="mentorContLog" class="mentor-cont-log"></ul>
        </div>

        <div class="mentor-action-bar mentor-cont-action-bar">
          <button type="button" id="mentorContHint">Dica (1/3)</button>
          <button type="button" id="mentorContUndo">Voltar lance</button>
          <button type="button" id="mentorContRestart">Reiniciar daqui</button>
          <button type="button" id="mentorContAiExplain" title="Explicação opcional com IA local via Ollama">Explicar com IA</button>
        </div>
      </div>
    </div>
  `;

  const el = id => container.querySelector(`#${id}`);

  function clearPendingTimer() {
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
  }

  function invalidateAsync() {
    clearPendingTimer();
    opToken++;
    return opToken;
  }

  function getContinuationPlyCount() {
    return Math.max(0, game.history().length - basePly);
  }

  function pushLogEntry(role, summaryText) {
    if (!summaryText) return;
    coachLog.push({ role, text: summaryText });
    if (coachLog.length > 10) coachLog.shift();
  }

  async function getObjectiveEval(targetFen) {
    if (destroyed) return null;
    if (evalCache.has(targetFen)) return evalCache.get(targetFen);

    const probe = new Chess(targetFen);
    if (probe.isGameOver()) {
      const terminal = probe.isCheckmate()
        ? { cp: probe.turn() === 'w' ? -10000 : 10000, move: '' }
        : { cp: 0, move: '' };
      evalCache.set(targetFen, terminal);
      return terminal;
    }

    if (inflightEvals.has(targetFen)) {
      return inflightEvals.get(targetFen);
    }

    const promise = Promise.resolve()
      .then(() => evalFn(targetFen))
      .then(res => {
        if (res && typeof res.cp === 'number') {
          if (evalCache.size > 120) {
            const firstKey = evalCache.keys().next().value;
            evalCache.delete(firstKey);
          }
          evalCache.set(targetFen, res);
          return res;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        inflightEvals.delete(targetFen);
      });

    inflightEvals.set(targetFen, promise);
    return promise;
  }

  function prefetchPlayerTurnEval(token) {
    if (destroyed || token !== opToken || finished || game.isGameOver()) return;
    if (game.turn() !== playerColor) return;
    const targetFen = game.fen();
    getObjectiveEval(targetFen).then(res => {
      if (destroyed || token !== opToken || !res) return;
      if (game.fen() === targetFen && lastEvalCp === null) {
        lastEvalCp = res.cp;
        renderEvalBadge();
      }
    });
  }

  function canPlayerMoveNow() {
    return !destroyed && !finished && !busy && !pendingReview && !pendingPromotion && game.turn() === playerColor;
  }

  function renderEvalBadge() {
    const badge = el('mentorContEvalBadge');
    if (!badge) return;
    if (finished && gameResult) {
      badge.textContent = gameResult.outcome === 'win'
        ? 'Vitória'
        : gameResult.outcome === 'loss'
          ? 'Derrota'
          : 'Empate';
      badge.className = `mentor-cont-eval ${gameResult.outcome === 'win' ? 'good' : gameResult.outcome === 'loss' ? 'danger' : 'neutral'}`;
      return;
    }
    const info = describeEvalStatus(lastEvalCp, playerColor);
    badge.textContent = info.pawnsText ? `${info.label} (${info.pawnsText})` : info.label;
    badge.className = `mentor-cont-eval ${info.tone}`;
  }

  function renderMovesTrail() {
    const box = el('mentorContMoves');
    if (!box) return;
    const hist = game.history({ verbose: true });
    if (!hist.length) {
      box.className = `mentor-move-trail mode-${notationMode}`;
      box.innerHTML = '<span class="trail-todo">Aguardando primeiro lance da continuação…</span>';
      return;
    }

    const parts = [];
    for (let i = 0; i < hist.length; i++) {
      const compactBlack = notationMode === 'advanced' && i > 0 && hist[i].color === 'b' && hist[i - 1].color === 'w';
      const cls = i < basePly ? 'trail-opening' : 'trail-done';
      if (i === basePly && basePly > 0) {
        parts.push('<span class="trail-split" title="Início da sua continuação livre">|</span>');
      }
      parts.push(formatMoveHtml(hist[i], notationMode, {
        ply: i,
        className: cls,
        compactBlack
      }));
    }
    const sep = notationMode === 'beginner' ? '<span class="not-sep" aria-hidden="true"> · </span>' : ' ';
    box.className = `mentor-move-trail mode-${notationMode}`;
    box.innerHTML = parts.join(sep);
    box.scrollTop = box.scrollHeight;
  }

  function renderPlanBox() {
    const box = el('mentorContPlan');
    if (!box) return;
    const plan = getActivePlan(game, playerColor, entry);
    box.innerHTML = `
      <div class="mentor-cont-plan-head">
        <strong>Plano agora:</strong>
        <span class="mentor-cont-phase">${esc(plan.phase)}</span>
      </div>
      <div class="mentor-cont-plan-title">${esc(plan.title)}</div>
      <p class="mentor-cont-plan-detail">${esc(plan.detail)}</p>
    `;
  }

  function renderLog() {
    const wrap = el('mentorContLogWrap');
    const ul = el('mentorContLog');
    if (!wrap || !ul) return;
    const recent = coachLog.slice(-3).reverse();
    if (!recent.length) {
      wrap.hidden = true;
      return;
    }
    wrap.hidden = false;
    ul.innerHTML = recent.map(item => (
      `<li class="cont-log-${esc(item.role)}">${esc(item.text)}</li>`
    )).join('');
  }

  function renderFeedbackCard() {
    const fb = el('mentorContFeedback');
    const reviewTools = el('mentorContReviewTools');
    const endTools = el('mentorContEndTools');
    if (!fb || !reviewTools || !endTools) return;

    if (finished && gameResult) {
      const endingVoice = profile.endings[gameResult.outcome] || profile.endings.draw;
      const tone = gameResult.outcome === 'win' ? 'tone-success' : gameResult.outcome === 'loss' ? 'tone-danger' : 'tone-info';
      const pillCls = gameResult.outcome === 'win' ? 'success' : gameResult.outcome === 'loss' ? 'danger' : 'info';
      const playedHere = getContinuationPlyCount();
      fb.className = `mentor-feedback ${tone}`;
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill ${pillCls}">${esc(gameResult.title)}</span>
          <small>${playedHere} ${playedHere === 1 ? 'meio-lance' : 'meios-lances'} na continuação</small>
        </div>
        <p class="mentor-fb-voice">${esc(endingVoice)}</p>
        <p class="mentor-fb-note">${esc(gameResult.reason)} Esta prática não altera seu rating nem o histórico oficial.</p>
      `;
      reviewTools.hidden = true;
      endTools.hidden = false;
      return;
    }

    endTools.hidden = true;

    if (pendingReview) {
      const { analysis, playedMove } = pendingReview;
      const bulletsHtml = analysis.bullets.length
        ? `<ul class="mentor-cont-bullets">${analysis.bullets.map(b => `<li>${b.html}</li>`).join('')}</ul>`
        : '';
      const threatHtml = analysis.threatHtml
        ? `<div class="mentor-threat-box"><strong>O que o adversário ganha:</strong> ${analysis.threatHtml}</div>`
        : '';
      const altHtml = analysis.alternativeHtml
        ? `<p class="mentor-fb-expected">${analysis.alternativeHtml}</p>`
        : '';
      const playedBadge = formatMoveHtml(playedMove, notationMode, { ply: pendingReview.ply });

      fb.className = `mentor-feedback ${analysis.tone}`;
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill ${analysis.pillClass}">${esc(analysis.pill)}</span>
          <small>Você jogou ${playedBadge}</small>
        </div>
        <p class="mentor-fb-voice">${esc(analysis.lead)}</p>
        ${bulletsHtml}
        ${threatHtml}
        ${altHtml}
      `;

      reviewTools.hidden = false;
      const hasThreat = Boolean(analysis.refutationObj || analysis.threatReply);
      const threatBtn = el('mentorContShowThreat');
      threatBtn.hidden = !hasThreat;
      threatBtn.textContent = pendingReview.previewMode === 'threat' ? 'Voltar ao seu lance' : 'Ver ameaça';

      const cmpBtn = el('mentorContCompare');
      cmpBtn.hidden = !analysis.bestMoveObj;
      cmpBtn.textContent = pendingReview.previewMode === 'compare' ? 'Voltar ao seu lance' : 'Comparar melhor lance';
      return;
    }

    reviewTools.hidden = true;

    if (hintLoading) {
      fb.className = 'mentor-feedback tone-hint';
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill hint">Preparando dica…</span>
          <small>Lance ${game.moveNumber()}</small>
        </div>
        <p>${esc(teacherShort)} está analisando a posição com o motor local para montar uma dica precisa…</p>
      `;
      return;
    }

    if (hintLevel > 0 && activeHint) {
      fb.className = 'mentor-feedback tone-hint';
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill hint">${esc(activeHint.title)}</span>
          <small>Lance ${game.moveNumber()} · ${esc(colorLabel)}</small>
        </div>
        ${activeHint.html}
      `;
      return;
    }

    if (busy && busyKind === 'analyzing' && busyLabel) {
      fb.className = 'mentor-feedback tone-neutral';
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill neutral">Professor analisando…</span>
          <small>Lance ${game.moveNumber()}</small>
        </div>
        <p>${esc(busyLabel)}</p>
      `;
      return;
    }

    if (lastFeedback.kind === 'player' && lastFeedback.analysis) {
      const { analysis, playedMove } = lastFeedback;
      const bulletsHtml = analysis.bullets.length
        ? `<ul class="mentor-cont-bullets">${analysis.bullets.map(b => `<li>${b.html}</li>`).join('')}</ul>`
        : '';
      const altHtml = analysis.alternativeHtml
        ? `<p class="mentor-fb-note">${analysis.alternativeHtml}</p>`
        : '';
      const playedBadge = formatMoveHtml(playedMove, notationMode, { ply: lastFeedback.ply });
      fb.className = `mentor-feedback ${analysis.tone}`;
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill ${analysis.pillClass}">${esc(analysis.pill)}</span>
          <small>Você jogou ${playedBadge}</small>
        </div>
        <p class="mentor-fb-voice">${esc(analysis.lead)}</p>
        ${bulletsHtml}
        ${altHtml}
      `;
      return;
    }

    if (lastFeedback.kind === 'bot' && lastFeedback.botAnalysis) {
      const ba = lastFeedback.botAnalysis;
      const bulletsHtml = ba.bullets.length
        ? `<ul class="mentor-cont-bullets">${ba.bullets.map(b => `<li>${b.html}</li>`).join('')}</ul>`
        : '';
      const checkTone = game.inCheck() ? 'tone-warn' : 'tone-neutral';
      const pillClass = game.inCheck() ? 'warn' : 'neutral';
      const pillText = game.inCheck() ? 'Xeque! Sua vez' : `Sua vez · Lance ${game.moveNumber()}`;
      fb.className = `mentor-feedback ${checkTone}`;
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill ${pillClass}">${esc(pillText)}</span>
          <small>Adversário jogou ${ba.moveHtml}</small>
        </div>
        <p class="mentor-fb-voice">${esc(ba.lead)} ${ba.moveHtml}${esc(ba.originPart)}.</p>
        ${bulletsHtml}
      `;
      return;
    }

    if (lastFeedback.kind === 'retry') {
      fb.className = 'mentor-feedback tone-info';
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill info">Lance restaurado · Sua vez</span>
          <small>Lance ${game.moveNumber()}</small>
        </div>
        <p class="mentor-fb-voice">${esc(profile.retryEncouragement)}</p>
      `;
      return;
    }

    if (lastFeedback.kind === 'undo') {
      fb.className = 'mentor-feedback tone-info';
      fb.innerHTML = `
        <div class="mentor-fb-head">
          <span class="mentor-pill info">Posição anterior restaurada</span>
          <small>Lance ${game.moveNumber()}</small>
        </div>
        <p class="mentor-fb-voice">Voltamos para o seu lance anterior — experimente outra continuação ou peça uma dica.</p>
      `;
      return;
    }

    const introText = lastFeedback.isBotTurn ? profile.start.botTurn : profile.start.playerTurn;
    fb.className = 'mentor-feedback tone-neutral';
    fb.innerHTML = `
      <div class="mentor-fb-head">
        <span class="mentor-pill neutral">${lastFeedback.isBotTurn ? 'Adversário começa daqui…' : `Sua vez · Lance ${game.moveNumber()}`}</span>
        <small>Treino livre · sem pontos</small>
      </div>
      <p class="mentor-fb-voice">${esc(introText)}</p>
    `;
  }

  function renderControlsAndStatus() {
    const statusEl = el('mentorContStatus');
    if (statusEl) {
      if (finished && gameResult) {
        statusEl.textContent = gameResult.title;
      } else if (pendingPromotion) {
        statusEl.textContent = 'Escolha a peça da promoção';
      } else if (pendingReview) {
        statusEl.textContent = 'Revise seu lance: tente de novo ou continue';
      } else if (busy) {
        statusEl.textContent = busyLabel || 'Pensando…';
      } else if (game.turn() === playerColor) {
        statusEl.textContent = (game.inCheck() ? 'Xeque! · ' : '') + `Sua vez (${colorLabel}) · Lance ${game.moveNumber()}`;
      } else {
        statusEl.textContent = 'Vez do adversário…';
      }
    }

    renderEvalBadge();

    const promoBox = el('mentorContPromote');
    if (promoBox) promoBox.hidden = !pendingPromotion;

    const hintBtn = el('mentorContHint');
    if (hintBtn) {
      const nextHint = Math.min(3, hintLevel + 1);
      hintBtn.textContent = hintLevel >= 3 ? 'Seta visível (3/3)' : `Dica (${nextHint}/3)`;
      hintBtn.disabled = !canPlayerMoveNow() || hintLoading;
    }

    const undoBtn = el('mentorContUndo');
    if (undoBtn) {
      undoBtn.disabled = busy || finished || (!pendingReview && game.history().length <= minUndoPly);
    }

    const restartBtn = el('mentorContRestart');
    if (restartBtn) {
      restartBtn.disabled = busy && !finished;
    }

    const aiBox = el('mentorContAiBox');
    const aiBtn = el('mentorContAiExplain');
    if (aiBtn) {
      aiBtn.disabled = aiLoading || (busy && !pendingReview);
    }
    if (aiBox) {
      if (aiLoading) {
        aiBox.hidden = false;
        aiBox.innerHTML = `<strong>IA local (Ollama) · ${esc(teacherShort)}:</strong> Consultando explicação adicional…`;
      } else if (aiNote) {
        aiBox.hidden = false;
        aiBox.innerHTML = `<strong>Explicação IA (${esc(teacherShort)}):</strong> ${esc(aiNote)}`;
      } else {
        aiBox.hidden = true;
      }
    }
  }

  function syncBoard() {
    if (destroyed) return;
    const boardEl = el('mentorContBoard');
    if (!boardEl) return;

    let fenToShow = game.fen();
    let turnColor = game.turn() === 'w' ? 'white' : 'black';
    let check = game.inCheck();
    let lastMove;
    let shapes = [];
    const canMove = canPlayerMoveNow();

    if (pendingReview) {
      const { analysis, playedMove, fenBefore, previewMode } = pendingReview;
      if (previewMode === 'compare' && analysis.bestMoveObj) {
        const beforePos = new Chess(fenBefore);
        fenToShow = fenBefore;
        turnColor = beforePos.turn() === 'w' ? 'white' : 'black';
        check = beforePos.inCheck();
        shapes = [
          { orig: playedMove.from, dest: playedMove.to, brush: 'red' },
          { orig: analysis.bestMoveObj.from, dest: analysis.bestMoveObj.to, brush: 'green' }
        ];
      } else if (previewMode === 'threat' && (analysis.refutationObj || analysis.threatReply)) {
        const ref = analysis.refutationObj || analysis.threatReply;
        const refPos = new Chess(ref.after);
        fenToShow = ref.after;
        turnColor = refPos.turn() === 'w' ? 'white' : 'black';
        check = refPos.inCheck();
        lastMove = [ref.from, ref.to];
        shapes = [{ orig: ref.from, dest: ref.to, brush: 'red' }];
      } else {
        lastMove = [playedMove.from, playedMove.to];
        const ref = analysis.refutationObj || analysis.threatReply;
        if (ref) {
          shapes = [{ orig: ref.from, dest: ref.to, brush: 'red' }];
        } else {
          shapes = [{ orig: playedMove.from, dest: playedMove.to, brush: 'yellow' }];
        }
      }
    } else {
      const hist = game.history({ verbose: true });
      const last = hist.at(-1);
      if (last) lastMove = [last.from, last.to];

      if (hintLevel > 0 && activeHint?.shapes?.length) {
        shapes = activeHint.shapes;
      } else if (lastFeedback.kind === 'bot' && lastFeedback.botAnalysis?.shapes?.length && !finished) {
        shapes = lastFeedback.botAnalysis.shapes;
      } else if (lastFeedback.kind === 'player' && lastFeedback.playedMove && !finished) {
        shapes = [{ orig: lastFeedback.playedMove.from, dest: lastFeedback.playedMove.to, brush: 'green' }];
      }
    }

    const dests = new Map();
    if (canMove) {
      for (const m of game.moves({ verbose: true })) {
        if (!dests.has(m.from)) dests.set(m.from, []);
        dests.get(m.from).push(m.to);
      }
    }

    const cfg = {
      fen: fenToShow,
      orientation,
      turnColor,
      check,
      lastMove,
      premovable: { enabled: false },
      drawable: { enabled: true },
      movable: {
        free: false,
        color: canMove ? orientation : undefined,
        dests,
        events: { after: onBoardMove }
      }
    };

    if (board) board.set(cfg);
    else board = Chessground(boardEl, cfg);
    board.setAutoShapes(shapes);

    if (finished && gameResult) {
      markKings(boardEl, game.fen(), gameResult.endingMark);
    } else {
      markKings(boardEl, fenToShow, '');
    }
  }

  function renderAll() {
    if (destroyed) return;
    renderPlanBox();
    renderMovesTrail();
    renderFeedbackCard();
    renderControlsAndStatus();
    renderLog();
    syncBoard();
    onGameChange();
  }

  function onBoardMove(from, to) {
    if (!canPlayerMoveNow()) return syncBoard();
    const piece = game.get(from);
    if (!piece || piece.color !== playerColor) return syncBoard();

    if (piece.type === 'p' && /[18]$/.test(to)) {
      // Verify at least one promotion move is legal from -> to
      const legalPromo = game.moves({ verbose: true }).some(m => m.from === from && m.to === to && m.promotion);
      if (!legalPromo) return syncBoard();
      pendingPromotion = { from, to };
      renderControlsAndStatus();
      syncBoard();
      return;
    }

    commitPlayerMove(from, to, undefined);
  }

  async function commitPlayerMove(from, to, promotion) {
    if (destroyed || finished || busy || pendingReview) return;
    const fenBefore = game.fen();
    const movePly = game.history().length;
    const moved = game.move({ from, to, promotion });
    if (!moved) {
      syncBoard();
      return;
    }

    const token = invalidateAsync();
    hintLevel = 0;
    activeHint = null;
    hintLoading = false;
    pendingPromotion = null;
    aiNote = '';
    busy = true;
    busyKind = 'analyzing';
    busyLabel = `${teacherShort} está analisando seu lance…`;
    renderAll();

    const beforeEval = await getObjectiveEval(fenBefore);
    if (destroyed || token !== opToken) return;

    const afterEval = await getObjectiveEval(moved.after);
    if (destroyed || token !== opToken) return;

    if (afterEval && typeof afterEval.cp === 'number') {
      lastEvalCp = afterEval.cp;
    }

    const analysis = analyzeContinuationPlayerMove({
      fenBefore,
      playedMove: moved,
      beforeEval,
      afterEval,
      teacher,
      entry,
      notationMode,
      ply: movePly
    });

    pushLogEntry('player', `Você (${analysis.moveText}): ${analysis.pill}`);

    const endInfo = getGameResultInfo(game, playerColor);
    if (endInfo) {
      finished = true;
      gameResult = endInfo;
      busy = false;
      busyKind = '';
      busyLabel = '';
      lastFeedback = { kind: 'player', fenBefore, playedMove: moved, beforeEval, afterEval, analysis, ply: movePly };
      renderAll();
      return;
    }

    if (analysis.isReviewNeeded) {
      pendingReview = {
        fenBefore,
        playedMove: moved,
        beforeEval,
        afterEval,
        analysis,
        ply: movePly,
        previewMode: 'played'
      };
      busy = false;
      busyKind = '';
      busyLabel = '';
      renderAll();
      return;
    }

    lastFeedback = { kind: 'player', fenBefore, playedMove: moved, beforeEval, afterEval, analysis, ply: movePly };
    busy = true;
    busyKind = 'bot';
    busyLabel = `Adversário (${difficulty.label}) se preparando para responder…`;
    renderAll();

    pendingTimer = setTimeout(() => {
      pendingTimer = null;
      if (destroyed || token !== opToken || finished) return;
      runBotTurn(token);
    }, 340);
  }

  async function runBotTurn(token) {
    if (destroyed || token !== opToken || finished || game.isGameOver()) return;
    if (game.turn() === playerColor) {
      busy = false;
      busyKind = '';
      busyLabel = '';
      renderAll();
      return;
    }

    busy = true;
    busyKind = 'bot';
    busyLabel = `Adversário (${difficulty.label}) pensando na resposta…`;
    renderControlsAndStatus();

    const fenBeforeBot = game.fen();
    const botPly = game.history().length;

    let botUci = null;
    try {
      botUci = await botMoveFn(fenBeforeBot, difficulty.level, difficulty.depth);
    } catch {
      botUci = null;
    }
    if (destroyed || token !== opToken) return;

    let botMove = null;
    const moveObj = uciToMoveObj(botUci);
    if (moveObj) {
      try {
        botMove = game.move(moveObj);
      } catch {
        botMove = null;
      }
    }
    if (!botMove) {
      const legal = game.moves({ verbose: true });
      if (legal.length) botMove = game.move(legal[0]);
    }
    if (!botMove) {
      busy = false;
      busyKind = '';
      busyLabel = '';
      const endInfo = getGameResultInfo(game, playerColor);
      if (endInfo) {
        finished = true;
        gameResult = endInfo;
      }
      renderAll();
      return;
    }

    const botAnalysis = analyzeContinuationOpponentMove({
      fenBefore: fenBeforeBot,
      botMove,
      playerColor,
      teacher,
      entry,
      notationMode,
      ply: botPly
    });

    pushLogEntry('bot', `Adversário (${botAnalysis.moveText}): ${botAnalysis.bullets[0]?.text || 'respondeu à posição.'}`);

    lastFeedback = {
      kind: 'bot',
      fenBefore: fenBeforeBot,
      botMove,
      botAnalysis,
      ply: botPly
    };
    busy = false;
    busyKind = '';
    busyLabel = '';

    const endInfo = getGameResultInfo(game, playerColor);
    if (endInfo) {
      finished = true;
      gameResult = endInfo;
      renderAll();
      return;
    }

    renderAll();

    // Prefetch objective eval of the new player position in background
    const postBotFen = game.fen();
    getObjectiveEval(postBotFen).then(res => {
      if (destroyed || token !== opToken || !res) return;
      if (game.fen() === postBotFen) {
        lastEvalCp = res.cp;
        renderEvalBadge();
      }
    });
  }

  function retryPendingReview() {
    if (destroyed || !pendingReview) return;
    const token = invalidateAsync();
    game.undo();
    pendingReview = null;
    hintLevel = 0;
    activeHint = null;
    aiNote = '';
    lastFeedback = { kind: 'retry' };
    renderAll();
    prefetchPlayerTurnEval(token);
  }

  function continueAfterReview() {
    if (destroyed || !pendingReview) return;
    const token = invalidateAsync();
    const { fenBefore, playedMove, beforeEval, afterEval, analysis, ply } = pendingReview;
    pendingReview = null;
    lastFeedback = { kind: 'player', fenBefore, playedMove, beforeEval, afterEval, analysis, ply };
    pushLogEntry('coach', profile.continueNote);
    renderAll();
    runBotTurn(token);
  }

  function undoToPreviousPlayerTurn() {
    if (destroyed || busy || finished) return;
    if (pendingReview) {
      retryPendingReview();
      return;
    }
    if (game.history().length <= minUndoPly) return;

    const token = invalidateAsync();
    // Undo bot move if it's currently player's turn and above minUndoPly
    if (game.turn() === playerColor && game.history().length > minUndoPly) {
      game.undo();
    }
    // Undo player's move as well if still above minUndoPly and now not player's turn
    if (game.turn() !== playerColor && game.history().length > minUndoPly) {
      game.undo();
    }
    // If we landed on bot's turn (happens if bot started first and we undid back to startFen), trigger bot!
    hintLevel = 0;
    activeHint = null;
    aiNote = '';
    lastEvalCp = null;

    if (game.turn() !== playerColor && !game.isGameOver()) {
      lastFeedback = { kind: 'start', isBotTurn: true };
      renderAll();
      runBotTurn(token);
      return;
    }

    lastFeedback = { kind: 'undo' };
    renderAll();
    prefetchPlayerTurnEval(token);
  }

  function restartFromOpeningPosition() {
    if (destroyed) return;
    const token = invalidateAsync();
    const built = buildInitialGame(startFen, initialMovesSnapshot);
    game = built.game;
    basePly = built.basePly;
    busy = false;
    busyKind = '';
    busyLabel = '';
    finished = false;
    gameResult = null;
    hintLevel = 0;
    hintLoading = false;
    activeHint = null;
    pendingPromotion = null;
    pendingReview = null;
    lastEvalCp = null;
    aiNote = '';
    aiLoading = false;
    coachLog = [];

    const endInfo = getGameResultInfo(game, playerColor);
    if (endInfo) {
      finished = true;
      gameResult = endInfo;
      renderAll();
      return;
    }

    const botStarts = game.turn() !== playerColor;
    lastFeedback = { kind: 'start', isBotTurn: botStarts };
    renderAll();

    if (botStarts) {
      runBotTurn(token);
    } else {
      prefetchPlayerTurnEval(token);
    }
  }

  async function requestProgressiveHint() {
    if (!canPlayerMoveNow() || hintLoading) return;
    const targetFen = game.fen();
    const movePly = game.history().length;
    const nextLevel = Math.min(3, hintLevel + 1);
    const token = opToken;

    let ev = evalCache.get(targetFen) || null;
    if (!ev) {
      hintLoading = true;
      renderFeedbackCard();
      renderControlsAndStatus();
      ev = await getObjectiveEval(targetFen);
      if (destroyed || token !== opToken || game.fen() !== targetFen) return;
      hintLoading = false;
    }

    let bestUci = ev?.move;
    if (!bestUci || bestUci === '(none)') {
      const legal = game.moves({ verbose: true });
      if (legal.length) bestUci = legal[0].from + legal[0].to + (legal[0].promotion || '');
    }
    if (!bestUci) {
      renderAll();
      return;
    }

    const built = buildContinuationHint({
      fenBefore: targetFen,
      bestMoveUci: bestUci,
      level: nextLevel,
      teacher,
      entry,
      notationMode,
      ply: movePly
    });

    if (built) {
      hintLevel = nextLevel;
      activeHint = built;
      if (ev && typeof ev.cp === 'number') lastEvalCp = ev.cp;
    }
    renderAll();
  }

  async function requestOptionalOllama() {
    if (destroyed || aiLoading) return;
    const token = opToken;
    let targetFen = game.fen();
    let targetUci = '';
    let recentMoves = game.history().slice(-8).join(' ');

    if (pendingReview) {
      targetFen = pendingReview.fenBefore;
      targetUci = pendingReview.analysis.bestMoveObj?.lan || pendingReview.playedMove.lan;
    } else {
      const hist = game.history({ verbose: true });
      const last = hist.at(-1);
      if (last) {
        targetFen = last.before;
        targetUci = last.lan;
        recentMoves = hist.slice(-9, -1).map(m => m.san).join(' ');
      } else {
        const ev = await getObjectiveEval(targetFen);
        if (destroyed || token !== opToken) return;
        targetUci = ev?.move || '';
      }
    }

    if (!window.coach || typeof window.coach.explain !== 'function') {
      aiNote = 'Ollama local não está conectado neste ambiente. Todo o ensino ativo do professor e as avaliações do Stockfish funcionam 100% offline.';
      renderControlsAndStatus();
      return;
    }

    if (!targetUci) {
      aiNote = 'Faça um lance ou peça uma dica para gerar contexto adicional para a IA local.';
      renderControlsAndStatus();
      return;
    }

    aiLoading = true;
    aiNote = '';
    renderControlsAndStatus();

    try {
      const raw = await window.coach.explain(targetFen, recentMoves, targetUci);
      if (destroyed || token !== opToken) return;
      aiNote = String(raw || '').trim() || 'Explicação adicional concluída.';
    } catch {
      if (destroyed || token !== opToken) return;
      aiNote = 'Ollama local não está ativo agora. O professor continua ensinando normalmente 100% offline.';
    } finally {
      if (!destroyed && token === opToken) {
        aiLoading = false;
        renderControlsAndStatus();
      }
    }
  }

  function setNotationMode(nextMode) {
    const normalized = normalizeNotationMode(nextMode);
    if (normalized === notationMode) return;
    notationMode = normalized;

    // Reformat active analysis/feedback/hint cleanly in the new notation mode
    if (pendingReview) {
      pendingReview.analysis = analyzeContinuationPlayerMove({
        fenBefore: pendingReview.fenBefore,
        playedMove: pendingReview.playedMove,
        beforeEval: pendingReview.beforeEval,
        afterEval: pendingReview.afterEval,
        teacher,
        entry,
        notationMode,
        ply: pendingReview.ply
      });
    }
    if (lastFeedback.kind === 'player' && lastFeedback.playedMove) {
      lastFeedback.analysis = analyzeContinuationPlayerMove({
        fenBefore: lastFeedback.fenBefore,
        playedMove: lastFeedback.playedMove,
        beforeEval: lastFeedback.beforeEval,
        afterEval: lastFeedback.afterEval,
        teacher,
        entry,
        notationMode,
        ply: lastFeedback.ply
      });
    } else if (lastFeedback.kind === 'bot' && lastFeedback.botMove) {
      lastFeedback.botAnalysis = analyzeContinuationOpponentMove({
        fenBefore: lastFeedback.fenBefore,
        botMove: lastFeedback.botMove,
        playerColor,
        teacher,
        entry,
        notationMode,
        ply: lastFeedback.ply
      });
    }
    if (hintLevel > 0 && activeHint) {
      const ev = evalCache.get(game.fen());
      if (ev?.move) {
        activeHint = buildContinuationHint({
          fenBefore: game.fen(),
          bestMoveUci: ev.move,
          level: hintLevel,
          teacher,
          entry,
          notationMode,
          ply: game.history().length
        });
      }
    }
    renderAll();
  }

  function handleKeyDown(e) {
    if (destroyed) return;
    if (e.key === 'Escape' && pendingPromotion) {
      e.preventDefault();
      pendingPromotion = null;
      renderControlsAndStatus();
      syncBoard();
    } else if ((e.key === 'r' || e.key === 'R') && pendingReview && document.activeElement?.tagName !== 'INPUT') {
      e.preventDefault();
      retryPendingReview();
    }
  }

  // Bind UI events
  el('mentorContBackLesson').onclick = () => {
    destroy();
    onBackToLesson();
  };
  el('mentorContDifficulty').onchange = (e) => {
    difficulty = getDifficultyPreset(e.target.value, teacher);
  };
  el('mentorContRetry').onclick = retryPendingReview;
  el('mentorContContinue').onclick = continueAfterReview;
  el('mentorContCompare').onclick = () => {
    if (!pendingReview) return;
    pendingReview.previewMode = pendingReview.previewMode === 'compare' ? 'played' : 'compare';
    renderFeedbackCard();
    syncBoard();
  };
  el('mentorContShowThreat').onclick = () => {
    if (!pendingReview) return;
    pendingReview.previewMode = pendingReview.previewMode === 'threat' ? 'played' : 'threat';
    renderFeedbackCard();
    syncBoard();
  };
  el('mentorContHint').onclick = requestProgressiveHint;
  el('mentorContUndo').onclick = undoToPreviousPlayerTurn;
  el('mentorContRestart').onclick = restartFromOpeningPosition;
  el('mentorContAiExplain').onclick = requestOptionalOllama;
  el('mentorContPlayAgain').onclick = restartFromOpeningPosition;
  el('mentorContEndBack').onclick = () => {
    destroy();
    onBackToLesson();
  };
  el('mentorContEndExplorer').onclick = () => {
    destroy();
    onBackToExplorer();
  };

  for (const btn of container.querySelectorAll('#mentorContPromote [data-promo]')) {
    btn.onclick = () => {
      if (!pendingPromotion) return;
      const { from, to } = pendingPromotion;
      const promo = btn.getAttribute('data-promo') || 'q';
      pendingPromotion = null;
      commitPlayerMove(from, to, promo);
    };
  }
  el('mentorContPromoteCancel').onclick = () => {
    pendingPromotion = null;
    renderControlsAndStatus();
    syncBoard();
  };

  window.addEventListener('keydown', handleKeyDown);

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    invalidateAsync();
    window.removeEventListener('keydown', handleKeyDown);
    if (board) {
      try { board.destroy(); } catch {}
      board = null;
    }
    evalCache.clear();
    inflightEvals.clear();
  }

  // Kick off initial state
  const initialEnd = getGameResultInfo(game, playerColor);
  if (initialEnd) {
    finished = true;
    gameResult = initialEnd;
    renderAll();
  } else {
    const startToken = opToken;
    renderAll();
    if (game.turn() !== playerColor) {
      runBotTurn(startToken);
    } else {
      prefetchPlayerTurnEval(startToken);
    }
  }

  return {
    destroy,
    setNotationMode,
    getFen: () => game.fen(),
    getLastMove: () => game.history({ verbose: true }).at(-1) || null,
    getStateSnapshot: () => ({
      fen: game.fen(),
      startFen,
      playerColor,
      teacherId: teacher?.id || 'clara',
      turn: game.turn(),
      finished,
      busy,
      pendingReview: Boolean(pendingReview),
      pendingPromotion: Boolean(pendingPromotion),
      continuationPlies: getContinuationPlyCount(),
      lastEvalCp
    })
  };
}
