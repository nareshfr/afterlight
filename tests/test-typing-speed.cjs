'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname,'../afterlight-play.js'),'utf8');
const target = vm.runInNewContext(source+'\ntypingSpeedTarget');
const kph = (wpm,stability) => Math.round(target(wpm,stability)*3.6);
for (const [wpm, ...expected] of [
  [0,24,24,24], [10,97,91,81], [20,146,135,118], [30,185,170,149],
  [50,249,228,198], [75,313,287,248], [100,368,337,291], [120,408,373,321]
]) {
  assert.deepEqual([100,80,50].map(stability=>kph(wpm,stability)),expected);
}
assert.equal(kph(-1,80),24);
assert.equal(kph(500,150),408);
