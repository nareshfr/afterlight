'use strict';
const {sites}=require('./signal-sites.cjs');
const {randomBytes}=require('node:crypto');
const dist=(a,b)=>Math.hypot(b.x-a.x,b.depth-a.depth,b.altitude-a.altitude);

// Only the authority draws objectives. A seed reproduces the draw sequence
// for a given set of pilot positions, without changing the shared city.
function createDistribution({catalog=sites,seed=randomBytes(4).readUInt32LE(),
  mode,radius,altitude,approach=420,trip=1120,minTrip=720,maxTrip=1610,historySize=6}={}){
  // A Dead Air pickup must let a pilot start scoring without first
  // reversing out of the rim or descending from the pickup itself.
  if(mode==='dead')catalog=catalog.filter(s=>
    Math.hypot(s.x,s.depth-12000)+s.radius<=2*radius && s.altitude<=2*altitude);
  const history=[],openers=[];
  const random=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  function pick(pool,cost){
    const choices=pool.map(site=>({site,cost:cost(site)})).sort((a,b)=>a.cost-b.cost);
    // Soft choice among comparable routes, with a hard upper cost bound.
    const viable=choices.filter(c=>c.cost<=choices[0].cost+1.25);
    const choice=viable[Math.floor(random()*viable.length)].site;
    history.unshift(choice);history.length=Math.min(history.length,historySize);
    return choice;
  }
  function opening(){
    const options=catalog.filter(s=>s.depth>=9784&&s.depth<=11034&&Math.abs(s.x)<=500);
    const fresh=options.filter(s=>!openers.includes(s));
    const s=pick(fresh.length?fresh:options,()=>0);
    openers.unshift(s);openers.length=Math.min(3,openers.length);
    return s;
  }
  function pickup(field,avoid){
    const at=field.map(p=>p.current);
    const candidates=catalog.filter(s=>!avoid || dist(s,avoid)>=minTrip*2);
    return pick(candidates.length?candidates:catalog.filter(s=>s!==avoid),s=>{
      const distances=at.map(p=>dist(s,p)/2).sort((a,b)=>a-b);
      const [first,second=first]=distances;
      // Seek a meeting between the closest two. A spectator or straggler
      // cannot pull a duel to the opposite rim by sitting there.
      const mean=distances.reduce((n,d)=>n+d,0)/distances.length;
      return Math.abs(first-approach)/300 + (second-first)/410 + mean/1300 +
        (first<170?4:0)+(history.includes(s)?3:0)+(history[0]?.district===s.district ? .35 : 0);
    });
  }
  function receiver(from){
    const options=catalog.filter(s=>s!==from);
    const short=options.filter(s=>dist(from,s)>=2*minTrip && dist(from,s)<=2*maxTrip);
    return pick(short.length?short:options,s=>
      Math.abs(dist(from,s)/2-trip)/440+(history.includes(s)?4:0)+
      (s.district===from.district?1:0)+(history.slice(1,4).some(t=>t.district===s.district) ? .55 : 0));
  }
  return {opening,pickup,receiver};
}
module.exports={createDistribution,dist};
