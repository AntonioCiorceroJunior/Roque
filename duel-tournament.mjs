import { portraitCredit } from './duel-roster.mjs';
export function mountTournament(profiles, launch, finish) {
 const $ = id => document.getElementById(id);
 const names=new Map(profiles.map(p=>[p[7].id,p[0]]));
 const dialog=document.createElement('dialog');
 dialog.id='tournamentDialog';
 dialog.innerHTML='<button id="closeCup">Fechar</button><h2>Todos contra todos</h2><section><input type="search" id="tournamentSearch" placeholder="Buscar mestre"><div id="tournamentList"></div><button id="startTournament"></button></section><section hidden><pre></pre><button id="nextGame">Próxima partida</button></section>';
 document.body.append(dialog);
 const [setup,results]=dialog.querySelectorAll('section');
 const button=document.createElement('button');
 button.id='createTournament';
 button.textContent='Torneio';
 $('duelRosterOpen').after(button);
 $('closeCup').onclick=()=>dialog.close();
 let games=[],score=new Map(),index=0,waiting=false;
 const active=()=>games.length>0;
 const selected=new Set();
 const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 function render(){
   const list=$('tournamentList');
   list.replaceChildren();
   for(const [id,name] of names){
     if(!norm(name).includes(norm($('tournamentSearch').value)))continue;
     const label=document.createElement('label'),box=document.createElement('input');
     box.type='checkbox';box.value=id;box.checked=selected.has(id);box.disabled=!box.checked&&selected.size>=8;
     box.onchange=()=>{if(box.checked)selected.add(id);else selected.delete(id);render()};
     const img=document.createElement('img');
     img.src='portraits/'+encodeURIComponent(id)+'.jpg';img.alt='';img.loading='lazy';img.title=portraitCredit(id);
     label.append(box,img,name);list.append(label);
   }
   $('startTournament').disabled=selected.size<2;
   $('startTournament').textContent='Começar torneio · '+selected.size+' de 8';
 }
 function show(){
   setup.hidden=active();results.hidden=!active();
   if(active()){
     results.querySelector('pre').textContent='Partida '+(index+1)+' de '+games.length+'\n\n'+[...score].sort((a,b)=>b[1]-a[1]).map(([id,n])=>n+'   '+names.get(id)).join('\n');
     $('nextGame').hidden=!waiting;
     $('nextGame').textContent=index+1===games.length?'Encerrar torneio':'Próxima partida';
   }else render();
   if(!dialog.open)dialog.showModal();
 }
 button.onclick=show;
 $('tournamentSearch').oninput=render;
 function play(){waiting=false;dialog.close();launch(...games[index])}
 $('startTournament').onclick=()=>{
   const ids=[...selected];
   score=new Map(ids.map(id=>[id,0]));
   ids.forEach((a,i)=>ids.slice(i+1).forEach((b,k)=>games.push(k%2?[b,a]:[a,b])));
   button.textContent='Placar';play();
 };
 function cancel(){games=[];index=0;waiting=false;button.textContent='Torneio';dialog.close()}
 $('nextGame').onclick=()=>{if(++index===games.length){cancel();finish()}else play()};
 function record(result){
   if(!active()||waiting)return;
   const [a,b]=games[index],n=result==='1-0'?1:result==='0-1'?0:0.5;
   score.set(a,score.get(a)+n);score.set(b,score.get(b)+1-n);
   waiting=true;show();
 }
 return {active,record,cancel};
}
