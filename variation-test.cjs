const { _electron } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function waitForBoardStable(page, selector, minStableFrames = 6) {
  await page.waitForSelector(selector + ' cg-board piece');
  await page.evaluate(async ({ sel, stableTarget }) => {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    const deadline = performance.now() + 8000;
    let prev = null;
    let stable = 0;
    while (performance.now() < deadline) {
      await new Promise(resolve => requestAnimationFrame(resolve));
      const board = document.querySelector(sel + ' cg-board');
      if (!board) {
        prev = null;
        stable = 0;
        continue;
      }
      const rect = board.getBoundingClientRect();
      const pieces = board.querySelectorAll('piece').length;
      const valid = pieces > 0 && rect.width > 50 && rect.height > 50 && Math.abs(rect.width - rect.height) <= 4;
      if (
        valid &&
        prev &&
        Math.abs(rect.x - prev.x) < 0.5 &&
        Math.abs(rect.y - prev.y) < 0.5 &&
        Math.abs(rect.width - prev.width) < 0.5 &&
        Math.abs(rect.height - prev.height) < 0.5
      ) {
        stable++;
        if (stable >= stableTarget) return;
      } else {
        stable = 0;
      }
      prev = valid ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null;
    }
    throw new Error('Tabuleiro não estabilizou a tempo: ' + sel);
  }, { sel: selector, stableTarget: minStableFrames });
}

async function clickSquare(page, selector, square) {
  const board = page.locator(selector + ' cg-board');
  const box = await board.boundingBox();
  assert(box && box.width > 50, 'Tabuleiro sem dimensões válidas: ' + selector);
  const flipped = await page.locator(selector).evaluate(
    el => el.classList.contains('orientation-black') || Boolean(el.querySelector('.orientation-black'))
  );
  const x = (square.charCodeAt(0) - 96.5) / 8;
  const y = (8.5 - Number(square[1])) / 8;
  await page.mouse.click(
    box.x + box.width * (flipped ? 1 - x : x),
    box.y + box.height * (flipped ? 1 - y : y)
  );
}

async function runVariationUnitTests() {
  const { createVariationState } = await import(pathToFileURL(path.join(__dirname, 'variation-state.mjs')).href);
  const { formatVariationEval } = await import(pathToFileURL(path.join(__dirname, 'variation-engine.mjs')).href);
  const notation = await import(pathToFileURL(path.join(__dirname, 'notation.mjs')).href);

  // 1. Lances alternados, desfazer, refazer, ramificação e reset
  const midFen = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  const state = createVariationState(midFen, { orientation: 'white', originPly: 4 });
  assert.equal(state.getSnapshot().turn, 'w');
  assert.equal(state.getSnapshot().canUndo, false);

  const illegal = state.play('a1', 'h8');
  assert.equal(illegal.ok, false);
  assert.equal(state.getSnapshot().moveCount, 0);

  const w1 = state.play('d2', 'd4');
  assert.equal(w1.ok, true);
  assert.equal(w1.move.san, 'd4');
  assert.equal(w1.snapshot.turn, 'b');
  assert.equal(notation.formatMoveText(w1.move, 'beginner'), 'Peão para d4 (3. d4)');

  const b1 = state.play('e5', 'd4');
  assert.equal(b1.ok, true);
  assert.equal(b1.move.san, 'exd4');
  assert.equal(b1.snapshot.turn, 'w');
  assert.equal(notation.formatMoveText(b1.move, 'beginner'), 'Peão da coluna e captura em d4 (3... exd4)');

  const u1 = state.undo();
  assert.equal(u1.changed, true);
  assert.equal(u1.snapshot.cursor, 1);
  assert.equal(u1.snapshot.canRedo, true);
  assert.equal(u1.snapshot.turn, 'b');

  const r1 = state.redo();
  assert.equal(r1.changed, true);
  assert.equal(r1.snapshot.cursor, 2);
  assert.equal(r1.snapshot.canRedo, false);

  // Ramificar nova sequência após desfazer
  state.undo();
  const altB1 = state.play('d7', 'd6');
  assert.equal(altB1.ok, true);
  assert.equal(altB1.snapshot.moveCount, 2);
  assert.equal(altB1.snapshot.moves[1].san, 'd6');

  // Inverter orientação
  assert.equal(state.flipOrientation().orientation, 'black');
  assert.equal(state.flipOrientation().orientation, 'white');

  // Resetar para posição original
  const rst = state.reset();
  assert.equal(rst.changed, true);
  assert.equal(rst.snapshot.moveCount, 0);
  assert.equal(rst.snapshot.fen, midFen);

  // 2. Promoção selecionável (subpromoção para Cavalo)
  const promoState = createVariationState('7k/3P4/8/8/8/8/8/4K3 w - - 0 40');
  assert.equal(promoState.needsPromotion('d7', 'd8'), true);
  assert.deepEqual(promoState.getSnapshot().dests.get('d7'), ['d8']);
  const knightPromo = promoState.play('d7', 'd8', 'n');
  assert.equal(knightPromo.ok, true);
  assert.equal(knightPromo.move.san, 'd8=N');
  assert.equal(notation.formatMoveText(knightPromo.move, 'beginner'), 'Peão para d8 e promove para Cavalo (40. d8=N)');

  // 3. Xeque-mate
  const mateState = createVariationState('r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4');
  const mateRes = mateState.play('h5', 'f7');
  assert.equal(mateRes.ok, true);
  assert.equal(mateRes.snapshot.isCheckmate, true);
  assert.equal(mateRes.snapshot.ending, 'w');
  assert.equal(formatVariationEval(null, mateRes.snapshot).value, 'Mate');

  // 4. Afogamento (empate)
  const staleState = createVariationState('7k/5K2/4Q3/8/8/8/8/8 w - - 0 1');
  const staleRes = staleState.play('e6', 'g6');
  assert.equal(staleRes.ok, true);
  assert.equal(staleRes.snapshot.isStalemate, true);
  assert.equal(staleRes.snapshot.isDraw, true);
  assert.equal(staleRes.snapshot.ending, 'draw');
  assert.match(formatVariationEval(null, staleRes.snapshot).label, /afogamento/i);

  // 5. Repetição tripla dentro da variação
  const repState = createVariationState('4k3/8/8/8/8/8/8/4K2R w - - 0 1');
  for (const [f, t] of [['e1', 'd1'], ['e8', 'd8'], ['d1', 'e1'], ['d8', 'e8'], ['e1', 'd1'], ['e8', 'd8'], ['d1', 'e1'], ['d8', 'e8']]) {
    assert.equal(repState.play(f, t).ok, true);
  }
  assert.equal(repState.getSnapshot().isThreefoldRepetition, true);
  assert.equal(repState.getSnapshot().isDraw, true);
  assert.equal(repState.getSnapshot().endingReason, 'repetition');

  // 6. Material insuficiente
  const insState = createVariationState('4k3/8/8/8/8/8/4r3/4K3 w - - 0 1');
  const insRes = insState.play('e1', 'e2');
  assert.equal(insRes.ok, true);
  assert.equal(insRes.snapshot.isInsufficientMaterial, true);
  assert.equal(insRes.snapshot.ending, 'draw');
}

async function openKnownReview(page, entry) {
  await page.evaluate((payload) => {
    const content = document.getElementById('content');
    if (content) content.innerHTML = '';
    import('./replay.mjs').then(({ review }) => {
      review(payload);
    });
  }, entry);
  await page.waitForFunction(() => Boolean(document.getElementById('modal')?.open && document.getElementById('reviewGrid')));
}

async function run() {
  await runVariationUnitTests();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'roque-variation-'));
  const app = await _electron.launch({
    executablePath: process.env.ROQUE_BIN,
    args: ['--user-data-dir=' + profile, ...(process.env.ROQUE_BIN ? [] : ['.'])]
  });

  try {
    const p = await app.firstWindow();
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('dialog', d => d.accept());
    p.setDefaultTimeout(15000);

    await p.waitForSelector('#homeView', { state: 'visible' });

    // 1. Abrir revisão de PGN conhecido e validar botão "Explorar posição" já visível durante a análise
    const knownPgn = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. d3 Nf6';
    await openKnownReview(p, { pgn: knownPgn, side: 'w', rival: 'Teste' });

    await p.waitForSelector('#explorePosition', { state: 'visible' });
    assert.equal(await p.locator('#explorePosition').isVisible(), true, 'Botão Explorar posição deve estar visível imediatamente durante a análise');
    assert.match(await p.textContent('#explorePosition'), /Explorar posição/);

    // 2. Navegar até ply intermediário (ply 4: 2... Nc6) na aba Lances
    await p.click('#tabs [data-pane="walk"]');
    await p.click('#notation button[data-ply="4"]');
    await p.waitForFunction(() => document.querySelector('#notation button.active')?.dataset.ply === '4');
    assert.match(await p.textContent('#verdict'), /Nc6/);
    assert.equal(await p.locator('#explorePosition').isVisible(), true, 'Botão Explorar posição deve continuar visível na aba Lances');

    // 3. Abrir camada "Explorar posição" a partir do ply 4
    await p.click('#explorePosition');
    await p.waitForSelector('#variationLayer', { state: 'visible' });
    await p.waitForSelector('#reviewGrid', { state: 'hidden' });
    await waitForBoardStable(p, '#varBoard');

    assert.equal(await p.locator('#varBackToGame').isVisible(), true, 'Botão Voltar à partida deve estar evidente');
    assert.match(await p.textContent('#varBackToGame'), /Voltar à partida/);
    assert.match(await p.textContent('#varTurnText'), /Vez das Brancas/);
    assert.match(await p.textContent('#varOrientationBadge'), /Vista: Brancas/);
    assert.match(await p.textContent('#varOriginMeta'), /Nc6/);

    // 4. Fazer lances legais alternados (Brancas e Pretas), conferir notação didática e avaliação Stockfish
    await clickSquare(p, '#varBoard', 'd2');
    await clickSquare(p, '#varBoard', 'd4');
    await p.waitForFunction(() => /Vez das Pretas/.test(document.querySelector('#varTurnText')?.textContent || ''));
    assert.match(await p.textContent('#varFocusCard'), /Peão para d4/);
    assert.match(await p.textContent('#varFocusCard'), /3\. d4/);
    assert.match(await p.textContent('#varMoves'), /3\. d4/);

    await p.waitForFunction(() => {
      const card = document.querySelector('#varStockfishMetric');
      const val = document.querySelector('#varStockfishValue')?.textContent || '';
      return card && card.dataset.tone !== 'pending' && val !== '—';
    });

    await clickSquare(p, '#varBoard', 'e5');
    await clickSquare(p, '#varBoard', 'd4');
    await p.waitForFunction(() => /Vez das Brancas/.test(document.querySelector('#varTurnText')?.textContent || ''));
    assert.match(await p.textContent('#varFocusCard'), /captura em d4/);
    assert.match(await p.textContent('#varFocusCard'), /3\.\.\.\s*exd4/);

    await p.waitForFunction(() => {
      const card = document.querySelector('#varStockfishMetric');
      return card && card.dataset.tone !== 'pending';
    });
    assert.match(await p.textContent('#varBestMove'), /Melhor continuação:/);

    // 5. Desfazer, refazer, teclado sem corrida e nova sequência ramificada
    await p.click('#varUndo');
    assert.equal(await p.locator('#varMoves .var-move-btn.active').getAttribute('data-step'), '1');
    assert.equal(await p.locator('#varRedo').isDisabled(), false);

    await p.click('#varRedo');
    assert.equal(await p.locator('#varMoves .var-move-btn.active').getAttribute('data-step'), '2');

    // Setas de teclado atuam na variação, não na revisão oculta
    await p.keyboard.press('ArrowLeft');
    assert.equal(await p.locator('#varMoves .var-move-btn.active').getAttribute('data-step'), '1');

    // Jogar outro lance das Pretas (3... d6) criando nova sequência
    await clickSquare(p, '#varBoard', 'd7');
    await clickSquare(p, '#varBoard', 'd6');
    await p.waitForFunction(() => /Vez das Brancas/.test(document.querySelector('#varTurnText')?.textContent || ''));
    const branchText = await p.textContent('#varMoves');
    assert.match(branchText, /3\.\.\.\s*d6/);
    assert(!/exd4/.test(branchText), 'Ramificação deve substituir a sequência desfeita');

    // Inverter orientação do tabuleiro
    await p.click('#varFlip');
    await p.waitForFunction(() => document.querySelector('#varBoard')?.classList.contains('orientation-black'));
    assert.match(await p.textContent('#varOrientationBadge'), /Vista: Pretas/);
    await p.click('#varFlip');
    await p.waitForFunction(() => document.querySelector('#varBoard')?.classList.contains('orientation-white'));

    // Resetar para nova sequência
    await p.click('#varReset');
    assert.equal(await p.textContent('#varMoveCount'), '0 lances');

    // 6. Voltar à partida preservando exatamente aba (Lances) e ply original (4)
    await p.click('#varBackToGame');
    await p.waitForSelector('#reviewGrid', { state: 'visible' });
    assert.equal(await p.locator('#variationLayer').count(), 0);
    assert.equal(await p.locator('#tabs [data-pane="walk"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await p.locator('#notation button.active').getAttribute('data-ply'), '4');
    assert.match(await p.textContent('#verdict'), /Nc6/);

    // 7. Preservar também aba Resumo (grade) e concluir análise de fundo sem corrida
    await p.click('#tabs [data-pane="grade"]');
    assert.equal(await p.locator('#tabs [data-pane="grade"]').getAttribute('aria-pressed'), 'true');
    await p.click('#explorePosition');
    await p.waitForSelector('#variationLayer', { state: 'visible' });
    await waitForBoardStable(p, '#varBoard');
    await clickSquare(p, '#varBoard', 'c2');
    await clickSquare(p, '#varBoard', 'c3');
    await p.waitForFunction(() => /Vez das Pretas/.test(document.querySelector('#varTurnText')?.textContent || ''));
    await p.click('#varBackToGame');
    await p.waitForSelector('#reviewGrid', { state: 'visible' });
    assert.equal(await p.locator('#tabs [data-pane="grade"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await p.locator('#notation button.active').getAttribute('data-ply'), '4');
    await p.waitForFunction(() => (document.querySelector('#progress')?.textContent || '').includes('Concluída'));
    await p.click('#close');
    await p.waitForFunction(() => !document.getElementById('modal').open);

    // 8. Testar "Comparar" + "Explorar posição" em partida com erro conhecido (Mate do Louco)
    await openKnownReview(p, { pgn: '1. f3 e5 2. g4 Qh4#', side: 'w', rival: 'Teste' });
    await p.waitForFunction(() => (document.querySelector('#progress')?.textContent || '').includes('Concluída'));
    await p.click('#tabs [data-pane="walk"]');
    await p.click('#worst');
    const worstPly = await p.locator('#notation button.active').getAttribute('data-ply');
    assert.equal(worstPly, '3', 'Maior erro das Brancas deve ser o ply 3 (2. g4)');
    await p.click('#compareMoves button:first-child');
    await p.click('#explorePosition');
    await p.waitForSelector('#variationLayer', { state: 'visible' });
    await waitForBoardStable(p, '#varBoard');
    // No preview "Comparar" de 2. g4, a posição vista é antes de 2. g4 (após 1... e5)
    assert.match(await p.textContent('#varOriginMeta'), /e5/);
    await clickSquare(p, '#varBoard', 'e2');
    await clickSquare(p, '#varBoard', 'e4');
    await p.waitForFunction(() => /Vez das Pretas/.test(document.querySelector('#varTurnText')?.textContent || ''));
    await p.click('#varBackToGame');
    await p.waitForSelector('#reviewGrid', { state: 'visible' });
    assert.equal(await p.locator('#notation button.active').getAttribute('data-ply'), '3');
    await p.click('#close');
    await p.waitForFunction(() => !document.getElementById('modal').open);

    // 9. Xeque-mate na posição hipotética
    await openKnownReview(p, { pgn: '1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6', side: 'w', rival: 'Teste' });
    await p.waitForSelector('#explorePosition', { state: 'visible' });
    await p.click('#explorePosition');
    await p.waitForSelector('#variationLayer', { state: 'visible' });
    await waitForBoardStable(p, '#varBoard');
    await clickSquare(p, '#varBoard', 'h5');
    await clickSquare(p, '#varBoard', 'f7');
    await p.waitForFunction(() => /Xeque-mate/.test(document.querySelector('#varTurnText')?.textContent || ''));
    assert.equal(await p.textContent('#varStockfishValue'), 'Mate');
    assert.equal(await p.locator('#varBoard .kingMark').count(), 2);
    assert.match(await p.textContent('#varFocusCard'), /xeque-mate/i);
    await p.click('#close');
    await p.waitForFunction(() => !document.getElementById('modal').open);

    // 10. Promoção selecionável na posição hipotética
    const promoPgn = '[SetUp "1"]\n[FEN "7k/3P4/8/8/8/8/8/4K3 w - - 0 40"]\n\n40. Ke2 Kg7';
    await openKnownReview(p, { pgn: promoPgn, side: 'w', rival: 'Teste' });
    await p.click('#tabs [data-pane="walk"]');
    await p.click('#first');
    await p.click('#explorePosition');
    await p.waitForSelector('#variationLayer', { state: 'visible' });
    await waitForBoardStable(p, '#varBoard');
    await clickSquare(p, '#varBoard', 'd7');
    await clickSquare(p, '#varBoard', 'd8');
    await p.waitForSelector('#varPromote:not([hidden])');
    await p.click('#varPromote [data-promo="n"]');
    await p.waitForSelector('#varPromote', { state: 'hidden' });
    assert.match(await p.textContent('#varFocusCard'), /promove para Cavalo/);
    assert.match(await p.textContent('#varFocusCard'), /40\. d8=N/);
    await p.click('#varBackToGame');
    await p.waitForSelector('#reviewGrid', { state: 'visible' });
    assert.equal(await p.locator('#first').isDisabled(), true, 'Deve preservar exatamente o ply 0 ao voltar');
    await p.click('#close');
    await p.waitForFunction(() => !document.getElementById('modal').open);

    // 11. Histórico + responsividade 940x720 + temas Névoa e Escuro + zero efeitos colaterais
    await p.click('#play');
    await p.waitForSelector('#botGallery');
    await p.click('#botStartMatch');
    await p.waitForFunction(() => !document.getElementById('modal').open);
    await p.waitForFunction(() => (
      document.querySelector('#status')?.textContent === 'Sua vez' &&
      document.querySelectorAll('#board cg-board piece').length === 32
    ));
    await waitForBoardStable(p, '#board');
    await clickSquare(p, '#board', 'e2');
    await clickSquare(p, '#board', 'e4');
    await p.waitForFunction(() => (
      document.querySelector('#status')?.textContent === 'Sua vez' &&
      document.querySelector('#moves').textContent.trim().split(/\s+/).length >= 3
    ));
    await p.click('#give');
    await p.waitForSelector('#reviewGrid');
    await p.waitForFunction(() => (document.querySelector('#progress')?.textContent || '').includes('Concluída'));
    await p.click('#close');
    await p.waitForFunction(() => !document.getElementById('modal').open);

    // Abrir via Histórico (#stats)
    await p.click('#stats');
    await p.waitForSelector('#gamesList .game-row');
    await p.click('#gamesList .game-row');
    await p.waitForSelector('#reviewGrid');
    await p.waitForSelector('#explorePosition', { state: 'visible' });
    await p.waitForFunction(() => (document.querySelector('#progress')?.textContent || '').includes('Concluída'));

    const storageBefore = await p.evaluate(() => ({
      games: localStorage.games || '',
      rating: localStorage.rating || '',
      missed: localStorage.missed || '',
      intervals: localStorage.intervals || '',
      studyPlan: localStorage.studyPlan || '',
      mentorProgress: localStorage.mentorProgress || ''
    }));

    // Responsividade 940x720 em Névoa (claro) e Escuro
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      if (win) win.setContentSize(940, 720);
    });
    await p.waitForTimeout(180);

    await p.click('#explorePosition');
    await p.waitForSelector('#variationLayer', { state: 'visible' });
    await waitForBoardStable(p, '#varBoard');

    // Jogar lance hipotético e aguardar Stockfish para garantir que nada é gravado em localStorage
    await clickSquare(p, '#varBoard', 'a2');
    await clickSquare(p, '#varBoard', 'a3');
    await p.waitForFunction(() => /Vez das Pretas/.test(document.querySelector('#varTurnText')?.textContent || ''));
    await p.waitForFunction(() => {
      const card = document.querySelector('#varStockfishMetric');
      return card && card.dataset.tone !== 'pending';
    });

    const measureLayout = async () => p.evaluate(() => {
      const boardRect = document.querySelector('#varBoard cg-board').getBoundingClientRect();
      const backRect = document.querySelector('#varBackToGame').getBoundingClientRect();
      const closeRect = document.querySelector('#close').getBoundingClientRect();
      const layer = document.querySelector('#variationLayer');
      return {
        vw: window.innerWidth,
        vh: window.innerHeight,
        boardW: boardRect.width,
        boardH: boardRect.height,
        boardBottom: boardRect.bottom,
        backW: backRect.width,
        backBottom: backRect.bottom,
        backRight: backRect.right,
        closeRight: closeRect.right,
        overflowX: layer.scrollWidth - layer.clientWidth
      };
    });

    const lightMetrics = await measureLayout();
    assert(lightMetrics.boardW >= 240 && lightMetrics.boardH >= 240, 'Tabuleiro pequeno demais em 940x720 (Névoa): ' + JSON.stringify(lightMetrics));
    assert(Math.abs(lightMetrics.boardW - lightMetrics.boardH) <= 4, 'Tabuleiro perdeu proporção quadrada em 940x720');
    assert(lightMetrics.boardBottom <= lightMetrics.vh + 2, 'Tabuleiro cortado verticalmente em 940x720: ' + JSON.stringify(lightMetrics));
    assert(lightMetrics.backW > 80 && lightMetrics.backRight <= lightMetrics.vw + 2 && lightMetrics.backBottom <= lightMetrics.vh + 2, 'Botão Voltar à partida fora da área visível');
    assert(lightMetrics.closeRight <= lightMetrics.vw + 2, 'Botão Fechar fora da viewport em 940x720');
    assert(lightMetrics.overflowX <= 4, 'Overflow horizontal em 940x720 (Névoa): ' + lightMetrics.overflowX);

    await p.evaluate(() => { document.documentElement.dataset.uiTheme = 'dark'; });
    await p.waitForTimeout(80);
    const darkMetrics = await measureLayout();
    assert(darkMetrics.overflowX <= 4, 'Overflow horizontal em 940x720 (Escuro): ' + darkMetrics.overflowX);
    await p.evaluate(() => { delete document.documentElement.dataset.uiTheme; });

    // Voltar à partida, fechar modal e confirmar isolamento total de persistência
    await p.click('#varBackToGame');
    await p.waitForSelector('#reviewGrid', { state: 'visible' });
    await p.click('#close');
    await p.waitForFunction(() => !document.getElementById('modal').open);

    const storageAfter = await p.evaluate(() => ({
      games: localStorage.games || '',
      rating: localStorage.rating || '',
      missed: localStorage.missed || '',
      intervals: localStorage.intervals || '',
      studyPlan: localStorage.studyPlan || '',
      mentorProgress: localStorage.mentorProgress || ''
    }));

    assert.deepEqual(storageAfter, storageBefore, 'Simulação em Explorar posição não pode alterar histórico, rating, erros ou treino');
    assert.deepEqual(errors, [], 'Erros de runtime encontrados: ' + errors.join('; '));

    console.log('VARIATION OK');
  } finally {
    await app.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

if (require.main === module) {
  run().catch(e => {
    console.error(e);
    process.exitCode = 1;
  });
}
