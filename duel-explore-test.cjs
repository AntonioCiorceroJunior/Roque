const { _electron } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

async function waitForBoardStable(page, selector, minStableFrames = 5) {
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

async function flushFrames(page, frames = 2) {
  await page.evaluate(async count => {
    for (let i = 0; i < count; i++) {
      await new Promise(resolve => requestAnimationFrame(resolve));
    }
  }, frames);
}

async function playRealMoveOnVarBoard(page) {
  await page.waitForTimeout(280);
  const beforeCount = await page.$eval('#varMoveCount', el => el.textContent.trim());
  const turn = await page.$eval('#varTurnBadge', el => el.dataset.turn);
  assert(turn === 'w' || turn === 'b', 'Turno inválido para lance na cópia: ' + turn);
  const colorClass = turn === 'w' ? 'white' : 'black';

  const pieces = page.locator(`#varBoard cg-board piece.${colorClass}`);
  const pieceCount = await pieces.count();
  assert(pieceCount > 0, 'Nenhuma peça encontrada para o lado da vez: ' + colorClass);

  for (let i = 0; i < pieceCount; i++) {
    const box = await pieces.nth(i).boundingBox();
    if (!box || box.width < 4 || box.height < 4) continue;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await flushFrames(page, 2);
    const dests = page.locator('#varBoard cg-board square.move-dest:visible');
    const destCount = await dests.count();
    if (destCount > 0) {
      const destBox = await dests.first().boundingBox();
      assert(destBox && destBox.width > 4, 'Casa destino sem dimensões válidas');
      await page.mouse.click(destBox.x + destBox.width / 2, destBox.y + destBox.height / 2);
      await flushFrames(page, 2);
      const promoVisible = await page.locator('#varPromote:not([hidden])').isVisible().catch(() => false);
      if (promoVisible) {
        await page.click('#varPromote [data-promo="q"]');
      }
      await page.waitForFunction(
        prev => document.querySelector('#varMoveCount')?.textContent?.trim() !== prev,
        beforeCount
      );
      return;
    }
  }
  throw new Error('Não foi possível executar lance legal na cópia');
}

function parsePlies(text) {
  const m = String(text || '').match(/(\d+)/);
  return m ? Number(m[1]) : 0;
}

async function run() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'roque-duel-explore-'));
  const app = await _electron.launch({
    executablePath: process.env.ROQUE_BIN,
    args: ['--user-data-dir=' + profile, ...(process.env.ROQUE_BIN ? [] : ['.'])]
  });

  try {
    const p = await app.firstWindow();
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('dialog', d => d.accept());
    p.setDefaultTimeout(16000);
    await p.context().setOffline(true);
    await p.waitForSelector('#homeView', { state: 'visible' });

    const storageBefore = await p.evaluate(() => ({
      games: localStorage.getItem('games'),
      rating: localStorage.getItem('rating'),
      missed: localStorage.getItem('missed'),
      intervals: localStorage.getItem('intervals'),
      studyPlan: localStorage.getItem('studyPlan'),
      mentorProgress: localStorage.getItem('mentorProgress')
    }));

    // 1. Abrir Duelo de mestres e verificar botão #duelExplore junto a Reiniciar e Baixar PGN
    await p.click('#duelNav');
    await p.click('#duelRosterDone');
    await p.waitForSelector('#duelDialog', { state: 'visible' });
    await p.waitForSelector('#duelExplore', { state: 'visible' });
    const box = await p.locator("#duelBoard").boundingBox();
    await p.mouse.move(box.x + box.width * 4.5/8, box.y + box.height * 6.5/8);
    await p.mouse.down();
    await p.mouse.move(box.x + box.width * 4.5/8, box.y + box.height * 4.5/8);
    await p.mouse.up();
    await p.waitForSelector("#duelExploreDialog[open]");
    assert.match(await p.textContent("#varMoveCount"), /1 lance/);
    await p.click("#duelBackLive");
    assert.match(await p.textContent('#duelExplore'), /Explorar/);
    const sameActionGroup = await p.evaluate(() => {
      const explore = document.getElementById('duelExplore');
      const reset = document.getElementById('duelReset');
      const pgn = document.getElementById('duelPgn');
      return Boolean(explore && reset && pgn && explore.parentElement === reset.parentElement && explore.parentElement === pgn.parentElement);
    });
    assert.equal(sameActionGroup, true, '#duelExplore deve estar inserido junto a Reiniciar e Baixar PGN');

    // 2. Cenário PAUSADO: iniciar, esperar ao menos 2 lances, pausar e explorar cópia isolada
    await p.selectOption('#duelSpeed', '220');
    await p.click('#duelStart');
    await p.waitForFunction(() => {
      const sans = Array.from(document.querySelectorAll('#duelMoves .duel-move-san')).filter(el => el.textContent.trim().length > 0);
      return sans.length >= 2;
    });
    await p.click('#duelPause');
    await p.waitForFunction(() => document.querySelector('#duelPause')?.textContent?.trim() === 'Continuar');

    const pausedMovesBefore = await p.$eval('#duelMoves', el => el.textContent);
    const pausedPlyText = await p.$eval('#duelPlyCount', el => el.textContent.trim());
    const pausedStatusBefore = await p.$eval('#duelStatus', el => el.textContent.trim());

    await p.click('#duelExplore');
    await p.waitForSelector('#duelExploreDialog[open]', { state: 'visible' });
    await waitForBoardStable(p, '#varBoard');

    assert.equal(await p.locator('#duelBackLive').isVisible(), true);
    assert.match(await p.textContent('#duelBackLive'), /Voltar ao vivo/);
    assert.match(await p.textContent('#duelExploreOrigin'), /Origem:/);
    assert.equal(await p.locator('#duelLiveTicker').getAttribute('data-state'), 'paused');
    assert.equal(await p.$eval('#duelLivePlies', el => el.textContent.trim()), pausedPlyText);

    // Fazer dois lances reais alternados na cópia (Brancas e Pretas), testar desfazer/refazer/reiniciar
    await playRealMoveOnVarBoard(p);
    assert.equal(await p.$eval('#varMoveCount', el => el.textContent.trim()), '1 lance');
    await playRealMoveOnVarBoard(p);
    assert.equal(await p.$eval('#varMoveCount', el => el.textContent.trim()), '2 lances');

    await p.click('#varUndo');
    assert.equal(await p.locator('#varMoves .var-move-btn.active').getAttribute('data-step'), '1');
    await p.click('#varRedo');
    assert.equal(await p.locator('#varMoves .var-move-btn.active').getAttribute('data-step'), '2');

    // Reiniciar linha de teste na posição de origem
    await p.click('#varReset');
    assert.equal(await p.$eval('#varMoveCount', el => el.textContent.trim()), '0 lances');

    // Fazer novo lance na cópia e voltar ao duelo pausado
    await playRealMoveOnVarBoard(p);
    assert.equal(await p.$eval('#varMoveCount', el => el.textContent.trim()), '1 lance');

    await p.click('#duelBackLive');
    await p.waitForFunction(() => !document.getElementById('duelExploreDialog')?.open);

    // Duelo principal deve seguir aberto, pausado e exatamente com os mesmos lances
    assert.equal(await p.evaluate(() => Boolean(document.getElementById('duelDialog')?.open)), true);
    assert.equal(await p.$eval('#duelPause', el => el.textContent.trim()), 'Continuar');
    assert.equal(await p.$eval('#duelMoves', el => el.textContent), pausedMovesBefore);
    assert.equal(await p.$eval('#duelStatus', el => el.textContent.trim()), pausedStatusBefore);

    // 3. Clique em lance anterior na notação #duelMoves + fechar com Escape
    const firstMoveLoc = p.locator('#duelMoves .duel-move-row').first().locator('.duel-move-san').first();
    const firstMoveSan = (await firstMoveLoc.textContent()).trim();
    assert(firstMoveSan.length > 0, 'Primeiro lance das brancas ausente na notação');
    await firstMoveLoc.click();
    await p.waitForSelector('#duelExploreDialog[open]', { state: 'visible' });
    await waitForBoardStable(p, '#varBoard');

    const originFromClick = await p.$eval('#duelExploreOrigin', el => el.textContent);
    assert(originFromClick.includes(firstMoveSan), 'Cabeçalho deve indicar o lance clicado na notação: ' + originFromClick);
    assert.match(originFromClick, /lance 1/i);
    assert.equal(await p.$eval('#varTurnBadge', el => el.dataset.turn), 'b', 'Após lance 1 das brancas, deve ser vez das pretas na cópia');

    // Fazer lance real na cópia a partir do lance 1 e fechar com Escape
    await playRealMoveOnVarBoard(p);
    assert.equal(await p.$eval('#varMoveCount', el => el.textContent.trim()), '1 lance');

    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.getElementById('duelExploreDialog')?.open);

    // Escape fecha apenas a exploração, preservando #duelDialog aberto e inalterado
    assert.equal(await p.evaluate(() => Boolean(document.getElementById('duelDialog')?.open)), true);
    assert.equal(await p.$eval('#duelPause', el => el.textContent.trim()), 'Continuar');
    assert.equal(await p.$eval('#duelMoves', el => el.textContent), pausedMovesBefore);

    // 4. Cenário AO VIVO: duelo correndo com relógio enquanto o espectador explora a cópia
    await p.click('#duelReset');
    await p.waitForSelector('#duelSwap:enabled');
    if (await p.locator('#duelTime').count()) {
      await p.selectOption('#duelTime', '5+0');
    }
    await p.selectOption('#duelSpeed', '220');
    await p.click('#duelStart');

    await p.waitForFunction(() => {
      const sans = Array.from(document.querySelectorAll('#duelMoves .duel-move-san')).filter(el => el.textContent.trim().length > 0);
      return sans.length >= 2;
    });

    const livePliesBefore = parsePlies(await p.$eval('#duelPlyCount', el => el.textContent));
    assert(livePliesBefore >= 2);

    await p.click('#duelExplore');
    await p.waitForSelector('#duelExploreDialog[open]', { state: 'visible' });
    await waitForBoardStable(p, '#varBoard');

    // Verificar relógios compactos visíveis no cabeçalho quando relógio do duelo está ativo
    assert.equal(await p.locator('#duelLiveClocks').isVisible(), true, 'Relógios compactos devem aparecer no cabeçalho ao vivo');
    assert.match(await p.$eval('#duelLiveClockW', el => el.textContent.trim()), /\d{2}:\d{2}/);

    // Fazer lance real na cópia enquanto o duelo real segue em paralelo
    await playRealMoveOnVarBoard(p);
    assert.equal(await p.$eval('#varMoveCount', el => el.textContent.trim()), '1 lance');

    // Aguardar o placar ao vivo no cabeçalho avançar enquanto o explorador está aberto
    await p.waitForFunction(prev => {
      const txt = document.querySelector('#duelLivePlies')?.textContent || '';
      const m = txt.match(/(\d+)/);
      return m && Number(m[1]) > prev;
    }, livePliesBefore);

    const livePliesWhileExploring = parsePlies(await p.$eval('#duelLivePlies', el => el.textContent));
    assert(livePliesWhileExploring > livePliesBefore, 'Duelo ao vivo deve continuar avançando sem pausar durante a exploração');

    // Voltar ao vivo e confirmar que o duelo principal está na posição atual avançada
    await p.click('#duelBackLive');
    await p.waitForFunction(() => !document.getElementById('duelExploreDialog')?.open);
    assert.equal(await p.evaluate(() => Boolean(document.getElementById('duelDialog')?.open)), true);

    const mainPliesAfterReturn = parsePlies(await p.$eval('#duelPlyCount', el => el.textContent));
    assert(mainPliesAfterReturn >= livePliesWhileExploring, 'Ao voltar ao vivo, diálogo principal deve exibir posição ao vivo atualizada');

    // Pausar para testar layout responsivo em 940x720 nos temas Névoa e Escuro
    const pauseTextNow = await p.$eval('#duelPause', el => el.textContent.trim());
    if (pauseTextNow === 'Pausar') {
      await p.click('#duelPause');
    }

    await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      if (win) win.setContentSize(940, 720);
    });
    await p.waitForTimeout(180);

    await p.click('#duelExplore');
    await p.waitForSelector('#duelExploreDialog[open]', { state: 'visible' });
    await waitForBoardStable(p, '#varBoard');

    const measureExplore = () => p.evaluate(() => {
      const dlg = document.getElementById('duelExploreDialog');
      const board = document.querySelector('#duelExploreDialog #varBoard cg-board').getBoundingClientRect();
      const back = document.getElementById('duelBackLive').getBoundingClientRect();
      const body = document.getElementById('duelExploreBody');
      return {
        vw: window.innerWidth,
        vh: window.innerHeight,
        boardW: board.width,
        boardH: board.height,
        boardBottom: board.bottom,
        backW: back.width,
        backRight: back.right,
        backBottom: back.bottom,
        overflowX: Math.max(dlg.scrollWidth - dlg.clientWidth, body.scrollWidth - body.clientWidth)
      };
    });

    const lightLayout = await measureExplore();
    assert(lightLayout.boardW >= 240 && lightLayout.boardH >= 240, 'Tabuleiro pequeno demais em 940x720 (Névoa): ' + JSON.stringify(lightLayout));
    assert(Math.abs(lightLayout.boardW - lightLayout.boardH) <= 4, 'Tabuleiro perdeu proporção quadrada em 940x720');
    assert(lightLayout.boardBottom <= lightLayout.vh + 2, 'Tabuleiro cortado verticalmente em 940x720 (Névoa): ' + JSON.stringify(lightLayout));
    assert(lightLayout.backW > 80 && lightLayout.backRight <= lightLayout.vw + 2 && lightLayout.backBottom <= lightLayout.vh + 2, 'Botão Voltar ao vivo fora da área visível');
    assert(lightLayout.overflowX <= 4, 'Overflow horizontal em 940x720 (Névoa): ' + lightLayout.overflowX);

    await p.evaluate(() => { document.documentElement.dataset.uiTheme = 'dark'; });
    await p.waitForTimeout(80);
    const darkLayout = await measureExplore();
    assert(darkLayout.overflowX <= 4, 'Overflow horizontal em 940x720 (Escuro): ' + darkLayout.overflowX);
    await p.evaluate(() => { delete document.documentElement.dataset.uiTheme; });

    await p.keyboard.press('Escape');
    await p.waitForFunction(() => !document.getElementById('duelExploreDialog')?.open);

    await p.click('#duelClose');
    await p.waitForSelector('#duelDialog', { state: 'hidden' });

    // 5. Snapshot isolado + posição final sem lance legal (xeque-mate): bloquear ações e orientar escolher lance anterior
    const terminalCheck = await p.evaluate(async () => {
      const [{ Chess }, { mountDuelExplorer, snapshotDuelPosition, describeExploreOrigin }] = await Promise.all([
        import('./node_modules/chess.js/dist/esm/chess.js'),
        import('./duel-explore.mjs')
      ]);

      // Verificar imutabilidade de snapshotDuelPosition em posição intermediária
      const liveSample = new Chess();
      liveSample.move('e4');
      liveSample.move('c5');
      const liveFenBefore = liveSample.fen();
      const snapPly1 = snapshotDuelPosition(liveSample, 1);
      const snapOriginLabel = describeExploreOrigin(snapPly1.originPly, snapPly1.originMove, snapPly1.originOpening);
      const liveUnchanged = liveSample.fen() === liveFenBefore && liveSample.history().length === 2;

      const mockGame = new Chess();
      mockGame.move('f3');
      mockGame.move('e5');
      mockGame.move('g4');
      mockGame.move('Qh4#');

      const mockDlg = document.createElement('dialog');
      mockDlg.id = 'mockTerminalDuelDialog';
      mockDlg.innerHTML = `
        <div class="duel-actions-sub">
          <button type="button" id="mockReset" class="duel-btn">Reiniciar</button>
          <button type="button" id="mockPgn" class="duel-btn">Baixar PGN</button>
        </div>
      `;
      document.body.appendChild(mockDlg);
      mockDlg.showModal();

      const api = mountDuelExplorer({
        dialog: mockDlg,
        getGame: () => mockGame,
        getStatus: () => '0-1 · Vitória das pretas por xeque-mate'
      });

      mockDlg.querySelector('#duelExplore').click();
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

      const expDlg = document.getElementById('duelExploreDialog');
      const isTerminalAttr = expDlg?.dataset?.terminal === 'true';
      const noteHidden = document.getElementById('duelExploreTerminalNote')?.hidden;
      const noteText = document.getElementById('duelExploreTerminalText')?.textContent || '';
      const prevBtnHidden = document.getElementById('duelExplorePrevMove')?.hidden;
      const undoDisabled = document.getElementById('varUndo')?.disabled;
      const redoDisabled = document.getElementById('varRedo')?.disabled;
      const resetDisabled = document.getElementById('varReset')?.disabled;
      const arrowDisabled = document.getElementById('varShowBestArrow')?.disabled;

      // Clicar em "Explorar lance anterior" deve abrir ply 3 jogável
      document.getElementById('duelExplorePrevMove')?.click();
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const afterPrevTerminal = expDlg?.dataset?.terminal || '';
      const afterPrevOrigin = document.getElementById('duelExploreOrigin')?.textContent || '';

      api.destroy();
      mockDlg.close();
      mockDlg.remove();

      return {
        liveUnchanged,
        snapPly1Turn: snapPly1.baseFen.split(' ')[1],
        snapOriginLabel,
        isTerminalAttr,
        noteHidden,
        noteText,
        prevBtnHidden,
        undoDisabled,
        redoDisabled,
        resetDisabled,
        arrowDisabled,
        afterPrevTerminal,
        afterPrevOrigin
      };
    });

    assert.equal(terminalCheck.liveUnchanged, true, 'snapshotDuelPosition não pode mutar a instância Chess original');
    assert.equal(terminalCheck.snapPly1Turn, 'b');
    assert.match(terminalCheck.snapOriginLabel, /1\.\s*e4/);
    assert.equal(terminalCheck.isTerminalAttr, true, 'Posição de xeque-mate deve ativar data-terminal="true"');
    assert.equal(terminalCheck.noteHidden, false, 'Aviso orientativo deve ficar visível em posição final');
    assert.match(terminalCheck.noteText, /lance anterior/i);
    assert.equal(terminalCheck.prevBtnHidden, false, 'Atalho para explorar lance anterior deve estar disponível');
    assert.equal(terminalCheck.undoDisabled, true);
    assert.equal(terminalCheck.redoDisabled, true);
    assert.equal(terminalCheck.resetDisabled, true);
    assert.equal(terminalCheck.arrowDisabled, true);
    assert.equal(terminalCheck.afterPrevTerminal, '', 'Ao voltar ao lance anterior, posição deve tornar-se jogável');
    assert.match(terminalCheck.afterPrevOrigin, /g4/);

    // 6. Confirmar isolamento total de persistência e zero erros de runtime
    const storageAfter = await p.evaluate(() => ({
      games: localStorage.getItem('games'),
      rating: localStorage.getItem('rating'),
      missed: localStorage.getItem('missed'),
      intervals: localStorage.getItem('intervals'),
      studyPlan: localStorage.getItem('studyPlan'),
      mentorProgress: localStorage.getItem('mentorProgress')
    }));

    assert.deepEqual(storageAfter, storageBefore, 'Explorar duelo não pode alterar games, rating, erros ou progresso');
    assert.deepEqual(errors, [], 'Erros de runtime encontrados: ' + errors.join('; '));

    console.log('DUEL EXPLORE OK');
  } finally {
    await app.close();
    fs.rmSync(profile, { recursive: true, force: true });
  }
}

if (require.main === module) {
  run().catch(err => {
    console.error(err);
    process.exitCode = 1;
  });
}
