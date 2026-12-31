'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=['assets/three','afterlight-world','afterlight-water','afterlight-grove',
  'afterlight-architecture','afterlight-lab','afterlight-contacts','afterlight-exploration','afterlight-city','afterlight-grid']
  .map(file=>fs.readFileSync(__dirname+'/../'+file+'.js','utf8')).join('\n');
const [T,W,G,city,shape,create,config,collider]=vm.runInNewContext(code+
  '\n;[THREE,AfterlightWorld,MidnightGrid,buildAfterlightCity,afterlightShapes(THREE),explorationFlight,labDefaults(true),explorationCollider]',{console,performance});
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
fly(14,' ');
assert.ok(f.state.altitude>619);
fly(.97,'a');fly(27,'w');
assert.ok(f.state.x<=-3350 && f.state.x>=-3360);
fly(1.93,'a');fly(9,'w');
assert.ok(f.state.x>-2500);
f.reset();
fly(12,'control');
assert.ok(f.state.altitude>-335 && f.state.altitude<-333 && f.state.lastImpact.normalSpeed>15);
const landed=f.state.altitude;
fly(2,' ');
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
