'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// Exercise the actual weather update with the bundled Three objects. No
// WebGL context is needed to check particle lifetimes and climate weights.
const source = ['assets/three', 'afterlight-world', 'afterlight-city', 'afterlight-architecture',
  'afterlight-amber', 'afterlight-reclaimed', 'afterlight-grading', 'afterlight-weather']
  .map(name => fs.readFileSync(__dirname + '/../' + name + '.js', 'utf8')).join('\n');
const [T, weather] = vm.runInNewContext(source + '\n;[THREE, Midnight]', { console });

for (const [quality, {drops}] of Object.entries(weather.presets)) {
  const scene = new T.Scene();
  const air = weather.create(T, { shadowMap: {} }, scene, new T.Vector3(), quality, 658);
  const world = { distance: 0, offset: 0, builds: 10, slots: [] };
  const count = scene.children.length;
  const u = air.uniforms;
  const wind = u.wind.value;
  function sample(dust, green, snow, seconds) {
    u.dust.value = dust;
    u.reclaimed.value = green;
    u.winter.value = snow;
    air.update(world, null, seconds);
    const particles = air.particleCounts();
    assert.equal(particles.snow, snow > 0 ? drops : 0);
    assert.equal(particles.dust, dust > 0 ? drops : 0);
    assert.equal(u.wind.value, wind);
    assert.ok(wind.every(Number.isFinite));
    assert.equal(scene.children.length, count);
    return particles.rain;
  }

  assert.equal(sample(0, 0, 0, 8), drops);
  const initial = Array.from(wind);
  for (let i = 0; i <= 100; i++) {
    const t = i / 100;
    assert.equal(sample(t, 0, 0, i), t < 1 ? drops : 0);
    assert.ok(Math.abs(wind[3] - (1 - t)) < 1e-6);
    // The dust weight already includes the outgoing desert fade.
    assert.equal(sample(1 - t, t, 0, i), 0, 'city rain returned over the canal');
    assert.equal(sample(0, 1, t, i), 0);
  }
  sample(0, 0, 0, 8);
  assert.deepEqual(Array.from(wind), initial);
  u.strengths.value.x = 0;
  assert.equal(sample(0, 0, 0, 8), 0);
}
console.log('Weather blends, replay and particle budgets passed across all quality modes');

// The connected weather field uses elapsed flight seconds, not wall time,
// camera orientation, slot order or the floating renderer origin.
{
  const air=weather.create(T,{shadowMap:{}},new T.Scene(),new T.Vector3(),'medium',658,true);
  const world={stream(){},distance:9420,offset:300,builds:1,slots:[]};
  const u=air.uniforms,camera={position:new T.Vector3()};
  let dry=0,rain=0,last=0;
  for(let i=0;i<600;i++){
    air.update(world,camera,i);
    const value=u.wind.value[3];
    if(!value)dry++;
    if(value>.5)rain++;
    assert.ok(Math.abs(last-value)<.14);
    assert.equal(!!air.particleCounts().rain,value>0);
    last=value;
  }
  assert.ok(dry>270&&rain>60);
  air.update(world,camera,80);
  const wet=u.wind.value[3];
  camera.position.x=150;
  air.update(world,camera,80);
  assert.equal(u.wind.value[3],wet);
  u.reclaimed.value=u.winter.value=1;
  air.update(world,camera,80);
  assert.ok(!air.particleCounts().rain && air.particleCounts().snow);
  air.update(world,camera,1);
  assert.ok(!air.particleCounts().snow);
  console.log('Midnight weather in 600 seconds',dry,'dry',rain,'above half rain');
}
