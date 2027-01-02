'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createRun,entry}=require('../signal-run.cjs');
const {createPilot}=require('../simulation.cjs');
const [gate,mira]=require('../signal-sites.cjs').sites;
function room(count=2,options={}){
  let now=0;
  const run=createRun({catalog:[gate,mira],countdown:50,...options});
  const pilots=Array.from({length:count},(_,i)=>({
    id:i+1,name:'Pilot '+i,pilot:{launch(){},sees:()=>true},
    epoch:0,heldSince:0,current:{...gate,depth:gate.depth-120,heading:0}
  }));
  const tick=(dt=50)=>{
    now+=dt;
    for(const p of pilots)p.lastInput=now;
    run.tick(now,pilots);
    for(const p of pilots)p.before={...p.current};
    return run.state(pilots,now);
  };
  pilots.forEach(p=>run.vote(p,true));
  assert.equal(tick().phase,'countdown');
  assert.equal(tick().phase,'live');
  return {run,pilots,tick};
}

test('entry is swept in 3D and resolves a same-frame race exactly once',()=>{
  const left={...gate,x:-100},right={...gate,x:100};
  assert.equal(entry(left,right,gate),.16);
  assert.equal(entry({...left,altitude:500},{...right,altitude:500},gate),Infinity);
  const {pilots:[a,b],tick}=room();
  a.current.depth=gate.depth;
  b.current.depth=gate.depth+30;
  assert.equal(tick().carrier,b.id);
  b.current={...mira};
  assert.equal(tick().players[1].score,1);
  assert.equal(tick().players[1].score,1);
});

test('release, grace, solid obstruction, simultaneous locks and protection',()=>{
  const {pilots:[a,b,c],tick}=room(3,{lock:200});
  a.current.depth=gate.depth;
  tick();
  b.interact=true;
  assert.equal(tick().locks[0].progress,.25);
  b.interact=false;
  assert.equal(tick().locks[0].progress,0);
  b.interact=true;tick();
  b.pilot.sees=()=>false;
  assert.equal(tick().locks[0].progress,.25);
  assert.equal(tick(330).locks[0].progress,0);
  b.pilot.sees=()=>true;
  c.interact=true;
  tick();tick();tick();
  assert.equal(tick().carrier,b.id);
  assert.equal(tick().locks[1].reason,'Protected');
  c.current.heading=Math.PI;c.current.depth-=50;
  assert.equal(tick(2600).locks[1].reason,'Face carrier');
  c.current.depth-=400;
  assert.equal(tick().locks[1].reason,'Close to 110 m');
});

test('hidden carrier does not leak live pose, momentum or lock through cover',()=>{
  const {run,pilots:[a,b],tick}=room();
  a.current.depth=gate.depth;tick();
  const view=()=>run.view(b,[{id:a.id,name:a.name,pose:a.current}],250)[0];
  assert.equal(view().pose.depth,gate.depth);
  a.current={...a.current,depth:gate.depth+40,vx:70};
  b.pilot.sees=()=>false;b.interact=true;
  assert.equal(tick().locks[0].reason,'Sight blocked');
  assert.equal(view().stale,true);
  assert.equal(view().pose.depth,gate.depth);
  assert.equal(view().pose.vx,undefined);
});

test('recovery supersedes delivery, disconnect drops the signal and a lone pilot returns to practice',()=>{
  const {run,pilots,tick}=room(3);
  const [a,b]=pilots;
  a.current.depth=gate.depth;tick();
  a.current={...mira,recovery:.85};
  const dropped=tick();
  assert.equal(dropped.carrier,null);
  assert.equal(dropped.players[0].score,0);
  b.current={...dropped.target};
  assert.equal(tick().carrier,b.id);
  run.leave(b);pilots.splice(1,1);
  assert.equal(tick().carrier,null);
  pilots.pop();
  assert.equal(tick().phase,'practice');
});

test('tied leaders only, sudden death, results, unanimous rematch and free flight',()=>{
  const {run,pilots,tick}=room(3,{duration:300});
  const [a,b,c]=pilots;
  a.score=b.score=1;
  assert.equal(tick(300).phase,'overtime');
  c.current={...gate};
  assert.equal(tick().carrier,null);
  a.current={...gate};tick();
  a.current={...mira};
  assert.equal(tick().winner,a.id);
  run.vote(a,true);run.vote(b,true);
  assert.equal(tick().phase,'results');
  run.vote(c,true);
  assert.equal(tick().phase,'countdown');
  assert.equal(tick().players[0].score,0);
  c.score=1;
  assert.equal(tick(310).winner,c.id);
  run.practice();
  assert.equal(tick().phase,'practice');
});

test('real authoritative flight crosses gate and receiver at speed for all four lanes',()=>{
  const {pilots,tick}=room(4);
  pilots.forEach((p,i)=>{p.pilot=createPilot(i);p.pilot.launch(i);});
  let m;
  for(let i=0;i<720;i++){
    for(const p of pilots){p.pilot.step(.05,1);p.current=p.pilot.pose();}
    m=tick();
  }
  assert.ok(pilots.every(p=>p.current.depth>mira.depth&&p.current.speed>70 && p.current.speed<78));
  assert.equal(m.players.reduce((n,p)=>n+p.score,0),1);
});

test('a match ends in a stable hover at the finish location before returning to free flight',()=>{
  const pilot=createPilot(0);
  for(let i=0;i<110;i++)pilot.step(.05,1);
  assert.ok(pilot.pose().speed>50);
  const {x,depth,altitude}=pilot.pose();
  pilot.park();
  pilot.step(.05,0);
  const end=pilot.pose();
  assert.equal(end.speed,0);
  assert.deepEqual([end.x,end.depth,end.altitude],[x,depth,altitude]);
});
