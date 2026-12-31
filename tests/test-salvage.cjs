'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const src=['world','expansion','city','amber','reclaimed','whiteout','route','salvage','preview']
  .map(k=>fs.readFileSync(__dirname+'/../afterlight-'+k+'.js','utf8')).join('\n');
const [world,route,yard,limits,registry]=vm.runInNewContext(src+
  '\n[AfterlightWorld,AfterlightRoute,SalvageWastes,cityCapacity,afterlightDistricts]');
const L=world.length, seen=new Set();
const order=['midnight','holographic','salvage','reclaimed','whiteout','amber'];
assert.deepEqual(Object.keys(registry).sort(),[...order].sort());
assert.deepEqual(Object.keys(route.starts),order);
for(const [district,distance] of Object.entries(route.starts)){
  assert.equal(route.region(distance),district);
  if(district==='holographic'){
    assert.equal(route.site(distance/L).name,'midnight');
    assert.equal(route.site(distance/L+1).section,0);
  }else assert.equal(route.site(Math.floor(distance/L)).name,district);
}
const weights=['district','dust','salvage','reclaimed','winter'];
function airAt(d,lock){
  const air=Object.fromEntries([...weights,'thaw','districtHue','dustFront','dustExit','reclaimFront','frostFront'].map(k=>[k,{}]));
  route.climate({distance:d,offset:d%L},air,lock);
  const values=weights.map(k=>air[k].value);
  assert.ok(values.every(v=>v>=0&&v<=1));
  assert.ok(values[1]+values[2]+values[3]<=1.000001);
  assert.ok(values[3]>=values[4]);
  return values;
}
for(let i=0;i<route.cycle*3;i++){
  const current=route.site(i);
  assert.equal(current.name,route.site(i+route.cycle).name);
  seen.add(current.name);
  const d=(i+1)*L;
  const a=airAt(d-.001), b=airAt(d+.001);
  a.forEach((v,j)=>assert.ok(Math.abs(v-b[j])<.00001,'abrupt weather at '+d));
  assert.deepEqual(airAt(d,registry.salvage),[0,0,1,0,0]);
}
assert.deepEqual([...seen],order);
const signatures=new Set();
const digest=crypto.createHash('sha256');
const peaks={},plants=new Set();
let ships=0;
for(let seed=0;seed<200;seed++){
  const samples=[];
  for(let id=route.wastes;id<route.green;id++){
    const index=route.site(id).section;
    const path=world.curve(seed,id);
    const plan=yard.plan(seed,id,index);
    assert.deepEqual(plan,yard.plan(seed,id,index));
    plants.add(plan.plant);
    if(plan.ship)ships++;
    const count={};
    yard.works(plan,path,world.randomStream(seed^55289,id),(kind,x,y,d,w,h,l,color,yaw=0,tilt=0)=>{
      const span=w*Math.abs(Math.cos(tilt))+h*Math.abs(Math.sin(tilt));
      const dx=(span*Math.abs(Math.cos(yaw))+l*Math.abs(Math.sin(yaw)))/2;
      const dz=(span*Math.abs(Math.sin(yaw))+l*Math.abs(Math.cos(yaw)))/2;
      assert.ok(w>0&&h>0&&l>0&&d-dz>=0&&d+dz<=L,kind+' exceeds section '+id);
      const {left,right}=path.envelope(d-dz,d+dz);
      assert.ok(x+dx<left-30||x-dx>right+30,'corridor intrusion '+[seed,id,kind,x,y,d]);
      count[kind]=(count[kind]||0)+1;
      assert.ok(count[kind]<=limits[kind]);
      peaks[kind]=Math.max(peaks[kind]||0,count[kind]);
    },()=>{},index===0);
    const height=yard.field(path,id,index,false,seed);
    const next=yard.field(world.curve(seed,id+1),id+1,index+1,false,seed);
    for(let x=-400;x<=400;x+=20){
      if(id+1<route.green)assert.ok(Math.abs(height(x,L)-next(x,0))<1e-7);
      if(id===route.wastes)assert.equal(height(x,0),-460);
      if(id===route.green-1)assert.ok(height(x,L)<-59);
    }
    for(let d=0;d<=L;d+=20){
      const p=path.sample(d);
      for(const x of [-30,0,30])assert.ok(height(p.x+x,d)<p.y-30);
    }
    samples.push(plan,height(20,200));
  }
  signatures.add(JSON.stringify(samples));
  digest.update(JSON.stringify(samples));
}
assert.equal(signatures.size,200);
assert.equal(plants.size,5);
console.log('Salvage 200 seeds',signatures.size,'distinct, ships',ships,'peaks',peaks,digest.digest('hex'));
