import { playBoardSound } from './board-audio.mjs';
import { compareMoves } from './compare-moves.mjs';
import { Chess } from './node_modules/chess.js/dist/esm/chess.js';
import { Chessground } from './node_modules/@lichess-org/chessground/dist/chessground.js';
import book from './openings.json' with { type: 'json' };
import { evaluate, classify } from './analysis.mjs';
import { summary, graph, formatEvaluation, materialBalance } from './metrics.mjs';
import { grades, icon, compare } from './report.mjs';
import { markKings } from './marks.mjs';
import { recordStudyActivity, recommendPostGameAction, explainMoveForBeginner } from './study.mjs';
import { openVariationExplorer } from './variation.mjs';

const cache = new Map();
const $ = id => document.getElementById(id);
const STANDARD_START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';
const isStandardStartFen = fen => String(fen || '').trim().split(/\s+/).slice(0, 4).join(' ') === STANDARD_START_FEN;

function neutralStartEval() {
  return {
    value: '—',
    shortValue: '',
    label: 'Posição inicial',
    compact: 'Neutro',
    tone: 'even',
    edge: 50,
    numeric: false,
    pending: false,
    terminal: false,
    neutralStart: true
  };
}

function formatBarEval(score, evalInfo, { checkmate = false, draw = false, turn = 'w' } = {}) {
  if (evalInfo.neutralStart || evalInfo.pending) return { text: '', side: 'none' };
  if (checkmate) return { text: 'Mate', side: turn === 'b' ? 'white' : 'black' };
  if (draw) return { text: '0,0', side: 'white' };
  const cp = typeof score === 'number' ? score : score?.cp;
  if (!Number.isFinite(cp)) return { text: '', side: 'none' };
  if (Math.abs(cp) > 9000) return { text: cp > 0 ? '+M' : '-M', side: cp > 0 ? 'white' : 'black' };
  const tenths = Math.round(Math.abs(cp) / 10);
  if (tenths === 0) return { text: '0,0', side: cp < 0 ? 'black' : 'white' };
  const whiteBetter = cp > 0;
  return {
    text: (whiteBetter ? '+' : '-') + (tenths / 10).toFixed(1).replace('.', ','),
    side: whiteBetter ? 'white' : 'black'
  };
}

export async function review(entry) {
  const { pgn, side } = entry;
  const game = new Chess();
  game.loadPgn(pgn);
  const moves = game.history({ verbose: true }), positions = [moves[0]?.before || game.fen(), ...moves.map(m => m.after)];
  const them = side === 'w' ? 'b' : 'w';
  const ending = game.isDraw() || entry.score === .5 ? 'draw' : game.isCheckmate() ? (game.turn() === 'w' ? 'b' : 'w') : entry.score === 1 ? side : entry.score === 0 ? them : '';
  const modal = $('modal'), panel = $('content');
  panel.innerHTML = `<div class="review-head" id="reviewHead"><h2 id="outcome"></h2><span id="progress"></span><button type="button" id="explorePosition" class="explore-pos-btn" aria-label="Explorar posição atual em tabuleiro jogável"><svg aria-hidden="true" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg><span>Explorar posição</span></button></div>
    <div id="reviewGrid"><div class="stage"><div id="line"></div><div class="review-board-frame"><div id="position"><div class="practice" id="replay"></div><span id="badge"></span><div id="balance" role="img" aria-label="Barra de avaliação" data-orientation="${side === 'w' ? 'white' : 'black'}" data-leader="none" data-end="none"><span id="reviewEvalValue" class="review-eval-value" hidden></span></div></div></div>
    <div id="advantageBar" class="advantage-bar" aria-live="polite">
      <div id="stockfishMetric" class="adv-card adv-eval" data-tone="pending">
        <span class="adv-kicker" id="stockfishKicker">Stockfish · peões</span>
        <div class="adv-main"><strong class="adv-value" id="stockfishValue">—</strong><span class="adv-label" id="stockfishLabel">Análise pendente</span></div>
      </div>
      <div id="materialMetric" class="adv-card adv-material" data-tone="even">
        <span class="adv-kicker" id="materialKicker">Material · pts</span>
        <div class="adv-main"><strong class="adv-value" id="materialValue">0</strong><span class="adv-label" id="materialLabel">Igual</span></div>
      </div>
    </div>
    <div class="curve-wrap"><div id="curve" title="Clique para ir ao lance"></div><div id="curveTip" class="curve-tip" hidden></div></div></div>
    <div class="insight"><div id="tabs"><button data-pane="grade">Resumo</button><button data-pane="walk">Lances</button><button data-pane="numbers">Estatísticas</button></div>
    <div id="grade"><div id="scores"></div><div id="classes"></div><button class="primary" id="begin">Rever a partida →</button><div id="postGameStudy" class="post-game-study" hidden></div></div>
    <div id="numbers" hidden></div><div id="walk" hidden>
    <div class="review-head"><strong id="verdict"></strong><span id="eval"></span></div>
    <div id="reason"></div><div id="suggest"></div><div id="walkTip" class="walk-tip"></div><div id="compareMoves" class="controls"></div>
    <div class="controls"><button id="first" title="Início">|‹</button><button id="back" title="Anterior">←</button><button id="step" title="Próximo">→</button><button id="last" title="Fim">›|</button></div>
    <div class="controls"><button id="worst">Maior erro</button><button id="mistake">Próximo erro</button></div><div class="controls walk-bridge"><button id="retry" class="primary">Refazer este lance</button><button type="button" id="walkOpenTeacher">Ver com professor</button></div><div id="notation"></div></div></div></div>`;
  $('outcome').textContent = (ending === 'draw' ? 'Empate' : !ending ? 'Revisão' : ending === side ? 'Vitória' : 'Derrota') + (game.isCheckmate() ? ' por xeque-mate' : game.isStalemate() ? ' por afogamento' : game.isThreefoldRepetition() ? ' por repetição' : game.isInsufficientMaterial() ? ' por material insuficiente' : entry.cause ? ' por ' + entry.cause : '');
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  const board = Chessground($('replay'), { orientation: side === 'w' ? 'white' : 'black', viewOnly: true });
  const scores = [], results = [], names = [];
  const hasStandardStart = isStandardStartFen(positions[0]);
  const isNeutralStartPly = i => i === 0 && hasStandardStart;
  const graphScores = () => {
    if (!hasStandardStart || !scores.length) return scores;
    const plotted = scores.slice();
    plotted[0] = { cp: 0 };
    return plotted;
  };
  let index = moves.length, closed = false, previewIndex = null, previewMode = '', hoverPly = null, hoverX = 0;
  let activeTab = 'grade', exploring = false, variationSession = null;
  positions.forEach((fen, i) => names.push(book[fen.split(' ').slice(0, 4).join(' ')] || names[i - 1] || 'Posição inicial'));
  const numericRating = (value, fallback) => {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  const playerRating = numericRating(entry.playerRating, numericRating(localStorage.rating, 800));
  const botRating = numericRating(entry.botRating, 800);
  const isCritical = r => Boolean(r && (r.critical ?? (r.loss >= 50 || r.label === 'Chance perdida')));
  const errorSeverity = r => r ? (r.expectedLoss ?? ((r.loss || 0) / 1000)) : 0;
  const mistakes = () => results.map((r, i) => isCritical(r) && moves[i - 1]?.color === side ? i : 0).filter(Boolean);
  const rival = String(entry.rival || 'Bot').replace(/[^\p{L}0-9 -]/gu, '').slice(0, 20);
  const pct = n => n == null ? '—' : n + '%';
  const row = (title, a, b) => `<div class="duo"><b>${a}</b><span>${title}</span><b>${b}</b></div>`;
  function scorecard() {
    const [a, b] = [side, them].map(c => summary(moves, scores, results, c));
    const teams = row('Jogadores', 'Você', rival);
    const estimate = n => n.rating == null ? '—' : '≈ ' + n.rating + (n.sample < 8 ? '*' : '');
    $('scores').innerHTML = teams + row('Precisão', pct(a.accuracy), pct(b.accuracy)) + row('Rating da partida', estimate(a), estimate(b));
    const short = [a, b].some(t => t.sample > 0 && t.sample < 8);
    if (short) $('scores').insertAdjacentHTML('beforeend', '<small class="provisional">* Estimativa com poucos lances</small>');
    $('classes').innerHTML = compare(a, b);
    $('numbers').innerHTML = teams + ['Abertura', 'Meio-jogo', 'Final'].map((name, i) => row(name, pct(a.phases[i]), pct(b.phases[i]))).join('') +
      row('Lances', a.count, b.count) + row('Capturas', a.captures, b.captures) + row('Xeques', a.checks, b.checks) + row('Fora da teoria', a.sample, b.sample) +
      '<p>* Estimativa pouco confiável com menos de oito lances fora da teoria. Sem esses lances, o rating fica em branco.</p><p>A precisão usa as perdas avaliadas pelo Stockfish. O rating é uma estimativa interna de desempenho e não altera seus pontos. As fases usam os primeiros 8 pares de lances, os 22 seguintes e o restante.</p>';
  }
  function tab(name) {
    if (exploring) return;
    activeTab = name;
    if ($('compareMoves').querySelector('[data-preview]')) show(index);
    for (const button of $('tabs').children) {
      const active = button.dataset.pane === name;
      $(button.dataset.pane).hidden = !active;
      button.setAttribute('aria-pressed', String(active));
    }
  }
  for (const button of $('tabs').children) button.onclick = () => tab(button.dataset.pane);
  $('notation').innerHTML = moves.map((m, i) => `<button data-ply="${i + 1}">${Math.floor(i / 2) + 1}${i % 2 ? '…' : '.'} ${m.san}</button>`).join('');
  tab('grade');
  scorecard();
  $('begin').onclick = () => { tab('walk'); show(mistakes()[0] || 1); };
  $('classes').onclick = e => {
    const label = e.target.closest('button')?.dataset.label;
    const col = e.target.closest('b');
    const selected = col?.textContent > 0 ? (col === col.parentElement.firstElementChild ? side : them) : null;
    const hits = results.flatMap((r, i) => r?.label === label && (!selected || moves[i - 1].color === selected) ? [i] : []);
    if (hits.length) {
      const own = hits.filter(i => moves[i - 1].color === side);
      const targets = own.length ? own : hits;
      tab('walk'); show(targets.find(i => i > index) || targets[0]);
    }
  };
  $('notation').onclick = e => { const b = e.target.closest('button'); if (b) show(Number(b.dataset.ply)); };
  function positionState(i, posObj) {
    const safeIdx = Math.max(0, Math.min(i, positions.length - 1));
    const fen = positions[safeIdx];
    const pos = posObj || new Chess(fen);
    const checkmate = pos.isCheckmate();
    const draw = pos.isDraw() || (safeIdx === moves.length && game.isDraw());
    const evalInfo = isNeutralStartPly(safeIdx)
      ? neutralStartEval()
      : formatEvaluation(scores[safeIdx], { checkmate, turn: pos.turn(), draw });
    const barEval = formatBarEval(scores[safeIdx], evalInfo, { checkmate, draw, turn: pos.turn() });
    return {
      pos,
      evalInfo,
      barEval,
      material: materialBalance(fen)
    };
  }
  function formatStepEval(i, currInfo, isPreviewBefore) {
    if (currInfo.neutralStart) return '';
    if (currInfo.pending) return 'Análise pendente';
    if (currInfo.terminal) return currInfo.compact;
    if (!isPreviewBefore && i > 0 && !isNeutralStartPly(i - 1) && results[i] && scores[i - 1]) {
      const prevPos = new Chess(positions[i - 1]);
      const prevInfo = formatEvaluation(scores[i - 1], {
        checkmate: prevPos.isCheckmate(),
        turn: prevPos.turn(),
        draw: prevPos.isDraw()
      });
      if (!prevInfo.pending && prevInfo.shortValue && currInfo.shortValue && prevInfo.shortValue !== currInfo.shortValue) {
        return `${prevInfo.shortValue} → ${currInfo.shortValue}`;
      }
    }
    return currInfo.shortValue || currInfo.label;
  }
  function renderAdvantage(i, { posObj = null, mode = '' } = {}) {
    const safeIdx = Math.max(0, Math.min(i, positions.length - 1));
    const { evalInfo, barEval, material } = positionState(safeIdx, posObj);
    const balance = $('balance');
    const evalValue = $('reviewEvalValue');
    const isWhiteBottom = side === 'w';
    const barEnd = barEval.side === 'none'
      ? 'none'
      : ((barEval.side === 'white') === isWhiteBottom ? 'bottom' : 'top');
    balance.style.setProperty('--edge', evalInfo.edge + '%');
    balance.classList.toggle('pending', evalInfo.pending);
    balance.dataset.orientation = isWhiteBottom ? 'white' : 'black';
    balance.dataset.leader = barEval.side;
    balance.dataset.end = barEnd;
    if (evalValue) {
      evalValue.textContent = barEval.text;
      evalValue.hidden = !barEval.text;
    }
    const balanceTitle = evalInfo.neutralStart
      ? 'Posição inicial · avaliação neutra'
      : `Avaliação Stockfish: ${evalInfo.value} · ${evalInfo.label}`;
    balance.title = balanceTitle;
    balance.setAttribute('aria-label', balanceTitle);
    const bar = $('advantageBar');
    if (mode === 'before') bar.dataset.preview = 'before';
    else delete bar.dataset.preview;
    $('stockfishMetric').dataset.tone = evalInfo.tone;
    $('stockfishMetric').title = balanceTitle;
    $('stockfishKicker').textContent = mode === 'before' ? 'Stockfish · antes do lance' : 'Stockfish · peões';
    $('stockfishValue').textContent = evalInfo.value;
    $('stockfishLabel').textContent = evalInfo.label;
    $('materialMetric').dataset.tone = material.tone;
    $('materialMetric').title = material.title;
    $('materialKicker').textContent = mode === 'before' ? 'Material · antes' : 'Material · pts';
    $('materialValue').textContent = material.value;
    $('materialLabel').textContent = material.label;
    $('curve').style.setProperty('--cursor', 100 * safeIdx / Math.max(1, moves.length) + '%');
    return { evalInfo, barEval, material };
  }
  function updateCurveTip(ply, localX) {
    const curve = $('curve'), tip = $('curveTip');
    if (!curve || !tip) return;
    const width = Math.max(1, curve.clientWidth);
    const clampedMouse = Math.max(0, Math.min(width, localX));
    const { evalInfo, material } = positionState(ply);
    const mv = moves[ply - 1];
    const moveLabel = mv ? `${Math.ceil(ply / 2)}${mv.color === 'w' ? '. ' : '… '}${mv.san}` : 'Início';
    const matText = material.diff === 0 ? '' : ` · Mat ${material.value}`;
    tip.textContent = `${moveLabel} · ${evalInfo.compact}${matText}`;
    tip.hidden = false;
    const halfTip = Math.min(width / 2, (tip.offsetWidth || 140) / 2);
    const tipX = Math.max(halfTip, Math.min(width - halfTip, clampedMouse));
    tip.style.setProperty('--tip-x', tipX + 'px');
    curve.style.setProperty('--hover', (100 * ply / Math.max(1, moves.length)) + '%');
    curve.classList.add('hovering');
  }
  function show(i) {
    if (exploring || closed) return;
    const previousIndex = index;
    index = Math.max(0, Math.min(i, moves.length));
    if (index > 0 && index !== previousIndex) playBoardSound(moves[index - 1]);
    previewIndex = null;
    previewMode = '';
    const current = $('notation').children[index - 1];
    $('notation').querySelector('.active')?.classList.remove('active');
    if (current) {
      current.classList.add('active');
      if (!$('walk').hidden) $('notation').scrollTop = Math.max(0, current.offsetTop - 52);
    }
    const m = moves[index - 1], r = results[index], score = scores[index]?.cp;
    $('retry').disabled = !r || m.color !== side || scores[index - 1]?.move === m.lan;
    $('curve').innerHTML = graph(graphScores(), moves.length);
    const pos = new Chess(positions[index]);
    board.set({ fen: positions[index], turnColor: pos.turn() === 'w' ? 'white' : 'black', check: pos.inCheck(), lastMove: m ? [m.from, m.to] : undefined });
    markKings($('replay'), positions[index], index === moves.length ? ending : '');
    const badge = $('badge');
    badge.hidden = !r;
    if (r) {
      const x = m.to.charCodeAt(0) - 97, y = 8 - Number(m.to[1]);
      badge.style.left = ((side === 'w' ? x : 7 - x) + .91) * 12.5 + '%';
      badge.style.top = ((side === 'w' ? y : 7 - y) + .1) * 12.5 + '%';
      badge.innerHTML = icon(r.label);
      badge.title = grades[r.label][2];
      badge.hidden = index === moves.length && !!ending && m.piece === 'k';
    }
    const { evalInfo } = renderAdvantage(index, { posObj: pos });
    $('line').textContent = names[index];
    $('verdict').textContent = m ? Math.ceil(index / 2) + (m.color === 'w' ? '. ' : '… ') + m.san + ' · ' + (r ? grades[r.label][2] : 'Analisando…') : 'Posição inicial';
    $('verdict').style.color = r ? 'color-mix(in srgb, ' + grades[r.label][1] + ' 68%, white)' : 'white';
    $('eval').textContent = formatStepEval(index, evalInfo, false);
    const preserveReason = Boolean(r?.reason && (r.forced || r.label === 'Grande lance' || r.label === 'Genial'));
    $('reason').textContent = r?.reason || '';
    if (!preserveReason) {
      if (m?.san.endsWith('#')) {
        $('reason').textContent = 'Xeque-mate. O rei não tem como escapar, bloquear o ataque ou capturar a peça atacante.';
      } else if (isCritical(r) && scores[index]?.move) {
        const reply = new Chess(m.after).move(scores[index].move);
        const piece = { p: 'peão', n: 'cavalo', b: 'bispo', r: 'torre', q: 'dama' };
        if (reply.san.endsWith('#')) $('reason').textContent = 'O adversário pode dar mate imediato com ' + reply.san + '.';
        else if (reply.captured) $('reason').textContent = 'Com ' + reply.san + ', o adversário captura ' + (reply.captured === 'q' || reply.captured === 'r' ? 'uma ' : 'um ') + piece[reply.captured] + '.';
        else if (reply.san.endsWith('+')) $('reason').textContent = 'A resposta ' + reply.san + ' dá xeque e força uma defesa.';
      }
    }
    $('suggest').textContent = '';
    compareMoves(board, m, null);
    let alt = null;
    let reply = null;
    if (r && scores[index - 1]?.move && scores[index - 1].move !== m.lan) {
      alt = new Chess(m.before).move(scores[index - 1].move);
      reply = scores[index]?.move ? new Chess(m.after).move(scores[index].move) : null;
      compareMoves(board, m, alt, reply, () => show(index));
      const [compareBtn, replyBtn] = $('compareMoves').children;
      if (compareBtn) {
        compareBtn.addEventListener('click', () => {
          previewIndex = Math.max(0, index - 1);
          previewMode = 'before';
          const { evalInfo: beforeInfo } = renderAdvantage(previewIndex, { mode: 'before' });
          $('eval').textContent = formatStepEval(previewIndex, beforeInfo, true);
        });
      }
      if (replyBtn) {
        replyBtn.addEventListener('click', () => {
          previewIndex = index;
          previewMode = 'reply';
          const { evalInfo: afterInfo } = renderAdvantage(previewIndex, { mode: 'reply' });
          $('eval').textContent = formatStepEval(previewIndex, afterInfo, false);
        });
      }
      $('suggest').textContent = 'Melhor opção · ' + alt.san + '  (' + alt.from + ' → ' + alt.to + ')';
    } else if (r && scores[index]?.move && m) {
      reply = new Chess(m.after).move(scores[index].move);
    }
    const walkTip = $('walkTip');
    if (walkTip) {
      const beginner = explainMoveForBeginner({
        move: m,
        result: r,
        currScore: score,
        bestAlt: alt,
        reply,
        isPlayerMove: Boolean(m && m.color === side),
        playerSide: side
      });
      walkTip.replaceChildren();
      const head = document.createElement('strong');
      head.textContent = 'Explicação simples · ' + beginner.headline;
      const body = document.createElement('p');
      body.textContent = beginner.body;
      const evalEl = document.createElement('small');
      evalEl.textContent = beginner.evalNote;
      walkTip.append(head, body, evalEl);
    }
    $('first').disabled = $('back').disabled = index === 0;
    $('last').disabled = $('step').disabled = index === moves.length;
    $('worst').disabled = $('mistake').disabled = !mistakes().length;
  }
  const curvePlyAt = e => {
    const rect = $('curve').getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const ply = moves.length === 0 ? 0 : Math.max(0, Math.min(moves.length, Math.round(localX * moves.length / Math.max(1, rect.width))));
    return { ply, localX };
  };
  $('curve').onclick = e => { tab('walk'); show(curvePlyAt(e).ply); };
  $('curve').onmousemove = e => {
    const { ply, localX } = curvePlyAt(e);
    hoverPly = ply;
    hoverX = localX;
    updateCurveTip(ply, localX);
  };
  $('curve').onmouseleave = () => {
    hoverPly = null;
    $('curve').classList.remove('hovering');
    $('curveTip').hidden = true;
  };
  function openTeacherWithContext(payload) {
    try {
      window.__roqueMentorContext = payload;
      sessionStorage.setItem('roqueMentorContext', JSON.stringify(payload));
    } catch {}
    modal.addEventListener('close', () => {
      document.getElementById('teachers')?.click();
    }, { once: true });
    modal.close();
  }
  $('walkOpenTeacher').onclick = () => {
    const m = moves[index - 1], r = results[index];
    openTeacherWithContext({
      source: 'review-move',
      fen: positions[index],
      beforeFen: index > 0 ? positions[index - 1] : positions[0],
      ply: index,
      playedSan: m?.san || '',
      bestMove: index > 0 ? scores[index - 1]?.move || '' : '',
      label: r?.label || '',
      opening: names[index] || '',
      side,
      rival
    });
  };
  $('retry').onclick = async () => {
    const { practice } = await import('./tactics.mjs');
    if (closed) return;
    const task = [positions[index - 1], scores[index - 1].move, 600, 'Encontre uma opção melhor'];
    modal.addEventListener('close', () => practice([task], 'review'), { once: true });
    modal.close();
  };
  $('first').onclick = () => show(0);
  $('last').onclick = () => show(moves.length);
  $('back').onclick = () => show(index - 1);
  $('step').onclick = () => show(index + 1);
  $('mistake').onclick = () => show(mistakes().find(i => i > index) || mistakes()[0]);
  $('worst').onclick = () => show(mistakes().sort((a, b) => (errorSeverity(results[b]) - errorSeverity(results[a])) || ((results[b]?.loss || 0) - (results[a]?.loss || 0)))[0]);
  $('explorePosition').onclick = () => {
    if (closed || exploring) return;
    const returnIndex = index;
    const returnTab = activeTab;
    const viewedIndex = previewMode === 'before' && previewIndex !== null ? previewIndex : index;
    const viewedFen = positions[viewedIndex];
    const viewedMove = viewedIndex > 0 ? moves[viewedIndex - 1] : null;
    const initialScore = scores[viewedIndex] ? { ...scores[viewedIndex] } : null;

    hoverPly = null;
    $('curve')?.classList.remove('hovering');
    if ($('curveTip')) $('curveTip').hidden = true;

    exploring = true;
    $('reviewHead').hidden = true;
    $('reviewGrid').hidden = true;
    modal.scrollTop = 0;

    variationSession = openVariationExplorer({
      container: panel,
      baseFen: viewedFen,
      orientation: side === 'w' ? 'white' : 'black',
      originPly: viewedIndex,
      originMove: viewedMove,
      originOpening: names[viewedIndex] || '',
      originLastMove: viewedMove ? [viewedMove.from, viewedMove.to] : undefined,
      initialScore,
      onReturn() {
        variationSession = null;
        exploring = false;
        if (closed) return;
        $('reviewHead').hidden = false;
        $('reviewGrid').hidden = false;
        tab(returnTab);
        show(returnIndex);
        modal.scrollTop = 0;
        requestAnimationFrame(() => {
          if (!closed) board.redrawAll();
        });
        $('explorePosition')?.focus();
      }
    });
  };
  const keydown = e => {
    if (exploring) return;
    const id = { ArrowLeft: 'back', ArrowRight: 'step', Home: 'first', End: 'last' }[e.key];
    if (id) { tab('walk'); e.preventDefault(); $(id).click(); }
  };
  window.addEventListener('keydown', keydown);
  modal.addEventListener('close', () => {
    closed = true;
    exploring = false;
    variationSession?.destroy();
    variationSession = null;
    window.removeEventListener('keydown', keydown);
    board.destroy();
  }, { once: true });
  show(index);
  try {
    for (const [i, fen] of positions.entries()) {
      $('progress').textContent = 'Analisando · ' + i + '/' + moves.length;
      if (i === moves.length && game.isDraw()) scores[i] = { cp: 0, move: '' };
      else {
        scores[i] = cache.get(fen) || await evaluate(fen);
        cache.set(fen, scores[i]);
      }
      if (closed) return;
      if (i) {
        const moveRating = moves[i - 1].color === side ? playerRating : botRating;
        results[i] = classify(moves[i - 1], scores[i - 1], scores[i], scores[i - 2], moveRating);
        // Confirm large swings before using them as training examples.
        if (results[i].expectedLoss >= 0.10 && scores[i].move && !scores[i].verified) {
          const deeper = await evaluate(fen, 17).catch(() => null);
          if (closed) return;
          if (deeper) {
            scores[i] = { ...deeper, verified: true };
            cache.set(fen, scores[i]);
            results[i] = classify(moves[i - 1], scores[i - 1], scores[i], scores[i - 2], moveRating);
          }
        }
        $('notation').children[i - 1].innerHTML += ' ' + icon(results[i].label);
        scorecard();
      }
      if (!exploring) {
        if (!$('compareMoves').querySelector('[data-preview]')) show(index);
        else if (previewIndex !== null) {
          $('curve').innerHTML = graph(graphScores(), moves.length);
          const { evalInfo: prevEval } = renderAdvantage(previewIndex, { mode: previewMode });
          $('eval').textContent = formatStepEval(previewIndex, prevEval, previewMode === 'before');
        }
        if (hoverPly !== null) updateCurveTip(hoverPly, hoverX);
      }
    }
    const mine = summary(moves, scores, results, side);
    entry.accuracy = mine.accuracy;
    entry.opening = names.at(-1);
    const gameMistakes = mistakes();
    entry.insights = { phases: mine.phases, counts: mine.counts, mistakes: gameMistakes.length, count: mine.count };
    const queue = JSON.parse(localStorage.missed || '{}');
    const gameTasks = [];
    for (const i of gameMistakes) {
      const task = [positions[i - 1], scores[i - 1].move, 600, 'Revisão · ' + results[i].label];
      queue[positions[i - 1]] = task;
      gameTasks.push(task);
    }
    const saved = Object.fromEntries(Object.entries(queue).slice(-250));
    localStorage.missed = JSON.stringify(saved);
    const records = JSON.parse(localStorage.intervals || '{}');
    localStorage.intervals = JSON.stringify(Object.fromEntries(Object.entries(records).filter(([key]) => saved[key])));
    window.dispatchEvent(new Event('reviewed'));
    recordStudyActivity('review', { accuracy: mine.accuracy, mistakes: gameMistakes.length, opening: entry.opening });
    $('progress').textContent = 'Concluída · ' + gameMistakes.length + ' a rever';

    const bridge = $('postGameStudy');
    if (bridge && !closed) {
      const rec = recommendPostGameAction({
        phases: mine.phases,
        mistakesCount: gameMistakes.length,
        accuracy: mine.accuracy,
        opening: entry.opening
      });
      bridge.hidden = false;
      bridge.innerHTML = `
        <div class="post-study-head">
          <span class="eyebrow">Conexão pós-jogo</span>
          <strong>${rec.focusTitle}</strong>
        </div>
        <p>${rec.summaryLine} ${rec.explanation}</p>
        <div class="post-study-actions">
          ${gameTasks.length ? '<button type="button" id="reviewTrainErrors">Treinar erros desta partida</button>' : ''}
          <button type="button" id="reviewOpenLesson">Aula · ${rec.lessonTitle}</button>
          <button type="button" id="reviewOpenTeacher">Conversar com o professor</button>
          <button type="button" id="reviewOpenPlan">Roteiro de hoje</button>
        </div>
      `;
      if (gameTasks.length) {
        $('reviewTrainErrors').onclick = async () => {
          const { practice } = await import('./tactics.mjs');
          modal.addEventListener('close', () => practice(gameTasks, 'review'), { once: true });
          modal.close();
        };
      }
      $('reviewOpenLesson').onclick = async () => {
        const { openAcademy } = await import('./learn.mjs');
        modal.addEventListener('close', () => openAcademy(rec.lessonIndex), { once: true });
        modal.close();
      };
      $('reviewOpenTeacher').onclick = () => {
        const worstIdx = gameMistakes.slice().sort((a, b) => (errorSeverity(results[b]) - errorSeverity(results[a])) || ((results[b]?.loss || 0) - (results[a]?.loss || 0)))[0];
        openTeacherWithContext({
          source: 'review-summary',
          opening: entry.opening || '',
          accuracy: mine.accuracy,
          mistakesCount: gameMistakes.length,
          focusTitle: rec.focusTitle,
          lessonTitle: rec.lessonTitle,
          fen: worstIdx ? positions[worstIdx - 1] : positions.at(-1),
          bestMove: worstIdx ? scores[worstIdx - 1]?.move || '' : '',
          playedSan: worstIdx ? moves[worstIdx - 1]?.san || '' : '',
          side,
          rival
        });
      };
      $('reviewOpenPlan').onclick = () => {
        modal.addEventListener('close', () => window.dispatchEvent(new Event('open-daily-plan')), { once: true });
        modal.close();
      };
    }
  } catch (error) { if (!closed) $('progress').textContent = 'Análise interrompida'; console.error(error); }
}
