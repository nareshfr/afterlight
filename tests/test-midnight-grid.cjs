'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=['assets/three','afterlight-world','afterlight-water','afterlight-grove',
  'afterlight-architecture','afterlight-lab','afterlight-flow','afterlight-contacts','afterlight-exploration','afterlight-city','afterlight-grid']
  .map(file=>fs.readFileSync(__dirname+'/../'+file+'.js','utf8')).join('\n');
const [T,W,G,city,shape,create,config,collider]=vm.runInNewContext(code+
  '\n;[THREE,AfterlightWorld,MidnightGrid,buildAfterlightCity,afterlightShapes(THREE),explorationFlight,labDefaults(true),explorationCollider]',{console,performance});
// Keep this timed legacy-grid stress route at its original high speed.
Object.assign(config,{maxSpeed:120,power:17,rise:1.7,fall:3.4,brake:33,turnRate:95,turnFalloff:.95,
  grip:4,liftAccel:82,banking:38,recovery:5,turnResponse:7,boostRatio:1.25});
const matrix=new T.Matrix4(),tilt=new T.Matrix4(),size=new T.Vector3();
function generate(seed,x,z,random=W.randomStream(seed^Math.imul(x,0x85ebca6b),z)){
  const counts={},blocks=[];
  function place(kind,...params){
    counts[kind]=(counts[kind]||0)+1;
    assert.ok(counts[kind]<=G.capacities[kind],kind);
    blocks.push([kind,...params]);
  }
  city(null,random,place,null,z,undefined,undefined,null,null,null,null,
    tower=>G.layout(seed,x,z,tower,place,()=>{},()=>{}));
  return blocks;
}
function solid([kind,x,y,d,w,h,depth,color,yaw=0,angle=0],row){
  matrix.makeRotationY(yaw);
  if(angle)matrix.multiply(tilt.makeRotationZ(angle));
  matrix.scale(size.set(w,h,depth)).setPosition(x,y,-d);
  return collider(T,shape[kind],matrix,row);
}
const signatures=new Set();
for(let seed=0;seed<200;seed++){
  const x=seed%15-7,z=6+seed%26;
  const blocks=generate(seed,x,z);
  const signature=JSON.stringify(blocks);
  assert.equal(signature,JSON.stringify(generate(seed,x,z)));
  signatures.add(signature);
  for(const block of blocks){
    const {min,max}=solid(block,z).bounds;
    assert.ok(max.y<605);
    // Check the connected N/S and E/W streets, including the hull margin.
    for(const y of [52,-180]){
      if(min.y>y+5 || max.y<y-5)continue;
      assert.ok(min.x>x*480+12 || max.x<x*480-12,JSON.stringify(block));
      assert.ok(min.z>-(z*480+240)+12 || max.z<-(z*480+240)-12,JSON.stringify(block));
    }
  }
}
assert.equal(signatures.size,200);
console.log('200 distinct layouts, clear crossing streets',require('node:crypto').createHash('sha256').update([...signatures].join('')).digest('hex'));
const seed=658;
const world=G.create(seed,()=>({position:{}}),(data,path,rng,z)=>{
  const blocks=generate(seed,data.column,z,rng);
  data.solids=blocks.filter(b=>b[0]!=='light').map((b,i)=>
    Object.assign(solid(b,z),{id:[data.column,z,i].join(':')}));
},9420);
const f=create(T,world,config);
const fly=(seconds,...keys)=>{
  f.held.clear();
  for(const key of keys)f.held.add(key);
  for(let i=0;i<seconds*30;i++)f.advance(1/30);
};
const snapshot=()=>JSON.stringify(world.slots.map(s=>[s.id,s.col,s.data.solids.map(b=>b.bounds)]));
const first=snapshot();
fly(28,'w');
assert.equal(world.region,'holographic');
fly(11,'w');
assert.ok(f.state.depth<=15600 && f.state.depth>15590);
fly(1.93,'d');fly(16,'w');
assert.equal(world.region,'midnight');
f.reset();
assert.equal(first,snapshot());
fly(14,'e');
assert.ok(f.state.altitude>619);
fly(.97,'a');fly(27,'w');
assert.ok(f.state.x<=-3350 && f.state.x>=-3360);
fly(1.93,'a');fly(9,'w');
assert.ok(f.state.x>-2500);
f.reset();
fly(12,'q');
assert.ok(f.state.altitude>-335 && f.state.altitude<-333 && f.state.lastImpact.normalSpeed>15);
const landed=f.state.altitude;
fly(2,'e');
assert.ok(f.state.altitude-landed>70);
assert.equal(world.slots.length,81);
console.log(world.stats());

// Walk a diagonal and its reverse at the 100 ms cap. Every cell that
// can enter the near field must have already replaced its old contents.
const pool=new Set(world.slots.map(s=>s.data));
const velocity=new T.Vector3(180,0,-180);
const pos=new T.Vector3(-3000,52,-5000);
world.seek(-pos.z-14);
world.stream(pos,velocity,true);
for(let i=0;i<660;i++){
  if(i===330)velocity.negate();
  pos.addScaledVector(velocity,.1);
  world.seek(-pos.z-14);
  world.stream(pos,velocity);
  const cells=new Set(world.slots.map(s=>s.col+','+s.id));
  assert.equal(cells.size,81);
  for(const s of world.slots){
    assert.ok(pool.has(s.data));
    assert.equal(s.data.position.z,world.distance-world.offset-s.id*480);
  }
  for(let x=-3;x<=3;x++)for(let z=-3;z<=3;z++){
    assert.ok(cells.has((Math.round(pos.x/480)+x)+','+(Math.floor(-pos.z/480)+z)));
  }
}
console.log('Reused 81 cells over',world.builds,'builds');

// Accelerate to the next junction, brake, turn right and traverse at street height.
f.reset();
fly(4.53,'w');
fly(3,'s');
assert.ok(Math.abs(f.state.depth-9840)<12);
fly(29/30,'d');
fly(12,'w');
assert.ok(f.state.x>1500 && Math.abs(f.state.depth-9840)<35);

// Bank through a clean pass and then hit a different structure. Stream
// several rows on the approach and release thrust at first contact.
function encounter(hz){
  f.reset();
  f.held.add('w');
  for(let i=0;i<12*hz;i++){
    if(i===6*hz)f.held.add('d');
    if(i===6*hz+hz*8/30)f.held.delete('d');
    if(f.state.impacts)f.held.delete('w');
    f.advance(1/hz);
  }
  const {impacts,nearMisses,lastPass,lastImpact,recovery}=f.state;
  assert.equal(impacts,1);
  assert.equal(nearMisses,1);
  assert.ok(lastPass.speed>90 && lastPass.clearance>0 && lastPass.clearance<.5);
  assert.notEqual(lastPass.obstacle,lastImpact.obstacle);
  assert.equal(lastImpact.severity,'severe');
  assert.equal(recovery,0);
  return [lastPass,lastImpact,...f.position.toArray()];
}
const run=encounter(30);
for(const hz of [60,120])assert.deepEqual(encounter(hz),run);

// Phase 4. Replay under / surge up / dive with the real grid and contact solver.
const events=[];
world.seek(9420);
const rider=create(T,world,config,e=>events.push(e));
function weave(hz,spend=true){
  events.length=0;
  rider.reset();
  const {held,state}=rider;
  held.add('w');
  let exitSpeed;
  for(let i=0;i<10*hz;i++){
    const tick=i*30/hz;
    if(tick===0 || tick===154)held.add('e');
    if(tick===39 || tick===187)held.delete('e');
    if(tick===167 && spend)held.add('shift');
    if(tick===206){exitSpeed=state.speed;held.delete('shift');}
    if(tick===238)held.add('q');
    if(tick===269)held.delete('q');
    rider.advance(1/hz);
  }
  assert.equal(state.impacts,0);
  return {events:events.map(({best,...e})=>e),exitSpeed,trip:state.trip,reserve:state.flow.reserve};
}
const line=weave(30);
assert.deepEqual(line.events.map(e=>e.label||e.type),['Underpass','surge','Overpass','Underpass']);
assert.equal(rider.state.flow.chain,3);
assert.equal(line.reserve,5);
for(const hz of [60,120])assert.deepEqual(weave(hz),line);
const normal=weave(30,false);
assert.ok(line.exitSpeed-normal.exitSpeed>30);
assert.ok(line.trip-normal.trip>80);
console.log('Midnight weave',line,'without surge',normal.exitSpeed,normal.trip);
rider.flow.setEnabled(false);
const disabled=weave(30);
assert.equal(disabled.trip,normal.trip);
assert.equal(disabled.reserve,0);
assert.equal(disabled.events.length,0);
assert.equal(rider.state.flow.best,3);

// Zero-input earning prevention, no auto-spending on an empty trigger,
// expiry without losing stored energy, brake priority and impact costs.
f.reset();
fly(26,'w','shift');
assert.equal(f.state.flow.passes,0);
assert.equal(f.state.flow.inside,false);
f.reset();
fly(1.3,'w','e','shift');
fly(9,'w','shift');
assert.equal(f.state.flow.passes,1);
assert.equal(f.state.flow.reserve,1.5);
assert.ok(!f.state.flow.active);
fly(6,'s');
assert.equal(f.state.flow.chain,0);
assert.equal(f.state.flow.reserve,1.5);
fly(.5,'w','s','shift');
assert.ok(!f.state.flow.active);
assert.equal(f.state.flow.reserve,1.5);
fly(.5,'w','shift');
assert.ok(f.state.flow.active && Math.abs(f.state.flow.reserve-1)<.001);
f.flow.contact({type:'impact',severity:'scrape'});
assert.ok(Math.abs(f.state.flow.reserve-.65)<.001);
f.flow.contact({type:'impact',severity:'direct'});
assert.equal(f.state.flow.reserve,0);

// A real close pass through the streaming turn followed by a severe hit.
encounter(30);
assert.equal(f.state.flow.passes,1);
assert.equal(f.state.flow.chain,0);
assert.equal(f.state.flow.reserve,0);

// The first cross street rewards a real turn, no climb or needle threading.
rider.flow.setEnabled(true);
for(const hz of [30,60,120]){
  rider.reset();
  events.length=0;
  rider.held.add('w');
  for(let i=0;i<hz*5;i++){
    if(i===76*hz/30)rider.held.add('d');
    if(i===115*hz/30)rider.held.delete('d');
    rider.advance(1/hz);
  }
  assert.equal(rider.state.impacts,0);
  assert.ok(Math.abs(rider.state.depth-9600)<10 && rider.state.x>190);
  assert.deepEqual(events.map(e=>e.label),['Banked turn']);
  assert.equal(rider.state.flow.reserve,1.9);
}
