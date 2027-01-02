'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createRun}=require('../signal-run.cjs');
const {createScoring,tuning}=require('../signal-scoring.cjs');
const {createDistribution,dist}=require('../signal-distribution.cjs');
const {sites}=require('../signal-sites.cjs');
const [gate,mira]=sites;

function fixture(mode,options={}){
  const room=createRun({mode,countdown:50,catalog:[gate,mira],...options});
  const pilots=[1,2].map(id=>({id,name:'Pilot '+id,epoch:0,pilot:{launch(){},sees:()=>true},
    current:{...gate,depth:gate.depth-id*110,heading:0,vx:0,vz:-120}}));
  let now=0;
  function tick(n=1,move=0){
    for(let i=0;i<n;i++){
      now+=50;
      for(const p of pilots){p.lastInput=now;p.current.depth+=move;}
      room.tick(now,pilots);
      for(const p of pilots)p.before={...p.current};
    }
    return room.state(pilots,now);
  }
  pilots.forEach(p=>room.vote(p,true));
  tick(2);
  pilots[0].current.depth=gate.depth;
  tick();
  return {tick,room,a:pilots[0],b:pilots[1]};
}

test('Rush only pays pursuit in sight and converts once after real new progress',()=>{
  const {a,b,tick}=fixture('rush');
  b.pilot.sees=()=>false;
  tick(30,6);
  assert.equal(a.score,1);assert.equal(b.score,0);
  b.pilot.sees=()=>true;
  b.interact=true;b.heldSince=1650;
  assert.equal(tick(34,6).carrier,b.id);
  assert.equal(b.score,2);
  tick(36,6);
  assert.equal(b.score,2); // still catching up to previous best
  tick(35,6);
  assert.equal(b.tally.conversions,1);
  const earned=b.score;
  tick(30,-5);tick(30,5);
  assert.equal(b.score,earned);
  tick(20,6);
  assert.equal(b.tally.pursuits,1);assert.equal(b.tally.conversions,1);
});

test('Rush receiver sniping pays the minimum and repeated transfers cannot farm credit',()=>{
  const score=createScoring({...tuning,mode:'rush'});
  const a={current:{...gate}},b={current:{...gate}},field=[a,b];
  field.forEach(score.reset);score.leg(field);score.take(field,a,mira,false,0);
  a.current.depth=mira.depth-mira.radius-20;
  score.advance(a,mira,false);
  for(let i=0;i<3;i++){
    b.current.depth=a.current.depth-50;
    score.take(field,b,mira,true,0);
    b.current.depth+=50;score.advance(b,mira,false);
    assert.equal(b.score,0);
  }
  score.advance(b,mira,true);
  assert.equal(score.deliver(b),2);
  assert.ok(a.score>20);assert.equal(b.score,2);
});

test('Dead Air reverses roles without a receiver, retains fractions and forces rotation',()=>{
  const {a,b,tick}=fixture('dead',{relay:4000});
  assert.equal(tick(21,6).target,null);assert.equal(a.score,1);
  b.interact=true;b.heldSince=1200;
  assert.equal(tick(34,6).carrier,b.id);
  const prior=a.score;
  tick(30,6);assert.equal(a.score,prior);assert.equal(b.score,1);
  const m=tick(50,6);
  assert.equal(m.carrier,null);assert.ok(m.target);
});

test('hover, stale velocity, the ceiling and the rim cannot earn possession',()=>{
  for(const patch of [{vz:0},{},{altitude:281},{x:6040}]){
    const {a,tick}=fixture('dead');
    Object.assign(a.current,patch);
    const m=tick(106,Object.keys(patch).length?4:0);
    assert.equal(a.score,0);
    assert.equal(m.carrier,null);
  }
});

test('Dead Air rejects tight circuits and spot movement after the travel window',()=>{
  const {a,tick}=fixture('dead');
  for(let i=0;i<180;i++)tick(1,i%2?6:-6);
  assert.ok(a.score<=3);assert.ok(a.status.includes('Drop')||!a.status);
});

test('Free Flight ignores votes. A stalled tie ends in a draw and a rematch clears all points',()=>{
  const free=fixture('free').tick(40);
  assert.equal(free.phase,'practice');assert.equal(free.target,null);
  const {a,b,tick,room}=fixture('dead',{duration:200,extraTime:300});
  assert.equal(tick(4).phase,'overtime');
  const result=tick(6);
  assert.equal(result.phase,'results');assert.equal(result.winner,null);
  a.score=40;room.vote(a,true);room.vote(b,true);
  const m=tick();
  assert.equal(m.phase,'countdown');assert.equal(m.carrier,null);assert.equal(a.score,0);
});

test('station draw is repeatable with a seed, rotates openings and visits all six districts',()=>{
  function sample(){
    const d=createDistribution({seed:2026}),history=[];
    for(let round=0;round<20;round++){
      let s=d.opening();
      if(round)assert.notEqual(s,history.at(-10));
      for(let i=0;i<5;i++){
        const t=d.receiver(s);
        assert.ok(dist(s,t)/2>=720 && dist(s,t)/2<=1610);
        history.push(s,t);
        s=d.pickup([{current:t},{current:{...t,x:t.x-140}}]);
      }
    }
    return history;
  }
  const history=sample();
  assert.deepEqual(history,sample());
  assert.equal(new Set(history.map(s=>s.district)).size,6);
});

test('when the winner leaves, results persist without holding up online rematch voters',()=>{
  const {a,b,room,tick}=fixture('rush',{duration:350});
  a.current={...mira};
  tick(8);
  room.leave(a);
  const end=room.state([b],1000);
  assert.equal(end.winner,a.id);
  assert.equal(end.players[1].offline,true);
  assert.match(end.players[1].detail,/Delivery 10/);
  room.practice([b]);
  assert.equal(room.state([b],1100).players.length,1);
});

test('post-drop re-acquisition does not repay Rush approach distance',()=>{
  const {tick,a}=fixture('rush');
  tick(100,6);
  const bank=a.score;
  assert.ok(bank>0);
  a.current.recovery=.5;tick();
  a.current={...gate,vz:-120,heading:0};
  tick(101,6);
  assert.equal(a.score,bank);
});

test('active possession only earns in valid airspace and carries fractions across steals',()=>{
  const {tick,a,b}=fixture('dead',{lock:100,shield:0});
  tick(12,5);
  b.heldSince=0;b.interact=true;
  assert.equal(tick(2,5).carrier,b.id);
  b.interact=false;
  a.current.heading=Math.PI;a.heldSince=0;a.interact=true;
  assert.equal(tick(2,5).carrier,a.id);
  tick(10,5);
  assert.equal(a.score,1);
  assert.equal(b.score,0);
});

test('Dead Air rotations stay inside the scoring radius even for pilots on the outer rim',()=>{
  const d=createDistribution({...tuning,seed:773,mode:'dead'});
  for(const current of sites){
    const spot=d.pickup([{current}]);
    assert.ok(Math.hypot(spot.x,spot.depth-12000)+spot.radius<=tuning.radius*2);
    assert.ok(spot.altitude<=tuning.altitude*2);
  }
});

test('results never round possession time above the awarded whole second',()=>{
  const score=createScoring({...tuning,mode:'dead'}),p={};
  score.reset(p);
  p.tally.active=49999.98;
  assert.match(score.detail(p),/^49\.9 s/);
});
