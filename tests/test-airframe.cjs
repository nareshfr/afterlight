'use strict';
const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');

const code=['assets/three','assets/afterlight-car','afterlight-airframe','afterlight-vehicle']
  .map(file=>fs.readFileSync(__dirname+'/../'+file+'.js','utf8')).join('\n');
const location={search:'?mode=play'};
const make=vm.runInNewContext(code+'\n;()=>createAfterlightVehicle(THREE,{uniforms:{clock:{value:0}},atmosphere:""})',
  {console,location,URLSearchParams,atob,TextDecoder});
const craft=make();
const hull=craft.children[0];
assert.equal(hull.name,'Airframe');
const {index,attributes}=hull.geometry;
assert.equal(index.count/3,59012);
const {position,finish,normal,shelter}=attributes;
assert.ok(index.array.every(i=>i<position.count));
for(const a of [position,normal,finish,shelter]){
  assert.equal(a.count,position.count);
  assert.ok(a.array.every(Number.isFinite));
}
assert.equal(new Set(finish.array).size,9);
const wheelBottom=()=>{
  let bottom=0;
  for(let i=0;i<position.count;i++){
    if(Math.abs(position.getX(i))<.31 && Math.abs(position.getZ(i)-2)<.4)
      bottom=Math.min(bottom,position.getY(i));
  }
  return bottom;
};
const initial=position.array.slice();
const retracted=wheelBottom();
craft.configure(0,0);
assert.deepEqual(position.array,attributes.rest.array);
const extended=wheelBottom();
const width=hull.geometry.boundingBox.max.x;
assert.ok(Math.abs(retracted-extended-.82)<.001);
for(const [beam,gear] of [[35,100],[0,0],[20,80],[0,100]]){
  craft.configure(beam,gear);
  assert.ok(Math.abs(hull.geometry.boundingBox.max.x-width*(1+beam/100))<.002);
  assert.ok(Math.abs(wheelBottom()-extended-.82*gear/100)<.001);
  for(const jet of craft.children.filter(x=>['drive','lift'].includes(x.name))){
    const x=jet.name==='drive'?.96:1.216;
    assert.ok(Math.abs(Math.abs(jet.position.x)-x-2.118*beam/100)<1e-6);
  }
}
assert.deepEqual(position.array,initial);
for(const speed of [0,30,59,16]){
  craft.setThrust(speed,.02,0,.5,.2);
  for(const jet of craft.children.filter(x=>x.name==='drive'||x.name==='lift')){
    const aft=jet.name==='drive';
    const y=jet.position.y+jet.scale.y*.5*Math.cos(jet.rotation.x);
    const z=jet.position.z+jet.scale.y*.5*Math.sin(jet.rotation.x);
    assert.ok(Math.abs(y-(aft?-.43:-1.072))<1e-6);
    assert.ok(Math.abs(z-(aft?3.16:1.952))<1e-6);
  }
}
const drive=craft.children.find(x=>x.name==='drive');
const lifts=craft.children.filter(x=>x.name==='lift');
const manual={maxSpeed:90,power:18,vertical:1,rear:1,length:1,bank:0,acceleration:0,throttle:1};
const sample=acceleration=>{
  craft.setThrust(45,0,0,0,2,{...manual,acceleration});
  return drive.scale.y;
};
const accelerating=sample(18), steady=sample(0), braking=sample(-32);
assert.ok(accelerating>steady && steady>braking);
manual.bank=.25;
sample(0);
assert.notEqual(lifts[0].scale.y,lifts[1].scale.y);
const liftLength=lifts[0].scale.y;
manual.length=.5;
assert.ok(Math.abs(sample(0)-steady*.5)<.01);
assert.ok(Math.abs(lifts[0].scale.y-liftLength)<.01);
craft.resetThrust();
assert.equal(hull.material.uniforms.thrust.value,.055);
location.search+='&vehicle=legacy';
assert.notEqual(make().children[0].name,'Airframe');
console.log('Airframe, finish ranges, exhaust anchors, reset and fallback passed');

// Only the lab installs the auxiliary light circuit. Its clock and brake
// inputs must operate independently of the steady rear lighting.
assert.ok(!craft.children.some(x=>x.name==='navigation'));
craft.installSignals();
const nav=craft.children.find(x=>x.name==='navigation');
const lamps=nav.material.uniforms.signals.value;
Object.assign(manual,{cinematic:true,beacons:true,brake:25,length:1});
const clock=nav.material.uniforms.clock;
clock.value=0;
assert.ok(sample(18)>accelerating);
const peak=lamps[0];
assert.equal(lamps[1],0);
clock.value=1;
sample(-25);
assert.ok(lamps[0]<peak*.2);
assert.equal(lamps[1],1);
clock.value=2;
sample(0);
assert.equal(lamps[0],peak);
assert.equal(lamps[1],0);
manual.beacons=false;
sample(0);
const steadySignal=lamps[0];
clock.value=3;
sample(-10);
assert.equal(lamps[0],steadySignal);
craft.resetThrust();
assert.equal(lamps[1],0);
console.log('Lab beacon period, independent stop signal and acceleration boost passed');
