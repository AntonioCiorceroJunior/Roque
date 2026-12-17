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
    p.setDefaultTimeout(12000);
    await p.waitForSelector('#homeView', { state: 'visible' });
    await p.click('#play');
    await p.waitForSelector('#botGallery');
    await p.selectOption('#gallerySide','w');
    await p.click('#botStartMatch');
    await p.waitForFunction(() => !document.getElementById('modal').open);
    await p.waitForSelector('#board cg-board piece');
    assert.equal(await p.locator('#board cg-board piece').count(), 32);
    assert.equal(await p.locator('#bot').isHidden(), true);
    assert.equal(await p.locator('#bot option').count(), 81);
    const click = async (id, square) => {
      const b = await p.locator(id).boundingBox();
      const x = (square.charCodeAt(0) - 96.5) / 8, y = (8.5 - Number(square[1])) / 8;
      await p.mouse.click(b.x + x * b.width, b.y + y * b.height);
    };

    await p.waitForSelector('#liveEval', { state: 'visible' });
    assert.equal(await p.locator('#liveEvalValue').textContent(), '');
    const edge = () => p.locator('#liveEval').evaluate(el=>parseFloat(getComputedStyle(el).getPropertyValue('--edge')));
    assert.equal(await edge(),50);
    await click('#board cg-board', 'e2');
    await click('#board cg-board', 'e4');
    await p.waitForFunction(() => /\d/.test(document.getElementById('liveEvalValue').textContent));
    assert.equal(await p.locator('#undo').isEnabled(), true);
    await p.click('#undo');
    await p.waitForTimeout(700);
    assert.equal(await p.locator('#liveEvalValue').textContent(), '');

    assert.equal(await edge(),50);
    await p.evaluate(async () => {
      const { review } = await import('./replay.mjs');
      await review({ pgn: '1. e4 e5', side: 'w' });
    });

    await p.click('#begin');
    await p.click('#first');
    assert.equal(await p.locator('#reviewEvalValue').textContent(), '');
    await p.click('#step');
    await p.waitForFunction(() => /\d/.test(document.getElementById('reviewEvalValue').textContent));
    assert.deepEqual(errors, []);
    console.log('EVALUATION OK');
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await app.close();
    fs.rmSync(profile, { recursive: true, force:true });
  }
}
run().catch(e=>{ console.error(e); process.exitCode=1; });
