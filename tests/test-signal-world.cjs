'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const code=['assets/three','afterlight-world','afterlight-water','afterlight-grove',
  'afterlight-alpine','assets/afterlight-relief','afterlight-architecture','afterlight-lab','afterlight-flow','afterlight-contacts','afterlight-exploration',
  'afterlight-city','afterlight-grid','afterlight-metropolis','afterlight-whiteout','afterlight-amber','afterlight-reclaimed',
  'afterlight-route','afterlight-salvage','afterlight-estuaries','afterlight-relief','afterlight-perimeter','afterlight-atlas']
  .map(file=>fs.readFileSync(__dirname+'/../'+file+'.js','utf8')).join('\n');
const [T,G,shape,create,config,collider,atlas,relief,baked,calculate]=vm.runInNewContext(code+
  '\n;[THREE,MidnightGrid,afterlightShapes(THREE,"medium",true),explorationFlight,labDefaults(true),explorationCollider,createSignalPlan,createSurveyGround,alpineRGBA,calculateAlpineRelief]',{console,performance});
const seed=658,plan=atlas(seed,null,shape);
assert.equal(Buffer.from(calculate()).toString('base64')===baked,true,'Rebake erosion map');
const ground=relief(T,null,plan,seed);
function signature(p){
  const cells=[];
  for(let i=-16;i<=16;i++)for(let j=9;j<=41;j++)cells.push(p.cell(i,j));
  return JSON.stringify(cells);
}
assert.equal(signature(plan),signature(atlas(seed)));
assert.notEqual(signature(plan),signature(atlas(121)));
// Late and out-of-order geography must have identical cell contents.
for(const site of ['midnight','whiteout','holographic','reclaimed']){
  const lazy=atlas(seed,site,shape,true);
  assert.ok(lazy.pending.size>=3);
  lazy.prepare('amber');lazy.prepare('whiteout');lazy.finish();
  assert.ok(signature(lazy)===signature(plan),site+' generation order');
}
for(const [x,z] of [[0,-3800],[-4180,0]]){
  const col=Math.round(x/480),row=Math.floor((z+plan.origin)/480);
  const a=new T.Group(),b=new T.Group();
  a.column=col;b.column=col+1;
  ground.build(a,row);ground.build(b,row);
  for(let j=0;j<=12;j++){
    assert.equal(a.relief.p.getY(12+j*13),b.relief.p.getY(j*13));
    for(const axis of ['getX','getY','getZ'])
      assert.equal(a.bank.geometry.attributes.normal[axis](12+j*13),b.bank.geometry.attributes.normal[axis](j*13));
  }
  ground.build(a,25+10);assert.equal(a.relief,null);
}
// All cells, including the unreachable fog skirt, must fit their batches.
let count=0,pieces=0;
const broadcasts=new Set();
for(let col=-16;col<=16;col++)for(let row=9;row<=41;row++){
  const c=plan.cell(col,row);
  if(!c)continue;
  count++;pieces+=c.blocks.length;
  for(const [kind,total] of Object.entries(c.counts))assert.ok(total<=plan.capacities[kind] && shape[kind]);
  for(const [kind,x,y,d,w,h,depth,color,yaw,angle] of c.blocks){
    assert.ok([x,y,d,w,h,depth,color,yaw,angle].every(Number.isFinite),kind);
    assert.ok(d>=0 && d<480 && w>0 && h>0 && depth>0,[kind,x,y,d,w,h,depth].join(','));
    assert.ok(Math.round(x/480)===col);
  }
  if(c.broadcast){
    const {x,d,region}=c.broadcast;
    assert.equal(plan.region(x,c.base+d),region);
    broadcasts.add(region);
  }
}
assert.equal(broadcasts.size,4);
console.log(count,'populated cells',pieces,'instances',plan.footprints.length,'plan footprints');
const matrix=new T.Matrix4(),tilt=new T.Matrix4(),size=new T.Vector3();
function rebuild(data,path,rng,row){
  const c=plan.cell(data.column,row);
  data.solids=[];
  data.tile??=new T.Group();
  data.tile.column=data.column;
  ground.build(data.tile,row);
  data.relief=data.tile.relief;
  data.collectTerrain=ground.collect;
  function place([kind,x,y,d,w,h,depth,color,yaw=0,angle=0,role]){
    if(role)return;
    if(['light','cascade','ring','flood'].includes(kind)||shape[kind].attributes.growth)return;
    matrix.makeRotationY(yaw);
    if(angle)matrix.multiply(tilt.makeRotationZ(angle));
    matrix.scale(size.set(w,h,depth)).setPosition(x,y,-d);
    const solid=collider(T,shape[kind],matrix,row);
    solid.id=[data.column,row,data.solids.length].join(':');
    data.solids.push(solid);
  }
  place(['box',data.column*480,-342,240,480,12,480]);
  if(c)for(const block of c.blocks)place(block);
}
function flight(x,n,heading=0){
  const world=G.create(seed,()=>({position:{}}),rebuild,plan.origin+n-14,{...plan,startX:x});
  const f=create(T,world,config);
  f.state.heading=heading;
  const regions=new Set();
  function step(keys,hz=30){
    f.held.clear();
    for(const k of keys)f.held.add(k);
    f.advance(1/hz);
    assert.ok(f.state.haze>=0&&f.state.haze<=1);
    assert.ok(Math.hypot(f.state.x,f.state.depth-plan.origin)<=plan.radius+.001);
    assert.equal(world.slots.length,81);
    regions.add(world.region);
  }
  return {world,f,step,regions};
}
const straight=[
  [0,-6180,0,'amber midnight holographic salvage'],
  [0,6180,Math.PI,'salvage holographic midnight amber'],
  [-6180,0,-Math.PI/2,'whiteout holographic reclaimed'],
  [6180,0,Math.PI/2,'reclaimed holographic whiteout'],
  [-3400,-2030,0,'midnight whiteout holographic'],
  [3400,-2030,0,'midnight reclaimed holographic'],
  [-2030,3400,-Math.PI/2,'holographic salvage'],
  [-2030,-3400,-Math.PI/2,'midnight amber']
];
straight.push(...straight.slice(4).map(([x,n,h,e])=>[
  Math.abs(x)===3400?Math.sign(x)*5520:Math.sign(x)*2440,
  Math.abs(n)===3400?Math.sign(n)*5520:Math.sign(n)*2440,h,e]));
for(const [x,n,h,expected] of straight.concat(straight.slice(4).map(([x,n,h,expected])=>
  [h===0?x:-x,h===0?-n:n,h+Math.PI,expected]))){
  const {world,f,step,regions}=flight(x,n,h);
  let top=0;
  const dist=x*n===0?12200:Math.max(Math.abs(x),Math.abs(n))===5520?4760:3900;
  for(let i=0;i<1800 && f.state.trip*2<dist;i++){
    step('w');top=Math.max(top,f.state.speed);
  }
  console.log('cross',x,n,[...regions].join(' > '),Math.round(f.state.trip),Math.round(top*3.6),f.state.impacts,world.builds);
  assert.equal(f.state.impacts,0);
  assert.ok(f.state.trip*2>=dist);
  for(const region of expected.split(' '))assert.ok(regions.has(region),region);
}
// Sample occlusion of an observer just beyond the gate. This measurement
// ignores fog and uses oriented structural boxes, not the render buffer.
const observer=new T.Vector3(0,52,-plan.origin+2150);
const masses=[];
for(let i=-4;i<=4;i++)for(let j=19;j<=30;j++){
  const tile={column:i};rebuild(tile,null,null,j);
  masses.push(...tile.solids.filter(b=>b.bounds.max.y>50&&Math.max(...b.half)>19));
}
function blocked(p){
  const ray=p.clone().sub(observer),delta=new T.Vector3();
  return masses.some(({center,axes,half})=>{
    let near=0,far=1;
    delta.subVectors(center,observer);
    for(let i=0;i<3;i++){
      const u=delta.dot(axes[i]),v=ray.dot(axes[i]);
      if(Math.abs(v)<1e-6){if(Math.abs(u)>half[i])return false;continue;}
      const a=(u+half[i])/v,b=(u-half[i])/v;
      near=Math.max(near,Math.min(a,b));
      far=Math.min(far,Math.max(a,b));
      if(near>far)return false;
    }
    return true;
  });
}
// A purely input-driven pilot. Follow each cut with look-ahead, turning
// via the same binary steering as keyboard input, no pose or speed writes.
function run(name,points,hz=30){
  const {f,step,world}=flight(0,-2566);
  let frame=0,top=0,hidden=0,peak=0;
  for(let i=0;i<points.length;i++){
    const [x,n]=points[i];
    while(frame<hz*45){
      const dx=x-f.state.x,dn=n-(f.state.depth-plan.origin);
      const r=Math.hypot(dx,dn);
      if(r<(i===points.length-1?35:Math.max(40,f.state.speed*1.18)))break;
      const err=-Math.atan2(dx,dn)-f.state.heading-f.state.turn*.125;
      const vertical=name==='roof'?(frame/hz<8.6?' ':frame/hz>16.5&&frame/hz<25.1?'control':null):null;
      const keys=['w',err>.018?'a':err<-.018?'d':''];
      if(vertical)keys.push(vertical);
      step(keys,hz);
      if(frame%(hz/5)===0 && f.state.depth>plan.origin-2150 && blocked(f.position))hidden+=.2;
      peak=Math.max(peak,f.state.altitude);
      top=Math.max(top,f.state.speed);
      frame++;
      if(f.state.impacts)break;
    }
    if(f.state.impacts)break;
  }
  console.log(name,hz,frame/hz,Math.round(top*3.6),Math.round(f.state.trip),Math.round(f.state.x),
    Math.round(f.state.depth-plan.origin),world.builds,f.state.lastImpact,'height',Math.round(peak),Math.round(f.state.altitude),'screened',hidden.toFixed(1));
  assert.ok(frame<hz*45);assert.equal(f.state.impacts,0);
  return frame/hz;
}
for(const hz of [30,60,120])assert.ok(Math.abs(run('direct',[[0,2100]],hz)-25.1)<.04);
run('roof',[[0,2100]]);
run('cut',[[0,-350],[1100,760],[560,1580],[0,2100]]);
run('west',[[0,-2150],[-760,-1760],[-1060,-740],[-900,200],[-720,1340],[0,2100]]);
run('east',[[0,-2150],[880,-1530],[1310,-520],[1100,760],[560,1580],[0,2100]]);

// Braking distance, turn radius, and inward recovery with ordinary held inputs.
{
  const {f,step,world}=flight(0,-2566);
  const frames=(s,...keys)=>{for(let i=0;i<30*s;i++)step(keys);};
  const snapshot=()=>JSON.stringify(world.slots.map(s=>[s.id,s.col,s.data.solids.map(b=>b.bounds)]));
  const first=snapshot();
  frames(53,'w');
  assert.ok(f.state.haze>.99 && f.state.depth>18470);
  assert.ok(!world.slots.some(s=>s.id===20));
  for(let i=0;i<150 && f.state.speed>.01;i++)step('s');
  assert.ok(f.state.speed<=.01);
  frames(1.94,'a');
  frames(.6);
  for(let i=0;i<1600&&f.state.depth>9435;i++){
    const err=Math.atan2(Math.sin(Math.PI-f.state.heading),Math.cos(Math.PI-f.state.heading));
    const steer=err-f.state.x*.006-f.state.turn*.14;
    step(['w',steer>.018?'a':steer<-.018?'d':'']);
  }
  console.log('return',f.state.depth,f.state.x,world.builds,f.state.impacts);
  assert.ok(f.state.depth<9435&&Math.abs(f.state.x)<7);
  assert.equal(f.state.impacts,0);
  f.reset();
  assert.ok(snapshot()===first);
  frames(14,'w');
  const speed=f.state.speed,dist=f.state.trip;
  let framesToStop=0;
  while(f.state.speed>.1&&framesToStop<200){step('s');framesToStop++;}
  console.log('brake',speed,f.state.trip-dist,framesToStop/30);
  assert.ok(f.state.speed<.1);
  f.reset();frames(13,'w',' ');
  const x=f.state.x,n=f.state.depth;
  for(let i=0;i<140&&Math.abs(f.state.heading)<3.10;i++)step('wd');
  console.log('turn radius metres',Math.hypot(f.state.x-x,f.state.depth-n)/4,'altitude',f.state.altitude/2);
  assert.equal(f.state.impacts,0);
}
// Hit the lower face of the Twin Gate span from below and clear it again.
{
  const {f,step}=flight(0,-2284);
  for(let i=0;i<100;i++)step([' ']);
  console.log('hit',f.state.altitude,f.state.impacts,f.state.lastImpact);
  assert.ok(f.state.impacts>=1 && f.state.altitude<134);
  for(let i=0;i<80;i++)step(['control']);
  assert.ok(f.state.altitude<70);
}

// Reverse midway through the northern bypass. Check the same layout after a
// second approach from the opposite heading, without resetting the world.
{
  const {f,step}=flight(-1730,3400,-Math.PI/2);
  for(let i=0;i<250;i++)step('w');
  for(let i=0;i<120;i++)step('s');
  assert.ok(Math.abs(f.state.x)<750);
  for(let i=0;i<58;i++)step('as');
  for(let i=0;i<18;i++)step('s');
  for(let i=0;i<400&&f.state.x>-1730;i++){
    const steer=Math.PI/2-f.state.heading+(f.state.depth-15400)*.006-f.state.turn*.14;
    step(['w',steer>.018?'a':steer<-.018?'d':'']);
  }
  assert.ok(f.state.x<=-1730 && Math.abs(f.state.depth-15400)<8);
  assert.equal(f.state.impacts,0);
}
// Upper development-slider settings and uninterrupted travel across seams.
{
  const settings={...config};
  Object.assign(config,{maxSpeed:135,assist:1});
  const {f,step,regions}=flight(0,-4420);
  for(let i=0;i<1150 && f.state.depth<15900;i++){
    const previous=f.state.depth;
    step('w');
    assert.ok(f.state.depth>=previous && f.state.depth-previous<=9.01);
  }
  console.log('high tuning',Math.round(f.state.speed*3.6),[...regions]);
  assert.ok(f.state.speed>134 && f.state.impacts===0 && regions.size===4);
  Object.assign(config,settings);
}

// Descend into both continuous surfaces, then rise clear without resetting.
for(const [x,n] of [[0,-5520],[-5520,0]]){
  const {step,f}=flight(x,n);
  for(let i=0;i<180;i++)step(['control']);
  const y=ground.elevation(x,n);
  console.log('terrain',x,n,y,f.state.altitude,f.state.impacts);
  assert.ok(f.state.impacts && f.state.altitude>=y && f.state.altitude<y+18);
  for(let i=0;i<140;i++)step([' ']);
  assert.ok(f.state.altitude>y+55);
}

// Gear changes require a real stop. Reverse across a streamed cell, brake
// with W, then retrace through the same rebase on forward thrust.
function gears(hz){
  const {f,step}=flight(0,-1324);
  const run=(sec,keys)=>{for(let i=0;i<sec*hz;i++)step(keys,hz);};
  run(2,'w');
  let last=f.state.depth;
  for(let i=0;i<2*hz&&!f.state.reverse;i++){
    step('s',hz);
    if(!f.state.reverse)assert.ok(f.state.depth>=last-1e-7);
    last=f.state.depth;
  }
  assert.ok(f.state.reverse && f.state.speed<.1);
  run(8,'s');
  assert.ok(f.state.speed>17.9 && f.state.speed<=18);
  assert.ok(f.state.depth<10560 && !f.state.impacts);
  run(2,'w');
  assert.ok(!f.state.reverse && f.state.speed>10);
  run(4,'w');
  return [f.state.depth,f.state.speed,f.state.trip];
}
const reference=gears(60);
for(const hz of [24,30,120,144]){
  // Allow one input frame of difference at gear selection.
  gears(hz).forEach((v,i)=>assert.ok(Math.abs(v-reference[i])<2));
}
{
  const {f,step}=flight(0,-1324);
  for(let i=0;i<90;i++)step('sd');
  assert.ok(f.state.reverse && f.state.bank>0 && Math.abs(f.state.x)>1);
  for(let i=0;i<90;i++)step('');
  assert.ok(!f.state.reverse && f.state.speed<.01);
}
// Back into the southern gate shoulder. It must stop the tail, let the
// player pull away and never report repeated impacts while S stays held.
{
  const {f,step}=flight(0,-2284,-Math.PI/2);
  for(let i=0;i<240;i++)step('s');
  console.log('reverse contact',f.state.x,f.state.impacts);
  assert.ok(f.state.x< -80 && f.state.x> -116 && f.state.impacts===1);
  const hit=f.state.x;
  for(let i=0;i<60;i++)step('w');
  assert.ok(f.state.x>hit+18 && !f.state.reverse && f.state.impacts===1);
}
