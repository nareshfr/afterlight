'use strict';

const {createRun}=require('./signal-run.cjs');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { WebSocketServer, WebSocket } = require('ws');

const MIME = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.woff2':'font/woff2', '.jpg':'image/jpeg',
  '.mp3':'audio/mpeg', '.wav':'audio/wav', '.ogg':'audio/ogg', '.m4a':'audio/mp4'
};

// Build the allowlist from the shipped entry points, never from a directory listing.
// Request paths only select map keys. No server code, directory listing or symlinks.
function gameFiles() {
  const files = new Map();
  function add(name, local = false) {
    const file = path.join(__dirname, name);
    if (!fs.existsSync(file) || fs.realpathSync(file) !== file || !fs.statSync(file).isFile()) return;
    files.set('/' + name, {file, local, mime:MIME[path.extname(name).toLowerCase()]});
    if (/\.(html|css)$/.test(name)) return fs.readFileSync(file, 'utf8');
  }
  for (const page of ['index.html', 'afterlight.html', 'crew.html', 'flight.html']) {
    const html = add(page) || '';
    for (const [, name] of html.matchAll(/(?:src|href)=["']((?:assets\/)?[\w-]+\.(?:css|js))(?:\?[^"']*)?["']/g)) {
      if (files.has('/' + name)) continue;
      const css = add(name);
      if (!css || !name.endsWith('.css')) continue;
      for (const [, asset] of css.matchAll(/url\(["']?(assets\/(?:fonts\/)?[\w-]+\.(?:jpg|woff2))["']?\)/g)) add(asset);
    }
  }
  for (const district of ['midnight','holographic','whiteout','salvage','reclaimed','amber']) {
    add('assets/districts/' + district + '.jpg');
  }
  const manifest = fs.readFileSync(path.join(__dirname, 'afterlight-radio-library.js'), 'utf8');
  for (const [, , src] of manifest.matchAll(/\bsrc\s*:\s*(["'])(assets\/radio-local\/[^/\\\r\n]+?\.(?:mp3|wav|ogg|m4a))\1/gi)) {
    add(src, true);
  }
  return files;
}

function localRadio(req) {
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress) &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host) &&
    !req.headers.forwarded && !req.headers['x-forwarded-for'] && !req.headers['x-forwarded-host'] &&
    !req.headers['x-forwarded-proto'];
}

function serve(files, req, res) {
  const finish = status => res.writeHead(status).end();
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  if (!['GET','HEAD'].includes(req.method)) return finish(405);
  let key;
  try { key = decodeURIComponent(req.url.split('?')[0]); }
  catch { return finish(400); }
  if (key === '/healthz') return res.writeHead(200, {'Content-Type':'text/plain'}).end('ok\n');
  const entry = files.get(key === '/' ? '/index.html' : key);
  if (!entry || (entry.local && !localRadio(req))) return finish(404);

  fs.stat(entry.file, (err, stat) => {
    if (err || !stat.isFile()) return finish(404);
    const size = stat.size;
    let start = 0, end = size - 1;
    const range = req.headers.range;
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', entry.local ? 'private, no-store' : 'no-cache');
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) return finish(416);
      if (!match[1]) start = Math.max(0, size - Number(match[2]));
      else {
        start = Number(match[1]);
        if (match[2]) end = Math.min(end, Number(match[2]));
      }
      if (start > end) return res.writeHead(416, {'Content-Range':'bytes */' + size}).end();
      res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
    }
    res.writeHead(range ? 206 : 200, {'Content-Type':entry.mime, 'Content-Length':end - start + 1});
    if (req.method === 'HEAD' || !size) return res.end();
    const stream = fs.createReadStream(entry.file, {start, end, flags:fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW});
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  });
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function newCode(rooms) {
  let code;
  do {
    code = Array.from(randomBytes(8), b => ALPHABET[b % ALPHABET.length]).join('');
  } while (rooms.has(code));
  return code;
}

function fail(ws, message) {
  if (ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify({type:'error', message}));
  ws.close(1008);
}

function roomSettings({mode='run',duration=180,limit=4}){
  if(['free','run','rush','dead'].includes(mode)&&[90,180,300].includes(duration)&&[2,3,4].includes(limit))
    return {mode,duration:duration*1000,limit};
}

function createFlightServer({createPilot = require('./simulation.cjs').createPilot, matchOptions, graceMs = 30000} = {}) {
  const rooms = new Map();
  // Limit the cost of repeatedly creating and abandoning fresh simulations.
  // Resuming an existing seat needs no allocation and remains available.
  let spawns = 32, lastSpawn = performance.now();
  const files = gameFiles();
  const server = http.createServer((req, res) => serve(files, req, res));
  server.maxConnections = 256;
  const sockets = new WebSocketServer({
    noServer:true, maxPayload:1024, maxFragments:32, closeTimeout:2000, perMessageDeflate:false
  });

  server.on('upgrade', (req, socket, head) => {
    const {origin, host} = req.headers;
    const scheme = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
    if (req.url !== '/flight' || !host || (origin !== undefined && origin !== scheme + '://' + host)) {
      return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    }
    if (sockets.clients.size >= 96) return socket.destroy();
    sockets.handleUpgrade(req, socket, head, connect);
  });

  function remove(room, player) {
    room.run.leave(player);
    room.players.delete(player);
    if (!room.players.size) rooms.delete(room.code);
  }

  function connect(ws) {
    let room, player;
    let last = performance.now(), credit = 120;
    ws.alive = true;
    ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => ws.terminate());
    const deadline = setTimeout(() => ws.terminate(), 5000);
    ws.on('close', () => {
      clearTimeout(deadline);
      if (player?.ws !== ws) return; // A new socket may already own this seat.
      room.run.leave(player);
      player.ws = null;
      player.expires = performance.now() + graceMs;
    });

    function join(msg, time) {
      const name = typeof msg.name === 'string' && msg.name.trim().normalize('NFC');
      if (msg.type !== 'join' || msg.v !== 3) return fail(ws, 'Refresh to join this flight.');
      if (!name || !/^(?=.*[\p{L}\p{N}])[\p{L}\p{N}\p{M} _-]{1,16}$/u.test(name)) {
        return fail(ws, 'Choose a pilot name of 1–16 characters.');
      }
      if (!msg.token) {
        spawns = Math.min(32, spawns + (time - lastSpawn) * 0.016);
        lastSpawn = time;
        if (spawns < 1) return fail(ws, 'Server busy. Try again in a moment.');
      }
      if (msg.code === '') {
        if (msg.token) return fail(ws, 'This flight has ended.');
        if (rooms.size >= 16) return fail(ws, 'Server full. Try again in a moment.');
        const settings=roomSettings(msg);
        if(!settings)return fail(ws,'Invalid room settings.');
        room = {code:newCode(rooms),start:time,players:new Set(),limit:settings.limit,
          run:createRun({...settings,...matchOptions})};
        rooms.set(room.code, room);
      } else {
        room = rooms.get(msg.code);
        if (!room) return fail(ws, 'Room not found. Check the code.');
      }
      if (msg.token) {
        player = [...room.players].find(p => p.token === msg.token && (p.ws || p.expires > time));
        if (!player) return fail(ws, 'Your seat expired. Join the room again.');
        if (player.ws) fail(player.ws, 'Flight resumed in another tab.');
      } else {
        if (room.players.size >= room.limit) return fail(ws, 'Room full. '+room.limit+' pilots maximum.');
        spawns--;
        const slot = [0,1,2,3].find(i => ![...room.players].some(p => p.slot === i));
        player = {
          name, slot, id:randomBytes(8).toString('hex'), token:randomBytes(24).toString('base64url'),
          pilot:createPilot(slot), seq:0, epoch:0, budget:0.4, lastInput:time
        };
        room.players.add(player);
      }
      clearTimeout(deadline);
      player.ws = ws;
      room.host ??= player.id;
      const {id, token, slot, seq, epoch, pilot} = player;
      ws.send(JSON.stringify({type:'welcome', code:room.code, id, token, slot,
        now:performance.now() - room.start, seed:658, seq, epoch, pose:pilot.pose()}));
    }

    ws.on('message', (data, binary) => {
      if (ws.readyState !== WebSocket.OPEN || (player && player.ws !== ws)) return;
      const time = performance.now();
      credit = Math.min(120, credit + (time - last) * 0.3) - 1;
      last = time;
      if (credit < 0) return ws.close(1013, 'Slow down');
      if (binary || ws.bufferedAmount > 65536) return ws.terminate();
      let msg;
      try { msg = JSON.parse(data); } catch { return ws.terminate(); }
      if (!msg || typeof msg !== 'object') return ws.terminate();
      if (!player) return join(msg, time);
      switch (msg.type) {
        case 'configure': {
          const settings=roomSettings(msg);
          const error=room.host!==player.id?'Only the host can make changes.':
            !room.run.editable()?'Match in progress.':
            msg.revision!==room.run.revision?'Room settings changed.':
            !settings||settings.limit<room.players.size?'Check room settings and reserved seats.':'';
          if(error){ws.send(JSON.stringify({type:'notice',message:error}));break;}
          room.limit=settings.limit;
          room.run=createRun({...settings,...matchOptions,revision:room.run.revision+1});
          for(const p of room.players)Object.assign(p,{ready:false,eligible:false,score:0,lock:null,interact:false});
          break;
        }
        case 'ready':
          if(msg.revision===room.run.revision&&typeof msg.value==='boolean')room.run.vote(player,msg.value);
          break;
        case 'practice':
          if(msg.revision===room.run.revision)room.run.practice(room.players);
          break;
        case 'input': {
          const {seq, mask, dt} = msg;
          // Preserve both acknowledgement and time credit across reconnects and resets.
          const budget = Math.min(0.4, player.budget + (time - player.lastInput) / 1000);
          if (seq !== player.seq + 1 || !Number.isInteger(mask) || mask < 0 || mask > 511 ||
              !Number.isFinite(dt) || dt <= 0 || dt > 0.1 || dt > budget) return ws.terminate();
          if(!room.run.frozen())player.pilot.step(dt, mask);
          if(!player.interact && msg.interact===true)player.heldSince=time;
          player.interact=msg.interact===true;
          if(!player.interact)player.lock=null;
          // Preserve simulation spacing across uneven packet arrivals. Relock
          // after a local pause. This clock never grants simulation credit.
          const drift = time - (player.sampleTime + dt * 1000);
          player.sampleTime = !Number.isFinite(drift) || Math.abs(drift) > 200 ?
            time : player.sampleTime + dt * 1000 + drift * .04;
          player.seq = seq;
          player.budget = budget - dt;
          player.lastInput = time;
          break;
        }
        case 'reset':
          if(room.run.active()||room.run.frozen())break;
          credit -= 60;
          player.sampleTime=time;
          player.pilot.reset();
          player.epoch++;
          break;
        case 'ping':
          if (!Number.isFinite(msg.sent)) return ws.terminate();
          ws.send(JSON.stringify({type:'pong', sent:msg.sent, now:time - room.start}));
          break;
        case 'leave':
          remove(room, player);
          player.ws = null;
          ws.close(1000);
          break;
        default: ws.terminate();
      }
    });
  }

  const frames = setInterval(() => {
    const time = performance.now();
    for (const room of rooms.values()) {
      const online=[];
      for(const p of room.players){
        if(p.ws?.readyState===WebSocket.OPEN){
          p.before=p.current;
          p.current=p.pilot.pose();
          online.push(p);
        }else if(!p.ws && time>=p.expires)remove(room,p);
      }
      const run=room.run;
      run.tick(time,online);
      if(!online.length)continue;
      if(!online.some(p=>p.id===room.host))room.host=online[0].id;
      const match={...run.state(online,time),host:room.host,limit:room.limit,seats:room.players.size};
      const players=online.map(p=>{
        if(run.frozen())p.current=p.pilot.pose();
        return {at:(p.sampleTime??time)-room.start,id:p.id,name:p.name,seq:p.seq,epoch:p.epoch,pose:p.current};
      });
      for(const p of online){
        if(p.ws.bufferedAmount>65536)p.ws.terminate();
        else p.ws.send(JSON.stringify({type:'frame',now:time-room.start,players:run.view(p,players,time),match}));
      }
    }
  }, 50).unref();
  const heartbeat = setInterval(() => {
    for (const ws of sockets.clients) {
      if (!ws.alive) ws.terminate();
      else if (ws.readyState === WebSocket.OPEN) {
        ws.alive = false;
        ws.ping();
      }
    }
  }, 10000).unref();
  server.on('close', () => {
    clearInterval(frames);
    clearInterval(heartbeat);
    sockets.close();
    rooms.clear();
  });
  return server;
}

module.exports = {createFlightServer};
if (require.main === module) {
  const host = process.env.HOST || '127.0.0.1';
  const server = createFlightServer();
  server.listen(Number(process.env.PORT || 8787), host, () => {
    console.log('Afterlight listening on http://' + host + ':' + server.address().port + '/');
  });
}
