'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const code=['assets/three','afterlight-world','afterlight-lab','afterlight-contacts','afterlight-exploration']
  .map(name=>fs.readFileSync(__dirname+'/../'+name+'.js','utf8')).join('\n');
const [T,World,defaults,create,collider]=vm.runInNewContext(code+
  '\n[THREE,AfterlightWorld,labDefaults,explorationFlight,explorationCollider]',{console});

function setup(){
  const world=World.create(658,()=>({position:{},solids:[]}),()=>{},9420);
  const flight=create(T,world,defaults(true));
  return {world,flight};
}
function replay(hz){
  const {flight,world}=setup();
  const fly=(seconds,...keys)=>{
    flight.held.clear();
    for(const key of keys)flight.held.add(key);
    for(let i=0;i<seconds*hz;i++)flight.advance(1/hz);
  };
  fly(16,'w');
  assert.ok(flight.state.speed>70 && world.builds>13);
  fly(.5,'a','e');
  assert.ok(flight.state.bank>.3 && flight.state.verticalSpeed>30);
  fly(1,'s','q');
  assert.ok(flight.state.verticalSpeed<0);
  fly(4,'s');
  assert.ok(flight.state.speed<.01);
  const atRest=flight.position.clone();
  fly(2);
  assert.ok(atRest.distanceTo(flight.position)<.01);
  fly(12,'e');
  assert.ok(flight.position.y<=350 && flight.position.y>349);
  fly(1,'q');
  assert.ok(flight.position.y<330);
  return [...flight.position.toArray(),flight.state.heading,flight.state.trip];
}
const reference=replay(60);
for(const hz of [24,30,90,120,144]){
  replay(hz).forEach((value,i)=>assert.ok(Math.abs(value-reference[i])<1e-6));
}
console.log('Free flight at 24–144 Hz',reference);

// A thin wall across the lane must stop the hull even at the 100 ms frame cap.
const {world,flight}=setup();
const wall=new T.Matrix4().makeTranslation(0,50,-240);
world.slots.find(slot=>slot.id===23).data.solids.push(
  collider(T,new T.BoxGeometry(600,200,.15),wall,23));
flight.held.add('w');
for(let i=0;i<200;i++)flight.advance(.1);
assert.ok(-flight.position.z<23*480+235 && -flight.position.z>23*480+233);
flight.held.clear();
flight.held.add('a');
for(let i=0;i<19;i++)flight.advance(.1);
flight.held.clear();
flight.held.add('w');
const before=world.distance;
for(let i=0;i<70;i++)flight.advance(.1);
assert.ok(world.distance<before-400);
flight.reset();
assert.equal(world.distance,9420);
assert.equal(flight.state.travelSpeed,0);
assert.equal(flight.held.size,0);

// Continuous loops keep cockpit compass headings in range.
flight.held.add('a');
flight.advance(10);
assert.ok(Math.abs(flight.state.heading)<=Math.PI);

// A lateral orbit at maximum zoom must compress before a wall, then
// extend smoothly after the player swings back onto a clear sight line.
{
  const {world,flight}=setup();
  const p=flight.position;
  const row=Math.floor(-p.z/480);
  const obstacle=new T.Matrix4().makeTranslation(p.x+22,p.y,p.z+row*480);
  world.slots.find(s=>s.id===row).data.solids.push(
    collider(T,new T.BoxGeometry(2,80,60),obstacle,row));
  flight.reset();
  flight.advance(1/30);
  const craft={position:new T.Vector3(0,0,-10),visible:true};
  const camera={position:craft.position.clone().add(new T.Vector3(55,0,0))};
  flight.cameraArm(camera,craft,1/30);
  assert.ok(Math.abs(camera.position.x-20)<.01);
  camera.position.copy(craft.position).z+=55;
  flight.cameraArm(camera,craft,1/30);
  assert.ok(camera.position.z+10>20 && camera.position.z+10<30);
}
