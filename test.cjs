const { _electron }=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {Chess}=require('chess.js');
async function run(){
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'roque-'));
  const app=await _electron.launch({executablePath:process.env.ROQUE_BIN,args:['--user-data-dir='+profile,...(process.env.ROQUE_BIN?[]:['.'])]});
  try{
    const p=await app.firstWindow(), errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('dialog',d=>d.accept());
    p.setDefaultTimeout(12000);
    await p.waitForSelector('#board cg-board piece');
    assert.equal(await p.locator('#board cg-board piece').count(),32);
    assert.equal(await p.locator('#bot option').count(),53);
    const click=async(id,square)=>{
      const b=await p.locator(id).boundingBox();
      await p.mouse.click(b.x+b.width*(square.charCodeAt(0)-96.5)/8,b.y+b.height*(8.5-Number(square[1]))/8);
    };
    await p.click('#learn');
    for(const [i,[title,,fen,move]] of require('./lessons.json').entries()){
      assert(new Chess(fen).move(move));
      if(i) await p.click('#next');
      await p.waitForTimeout(270);
      await click('#practice',move.slice(0,2));
      await click('#practice',move.slice(2));
      await p.waitForFunction(i=>localStorage['lesson'+i]==='1',i);
      console.log(title,await p.textContent('#feedback'));
    }
    await p.click('#close');
    await click('#board','e2');
    await click('#board','e4');
    await p.waitForFunction(()=>document.querySelector('#moves').textContent.trim().split(/\s+/).length>=3);
    console.log(await p.textContent('#opening'));
    await p.click('#give');
    assert.equal(await p.evaluate(()=>localStorage.rating),'784');
    await p.click('#stats');
    await p.click('#content button');
    await p.waitForSelector('#content .practice piece');
    await p.waitForFunction(()=>document.querySelector('#content').innerText.includes('Concluída'));
    await p.keyboard.press('End');
    assert(await p.isDisabled("#last"));
    await p.keyboard.press("ArrowLeft");
    assert(!await p.isDisabled("#last"));
    await p.keyboard.press("Home");
    assert(await p.isDisabled("#first"));
    await p.keyboard.press("ArrowRight");
    console.log(await p.innerText('#content'));
    await p.click('#close');
    await p.selectOption('#side','b');
    await p.selectOption('#bot','4');
    await p.click('#new');
    await p.waitForFunction(()=>document.querySelector('#status').textContent==='Sua vez');
    await p.click('#hint');
    await p.waitForFunction(()=>document.querySelector('#message').textContent.includes('Sugestão'));
    await p.click('#give');
    assert.equal(await p.evaluate(()=>localStorage.rating),'784');
    await p.context().setOffline(true);
    await p.selectOption('#bot','25');
    await p.selectOption('#time','180');
    await p.click('#new');
    await p.waitForFunction(()=>document.querySelector('#moves').textContent.includes('1.'));
    assert(!/Treino/.test(await p.textContent('#bottom')));
    assert.match(await p.textContent('#clockb'),/^0[23]:/);
    await p.click('#give');
    await p.evaluate(async()=>{const {review}=await import('./replay.mjs');await review({pgn:'1. f3 e5 2. g4 Qh4#',side:'w'})});
    await p.click('#worst');
    assert.match(await p.textContent('#verdict'),/Erro grave/);
    await p.click('#retry');
    await p.click('#solveHint');
    for(const square of (await p.textContent('#feedback')).match(/[a-h][1-8]/g))await click('#drill',square);
    await p.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('Resolvido'));
    assert.deepEqual(errors,[]);
    console.log('OK');
  }finally{await app.close();fs.rmSync(profile,{recursive:true,force:true})}
}
run().catch(e=>{console.error(e);process.exitCode=1});
