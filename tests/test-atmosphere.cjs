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
