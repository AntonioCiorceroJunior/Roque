const { _electron } = require('playwright');
const { Chess } = require('chess.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const puzzles = require('./puzzles.json');

async function run() {
  const {courses} = await import('./courses-data.mjs');
  const {dailyPuzzle,dayKey,mirrorLesson,streak} = await import('./course-core.mjs');
  assert.equal(streak(['2026-12-30','2026-12-31'],new Date(2027,0,1)),2);
  assert.equal(streak(['2026-12-30'],new Date(2027,0,1)),0);
  assert.deepEqual(dailyPuzzle(puzzles,new Date(2026,11,19,0)),dailyPuzzle(puzzles,new Date(2026,11,19,23,59)));
  const daily = dailyPuzzle(puzzles);
  for (const lesson of [...courses.flatMap(c=>c.lessons),daily]) {
    const other = mirrorLesson(lesson);
    assert.deepEqual(mirrorLesson(other),lesson);
    const game = new Chess(other.fen);
    for (const uci of other.line) game.move(uci);
  }
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'roque-courses-'));
  const app=await _electron.launch({args:['--user-data-dir='+profile,'.']});
  try {
    const p=await app.firstWindow(),errors=[];
    p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
    p.setDefaultTimeout(5500);
    const snap=async name=>{if(process.env.COURSE_PREVIEW)await p.screenshot({path:path.join(os.tmpdir(),name+'.png')})};
    async function solve(lesson,echo=false) {
      await p.locator("#courseBoard cg-board").waitFor({state:"visible"});
      const box=await p.locator('#courseBoard cg-board').boundingBox();
      assert(box.width>200 && Math.abs(box.width-box.height)<2);
      const white=lesson.fen.split(' ')[1]==='w';
      async function click(square) {
        const x=square.charCodeAt(0)-97,y=8-Number(square[1]);
        await p.mouse.click(box.x+box.width*((white?x:7-x)+.5)/8,box.y+box.height*((white?y:7-y)+.5)/8);
      }
      for(let i=0;i<lesson.line.length;i+=2) {
        if(i) await p.waitForFunction(()=>document.querySelector('#feedback').textContent.startsWith('Sua vez'));
        const u=lesson.line[i];
        await click(u.slice(0,2));
        await click(u.slice(2,4));
        await p.waitForFunction(n=>document.getElementById('courseBoard').dataset.ply >= n,i+1);
      }
      await p.waitForSelector(echo?'#nextUnit':'#echoLesson');
    }
    await p.click('#homeCourses');
    await p.waitForSelector('#openDaily');
    await snap('roque-library');
    assert.equal(await p.locator('.unit').count(),12);
    await p.locator('.unit').first().click();
    await p.click('#courseHint');
    await snap('roque-lesson');
    const firstBox=await p.locator('#courseBoard cg-board').boundingBox();
    for(const rank of [2,4]) await p.mouse.click(firstBox.x+firstBox.width*3.5/8,firstBox.y+firstBox.height*(8.5-rank)/8);
    await p.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('linha proposta'));
    const start=Date.now();
    await p.click('#courseExplain');
    await p.waitForFunction(()=>document.querySelector('#courseTeacherNote').textContent.includes('Sua tentativa'));
    const note=await p.innerText('#courseTeacherNote');
    assert.match(note,/e4/);
    assert.match(note,/d4/);
    assert.match(note,/possível/);
    console.log('Comparação na aula em',Date.now()-start,'ms',note);
    await solve(courses[0].lessons[0]);
    await p.click('#echoLesson');
    await solve(mirrorLesson(courses[0].lessons[0]),true);
    await p.click('#libraryBack');
    for(const [idx,lesson] of courses.flatMap(c=>c.lessons).entries()) {
      if (!idx) continue;
      await p.locator('.unit').nth(idx).click();
      await solve(lesson);
      await p.click('#libraryBack');
    }
    await p.click('#openDaily');
    await solve(daily);
    await p.keyboard.press('Escape');
    await p.reload();
    await p.click('#coursesNav');
    assert.match(await p.innerText('#openDaily'),/Resolvido/);
    const state=await p.evaluate(()=>JSON.parse(localStorage['roque.courses.v1']));
    assert.deepEqual(state.days,[dayKey()]);
    assert.equal(state.done.length,12);
    assert.deepEqual(state.echo,[state.done[0]]);
    assert.deepEqual(errors,[]);
    console.log('Cursos, espelho, desafio e persistência OK');
  } finally {
    await app.close();
    fs.rmSync(profile,{recursive:true,force:true});
  }
}
run().catch(e=>{ console.error(e);process.exitCode=1; });
