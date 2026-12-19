const { _electron } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function waitForBoardStable(page, selector = '#board', minStableFrames = 6) {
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

async function runCoachUnitTests() {
  const { Chess } = await import(pathToFileURL(path.join(__dirname, 'node_modules/chess.js/dist/esm/chess.js')).href);
  const coach = await import(pathToFileURL(path.join(__dirname, 'continuation-coach.mjs')).href);

  // 1. Distinct teacher profiles
  const profiles = ['clara', 'rafael', 'helena', 'caio'].map(id => coach.getTeacherProfile(id));
  const startLines = new Set(profiles.map(p => p.start.playerTurn));
  const winLines = new Set(profiles.map(p => p.endings.win));
  assert.equal(startLines.size, 4, 'Cada professor deve ter fala inicial distinta');
  assert.equal(winLines.size, 4, 'Cada professor deve ter fala final distinta');

  // 2. Concrete blunder detection (hanging knight on e5 in Italian)
  const g1 = new Chess();
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'].forEach(m => g1.move(m));
  const fenItalian = g1.fen();
  const blunderMove = new Chess(fenItalian).move({ from: 'f3', to: 'e5' });
  const blunderRes = coach.analyzeContinuationPlayerMove({
    fenBefore: fenItalian,
    playedMove: blunderMove,
    beforeEval: { cp: 20, move: 'c2c3' },
    afterEval: { cp: -320, move: 'c6e5' },
    teacher: { id: 'clara', shortName: 'Clara' },
    entry: { eco: 'C50', family: 'Abertura Italiana', title: 'C50 · Abertura Italiana · Giuoco Piano' },
    notationMode: 'beginner',
    ply: 6
  });
  assert.equal(blunderRes.verdict, 'blunder');
  assert.equal(blunderRes.isReviewNeeded, true);
  assert.match(blunderRes.bullets.map(b => b.text).join(' '), /e5|c6 → e5/i);
  assert.match(blunderRes.alternativeText, /c3|c2 → c3/i);

  // 3. Good castling move must NOT trigger false blunder or review pause
  const castleMove = new Chess(fenItalian).move({ from: 'e1', to: 'g1' });
  const castleRes = coach.analyzeContinuationPlayerMove({
    fenBefore: fenItalian,
    playedMove: castleMove,
    beforeEval: { cp: 20, move: 'e1g1' },
    afterEval: { cp: 15, move: 'g8f6' },
    teacher: { id: 'rafael', shortName: 'Rafael' },
    entry: { eco: 'C50', family: 'Abertura Italiana', title: 'C50 · Abertura Italiana · Giuoco Piano' },
    notationMode: 'beginner',
    ply: 6
  });
  assert.equal(castleRes.verdict, 'best');
  assert.equal(castleRes.isReviewNeeded, false);
  assert.match(castleRes.bullets.map(b => b.text).join(' '), /roque|rei/i);

  // 4. Opponent move creating verified threat on undefended pawn
  const gOpp = new Chess();
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'O-O'].forEach(m => gOpp.move(m));
  const fenBeforeBot = gOpp.fen();
  const botMove = gOpp.move({ from: 'g8', to: 'f6' }); // attacks undefended e4 pawn!
  const botRes = coach.analyzeContinuationOpponentMove({
    fenBefore: fenBeforeBot,
    botMove,
    playerColor: 'w',
    teacher: { id: 'helena', shortName: 'Helena' },
    entry: { eco: 'C50', family: 'Abertura Italiana', title: 'C50 · Abertura Italiana' },
    notationMode: 'beginner',
    ply: 7
  });
  assert.match(botRes.summaryText, /Cavalo para f6|Nf6/i);
  assert.match(botRes.summaryText, /e4/i, 'Deve avisar concretamente sobre o peão em e4 ameaçado');
  assert(botRes.shapes.length >= 1, 'Deve desenhar seta da ameaça do adversário');

  // 5. Progressive 3-level hints (1: idea no destination, 2: origin circle no destination, 3: full arrow)
  const h1 = coach.buildContinuationHint({
    fenBefore: fenItalian,
    bestMoveUci: 'c2c3',
    level: 1,
    teacher: { id: 'caio', shortName: 'Caio' },
    entry: { eco: 'C50', family: 'Abertura Italiana' },
    notationMode: 'beginner',
    ply: 6
  });
  assert.equal(h1.shapes.length, 0);
  assert(!/\bc3\b/.test(h1.text), 'Dica 1 não deve revelar casa destino');

  const h2 = coach.buildContinuationHint({
    fenBefore: fenItalian,
    bestMoveUci: 'c2c3',
    level: 2,
    teacher: { id: 'caio', shortName: 'Caio' },
    entry: { eco: 'C50', family: 'Abertura Italiana' },
    notationMode: 'beginner',
    ply: 6
  });
  assert.equal(h2.shapes.length, 1);
  assert.equal(h2.shapes[0].orig, 'c2');
  assert.equal(h2.shapes[0].dest, undefined);
  assert.match(h2.text, /c2/);
  assert(!/\bc3\b/.test(h2.text), 'Dica 2 não deve revelar casa destino');

  const h3 = coach.buildContinuationHint({
    fenBefore: fenItalian,
    bestMoveUci: 'c2c3',
    level: 3,
    teacher: { id: 'caio', shortName: 'Caio' },
    entry: { eco: 'C50', family: 'Abertura Italiana' },
    notationMode: 'beginner',
    ply: 6
  });
  assert.equal(h3.shapes.length, 1);
  assert.equal(h3.shapes[0].orig, 'c2');
  assert.equal(h3.shapes[0].dest, 'c3');
  assert.match(h3.text, /c3/);

  // 6. Opening-specific plans & endgame passed pawn detection
  const planItalian = coach.getActivePlan(new Chess(fenItalian), 'w', { eco: 'C50', family: 'Abertura Italiana', title: 'C50 · Abertura Italiana' });
  assert.match(planItalian.title + ' ' + planItalian.detail, /roque|c3|d4|centro/i);

  const endgamePos = new Chess('4k3/8/8/3P4/8/8/8/4K3 w - - 0 45');
  const planEndgame = coach.getActivePlan(endgamePos, 'w', { eco: 'C50', family: 'Abertura Italiana' });
  assert.equal(planEndgame.phase, 'Final');
  assert.match(planEndgame.detail, /d5/i, 'Deve identificar peão passado verificado em d5');

  // 7. Terminal states (checkmate & stalemate)
  const matePos = new Chess('3R2k1/5ppp/8/8/8/8/8/6K1 b - - 1 40');
  const mateInfo = coach.getGameResultInfo(matePos, 'w');
  assert.equal(mateInfo.outcome, 'win');
  assert.equal(mateInfo.endingMark, 'w');

  const stalePos = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 50');
  const staleInfo = coach.getGameResultInfo(stalePos, 'w');
  assert.equal(staleInfo.outcome, 'draw');
  assert.equal(staleInfo.endingMark, 'draw');
}

async function run() {
  await runCoachUnitTests();

  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'roque-cont-'));
  const app = await _electron.launch({
    executablePath: process.env.ROQUE_BIN,
    args: ['--user-data-dir=' + profile, ...(process.env.ROQUE_BIN ? [] : ['.'])]
  });

  try {
    const p = await app.firstWindow();
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('dialog', d => d.accept());
    p.setDefaultTimeout(20000);

    await p.waitForSelector('#homeView', { state: 'visible' });
    await p.click('#play');
    await p.waitForSelector('#botGallery');
    await p.click('#botStartMatch');
    await p.waitForFunction(() => !document.getElementById('modal').open);
    await p.waitForFunction(() => (
      document.querySelector('#status')?.textContent === 'Sua vez' &&
      document.querySelectorAll('#board cg-board piece').length === 32
    ));
    await waitForBoardStable(p, '#board');

    // Jogar 1.e4 na partida principal para comprovar isolamento total
    await clickSquare(p, '#board', 'e2');
    await clickSquare(p, '#board', 'e4');
    await p.waitForFunction(() => {
      const status = document.querySelector('#status')?.textContent;
      const moves = document.querySelector('#moves')?.textContent || '';
      return status === 'Sua vez' && moves.includes('e4');
    });
    const mainSnapshot = await p.evaluate(() => ({
      moves: document.querySelector('#moves')?.textContent || '',
      rating: localStorage.rating || '',
      games: localStorage.games || '',
      pieces: document.querySelectorAll('#board cg-board piece').length
    }));

    // 1. Abrir Professores, escolher Rafael e entrar na Italiana (Giuoco Piano)
    await p.click('#teachers');
    await p.waitForSelector('#mentorApp');
    await p.waitForSelector('#mentorVariants .mentor-variant-card');
    await p.click('#mentorTeachers [data-teacher-id="rafael"]');
    await p.click('#mentorColorW');
    await p.fill('#mentorQuery', 'C50 Giuoco Piano');
    const giuocoCard = p.locator('#mentorVariants .mentor-variant-card[data-line-id^="C50|C50 · Abertura Italiana · Giuoco Piano|"]').first();
    await giuocoCard.click();
    await p.waitForSelector('#mentorSession:not([hidden])');
    await waitForBoardStable(p, '#mentorBoard');

    // 2. Testar "Jogar daqui" durante a aula (após 1.e4 e5) e ida/volta para a aula
    await clickSquare(p, '#mentorBoard', 'e2');
    await clickSquare(p, '#mentorBoard', 'e4');
    await p.waitForFunction(() => (document.querySelector('#mentorMoveTrail')?.textContent || '').includes('e5'));

    await p.click('#mentorPlayFromHere');
    await p.waitForSelector('#mentorContinuation:not([hidden])');
    await waitForBoardStable(p, '#mentorContBoard');
    assert.match(await p.textContent('#mentorContinuation'), /Rafael Duarte/);
    assert.match(await p.textContent('#mentorContMoves'), /e4/);
    assert.match(await p.textContent('#mentorContMoves'), /e5/);

    // Voltar à aula e confirmar que o progresso 1 de 3 da aula foi preservado
    await p.click('#mentorContBackLesson');
    await p.waitForSelector('#mentorSession:not([hidden])');
    await p.waitForSelector('#mentorContinuation', { state: 'hidden' });
    await waitForBoardStable(p, '#mentorBoard');
    assert.match(await p.textContent('#mentorStepLabel'), /1 de 3/);

    // 3. Concluir a variante C50 Giuoco Piano e verificar destaque "Continuar jogando com Rafael"
    await clickSquare(p, '#mentorBoard', 'g1');
    await clickSquare(p, '#mentorBoard', 'f3');
    await p.waitForFunction(() => (document.querySelector('#mentorMoveTrail')?.textContent || '').includes('Nc6'));
    await clickSquare(p, '#mentorBoard', 'f1');
    await clickSquare(p, '#mentorBoard', 'c4');
    await p.waitForSelector('#mentorCompleteTools:not([hidden])');

    const ctaText = await p.textContent('#mentorContinuePlay');
    assert.match(ctaText, /Continuar jogando com Rafael/i);
    assert(await p.locator('#mentorContinuePlay').evaluate(el => el.classList.contains('primary')));

    // 4. Transição para continuação a partir do fim exato da variante (mesmo modal, mesma cor, mesmo professor)
    await p.click('#mentorContinuePlay');
    await p.waitForSelector('#mentorContinuation:not([hidden])');
    await waitForBoardStable(p, '#mentorContBoard');
    const isWhiteOrient = await p.locator('#mentorContBoard').evaluate(
      el => el.classList.contains('orientation-white') || Boolean(el.querySelector('.orientation-white'))
    );
    assert.equal(isWhiteOrient, true, 'Continuação deve manter orientação das Brancas');
    const initialContMoves = await p.textContent('#mentorContMoves');
    assert.match(initialContMoves, /Bc5/, 'Deve iniciar exatamente na posição final da Giuoco Piano');
    assert.match(await p.textContent('#mentorContPlan'), /Italiana|roque|c3|d4/i);

    // 5. Dicas graduais (1/3 -> 2/3 círculo -> 3/3 seta)
    await p.click('#mentorContHint');
    await p.waitForFunction(() => /Dica 1 de 3/.test(document.querySelector('#mentorContFeedback')?.textContent || ''));
    await p.click('#mentorContHint');
    await p.waitForFunction(() => /Dica 2 de 3/.test(document.querySelector('#mentorContFeedback')?.textContent || ''));
    await p.waitForFunction(() => document.querySelectorAll('#mentorContBoard svg.cg-shapes circle').length >= 1);
    await p.click('#mentorContHint');
    await p.waitForFunction(() => /Dica 3 de 3/.test(document.querySelector('#mentorContFeedback')?.textContent || ''));
    await p.waitForFunction(() => document.querySelectorAll('#mentorContBoard svg.cg-shapes line').length >= 1);

    // 6. Erro tático (4.Nxe5? pendurando cavalo) -> revisão com setas -> comparar -> tentar de novo -> continuar assim com resposta do bot
    await clickSquare(p, '#mentorContBoard', 'f3');
    await clickSquare(p, '#mentorContBoard', 'e5');
    await p.waitForSelector('#mentorContReviewTools:not([hidden])');
    const errFb = await p.textContent('#mentorContFeedback');
    assert.match(errFb, /e5|pendurado|sem defesa|Alternativa recomendada/i);
    await p.waitForFunction(() => document.querySelectorAll('#mentorContBoard svg.cg-shapes line').length >= 1);

    // Comparar melhor lance (2 setas: vermelha + verde)
    await p.click('#mentorContCompare');
    await p.waitForFunction(() => document.querySelectorAll('#mentorContBoard svg.cg-shapes line').length >= 2);

    // Tentar de novo restaura o lance
    await p.click('#mentorContRetry');
    await p.waitForSelector('#mentorContReviewTools', { state: 'hidden' });
    assert.match(await p.textContent('#mentorContFeedback'), /Lance restaurado|Tabuleiro de volta/i);

    // Jogar lance sólido (4.O-O) -> professor elogia e bot responde automaticamente
    await clickSquare(p, '#mentorContBoard', 'e1');
    await clickSquare(p, '#mentorContBoard', 'g1');
    await p.waitForFunction(() => {
      const txt = document.querySelector('#mentorContMoves')?.textContent || '';
      const status = document.querySelector('#mentorContStatus')?.textContent || '';
      return txt.includes('O-O') && /Sua vez/.test(status) && /Lance 5/.test(status);
    });
    const afterBotFb = await p.textContent('#mentorContFeedback');
    assert.match(afterBotFb, /Adversário jogou|Sua vez/i);

    // Alternar modo de notação ao vivo na continuação
    await p.click('#mentorNotAdvanced');
    const sanMoves = await p.textContent('#mentorContMoves');
    assert.match(sanMoves, /1\. e4 e5 2\. Nf3 Nc6 3\. Bc4 Bc5/);
    await p.click('#mentorNotBeginner');

    // Testar explicação calculada pelo Stockfish
    await p.click('#mentorContAiExplain');
    await p.waitForSelector('#mentorContAiBox:not([hidden])');
    await p.waitForFunction(() => !document.querySelector('#mentorContAiExplain').disabled);
    const teacherText = await p.innerText('#mentorContAiBox');
    assert.match(teacherText, /Stockfish/);
    assert.doesNotMatch(teacherText, /Ollama|não concluiu|Calculando/i);
    assert.match(teacherText, /[a-h][1-8]/);

    // Testar Voltar lance (Undo) na continuação
    await p.click('#mentorContUndo');
    await p.waitForFunction(() => /Lance 4/.test(document.querySelector('#mentorContStatus')?.textContent || ''));

    // Testar "Continuar assim" após um erro tático -> bot deve responder!
    await clickSquare(p, '#mentorContBoard', 'f3');
    await clickSquare(p, '#mentorContBoard', 'e5');
    await p.waitForSelector('#mentorContReviewTools:not([hidden])');
    await p.click('#mentorContContinue');
    await p.waitForSelector('#mentorContReviewTools', { state: 'hidden' });
    await p.waitForFunction(() => /Lance 5/.test(document.querySelector('#mentorContStatus')?.textContent || ''));

    // 7. Responsividade 940x720 na continuação
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      if (win) win.setContentSize(940, 720);
    });
    await p.waitForTimeout(180);
    const contMetrics = await p.evaluate(() => {
      const boardRect = document.querySelector('#mentorContBoard cg-board').getBoundingClientRect();
      const closeRect = document.querySelector('#close').getBoundingClientRect();
      const appEl = document.querySelector('#mentorApp');
      return {
        vw: window.innerWidth,
        vh: window.innerHeight,
        boardW: boardRect.width,
        boardH: boardRect.height,
        boardBottom: boardRect.bottom,
        closeRight: closeRect.right,
        overflowX: appEl.scrollWidth - appEl.clientWidth
      };
    });
    assert(contMetrics.boardW >= 240 && contMetrics.boardH >= 240, 'Tabuleiro da continuação ficou pequeno em 940x720: ' + JSON.stringify(contMetrics));
    assert(Math.abs(contMetrics.boardW - contMetrics.boardH) <= 4, 'Tabuleiro da continuação perdeu proporção quadrada');
    assert(contMetrics.boardBottom <= contMetrics.vh + 2, 'Tabuleiro da continuação cortado verticalmente em 940x720');
    assert(contMetrics.closeRight <= contMetrics.vw + 2, 'Botão fechar fora da viewport em 940x720');
    assert(contMetrics.overflowX <= 4, 'Overflow horizontal na continuação em 940x720');

    // 8. Testar início quando É A VEZ DO BOT (linha ímpar: A09 Abertura Réti = 1.Nf3 d5 2.c4)
    await p.click('#mentorContBackLesson');
    await p.waitForSelector('#mentorSession:not([hidden])');
    await p.click('#mentorBack');
    await p.waitForSelector('#mentorExplorer:not([hidden])');
    await p.click('#mentorTeachers [data-teacher-id="clara"]');
    await p.click('#mentorColorW');
    await p.fill('#mentorQuery', 'A09');
    const retiCard = p.locator('#mentorVariants .mentor-variant-card[data-line-id^="A09|A09 · Abertura Réti|g1f3,d7d5,c2c4"]').first();
    await retiCard.click();
    await p.waitForSelector('#mentorSession:not([hidden])');
    await waitForBoardStable(p, '#mentorBoard');

    await clickSquare(p, '#mentorBoard', 'g1');
    await clickSquare(p, '#mentorBoard', 'f3');
    await p.waitForFunction(() => (document.querySelector('#mentorMoveTrail')?.textContent || '').includes('d5'));
    await clickSquare(p, '#mentorBoard', 'c2');
    await clickSquare(p, '#mentorBoard', 'c4');
    await p.waitForSelector('#mentorCompleteTools:not([hidden])');
    assert.match(await p.textContent('#mentorContinuePlay'), /Continuar jogando com Clara/i);

    await p.click('#mentorContinuePlay');
    await p.waitForSelector('#mentorContinuation:not([hidden])');
    await waitForBoardStable(p, '#mentorContBoard');
    // Bot joga o 2... das Pretas automaticamente e entrega o lance 3 às Brancas!
    await p.waitForFunction(() => {
      const status = document.querySelector('#mentorContStatus')?.textContent || '';
      const fb = document.querySelector('#mentorContFeedback')?.textContent || '';
      return /Sua vez/.test(status) && /Lance 3/.test(status) && /Adversário jogou/.test(fb);
    });

    // 9. Testar Promoção interativa e Xeque-mate + isolamento ao fechar o modal
    await p.click('#mentorContBackLesson');
    await p.waitForSelector('#mentorSession:not([hidden])');
    await p.evaluate(async () => {
      const { mountContinuation } = await import('./continuation.mjs');
      document.getElementById('mentorSession').hidden = true;
      const host = document.getElementById('mentorContinuation');
      host.hidden = false;
      if (window.__testPromoCtrl) window.__testPromoCtrl.destroy();
      window.__testPromoCtrl = mountContinuation(host, {
        fen: '7k/P7/8/8/8/8/8/4K3 w - - 0 40',
        openingMoves: [],
        playerColor: 'w',
        teacher: { id: 'clara', name: 'Profa. Clara Mendes', shortName: 'Clara', title: 'Fundamentos' },
        entry: { eco: 'FIN', family: 'Final de Peão', variant: 'Promoção', title: 'Final · Promoção' },
        notationMode: 'beginner'
      });
    });
    await waitForBoardStable(p, '#mentorContBoard');
    await clickSquare(p, '#mentorContBoard', 'a7');
    await clickSquare(p, '#mentorContBoard', 'a8');
    await p.waitForSelector('#mentorContPromote:not([hidden])');
    await p.click('#mentorContPromote [data-promo="q"]');
    await p.waitForSelector('#mentorContPromote', { state: 'hidden' });
    await p.waitForFunction(() => {
      const moves = document.querySelector('#mentorContMoves')?.textContent || '';
      const status = document.querySelector('#mentorContStatus')?.textContent || '';
      return moves.includes('a8=Q') && /Sua vez/.test(status) && /Lance 41/.test(status);
    });

    // Testar Xeque-mate direto e marcação dos reis
    await p.evaluate(async () => {
      const { mountContinuation } = await import('./continuation.mjs');
      const host = document.getElementById('mentorContinuation');
      if (window.__testPromoCtrl) window.__testPromoCtrl.destroy();
      window.__testPromoCtrl = mountContinuation(host, {
        fen: '6k1/5ppp/8/8/8/8/8/3R2K1 w - - 0 40',
        openingMoves: [],
        playerColor: 'w',
        teacher: { id: 'rafael', name: 'Prof. Rafael Duarte', shortName: 'Rafael', title: 'Tática' },
        entry: { eco: 'FIN', family: 'Mate do Corredor', variant: 'Final', title: 'Final · Mate' },
        notationMode: 'beginner'
      });
    });
    await waitForBoardStable(p, '#mentorContBoard');
    await clickSquare(p, '#mentorContBoard', 'd1');
    await clickSquare(p, '#mentorContBoard', 'd8');
    await p.waitForSelector('#mentorContEndTools:not([hidden])');
    assert.match(await p.textContent('#mentorContFeedback'), /Xeque-mate/i);
    await p.waitForFunction(() => document.querySelectorAll('#mentorContBoard .kingMark').length === 2);

    // Limpar instância isolada, reentrar em continuação real e fechar modal durante sessão ativa para testar isolamento async
    await p.evaluate(() => {
      if (window.__testPromoCtrl) {
        window.__testPromoCtrl.destroy();
        window.__testPromoCtrl = null;
      }
      document.getElementById('mentorContinuation').hidden = true;
      document.getElementById('mentorSession').hidden = false;
    });
    await p.click('#mentorContinuePlay');
    await p.waitForSelector('#mentorContinuation:not([hidden])');
    // Fechar modal imediatamente enquanto o bot está pensando na resposta da Réti
    await p.click('#close');
    await p.waitForFunction(() => !document.getElementById('modal').open);
    await p.waitForTimeout(500);

    const mainAfter = await p.evaluate(() => ({
      moves: document.querySelector('#moves')?.textContent || '',
      rating: localStorage.rating || '',
      games: localStorage.games || '',
      pieces: document.querySelectorAll('#board cg-board piece').length
    }));
    assert.deepEqual(mainAfter, mainSnapshot, 'Continuação não pode alterar partida principal, rating ou histórico');
    assert.deepEqual(errors, [], 'Erros de runtime encontrados: ' + errors.join('; '));

    console.log('CONTINUATION OK');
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
