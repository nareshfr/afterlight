'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {once} = require('node:events');
const {setTimeout:delay} = require('node:timers/promises');
const fs = require('node:fs');
const path = require('node:path');
const WebSocket = require('ws');
const {createFlightServer} = require('../server.cjs');

// Deliberately simple movement so duplicate/replayed inputs and client state writes are visible.
function fakePilot(slot) {
  let x = 0;
  return {
    pose:() => ({x, depth:0, altitude:80 + slot}),
    step(dt, mask) { x += dt * mask; },
    reset() { x = 0; }
  };
}

async function setup(t, options = {createPilot:fakePilot}) {
  const server = createFlightServer(options);
  const sockets = new Set();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    const closed = once(server, 'close');
    for (const socket of sockets) socket.terminate();
    server.close();
    server.closeAllConnections();
    await closed;
  });
  const host = '127.0.0.1:' + server.address().port;
  const base = 'http://' + host;
  function connect(origin = base, path = '/flight') {
    const ws = new WebSocket('ws://' + host + path, {origin});
    sockets.add(ws);
    ws.on('close', () => sockets.delete(ws));
    return ws;
  }
  async function join(code = '', token, name = 'Pilot', expected = 'welcome', settings = {}) {
    const ws = connect();
    await once(ws, 'open');
    const result = next(ws, expected);
    send(ws, {type:'join', v:3, name, code, token, ...settings});
    return {ws, ...await result};
  }
  return {join, base, connect};
}

function send(ws, data) { ws.send(JSON.stringify(data)); }
function next(ws, type, matches = () => true) {
  return new Promise((resolve, reject) => {
    function cleanup() {
      clearTimeout(timer);
      ws.off('message', receive);
      ws.off('close', closed);
    }
    function closed() {
      cleanup();
      reject(new Error('Closed awaiting ' + type));
    }
    function receive(data) {
      const msg = JSON.parse(data);
      if (msg.type !== type || !matches(msg)) return;
      cleanup();
      resolve(msg);
    }
    const timer = setTimeout(closed, 5000);
    ws.on('message', receive);
    ws.on('close', closed);
  });
}

test('game assets, health check, range requests and origin boundary', async t => {
  const {base, connect} = await setup(t);
  const request = (url, options) => fetch(base + url, options);
  assert.equal(await (await request('/healthz')).text(), 'ok\n');
  for (const page of ['/', '/flight.html', '/afterlight.html', '/crew.html']) {
    const html = await request(page);
    assert.equal(html.status, 200, page);
    for (const [, name] of (await html.text()).matchAll(/(?:src|href)="([\w/-]+\.(?:css|js|jpg))(?:\?[^"]*)?"/g)) {
      assert.equal((await request('/' + name, {method:'HEAD'})).status, 200, name);
    }
  }
  const chunk = await request('/assets/three.js?v=1', {headers:{Range:'bytes=2-10'}});
  assert.equal(chunk.status, 206);
  assert.equal((await chunk.arrayBuffer()).byteLength, 9);
  assert.equal((await request('/assets/fonts/michroma.woff2', {method:'HEAD'})).status, 200);
  const manifest = fs.readFileSync(path.join(__dirname, '../afterlight-radio-library.js'), 'utf8');
  for (const [, , src] of manifest.matchAll(/src:\s*(["'])(assets\/radio-local\/.+?\.mp3)\1/g)) {
    if (!fs.existsSync(path.join(__dirname, '..', src))) continue;
    assert.equal((await request('/' + src, {method:'HEAD'})).status, 200);
    assert.equal((await request('/' + src, {method:'HEAD', headers:{'X-Forwarded-For':'192.0.2.1'}})).status, 404);
  }
  for (const url of ['/server.cjs','/simulation.cjs','/package.json','/.git/config','/docs/game.md',
    '/assets%2F..%2Fserver.cjs','/node_modules/ws/index.js','/assets/radio-local/unlisted.mp3']) {
    assert.equal((await request(url)).status, 404, url);
  }
  assert.equal((await request('/%zz')).status, 400);
  assert.equal((await request('/', {method:'POST'})).status, 405);
  await assert.rejects(once(connect('https://other.example'), 'open'), /403/);
  await assert.rejects(once(connect(base, '/elsewhere'), 'open'), /403/);
});

test('isolated rooms, Unicode pilot names, authoritative inputs, clock and reset', async t => {
  const {join} = await setup(t);
  const a = await join('', undefined, '  उड़ान  ');
  const b = await join(a.code);
  const stranger = await join();
  assert.match(a.code, /^[A-Z0-9]{8}$/);
  assert.equal(a.seed, 658);
  assert.notEqual(a.code, stranger.code);
  assert.notEqual(a.id, b.id);
  assert.notEqual(a.token, b.token);
  assert.deepEqual([a.slot,b.slot,stranger.slot], [0,1,0]);
  send(a.ws, {type:'input', seq:1, dt:.1, mask:255, id:b.id, pose:{x:2000}});
  const frame = await next(b.ws, 'frame', f => f.players[0].seq === 1);
  assert.equal(frame.players.length, 2);
  assert.equal(frame.players[0].name, 'उड़ान');
  assert.equal(frame.players[0].pose.x, 25.5);
  assert.equal(frame.players[1].pose.x, 0);
  assert.ok(!JSON.stringify(frame).includes('token'));
  assert.deepEqual((await next(stranger.ws,'frame')).players.map(p => p.id), [stranger.id]);
  send(b.ws, {type:'ping', sent:42.7});
  const pong = await next(b.ws, 'pong');
  assert.equal(pong.sent, 42.7);
  assert.ok(pong.now > frame.now);
  send(a.ws, {type:'reset'});
  send(a.ws, {type:'input', seq:2, dt:.05, mask:1});
  const reset = await next(b.ws, 'frame', f => f.players[0].seq === 2);
  assert.equal(reset.players[0].pose.x, .05);
  assert.equal(reset.players[0].epoch, 1);
  assert.match((await join('', undefined, '<b>bad</b>', 'error')).message, /name/);
  assert.match((await join('00000000', undefined, 'A', 'error')).message, /not found/);
});

test('capacity, live takeover, grace, expiry, leave and teardown', async t => {
  const {join} = await setup(t, {createPilot:fakePilot, graceMs:300});
  const {code, token, id, ws} = await join();
  const peers = await Promise.all([join(code), join(code), join(code)]);
  send(ws, {type:'input', seq:1, dt:.05, mask:6});
  await next(ws, 'frame', f => f.players[0].seq === 1);
  const stale = next(ws, 'error');
  const takeover = await join(code, token);
  assert.match((await stale).message, /resumed/);
  assert.equal(takeover.id, id);
  assert.equal(takeover.seq, 1);
  assert.equal(takeover.pose.x, .05 * 6);
  assert.match((await join(code, 'bad', 'A', 'error')).message, /expired/);
  takeover.ws.terminate();
  await next(peers[0].ws, 'frame', f => f.players.length === 3);
  assert.match((await join(code, undefined, 'A', 'error')).message, /full/);
  const resumed = await join(code, token);
  assert.equal(resumed.id, id);
  assert.equal(resumed.seq, 1);
  resumed.ws.terminate();
  await delay(425);
  assert.match((await join(code, token, 'A', 'error')).message, /expired/);
  const fresh = await join(code);
  assert.equal(fresh.slot, 0);
  assert.notEqual(fresh.id, id);
  await Promise.all([...peers, fresh].map(({ws}) => {
    send(ws, {type:'leave'});
    return once(ws, 'close');
  }));
  assert.match((await join(code, undefined, 'A', 'error')).message, /not found/);
});

test('invalid commands drop the socket without accepting or losing state', {timeout:5000}, async t => {
  const {join} = await setup(t);
  let pilot = await join();
  for (const invalid of [{seq:2}, {mask:512}, {mask:1.5}, {dt:0}, {dt:.11}, {dt:'0.1'}, {type:'pose'}]) {
    const {ws, code, token} = pilot;
    const closed = once(ws, 'close');
    ws.on('message', data => assert.notEqual(JSON.parse(data).type, 'error'));
    send(ws, {type:'input', seq:1, mask:1, dt:.01, ...invalid});
    await closed;
    pilot = await join(code, token);
    assert.equal(pilot.seq, 0);
  }
  const closed = once(pilot.ws, 'close');
  for (let seq = 1; seq <= 12; seq++) send(pilot.ws, {type:'input', seq, mask:1, dt:.1});
  await closed;
  const resumed = await join(pilot.code, pilot.token);
  assert.equal(resumed.seq, 4);
  assert.equal(resumed.pose.x, .4);
  const duplicate = once(resumed.ws, 'close');
  send(resumed.ws, {type:'input', seq:4, mask:1, dt:.01});
  await duplicate;
  const retry = await join(resumed.code, resumed.token);
  assert.equal(retry.seq, 4);
});

test('malformed, oversized, binary and excessive traffic disconnects', {timeout:5000}, async t => {
  const {join} = await setup(t);
  for (const payload of ['{', 'a'.repeat(2048), Buffer.from('{}')]) {
    const {ws} = await join();
    const closed = once(ws, 'close');
    ws.send(payload);
    await closed;
  }
  const {ws} = await join();
  const closed = once(ws, 'close');
  for (let sent = 0; sent < 200; sent++) send(ws, {type:'ping', sent});
  assert.equal((await closed)[0], 1013);
});

test('four active pilots over loopback with the shared simulation', async t => {
  const {join} = await setup(t, {});
  const a = await join();
  const pilots = [a, ...await Promise.all([join(a.code), join(a.code), join(a.code)])];
  const start = performance.now(), intervals = [];
  let prev = start, bytes = 0, seq = 0;
  a.ws.on('message', data => {
    const msg = JSON.parse(data);
    if (msg.type !== 'frame') return;
    assert.equal(msg.players.length, 4);
    for (const p of msg.players) {
      assert.ok([p.pose.x,p.pose.depth,p.pose.altitude].every(Number.isFinite));
    }
    bytes += data.length;
    const now = performance.now();
    intervals.push(now - prev);
    prev = now;
  });
  const seconds = Number(process.env.LOAD_SECONDS || 2);
  let last = start;
  while (performance.now() - start < seconds * 1000) {
    await delay(16);
    const now = performance.now(), dt = Math.min(.1, (now - last) / 1000);
    seq++;
    for (const {ws, slot} of pilots) send(ws, {type:'input', seq, dt, mask:1 | (slot % 2 ? 4 : 0)});
    last = now;
  }
  const [frame] = await Promise.all(pilots.map(({ws}) =>
    next(ws, 'frame', f => f.players.length === 4 && f.players.every(p => p.seq === seq))));
  for (const pilot of pilots) {
    const {pose} = frame.players.find(p => p.id === pilot.id);
    assert.ok(pose.x !== pilot.pose.x || pose.depth !== pilot.pose.depth);
  }
  const elapsed = (performance.now() - start) / 1000;
  intervals.sort((a,b) => a-b);
  t.diagnostic(JSON.stringify({seconds: +elapsed.toFixed(2), inputsPerPilot:seq,
    framesPerSecond:+(intervals.length / elapsed).toFixed(2),
    p95GapMs:+intervals[Math.floor(intervals.length * .95)].toFixed(2),
    snapshotBytesPerSecond:Math.round(bytes / elapsed),
    processRssMiB:Math.round(process.memoryUsage().rss / 1048576)}));
});

test('match clock and scores resist reset, fabricated state and mid-run entry', async t=>{
  const {join}=await setup(t,{matchOptions:{countdown:100,duration:900}});
  const a=await join(),b=await join(a.code);
  const vote={type:'ready',revision:0,value:true,score:42,carrier:a.id};
  send(a.ws,vote);
  assert.equal((await next(a.ws,'frame',f=>f.match.players[0].ready)).match.phase,'practice');
  send(b.ws,vote);
  const live=await next(a.ws,'frame',f=>f.match.phase==='live');
  const c=await join(a.code);
  send(a.ws,{type:'reset'});
  send(a.ws,{type:'practice'});
  send(c.ws,vote);
  const frame=await next(c.ws,'frame');
  assert.equal(frame.players[0].epoch,live.players[0].epoch);
  assert.equal(frame.match.carrier,null);
  assert.ok(frame.match.players.every(p=>!p.ready&&p.score===0));
  assert.equal(frame.match.players[2].eligible,false);
  const ot=await next(b.ws,'frame',f=>f.match.phase==='overtime');
  assert.equal(ot.match.players.filter(p=>p.eligible).length,2);
  send(a.ws,{type:'leave'});
  await next(b.ws,'frame',f=>f.match.phase==='practice');
});

test('pre-hover clients must refresh before sharing the new controller', async t=>{
  const {connect}=await setup(t);
  const ws=connect();
  await once(ws,'open');
  const rejection=next(ws,'error');
  send(ws,{type:'join',v:1,name:'Legacy'});
  assert.match((await rejection).message,/refresh/i);
});

test('host controls room rules, seat cap, stale votes, handoff and free flight',async t=>{
  const {join}=await setup(t,{matchOptions:{countdown:160,duration:500}});
  const a=await join('',undefined,'First','welcome',{mode:'rush',limit:2,duration:90});
  const b=await join(a.code,undefined,'Second','welcome',{mode:'dead',limit:4});
  const frame=async (p,check)=> (await next(p.ws,'frame',f=>check(f.match))).match;
  const m=await frame(b,m=>m.players.length===2);
  assert.equal(m.mode,'rush');assert.equal(m.host,a.id);assert.equal(m.limit,2);
  assert.match((await join(a.code,undefined,'Third','error')).message,/full/);
  const settings={type:'configure',mode:'free',duration:180,limit:2,revision:m.revision};
  send(b.ws,settings);
  assert.match((await next(b.ws,'notice')).message,/host/);
  const ready={type:'ready',value:true,revision:m.revision};
  send(b.ws,ready);await frame(a,m=>m.players[1].ready);
  send(a.ws,settings);send(b.ws,ready);
  const free=await frame(b,m=>m.mode==='free');
  assert.ok(free.players.every(p=>!p.ready));
  a.ws.terminate();
  const handoff=await frame(b,m=>m.host===b.id);
  assert.equal(handoff.seats,2);
  const back=await join(a.code,a.token);
  send(b.ws,{...settings,mode:'dead',revision:handoff.revision});
  const dead=await frame(back,m=>m.mode==='dead');
  assert.equal(dead.host,b.id);
  send(back.ws,ready);
  send(b.ws,{...ready,revision:dead.revision});
  await frame(b,m=>m.phase==='practice'&&m.players[1].ready&&!m.players[0].ready);
  send(back.ws,{...ready,revision:dead.revision});
  const start=await frame(b,m=>m.phase==='countdown');
  send(b.ws,{...settings,revision:start.revision});
  assert.match((await next(b.ws,'notice')).message,/progress/);
  await frame(b,m=>m.phase==='live'&&m.mode==='dead');
});

test('invalid settings denied and new clients cannot spoof the duration',async t=>{
  const {join}=await setup(t);
  for(const fields of [{mode:'invented'},{limit:5},{duration:'90'}]){
    assert.match((await join('',undefined,'Host','error',fields)).message,/settings/);
  }
  const a=await join('',undefined,'Host','welcome',{mode:'free',duration:300,limit:3});
  const frame=await next(a.ws,'frame');
  assert.equal(frame.match.duration,300);assert.equal(frame.match.limit,3);
});
