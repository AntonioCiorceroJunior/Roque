import snapshot from './fide-snapshot.json' with {type:'json'};
const retired=new Set(['polgar','kramnik','kasparov','karpov','fischer','tal']);
export function applyRatings(profiles,list=snapshot){
 const key=s=>s.split('/').reverse().join('');
 if(!list?.ratings || !list.period || key(list.period)<key(snapshot.period))return;
 for(const p of profiles){
   const d=p[7],id=snapshot.map[d.id] ?? d.id?.match('^fide([0-9]+)$')?.[1],r=list.ratings[id];
   if(retired.has(d.id)||!r?.rank||!Number.isInteger(r.rating)||r.rating<1400||r.rating>3200)continue;
   if(!d.rosterOnly&&!d.fide?.current)d.peak=d.fide;
   d.fide={...d.fide,...r,current:true,period:list.period,note:'Lista clássica FIDE',url:'https://ratings.fide.com/profile/'+id};
   p[1]=r.rating;
   p[3]=Math.max(d.rosterOnly ? 12 : 9,Math.round(12+(r.rating-2450)/100));
 }
}
export function watchRatings(profiles,canUpdate,onUpdate){
 async function sync(){
   if(!canUpdate())return;
   try{
     const data=await window.fideSync?.latest();
     if(data&&canUpdate()){applyRatings(profiles,data);onUpdate()}
   }catch{}
 }
 window.addEventListener('online',sync);
 setInterval(sync,3600000);
 sync();
}
