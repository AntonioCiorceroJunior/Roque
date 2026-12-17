const { _electron }=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {Chess}=require('chess.js');
async function checkSquares(page,selector='#board'){
  const png=await page.locator(selector+' cg-board').screenshot({style:'cg-board > * {visibility:hidden!important}'});
  const light=await page.evaluate(async url=>{
    const img=new Image();img.src=url;await img.decode();
    const ctx=document.createElement('canvas').getContext('2d');
    ctx.canvas.width=img.width;ctx.canvas.height=img.height;ctx.drawImage(img,0,0);
    return Array.from({length:64},(_,i)=>ctx.getImageData((i%8+.5)*img.width/8,(Math.floor(i/8)+.5)*img.height/8,1,1).data[0]>190);
  },'data:image/png;base64,'+png.toString('base64'));
  light.forEach((square,i)=>assert.equal(square,(i%8+Math.floor(i/8))%2===0,'Cor na casa visual '+i));
}
module.exports={checkSquares};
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
      const flipped=await p.locator(id).evaluate(el=>el.classList.contains('orientation-black'));
      const x=(square.charCodeAt(0)-96.5)/8,y=(8.5-Number(square[1]))/8;
      await p.mouse.click(b.x+b.width*(flipped?1-x:x),b.y+b.height*(flipped?1-y:y));
    };
    for(let i=0;i<3;i++){await checkSquares(p);await p.click('#theme')}
    await p.evaluate(async()=>{
      const {schedule,dueTasks}=await import('./spacing.mjs');
      const a=schedule(null,false,10), q={a:['a','e2e4']};
      if(schedule(a,true,10)!==a || dueTasks(q,{a},10).length || dueTasks(q,{a},11).length!==1 || schedule(a,true,11).due!==13)throw Error('Agenda incorreta');
    });
    await p.click('#learn');
    await p.click('#demo');
    assert.equal(await p.evaluate(()=>localStorage.lesson0),undefined);
    await p.click('#demo');
    for(const [i,[title,,fen,move]] of require('./lessons.json').concat(require('./extra.json')).entries()){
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
    await p.waitForSelector('#grade');
    await p.click('#close');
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
    for(let i=0;i<3;i++){await checkSquares(p);await p.click('#theme')}
    await p.click('#hint');
    await p.waitForFunction(()=>document.querySelector('#message').textContent.includes('Sugestão'));
    await p.click('#give');
    await p.waitForSelector('#grade');
    await p.click('#close');
    assert.equal(await p.evaluate(()=>localStorage.rating),'784');
    await p.context().setOffline(true);
    await p.selectOption('#bot','25');
    await p.selectOption('#time','180');
    await p.click('#new');
    await p.waitForFunction(()=>document.querySelector('#moves').textContent.includes('1.'));
    assert(!/Treino/.test(await p.textContent('#bottom')));
    assert.match(await p.textContent('#clockb'),/^0[23]:/);
    await p.click('#give');
    await p.waitForSelector('#grade');
    await p.click('#close');
    await p.evaluate(async()=>{const {review}=await import('./replay.mjs');await review({pgn:'1. f3 e5 2. g4 Qh4#',side:'w'})});
    await p.waitForFunction(()=>document.querySelector('#progress')?.textContent.includes('Concluída'));
    assert.equal(await p.locator('#replay .kingMark').count(),2);
    assert.equal(await p.locator('#classes .category').count(),10);
    await p.click('[data-pane="numbers"]');
    assert.match(await p.innerText('#numbers'),/Capturas/);
    await p.click('[data-pane="grade"]');
    await p.click('[data-label="Erro grave"]');
    assert.equal(await p.locator('#replay .kingMark').count(),0);
    await p.click('#worst');
    assert.match(await p.textContent('#verdict'),/Capivarada/);
    await p.click('#compareMoves button:first-child');
    await p.waitForFunction(()=>document.querySelectorAll('#replay svg line').length===2);
    await p.click('#compareMoves button:last-child');
    await p.waitForFunction(()=>!document.querySelector('#replay svg line'));
    assert.equal(await p.locator('#badge').isVisible(),true);
    await p.click('#compareMoves button:nth-child(2)');
    await p.waitForFunction(()=>document.querySelectorAll('#replay svg line').length===1);
    await p.click('#compareMoves button:last-child');
    await p.click('#retry');
    await p.click('#solveHint');
    for(const square of (await p.textContent('#feedback')).match(/[a-h][1-8]/g))await click('#drill',square);
    await p.waitForFunction(()=>document.querySelector('#feedback').textContent.includes('Resolvido'));
    await p.click('#close');
    await p.evaluate(async()=>{const {review}=await import('./replay.mjs');await review({pgn:'1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8',side:'b',score:.5})});
    assert.equal(await p.locator('#replay .kingMark.draw').count(),2);
    assert.match(await p.textContent('#outcome'),/Empate por repetição/);
    await p.keyboard.press('ArrowLeft');
    assert.equal(await p.locator('#replay .kingMark').count(),0);
    await p.keyboard.press('End');
    assert.equal(await p.locator('#replay .kingMark.draw').count(),2);
    await p.click('#close');
    assert.deepEqual(errors,[]);
    console.log('OK');
  }finally{await app.close();fs.rmSync(profile,{recursive:true,force:true})}
}
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1});
