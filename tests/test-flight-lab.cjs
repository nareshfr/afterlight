'use strict';
const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const code=['afterlight-world','afterlight-lab'].map(name=>
  fs.readFileSync(__dirname+'/../'+name+'.js','utf8')).join('\n');
const [World,defaults,create]=vm.runInNewContext(code+'\n;[AfterlightWorld,labDefaults,manualFlight]');
// An earned burst adds real speed without W, and brake overrides the burst.
const boostWorld=World.create(658,()=>({position:{}}),()=>{});
const boosted=create(boostWorld,{...defaults(),maxSpeed:156});
boosted.state.speed=80;
for(let i=0;i<36;i++)boosted.advance(1/60,null,.30);
assert.ok(boosted.state.travelSpeed>103 && boosted.state.travelSpeed<=104.1);
assert.ok(boostWorld.distance>105);
boosted.held.add('s');
for(let i=0;i<60;i++)boosted.advance(1/60,null,.30);
assert.ok(boosted.state.travelSpeed<80);
boosted.held.clear();
const brakingSpeed=boosted.state.speed;
boosted.advance(.1,null,.30);
assert.ok(boosted.state.speed<brakingSpeed);

function fly(rate){
  const world=World.create(658,()=>({position:{}}),()=>{});
  const tune=defaults();
  const {held,state,advance,reset}=create(world,tune);
  let peakBank=0;
  function run(seconds,...keys){
    held.clear();
    keys.forEach(key=>held.add(key));
    for(let i=0;i<seconds*rate;i++){
      advance(1/rate);
      peakBank=Math.max(peakBank,Math.abs(state.bank));
      assert.ok(state.speed>=0 && state.speed<=tune.maxSpeed);
      assert.ok(Math.abs(state.lateral)<=tune.range);
    }
  }
  run(1,'w');
  assert.ok(state.throttle>.8 && state.throttle<.84 && state.speed>7 && state.speed<8.5);
  run(4,'w');
  const cruise=state.speed;
  assert.ok(cruise>70 && cruise<74);
  run(15,'w');
  assert.ok(state.speed>119 && state.speed<120 && state.acceleration<1);
  run(20,'w');
  assert.ok(state.speed>119.8 && state.speed<120);
  // A free heading can be level at the sample instant. Measure bends
  // across the uninterrupted run instead of demanding bank at t = 40.
  assert.ok(peakBank>.15 && peakBank<=tune.banking*Math.PI/180);
  assert.ok(world.builds>world.slots.length);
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
  assert.ok(Math.abs(offset-state.lateral)<.25);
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

// A cruising flight must cover two scene units per indicated metre.
const straight={distance:0,seek(d){this.distance=d;},point(){return {x:0,y:0};}};
const cruise=create(straight,defaults());
cruise.state.speed=120;
cruise.state.throttle=1;
cruise.held.add('w');
cruise.advance(1/60);
assert.ok(Math.abs(straight.distance*60-240)<.001);
assert.ok(Math.abs(cruise.state.travelSpeed-120)<.001);

// Small changes in the generator path must not steer the car. An offset
// chosen on a straight must survive crossing a gently wandering centreline.
const path={
  distance:0,
  seek(d){this.distance=d;},
  point(d){return {x:1.5*Math.cos((this.distance+d-14)*.01),y:0};}
};
const settings=defaults();
assert.equal(settings.preset,7);
assert.equal(settings.width,0);
assert.equal(settings.retraction,100);
const flight=create(path,settings);
flight.held.add('d');
flight.advance(.85);
flight.held.clear();
flight.advance(3);
const x=()=>flight.state.lateral+path.point(14).x;
const line=x();
assert.ok(line>8);
flight.held.add('w');
for(let i=0;i<180;i++){
  flight.advance(.1);
  assert.ok(Math.abs(x()-line)<.01);
  assert.ok(flight.state.lateral>7);
}
settings.range=8;
flight.advance(3);
assert.ok(Math.abs(flight.state.lateral)<=8);
flight.held.add('a');
flight.advance(1);
assert.ok(flight.state.lateral<0);

// Exercise the whole six-district cycle at the strongest permitted bonus.
// Sample actual XYZ displacement independently of the controller's meter.
const route=World.create(658,()=>({position:{}}),()=>{});
const fast=create(route,{...defaults(),maxSpeed:156});
const high=fast.state;
const position=()=>{const p=route.point(14);return [p.x+high.lateral,p.y,route.distance];};
let prior=position(),distance=0,peak=0,fastest=0;
fast.held.add('w');
for(let i=0;route.distance<160*World.length;i++){
  assert.ok(i<24000,'uninterrupted streaming');
  if(i>720){
    const phase=i%300;
    if(phase===1)fast.held.add('a');
    if(phase===50)fast.held.delete('a');
    if(phase===151)fast.held.add('d');
    if(phase===200)fast.held.delete('d');
  }
  const speed=high.speed;
  fast.advance(1/30);
  const p=position(),step=Math.hypot(p[0]-prior[0],p[1]-prior[1],p[2]-prior[2]);
  distance+=step;
  peak=Math.max(peak,Math.abs(high.lateral));
  fastest=Math.max(fastest,high.travelSpeed);
  assert.ok(Math.abs(step*30/World.manualTravelScale-high.travelSpeed)<.05);
  assert.ok(high.speed<=156 && Math.abs(high.lateral)<=22);
  assert.ok(Math.abs(high.bank)<=38*Math.PI/180);
  assert.ok(Math.abs(high.speed-speed)<=33/30+.001);
  assert.ok(route.distance-prior[2]<=156*World.manualTravelScale/30+.001);
  if(i===719)assert.ok(high.speed>155);
  prior=p;
}
assert.equal(route.slots.length,10);
assert.equal(route.builds,170);
assert.ok(Math.abs(high.trip*World.manualTravelScale-distance)<1);
assert.ok(peak>18);
assert.ok(fastest>=155.9 && fastest<156.1);
console.log('Boosted 160 sections', {distance,peak,indicatedMps:fastest});
