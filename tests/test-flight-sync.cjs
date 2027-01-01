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
    for(let frame=0;frame<1030;frame++)p.step(1/30,1);
    assert.ok(p.pose().depth>15000 && p.pose().speed>110);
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
