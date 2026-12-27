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
      assert.ok(Math.abs(state.lateral)<=10);
    }
  }
  run(2,'w','a');
  assert.ok(state.bank>0 && state.lateral<0);
  const start=state.speed;
  run(2);
  assert.ok(state.speed<start && state.speed>start*.6 && Math.abs(state.bank)<.01);
  run(15,'w','d');
  assert.equal(state.speed,tune.maxSpeed);
  assert.ok(state.lateral>9 && world.builds>world.slots.length);
  run(4,'s');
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
