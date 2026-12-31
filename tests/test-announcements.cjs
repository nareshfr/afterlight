'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const test = require('node:test');

test('announcements follow streamed sites and share cooldowns across restarts', async () => {
  let now = 1000, saved, starts = 0, source;
  const storage = {getItem:()=>saved, setItem:(_,value)=>{ saved=value; }};
  const page = vm.createContext({atob, sessionStorage:storage, Date:{now:()=>now*1000}});
  for (const file of ['assets/afterlight-announcements.js','afterlight-announcements.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),page);
  }
  vm.runInContext('Math.random=()=>.99',page);
  const param = () => ({setTargetAtTime(value){this.value=value;}});
  const node = () => ({
    gain:param(), pan:param(), frequency:param(), Q:param(),
    connect(target){return target;}, disconnect(){},
    start(){starts++;source=this;}, stop(){this.onended();}
  });
  const context = {
    get currentTime(){return now;}, state:'running',
    createGain:node, createStereoPanner:node, createBiquadFilter:node, createBufferSource:node,
    async decodeAudioData(bytes){assert.ok(bytes.byteLength>100000);return {duration:9};}
  };
  const volume = {master:1,announcements:1};
  const duck = page.createAnnouncementDuck(context);
  const create = () => page.createDistrictAnnouncements(context,node(),volume,duck);
  let mix = create();
  const camera = {position:{x:0,y:0,z:-450}, matrixWorld:{elements:[1,0,0]}};
  const slab = {position:{z:-480}};
  const world = {slots:[{data:slab}],distance:450,offset:450};
  function tick(blocked=false) {
    world.distance+=10;
    if(world.offset+10>=480)slab.position.z+=480;
    world.offset=world.distance%480;
    camera.position.z=-world.offset;
    mix.update(world,camera,slab.broadcast.region,240,blocked,false);
  }
  async function approach(region) {
    slab.broadcast={region,x:150,y:0,d:220,maxLead:1620};
    tick();
    await Promise.resolve();
    tick();
  }
  await approach('midnight');
  assert.equal(starts,1);
  now++;
  tick();
  assert.ok(Math.abs(duck.node.gain.value-.2)<.01);
  // The first three ticks crossed the 480 m origin with the speaker 220 m ahead.
  assert.equal(world.offset,0);
  assert.ok(Math.abs(mix.stats().pan-.83*150/Math.hypot(150,220))<.001);
  tick(true);
  assert.equal(duck.node.gain.value,1);
  tick();
  assert.equal(starts,1);
  mix=create();
  await approach('salvage');
  assert.equal(starts,1);
  now+=40;
  await approach('midnight');
  assert.equal(starts,1);
  await approach('salvage');
  assert.equal(starts,2);
  world.slots.length=0;
  for(let frame=0;frame<270;frame++){
    now+=.03;
    tick();
  }
  assert.equal(mix.stats().region,'salvage');
  assert.ok(mix.stats().level>.5);
  source.onended();
  assert.equal(mix.stats(),null);
  now+=600;
  world.slots.push({data:slab});
  slab.position.z=world.offset>180 ? -480 : 0;
  await approach('midnight');
  assert.equal(starts,3);
  // Cross a section seam backwards, then move sideways and reverse
  // the camera. The same fixed speaker should move across the stereo field.
  world.stream=()=>{};
  const distance=world.distance;
  const speaker=distance-world.offset-slab.position.z+slab.broadcast.d;
  for(let i=0;i<55;i++){
    world.distance-=10;
    world.offset=world.distance%480;
    slab.position.z=world.distance-world.offset-speaker+slab.broadcast.d;
    camera.position.z=-world.offset;
    camera.position.x=i*5;
    camera.matrixWorld.elements[0]=i<40?1:-1;
    mix.update(world,camera,'midnight',210,false,false);
    const dx=150-camera.position.x;
    const expected=.83*dx*camera.matrixWorld.elements[0]/Math.hypot(dx,speaker-world.distance);
    assert.ok(Math.abs(mix.stats().pan-expected)<1e-6);
  }
  assert.equal(starts,3);
  volume.master=0;
  tick();
  assert.equal(mix.stats(),null);
  assert.equal(duck.node.gain.value,1);
});
