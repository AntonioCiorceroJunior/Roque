const { _electron } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

async function verifyMentorIntegration(page) {
  await page.waitForLoadState('load');
  try {
    await page.waitForFunction(() => {
      const btn = document.getElementById('teachers');
      const css = document.querySelector('link[rel="stylesheet"][href$="mentor.css"]');
      const mod = document.querySelector('script[type="module"][src$="mentor.mjs"]');
      return Boolean(btn && css?.sheet && mod && typeof btn.onclick === 'function');
    }, undefined, { timeout: 6000 });
  } catch {
    // As asserções abaixo reportam exatamente qual item da integração real faltou.
  }

  const state = await page.evaluate(() => {
    const btn = document.getElementById('teachers');
    const css = document.querySelector('link[rel="stylesheet"][href$="mentor.css"]');
    const mod = document.querySelector('script[type="module"][src$="mentor.mjs"]');
    return {
      hasButton: Boolean(btn),
      hasCssLink: Boolean(css),
      cssLoaded: Boolean(css?.sheet),
      hasModuleScript: Boolean(mod),
      hasHandler: typeof btn?.onclick === 'function'
    };
  });

  assert(state.hasButton, 'Integração real ausente: botão #teachers não encontrado no DOM');
  assert(state.hasCssLink && state.cssLoaded, 'Integração real ausente: folha de estilo mentor.css não carregada');
  assert(state.hasModuleScript, 'Integração real ausente: módulo mentor.mjs não declarado no HTML');
  assert(state.hasHandler, 'Integração real ausente: handler do módulo mentor.mjs não vinculado a #teachers');
}

async function waitForBoardStable(page, selector = '#board', minStableFrames = 8) {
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

async function runNotationUnitTests() {
  const { pathToFileURL } = require('node:url');
  const { Chess } = await import(pathToFileURL(path.join(__dirname, 'node_modules/chess.js/dist/esm/chess.js')).href);
  const notation = await import(pathToFileURL(path.join(__dirname, 'notation.mjs')).href);

  // 1. Sequência básica real: 1. e4 e5 2. Nf3 Nc6 3. d4
  const g1 = new Chess();
  g1.move('e4');
  g1.move('e5');
  const nf3 = g1.move('Nf3');
  g1.move('Nc6');
  const d4 = g1.move('d4');

  assert.equal(notation.formatMoveText(nf3, 'beginner'), 'Cavalo para f3 (2. Nf3)');
  assert.equal(notation.formatMoveText(d4, 'beginner'), 'Peão para d4 (3. d4)');
  assert.equal(notation.formatMoveText(nf3, 'intermediate'), '2. Nf3');
  assert.equal(notation.formatMoveText(nf3, 'advanced'), '2. Nf3');
  assert.equal(notation.describeMove(nf3).originShort, 'g1 → f3');

  // 2. Captura de cavalo com xeque das Pretas no lance 3 (3... Nxd4+)
  const gCheck = new Chess('r3k2r/pppp1ppp/2n5/4p3/3P4/8/PPP1KPPP/RNBQ1B1R b kq - 0 3');
  const nxd4Check = gCheck.move({ from: 'c6', to: 'd4' });
  assert.equal(nxd4Check.san, 'Nxd4+');
  assert.equal(notation.formatMoveText(nxd4Check, 'beginner'), 'Cavalo captura em d4 e dá xeque (3... Nxd4+)');
  assert.equal(notation.formatMoveText(nxd4Check, 'advanced'), '3... Nxd4+');
  const checkInfo = notation.describeMove(nxd4Check);
  assert.equal(checkInfo.originShort, 'c6 → d4');
  assert(checkInfo.tokens.some(t => t.token === '3...' && /Pretas/i.test(t.meaning)));
  assert(checkInfo.tokens.some(t => t.token === 'N' && /Cavalo/i.test(t.meaning)));
  assert(checkInfo.tokens.some(t => t.token === 'x' && /Captura/i.test(t.meaning)));
  assert(checkInfo.tokens.some(t => t.token === '+' && /xeque/i.test(t.meaning)));

  // 3. Roque curto e roque longo
  const gShort = new Chess('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4');
  const oo = gShort.move({ from: 'e1', to: 'g1' });
  assert.equal(notation.formatMoveText(oo, 'beginner'), 'Roque curto (4. O-O)');
  assert.match(notation.describeMove(oo).originShort, /e1 → g1/);

  const gLong = new Chess('r3kbnr/pppqpppp/2n5/3p1b2/3P1B2/2N5/PPPQPPPP/R3KBNR b KQkq - 4 5');
  const ooo = gLong.move({ from: 'e8', to: 'c8' });
  assert.equal(notation.formatMoveText(ooo, 'beginner'), 'Roque longo (5... O-O-O)');
  assert.match(notation.describeMove(ooo).originShort, /e8 → c8/);

  // 4. Promoção simples e captura + promoção + xeque
  const gPromo = new Chess('8/k3P3/8/8/8/8/8/4K3 w - - 0 40');
  const promo = gPromo.move({ from: 'e7', to: 'e8', promotion: 'q' });
  assert.equal(notation.formatMoveText(promo, 'beginner'), 'Peão para e8 e promove para Dama (40. e8=Q)');

  const gCapPromo = new Chess('k2r4/4P3/8/8/8/8/8/4K3 w - - 0 41');
  const capPromo = gCapPromo.move({ from: 'e7', to: 'd8', promotion: 'q' });
  assert.equal(notation.formatMoveText(capPromo, 'beginner'), 'Peão da coluna e captura em d8, promove para Dama e dá xeque (41. exd8=Q+)');

  // 5. En passant real
  const gEp = new Chess();
  gEp.move('e4');
  gEp.move('a6');
  gEp.move('e5');
  gEp.move('d5');
  const ep = gEp.move({ from: 'e5', to: 'd6' });
  assert.equal(notation.formatMoveText(ep, 'beginner'), 'Peão da coluna e captura en passant em d6 (3. exd6)');
  assert.match(notation.describeMove(ep).originShort, /e5 → d6/);
  assert.match(notation.describeMove(ep).originShort, /d5/);

  // 6. Xeque-mate real (Mate do Pastor)
  const gMate = new Chess();
  gMate.move('e4');
  gMate.move('e5');
  gMate.move('Bc4');
  gMate.move('Nc6');
  gMate.move('Qh5');
  gMate.move('Nf6');
  const mate = gMate.move('Qxf7#');
  assert.equal(notation.formatMoveText(mate, 'beginner'), 'Dama captura em f7 e dá xeque-mate (4. Qxf7#)');

  // 7. Desambiguação por coluna (Nbd7) e por fileira (R1e2)
  const gDisFile = new Chess();
  gDisFile.move('d4');
  gDisFile.move('d5');
  gDisFile.move('c4');
  gDisFile.move('e6');
  gDisFile.move('Nc3');
  gDisFile.move('Nf6');
  gDisFile.move('Nf3');
  const nbd7 = gDisFile.move({ from: 'b8', to: 'd7' });
  assert.equal(nbd7.san, 'Nbd7');
  assert.equal(notation.formatMoveText(nbd7, 'beginner'), 'Cavalo da coluna b para d7 (4... Nbd7)');

  const gDisRank = new Chess('k7/8/8/8/8/4R3/8/4R1K1 w - - 0 15');
  const r1e2 = gDisRank.move({ from: 'e1', to: 'e2' });
  assert.equal(r1e2.san, 'R1e2');
  assert.equal(notation.formatMoveText(r1e2, 'beginner'), 'Torre da fileira 1 para e2 (15. R1e2)');
}

async function run() {
  await runNotationUnitTests();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'roque-mentor-'));
  const app = await _electron.launch({
    executablePath: process.env.ROQUE_BIN,
    args: ['--user-data-dir=' + profile, ...(process.env.ROQUE_BIN ? [] : ['.'])]
  });

  try {
    const p = await app.firstWindow();
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('dialog', d => d.accept());
    p.setDefaultTimeout(14000);

    await verifyMentorIntegration(p);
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

    // 1. Iniciar uma partida principal para verificar isolamento total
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
      pieces: document.querySelectorAll('#board cg-board piece').length
    }));
    assert(mainSnapshot.moves.includes('e4'), 'Lance inicial na partida principal deveria existir');

    // 2. Abrir aba Professores via #teachers
    await p.click('#teachers');
    await p.waitForSelector('#mentorApp');
    await p.waitForSelector('#mentorVariants .mentor-variant-card');
    assert.equal(await p.locator('#mentorTeachers .mentor-teacher-card').count(), 4);
    assert.equal(await p.locator('#mentorTeachers .roque-portrait').count(), 4);
    assert.equal(await p.locator('#mentorTopAvatar .roque-portrait').count(), 1);
    const portraitStyle = await p.locator('#mentorTeachers .roque-portrait').first().evaluate(el => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { display: cs.display, w: r.width, h: r.height };
    });
    assert.equal(portraitStyle.display, 'inline-block', 'Retrato .roque-portrait deve ter display inline-block');
    assert(portraitStyle.w >= 24 && portraitStyle.h >= 24, 'Retrato .roque-portrait deve preencher o avatar');

    // Verificar modo padrão Iniciante no explorador + guia rápido de notação
    assert.equal(await p.locator('#mentorNotBeginner').getAttribute('aria-pressed'), 'true');
    assert.match(await p.locator('#mentorVariants .mentor-v-moves').first().textContent(), /\(1\.\s*[A-Za-z0-9-]+\)/);
    await p.click('#mentorNotHelpBtn');
    await p.waitForSelector('#mentorNotationGuide:not([hidden])');
    const guideText = await p.textContent('#mentorNotationGuide');
    assert.match(guideText, /Cavalo/);
    assert.match(guideText, /1\.\.\./);
    assert.match(guideText, /O-O/);
    await p.click('#mentorNotHelpBtn');
    await p.waitForSelector('#mentorNotationGuide', { state: 'hidden' });

    // Trocar perfil de professor e confirmar persistência
    await p.click('#mentorTeachers [data-teacher-id="rafael"]');
    assert.equal(
      await p.locator('#mentorTeachers [data-teacher-id="rafael"]').getAttribute('aria-checked'),
      'true'
    );
    const prefsAfterSwitch = await p.evaluate(() => JSON.parse(localStorage.mentorPrefs || '{}'));
    assert.equal(prefsAfterSwitch.teacherId, 'rafael');
    await p.click('#mentorTeachers [data-teacher-id="clara"]');

    // 3. Busca em linguagem natural (pt-BR / defesa / cor / ECO) sobre lines.json real
    await p.fill('#mentorQuery', 'quero aprender defesa siciliana de pretas');
    await p.waitForFunction(() => document.querySelector('#mentorColorB')?.getAttribute('aria-pressed') === 'true');
    assert.match(await p.textContent('#mentorIntentBanner'), /Siciliana/i);
    assert.match(await p.textContent('#mentorIntentBanner'), /Pretas/i);
    assert((await p.locator('#mentorVariants .mentor-variant-card').count()) > 0);
    assert.match(await p.textContent('#mentorVariants'), /Siciliana/i);

    await p.fill('#mentorQuery', 'sistema londres');
    assert.match(await p.textContent('#mentorVariants'), /Londres|London/i);

    await p.fill('#mentorQuery', 'defesa solida contra e4');
    assert.equal(await p.locator('#mentorColorB').getAttribute('aria-pressed'), 'true');
    assert.match(await p.textContent('#mentorVariants'), /Caro-Kann|Francesa|Petrov|Siciliana/i);

    await p.fill('#mentorQuery', 'C50');
    const firstEco = await p.locator('#mentorVariants .mentor-variant-card').first().getAttribute('data-eco');
    assert.equal(firstEco, 'C50');

    // 4. Selecionar variante real (C50 · Abertura Italiana · Giuoco Piano) com Brancas
    await p.click('#mentorColorW');
    await p.fill('#mentorQuery', 'C50 Giuoco Piano');
    const giuocoCard = p.locator('#mentorVariants .mentor-variant-card[data-line-id^="C50|C50 · Abertura Italiana · Giuoco Piano|"]').first();
    await giuocoCard.click();
    await p.waitForSelector('#mentorSession:not([hidden])');
    await waitForBoardStable(p, '#mentorBoard');
    assert.equal(await p.locator('#mentorTeacherBanner .roque-portrait').count(), 1);

    // Sem revelar solução antes da tentativa quando não pediu dica
    const initialFb = await p.textContent('#mentorFeedback');
    const initialTrail = await p.textContent('#mentorMoveTrail');
    assert(!/Peão para e4|\(1\. e4\)/i.test(initialFb), 'Feedback inicial não deve revelar a solução antes da tentativa');
    assert(!/\be4\b/.test(initialTrail), 'Trilha de lances não deve revelar lances futuros antes da tentativa');
    assert.match(initialTrail, /1\.\s*\?/);

    const whiteOriented = await p.locator('#mentorBoard').evaluate(
      el => el.classList.contains('orientation-white') || Boolean(el.querySelector('.orientation-white'))
    );
    assert.equal(whiteOriented, true, 'Tabuleiro deve estar orientado para as Brancas');

    // 5. Alternativa jogável (1.d4 em vez de 1.e4) NÃO deve ser rotulada como erro grave/peça pendurada
    await clickSquare(p, '#mentorBoard', 'd2');
    await clickSquare(p, '#mentorBoard', 'd4');
    await p.waitForSelector('#mentorDeviationTools:not([hidden])');
    const altFeedback = await p.textContent('#mentorFeedback');
    assert.match(altFeedback, /Outra variante da teoria|Alternativa jogável/i);
    assert(!/peça pendurada|xeque-mate permitido/i.test(altFeedback), 'Alternativa jogável não deve ser marcada como capivarada');
    await p.click('#mentorRetry');
    await p.waitForSelector('#mentorDeviationTools', { state: 'hidden' });

    // 6. Dica gradual em 3 níveis com destaque e seta no Chessground (sem revelar solução nos níveis 1 e 2)
    await p.click('#mentorHint');
    const hint1Text = await p.textContent('#mentorFeedback');
    assert.match(hint1Text, /Dica 1 de 3/);
    assert(!/\be4\b/i.test(hint1Text), 'Dica 1 não deve revelar casa destino');
    await p.click('#mentorHint');
    const hint2Text = await p.textContent('#mentorFeedback');
    assert.match(hint2Text, /Dica 2 de 3/);
    assert.match(hint2Text, /e2/);
    assert(!/\be4\b/i.test(hint2Text), 'Dica 2 deve indicar só a origem, sem revelar destino');
    await p.waitForFunction(() => document.querySelectorAll('#mentorBoard svg.cg-shapes circle').length >= 1);
    await p.click('#mentorHint');
    const hint3Text = await p.textContent('#mentorFeedback');
    assert.match(hint3Text, /Dica 3 de 3/);
    assert.match(hint3Text, /Peão para e4 \(1\. e4\)/);
    assert.match(hint3Text, /e2 → e4/);
    await p.waitForFunction(() => document.querySelectorAll('#mentorBoard svg.cg-shapes line').length >= 1);

    // 7. Executar lances corretos com respostas automáticas do adversário
    await clickSquare(p, '#mentorBoard', 'e2');
    await clickSquare(p, '#mentorBoard', 'e4');
    await p.waitForFunction(() => (document.querySelector('#mentorMoveTrail')?.textContent || '').includes('e5'));
    assert.match(await p.textContent('#mentorFeedback'), /Peão para e5 \(1\.\.\. e5\)/);

    await clickSquare(p, '#mentorBoard', 'g1');
    await clickSquare(p, '#mentorBoard', 'f3');
    await p.waitForFunction(() => (document.querySelector('#mentorMoveTrail')?.textContent || '').includes('Nc6'));
    assert.match(await p.textContent('#mentorFeedback'), /Cavalo para c6 \(2\.\.\. Nc6\)/);
    assert.match(await p.textContent('#mentorStepLabel'), /2 de 3/);

    // Alternar modos de notação na sessão: Intermediário (tooltip + foco) e Avançado SAN sem perder progresso
    await p.click('#mentorNotIntermediate');
    assert.equal(await p.locator('#mentorNotIntermediate').getAttribute('aria-pressed'), 'true');
    assert.match(await p.textContent('#mentorStepLabel'), /2 de 3/);
    const interToken = p.locator('#mentorMoveTrail .not-intermediate').nth(2);
    await interToken.focus();
    await p.waitForSelector('#mentorNotationTooltip:not([hidden])');
    const tipText = await p.textContent('#mentorNotationTooltip');
    assert.match(tipText, /Cavalo para f3/i);
    assert.match(tipText, /g1 → f3/);
    const prefsInter = await p.evaluate(() => JSON.parse(localStorage.mentorPrefs || '{}'));
    assert.equal(prefsInter.notationMode, 'intermediate');

    await p.click('#mentorNotAdvanced');
    assert.equal(await p.locator('#mentorNotAdvanced').getAttribute('aria-pressed'), 'true');
    const advTrail = await p.textContent('#mentorMoveTrail');
    assert.match(advTrail, /1\. e4 e5 2\. Nf3 Nc6/);
    assert(!/Cavalo para f3/.test(advTrail), 'Modo avançado SAN deve ser compacto');
    const prefsAdv = await p.evaluate(() => JSON.parse(localStorage.mentorPrefs || '{}'));
    assert.equal(prefsAdv.notationMode, 'advanced');

    // Voltar para Iniciante para conferir feedback detalhado no desvio
    await p.click('#mentorNotBeginner');
    assert.equal(await p.locator('#mentorNotBeginner').getAttribute('aria-pressed'), 'true');

    // 8. Desvio tático real (3.Nxe5? pendurando o cavalo para Cxe5) -> explicação concreta + retry sem perder posição
    await clickSquare(p, '#mentorBoard', 'f3');
    await clickSquare(p, '#mentorBoard', 'e5');
    await p.waitForSelector('#mentorDeviationTools:not([hidden])');
    const blunderText = await p.textContent('#mentorFeedback');
    assert.match(blunderText, /pendurado|Nxe5|c6 → e5/i);
    await p.waitForFunction(() => document.querySelectorAll('#mentorBoard svg.cg-shapes line').length >= 1);

    // Testar visualização da ameaça e comparação
    await p.click('#mentorShowThreat');
    await p.click('#mentorCompare');
    await p.waitForFunction(() => document.querySelectorAll('#mentorBoard svg.cg-shapes line').length >= 2);

    // Tentar de novo sem perder o progresso (2 de 3 preservado)
    await p.click('#mentorRetry');
    await p.waitForSelector('#mentorDeviationTools', { state: 'hidden' });
    assert.match(await p.textContent('#mentorStepLabel'), /2 de 3/);

    // Concluir a linha de Brancas
    await clickSquare(p, '#mentorBoard', 'f1');
    await clickSquare(p, '#mentorBoard', 'c4');
    await p.waitForSelector('#mentorCompleteTools:not([hidden])');
    assert.match(await p.textContent('#mentorFeedback'), /Linha concluída/);

    // Verificar progresso salvo para Brancas
    const savedWhite = await p.evaluate(() => Object.values(JSON.parse(localStorage.mentorProgress || '{}')).filter(x => x.completed && x.color === 'w'));
    assert(savedWhite.length >= 1, 'Progresso concluído de Brancas deveria estar salvo');

    // 9. Inverter para Pretas -> tabuleiro orientado para Pretas e 1º lance das Brancas automático
    await p.click('#mentorFlipColor');
    await p.waitForFunction(() => {
      const el = document.querySelector('#mentorBoard');
      return el && (el.classList.contains('orientation-black') || Boolean(el.querySelector('.orientation-black')));
    });
    await p.waitForFunction(() => (document.querySelector('#mentorMoveTrail')?.textContent || '').includes('e4'));

    await clickSquare(p, '#mentorBoard', 'e7');
    await clickSquare(p, '#mentorBoard', 'e5');
    await p.waitForFunction(() => (document.querySelector('#mentorMoveTrail')?.textContent || '').includes('Nf3'));

    await clickSquare(p, '#mentorBoard', 'b8');
    await clickSquare(p, '#mentorBoard', 'c6');
    await p.waitForFunction(() => (document.querySelector('#mentorMoveTrail')?.textContent || '').includes('Bc4'));

    // Aguarda a resposta efetiva do Stockfish offline
    await p.click('#mentorAiExplain');
    await p.waitForSelector('#mentorAiBox:not([hidden])');
    await p.waitForFunction(() => !document.querySelector('#mentorAiExplain').disabled);
    const teacherText = await p.innerText('#mentorAiBox');
    assert.match(teacherText, /Stockfish/);
    assert.doesNotMatch(teacherText, /Ollama|não concluiu|Calculando/i);
    assert.match(teacherText, /[a-h][1-8]/);

    await clickSquare(p, '#mentorBoard', 'f8');
    await clickSquare(p, '#mentorBoard', 'c5');
    await p.waitForSelector('#mentorCompleteTools:not([hidden])');

    const savedBoth = await p.evaluate(() => Object.values(JSON.parse(localStorage.mentorProgress || '{}')).filter(x => x.completed));
    assert(savedBoth.length >= 2, 'Progresso concluído deveria estar salvo para Brancas e Pretas');

    // 10. Responsividade em 940x720 (tamanho mínimo da janela do Electron)
    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      if (win) win.setContentSize(940, 720);
    });
    await p.waitForTimeout(180);

    const sessionMetrics = await p.evaluate(() => {
      const boardRect = document.querySelector('#mentorBoard cg-board').getBoundingClientRect();
      const closeRect = document.querySelector('#close').getBoundingClientRect();
      const hintRect = document.querySelector('#mentorHint').getBoundingClientRect();
      const appEl = document.querySelector('#mentorApp');
      return {
        vw: window.innerWidth,
        vh: window.innerHeight,
        boardW: boardRect.width,
        boardH: boardRect.height,
        boardBottom: boardRect.bottom,
        boardRight: boardRect.right,
        closeRight: closeRect.right,
        hintBottom: hintRect.bottom,
        overflowX: appEl.scrollWidth - appEl.clientWidth
      };
    });
    assert(sessionMetrics.boardW >= 240 && sessionMetrics.boardH >= 240, 'Tabuleiro ficou pequeno demais em 940x720: ' + JSON.stringify(sessionMetrics));
    assert(Math.abs(sessionMetrics.boardW - sessionMetrics.boardH) <= 4, 'Tabuleiro perdeu proporção quadrada em 940x720');
    assert(sessionMetrics.boardBottom <= sessionMetrics.vh + 2, 'Tabuleiro cortado verticalmente em 940x720');
    assert(sessionMetrics.closeRight <= sessionMetrics.vw + 2, 'Botão fechar fora da viewport em 940x720');
    assert(sessionMetrics.overflowX <= 4, 'Overflow horizontal na sessão em 940x720');

    // Voltar ao explorador em 940x720 e conferir selo de progresso salvo
    await p.click('#mentorBack');
    await p.waitForSelector('#mentorExplorer:not([hidden])');
    assert.match(await p.textContent('#mentorVariants'), /Concluída|Dominada/);
    const explorerOverflow = await p.evaluate(() => {
      const el = document.querySelector('#mentorApp');
      return el.scrollWidth - el.clientWidth;
    });
    assert(explorerOverflow <= 4, 'Overflow horizontal no explorador em 940x720');

    // Persistência do modo de notação após fechar e reabrir o modal
    await p.click('#mentorNotIntermediate');
    await p.click('#close');
    await p.waitForFunction(() => !document.getElementById('modal').open);

    await p.click('#teachers');
    await p.waitForSelector('#mentorApp');
    assert.equal(await p.locator('#mentorNotIntermediate').getAttribute('aria-pressed'), 'true', 'Modo de notação deveria persistir ao reabrir');
    await p.click('#mentorNotBeginner');

    // 11. Fechar modal e comprovar que a partida principal não foi afetada
    await p.click('#close');
    await p.waitForFunction(() => !document.getElementById('modal').open);

    const mainAfter = await p.evaluate(() => ({
      moves: document.querySelector('#moves')?.textContent || '',
      rating: localStorage.rating || '',
      pieces: document.querySelectorAll('#board cg-board piece').length
    }));
    assert.deepEqual(mainAfter, mainSnapshot, 'A partida principal não pode ser alterada pelo módulo Mentor');
    assert.deepEqual(errors, [], 'Erros de runtime encontrados: ' + errors.join('; '));

    console.log('MENTOR OK');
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
