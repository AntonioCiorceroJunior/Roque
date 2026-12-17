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

async function run() {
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
    assert.equal(await p.locator('#mentorTeachers .mentor-avatar-svg').count(), 4);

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

    // 6. Dica gradual em 3 níveis com destaque e seta no Chessground
    await p.click('#mentorHint');
    assert.match(await p.textContent('#mentorFeedback'), /Dica 1 de 3/);
    await p.click('#mentorHint');
    assert.match(await p.textContent('#mentorFeedback'), /Dica 2 de 3/);
    await p.waitForFunction(() => document.querySelectorAll('#mentorBoard svg.cg-shapes circle').length >= 1);
    await p.click('#mentorHint');
    assert.match(await p.textContent('#mentorFeedback'), /Dica 3 de 3/);
    assert.match(await p.textContent('#mentorFeedback'), /e2 → e4/);
    await p.waitForFunction(() => document.querySelectorAll('#mentorBoard svg.cg-shapes line').length >= 1);

    // 7. Executar lances corretos com respostas automáticas do adversário
    await clickSquare(p, '#mentorBoard', 'e2');
    await clickSquare(p, '#mentorBoard', 'e4');
    await p.waitForFunction(() => (document.querySelector('#mentorMoveTrail')?.textContent || '').includes('e5'));

    await clickSquare(p, '#mentorBoard', 'g1');
    await clickSquare(p, '#mentorBoard', 'f3');
    await p.waitForFunction(() => (document.querySelector('#mentorMoveTrail')?.textContent || '').includes('Nc6'));
    assert.match(await p.textContent('#mentorStepLabel'), /2 de 3/);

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

    // Explicação opcional por IA (funciona offline ou com Ollama local sem erros)
    await p.click('#mentorAiExplain');
    await p.waitForSelector('#mentorAiBox:not([hidden])');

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
