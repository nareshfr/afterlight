'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const files=['assets/three','afterlight-world','afterlight-contacts','afterlight-exploration'];
const [T,make,proxy]=vm.runInNewContext(files.map(f=>fs.readFileSync(__dirname+'/../'+f+'.js','utf8')).join('\n')+
  '\n[THREE,flightContacts,explorationCollider]',{console});
function wall(x,y,z,w,h,d,yaw=0){
  const m=new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z);
  return Object.assign(proxy(T,new T.BoxGeometry(w,h,d),m,0),{id:[x,y,z].join('/')});
}
function fixture(...boxes){
  const p=new T.Vector3(),v=new T.Vector3(),s={heading:0,pitch:0,bank:0,speed:0,trip:0},events=[];
  const contacts=make(T,p,v,boxes,s,{width:0},e=>events.push(e));
  contacts.reset();
  function run(n,h=1/240){
    for(let i=0;i<n;i++){
      s.speed=v.length()/2;
      s.trip+=s.speed*h;
      contacts.advance(h);
    }
  }
  return {p,v,s,run,events,boxes};
}
// One deliberately oversize sweep spans the entire wall, with no endpoint overlap.
{
  const {v,p,run,events,s}=fixture(wall(0,0,-14,80,80,.04));
  v.z=-320;run(1,.1);
  assert.ok(p.z>-9 && p.z<-8 && v.length()<.01);
  assert.equal(events[0].severity,'severe');
  run(240);
  assert.ok(p.z>-5 && s.recovery===0 && events.length===1);
}
{
  const {v,p,run,events}=fixture(wall(5,0,0,2,40,200));
  v.set(10,0,-160);run(80);
  assert.ok(v.z<-145 && v.x===0 && p.x<2);
  assert.equal(events.length,1);
  assert.equal(events[0].severity,'scrape');
}
// Banked shoulders require more vertical clearance under a bridge.
for(const bank of [0,.65]){
  const {v,s,run,events}=fixture(wall(0,3,-30,80,2,2));
  s.bank=bank;v.z=-220;run(100);
  assert.equal(events[0].type,bank?'impact':'near-miss');
}
for(const sign of [-1,1]){
  const {p,v,events,run}=fixture(wall(0,sign*7,0,50,.1,55));
  v.y=sign*48;run(100);
  assert.equal(events[0].severity,'direct');
  assert.ok(Math.abs(p.y)<6 && Math.abs(v.y)<.001);
}
// Clean parallel pass, same obstacle on return, slow approach, clipped exit.
for(const speed of [10,110]){
  const {p,v,events,run,boxes}=fixture(wall(5,0,-30,2,20,30));
  v.z=-speed*2;run(720);
  assert.equal(events.length,speed===10?0:1);
  if(speed===110){
    assert.ok(Math.abs(events[0].clearance-.94)<.01);
    assert.equal(events[0].speed,110);
    boxes[0]=wall(5,0,-30,2,20,30);
    v.z=220;run(720);
    assert.equal(events.length,1);
    assert.ok(Math.abs(p.z)<.01);
  }
}
{
  const {v,events,run}=fixture(wall(5,0,-30,2,20,30),wall(0,0,-46,30,10,.1));
  v.z=-200;run(180);
  assert.deepEqual(events.map(e=>e.type),['impact']);
}
{
  const {p,v,run,events}=fixture(wall(0,0,-20,40,20,.2,Math.PI/4));
  v.z=-100;run(55);
  assert.ok(v.x>0 && v.z<0 && p.z>-20);
  assert.equal(events[0].severity,'direct');
}
