'use strict';
const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const code=['afterlight-world','afterlight-lab'].map(name=>
  fs.readFileSync(__dirname+'/../'+name+'.js','utf8')).join('\n');
const [World,defaults,create]=vm.runInNewContext(code+'\n;[AfterlightWorld,labDefaults,manualFlight]');
function fly(rate){
  const world=World.create(658,()=>({position:{}}),()=>{});
  const tune=defaults();
  const {held,state,advance,reset}=create(world,tune);
  function run(seconds,...keys){
    held.clear();
    keys.forEach(key=>held.add(key));
    for(let i=0;i<seconds*rate;i++){
      advance(1/rate);
      assert.ok(state.speed>=0 && state.speed<=tune.maxSpeed);
      assert.ok(Math.abs(state.lateral)<=tune.range);
    }
  }
  run(1,'w');
  assert.ok(state.throttle>.65 && state.throttle<.85 && state.speed<7);
  run(4,'w');
  const cruise=state.speed;
  assert.ok(cruise>40 && cruise<60);
  run(15,'w');
  assert.ok(state.speed>110 && state.speed<120 && state.acceleration<1);
  run(20,'w');
  assert.ok(state.speed>119.8 && state.speed<120);
  assert.ok(Math.abs(state.bank)>.005 && world.builds>world.slots.length);
  run(1,'w','a');
  assert.ok(state.bank>0 && state.lateral<-10);
  run(5,'w','a');
  assert.ok(state.lateral<-20 && state.speed<110);
  run(1,'w','d');
  assert.ok(state.sideSpeed>0 && state.lateral>-18);
  run(5,'w','d');
  assert.ok(state.lateral>20);
  run(1);
  const start=state.speed, offset=state.lateral;
  run(2);
  assert.ok(Math.abs(offset-state.lateral)<.05);
  assert.ok(state.speed<start && state.speed>start*.6);
  run(6,'s');
  assert.equal(state.speed,0);
  const distance=world.distance;
  run(1,'s');
  assert.equal(world.distance,distance);
  reset();
  assert.equal(state.lateral,0);
  assert.equal(held.size,0);
  return distance;
}
const routes=[24,30,60,90,120,144].map(fly);
assert.ok(Math.max(...routes)-Math.min(...routes)<.5);
console.log('Flight Lab, 24–144 Hz travel in metres',routes.map(x=>x.toFixed(3)));
