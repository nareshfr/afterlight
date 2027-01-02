'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const {createPilot}=require('../simulation.cjs');
const sample=vm.runInNewContext(['afterlight-exploration','afterlight-shared']
  .map(f=>fs.readFileSync(__dirname+'/../'+f+'.js','utf8')).join('\n')+'\n;samplePilot');

test('peers cross render origins and wrapped headings without teleporting',()=>{
  const a={x:0,depth:9594,altitude:20,heading:3.13,speed:100,vx:0,vz:-200,verticalSpeed:4,turn:.25};
  const b={...a,depth:9604,altitude:20.2,heading:-3.13};
  const q=[{t:0,pose:a},{t:50,pose:b}];
  const p=sample(q,25);
  assert.equal(p.depth,9599);
  assert.equal(p.altitude,20.1);
  assert.ok(Math.abs(p.heading-Math.PI)<1e-6);
  assert.equal(sample(q,300).depth,9617);
  q[0].hold=true;
  assert.equal(sample(q,500).depth,b.depth);
});

test('every spawn has a clear northbound formation line and a repeatable reset',()=>{
  const pilots=[0,1,2,3].map(slot=>createPilot(slot));
  const starts=pilots.map(p=>p.pose());
  for(const p of pilots){
    for(let frame=0;frame<1290;frame++)p.step(1/30,1);
    assert.ok(p.pose().depth>15000 && p.pose().speed>70 && p.pose().speed<78);
    p.reset();
  }
  assert.deepEqual(pilots.map(p=>p.pose()),starts);
});

test('mirrored control streams stay aligned through banking, lift, braking and reverse',()=>{
  const a=createPilot(0),b=createPilot(0);
  for(const [ticks,mask] of [[45,2],[50,1],[18,9],[20,17],[30,33],[90,2]]){
    for(let i=0;i<ticks;i++){
      a.step(1/30,mask);
      b.step(1/60,mask);b.step(1/60,mask);
    }
    const x=a.pose(),y=b.pose();
    for(const key of ['x','depth','altitude','speed','heading','pitch','bank','reverse'])assert.equal(x[key],y[key]);
  }
  assert.ok(a.pose().reverse);
});

const {pilotBearing,pilotSight}=vm.runInNewContext(
  fs.readFileSync(__dirname+'/../afterlight-shared.js','utf8')+'\n;({pilotBearing,pilotSight})');

test('pilot bearings keep their side behind the camera and distinguish over/under passes',()=>{
  for(const fov of [51,70,83]){
    const project=(x,y,z)=>pilotBearing(x,y,z,1100,660,fov);
    assert.equal(project(0,0,-100).edge,false);
    assert.equal(project(0,0,100).rear,true);
    assert.ok(project(0,0,100).y>330);
    for(const z of [-10,0,10]){
      assert.ok(project(-100,0,z).x<550);
      assert.ok(project(100,0,z).x>550);
      assert.ok(project(0,100,z).y<330);
      assert.ok(project(0,-100,z).y>330);
    }
  }
});

test('sight segment ignores objects beyond pilot and survives a scene rebase',()=>{
  const T=vm.runInNewContext(fs.readFileSync(__dirname+'/../assets/three.js','utf8')+';THREE'),v=(...xyz)=>new T.Vector3(...xyz);
  const box={center:v(0,0,-490),half:[10,10,5],axes:[v(1,0,0),v(0,1,0),v(0,0,1)]};
  const world={distance:470,offset:470,slots:[{id:1,data:{column:0,resolveSolids:()=>[box]}}]};
  const check=pilotSight(T,world),camera={position:v(0,0,-470)};
  const pilot={x:0,altitude:0,depth:510};
  assert.equal(check(camera,pilot),false);
  world.offset=-10;camera.position.z+=480;
  assert.equal(check(camera,pilot),false);
  assert.equal(check(camera,{...pilot,depth:480}),true);
  assert.equal(check(camera,{...pilot,altitude:60}),true);
});

test('air brake overrides forward, reverse, lift and boost with an exact stable hover',()=>{
  const p=createPilot(0);
  p.launch(0);
  function hold(mask,frames){
    for(let i=0;i<frames;i++)p.step(.05,mask);
    return p.pose();
  }
  const level=hold(1,240);
  assert.ok(level.speed*3.6>260 && level.speed*3.6<270);
  const climbing=hold(1|16,12);
  assert.ok(climbing.verticalSpeed>40);
  const stopped=hold(256|1|16|64,28);
  assert.equal(stopped.speed,0);
  assert.equal(stopped.reverse,false);
  assert.ok((stopped.depth-climbing.depth)/2<52);
  assert.ok(stopped.altitude>climbing.altitude);
  const hover=hold(0,40);
  assert.equal(hover.trip,stopped.trip);
  assert.ok(hold(2,32).reverse);
  const reverseStop=hold(256|2|32,30);
  assert.equal(reverseStop.speed,0);
  assert.equal(reverseStop.reverse,false);
  assert.equal(hold(0,30).trip,reverseStop.trip);
  assert.ok(hold(1,20).depth>reverseStop.depth);
});

test('a real Twin Gate skim powers a temporary burst and returns to cruise at 30 and 120 Hz',()=>{
  function replay(hz){
    const p=createPilot(0);
    p.launch(0);
    function hold(bits,seconds){
      for(let i=0;i<Math.round(hz*seconds);i++)p.step(1/hz,bits);
      return p.pose();
    }
    hold(17,1.3);
    const charged=hold(1,3.7);
    assert.equal(charged.reserve,1.5);
    const burst=hold(65,1.4);
    assert.ok(burst.speed*3.6>330 && burst.speed*3.6<360);
    const cruise=hold(1,5);
    assert.ok(cruise.speed*3.6<270 && cruise.speed*3.6>260);
    return [burst.depth,burst.speed,cruise.trip,cruise.reserve];
  }
  assert.deepEqual(replay(30),replay(120));
});
