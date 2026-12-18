const { _electron } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

async function run() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'roque-'));
  const app = await _electron.launch({ executablePath: process.env.ROQUE_BIN, args: ['--user-data-dir=' + profile, ...(process.env.ROQUE_BIN ? [] : ['.'])] });
  try {
    const p = await app.firstWindow(), errors = [];
    let acceptDialogs = true;
    p.on('pageerror', e => errors.push(e.message));
    p.on('dialog', d => acceptDialogs ? d.accept() : d.dismiss());
    p.setDefaultTimeout(16000);
    await p.context().setOffline(true);
    await p.waitForSelector('#homeView', { state: 'visible' });
    const games = await p.evaluate(() => localStorage.getItem('games'));
    const rating = await p.evaluate(() => localStorage.getItem('rating'));
    await p.click('#duelNav');
    await p.click('#duelRosterDone');
    await p.waitForSelector('#duelDialog', { state: 'visible' });
    assert.strictEqual(await p.$eval('#duelWhite', el => el.value), 'carlsen');
    assert.strictEqual(await p.$eval('#duelBlack', el => el.value), 'supi');
    assert.ok(await p.locator('#duelWhite option').count() > 26);
    await p.click('#duelSwap');
    await p.click('#duelSwap');
    const boardPieces = await p.$$eval('#duelBoard cg-board piece', els => els.length);
    assert.strictEqual(boardPieces, 32);
    await p.click('#duelStart');
    await p.waitForFunction(()=>document.querySelector('#duelMoves').textContent.includes('e4'));
    assert.match(await p.$eval('#duelMoves', el => el.textContent), /e4/);
    await p.waitForFunction(() => {
      const moves = document.querySelector('#duelMoves').textContent;
      return moves.includes('c5');
    });
    await p.click('#duelPause');
    const movesBeforePause = await p.$eval('#duelMoves', el => el.textContent);
    await p.waitForTimeout(1500);
    const movesAfterPause = await p.$eval('#duelMoves', el => el.textContent);
    assert.strictEqual(movesBeforePause, movesAfterPause);
    await p.click('#duelStep');
    await p.waitForFunction(previous=>document.querySelector('#duelMoves').textContent!==previous,movesBeforePause);
    assert.ok(await p.$eval('#duelSource', el => el.textContent.trim().length > 0));
    await p.click('#duelReset');
    await p.waitForSelector('#duelSwap:enabled');
    await p.click('#duelSwap');
    await p.selectOption('#duelMode', 'best');
    await p.click('#duelStart');
    await p.waitForFunction(()=>/[a-h][1-8]/.test(document.querySelector('#duelMoves').textContent));
    await p.click('#duelClose');
    await p.waitForSelector('#duelDialog', { state: 'hidden' });
    assert.strictEqual(await p.evaluate(() => localStorage.getItem('games')), games);
    assert.strictEqual(await p.evaluate(() => localStorage.getItem('rating')), rating);
    assert.strictEqual(errors.length, 0);
    console.log('DUEL OK');
  } finally {
    await app.close();
    fs.rmSync(profile, { recursive: true, force:true });
  }
}

run().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
