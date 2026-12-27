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
for(const speed of [0,30,59,16]){
  craft.setThrust(speed,.02,0,.5,.2);
  for(const jet of craft.children.filter(x=>x.name==='drive'||x.name==='lift')){
    const aft=jet.name==='drive';
    const y=jet.position.y+jet.scale.y*.5*Math.cos(jet.rotation.x);
    const z=jet.position.z+jet.scale.y*.5*Math.sin(jet.rotation.x);
    assert.ok(Math.abs(y-(aft?.656:-1.072))<1e-6);
    assert.ok(Math.abs(z-(aft?3.72:1.952))<1e-6);
  }
}
craft.resetThrust();
assert.equal(hull.material.uniforms.thrust.value,.055);
location.search+='&vehicle=legacy';
assert.notEqual(make().children[0].name,'Airframe');
console.log('Airframe, finish ranges, exhaust anchors, reset and fallback passed');
