'use strict';

// Connect this gain after user music volume, before master. Keep voice/SFX separate.
// Pass the maximum audible announcement level after spatial attenuation (0..1).
function createAnnouncementDuck(context) {
  const node = context.createGain();
  let last = 1;
  function update(audibility = 0) {
    const level = Math.max(0, Math.min(1, Number(audibility) || 0));
    const target = 10 ** (-14 * level / 20);
    if (target === last) return;
    node.gain.setTargetAtTime(target, context.currentTime, target < last ? .26 : .78);
    last = target;
  }
  return {node, update, release: () => update(0)};
}

// One clip per district. Distances below are scene metres, including arcade travel scaling.
const broadcastSites = {
  midnight: {file:'Midnight-Hindi-Broadcast.mp3', cooldown:600},
  holographic: {file:'MIRA.mp3', cooldown:120},
  salvage: {file:'Salvage-Depot.mp3', cooldown:150},
  whiteout: {file:'Whiteout-Station.mp3', cooldown:150}
};

function createDistrictAnnouncements(context, bus, volume, duck) {
  const buffers = new Map();
  const attempted = new WeakSet();
  const storageKey = 'afterlight-broadcast-times';
  let played = {}, active = null, previousDistance;
  try { played = JSON.parse(sessionStorage.getItem(storageKey)) || {}; } catch {}
  const clamp = n => Math.max(0,Math.min(1,n));
  function prepare(region) {
    if (buffers.has(region)) return;
    buffers.set(region,null);
    // A corrupt bundled clip stays unavailable until reload. Avoid decoding it every tick.
    try {
      const bytes = Uint8Array.from(atob(announcementMP3[broadcastSites[region].file]), c=>c.charCodeAt(0));
      context.decodeAudioData(bytes.buffer).then(buffer=>buffers.set(region,buffer))
        .catch(()=>{});
    } catch {
      return;
    }
  }

  function stop(fade=.12) {
    duck.release();
    if (!active || active.stopping) return;
    active.stopping = true;
    active.level.gain.setTargetAtTime(0,context.currentTime,fade/4);
    active.source.stop(context.currentTime+fade);
  }

  function start(site,buffer,position) {
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const pan = context.createStereoPanner();
    const level = context.createGain();
    source.buffer = buffer;
    filter.type = 'lowpass';
    filter.Q.value = -.5;
    level.gain.value = 0;
    source.connect(filter).connect(pan).connect(level).connect(bus);
    const voice = {source,filter,pan,level,site,position,start:context.currentTime};
    function cleanup() {
      for (const node of [source,filter,pan,level]) node.disconnect();
      if (active === voice) {
        active = null;
        duck.release();
      }
    }
    source.onended = cleanup;
    active = voice;
    try { source.start(); }
    catch { cleanup(); return; }
    played[site.region] = played.global = Date.now()/1000;
    played.end = played.global+buffer.duration;
    try { sessionStorage.setItem(storageKey,JSON.stringify(played)); } catch {}
  }

  function update(world,camera,region,velocity,blocked,cockpit) {
    const delta = world.distance - previousDistance;
    previousDistance = world.distance;
    if ((world.stream ? Math.abs(delta)>100 : delta<0 || delta>100) || blocked || !volume.master || !volume.announcements || context.state !== 'running') {
      stop(.42);
      return;
    }
    if (active?.stopping) return;
    const now = Date.now()/1000;
    const listener = camera.position, right = camera.matrixWorld.elements;
    const origin = world.distance-world.offset;
    if (!active) {
      for (const {data} of world.slots) {
        const site = data.broadcast;
        if (!site || attempted.has(site)) continue;
        const dz = site.d-data.position.z+listener.z;
        const ahead = world.stream ? Math.hypot(site.x-listener.x,site.y-listener.y,dz) : dz;
        const miraApproach = site.region==='holographic' && region==='midnight';
        if (site.region!==region && !miraApproach) continue;
        if (ahead<=0 || ahead>2230) continue;
        prepare(site.region);
        const buffer = buffers.get(site.region);
        if (!buffer || (!world.stream && !(delta>0)) || velocity<1) continue;
        const lead = Math.min(site.maxLead,Math.max(325,velocity*buffer.duration*.49));
        if (ahead>lead) continue;
        // The two landmarks can be less than 20 seconds apart at cruise.
        const afterHindi = site.region==='holographic' && played.global===played.midnight;
        if (afterHindi ? now<played.end+2 : now-played.global<36) continue;
        if (now-played[site.region]<broadcastSites[site.region].cooldown) continue;
        attempted.add(site);
        start(site,buffer,origin-data.position.z+site.d);
        break;
      }
    }
    if (!active) return;
    // A fast pass can recycle the slab before the last words. Keep just the
    // fixed speaker coordinates until the MP3 ends, independent of the mesh.
    const dz = origin-active.position-listener.z;
    const dx = active.site.x-listener.x, dy = active.site.y-listener.y;
    const distance = Math.hypot(dx,dy,dz);
    const t = context.currentTime;
    const age = t-active.start;
    const range = Math.max(0,distance-190);
    const spatial = 1/Math.sqrt(1+(range/1950)**2);
    const level = spatial*clamp(age/.12);
    const bearing = (dx*right[0]+dy*right[1]+dz*right[2])/Math.max(1,distance);
    active.pan.pan.setTargetAtTime(.83*bearing,t,.11);
    active.filter.frequency.setTargetAtTime((cockpit?7600:10500)*(1-.52*clamp(range/2250)),t,.16);
    active.level.gain.setTargetAtTime(level,t,.045);
    duck.update(level*volume.announcements**2);
  }
  return {update,stop,stats:()=>active && ({
    region:active.site.region, pan:active.pan.pan.value, level:active.level.gain.value,
    cutoff:active.filter.frequency.value, duration:active.source.buffer.duration, duck:duck.node.gain.value
  })};
}
