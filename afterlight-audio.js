'use strict';

// Continuous synthesized voices share the mixer with music and district recordings.
const AfterlightAudio = (() => {
  const clamp = (x, low = 0, high = 1) => Math.max(low, Math.min(high, x));
  const volume = {master:.8, music:.86, vehicle:.75, environment:.8, announcements:.9, interface:.72};
  // Trim at the bus so saved user volume settings still apply.
  const trim = {master:1,music:1,vehicle:.24,environment:.17,announcements:.65,interface:.30};
  const storageKey = 'afterlight-audio';
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    for (const key of Object.keys(volume)) {
      if (Number.isFinite(saved?.[key])) volume[key] = clamp(saved[key]);
    }
  } catch { /* The mixer still works without storage. */ }

  AfterlightMusic.levels(volume.master,volume.music);
  const controls = document.querySelectorAll('[data-audio-volume]');
  const enable = document.querySelector('#enable-sound');
  const Context = window.AudioContext || window.webkitAudioContext;
  let graph, opening, sceneActive = false, lastUpdate = -Infinity;
  let nextDetail = 0, activeShots = 0, hasDriven = false, wasBraking = false;
  const random = (a, b) => a + (b-a)*Math.random();

  function smooth(param, value, seconds = .08) {
    param.setTargetAtTime(value, graph.context.currentTime, seconds);
  }

  function refreshVolumeControl(input) {
    input.value = Math.round(volume[input.dataset.audioVolume]*100);
    input.parentElement.querySelector('output').value = input.value + '%';
  }

  function setVolume(key, value) {
    volume[key] = value;
    if (!value && (key==='master' || key==='announcements')) graph?.announcements.stop();
    if (graph) smooth(graph.buses[key].gain, trim[key]*value*value, .025);
    AfterlightMusic.levels(volume.master,volume.music);
    for (const input of controls) {
      if (input.dataset.audioVolume === key) refreshVolumeControl(input);
    }
    try { localStorage.setItem(storageKey, JSON.stringify(volume)); } catch {}
  }

  for (const input of controls) {
    input.disabled = !Context;
    refreshVolumeControl(input);
    input.addEventListener('input', () => setVolume(input.dataset.audioVolume, Number(input.value)/100));
    input.addEventListener('change', event => {
      if (event.isTrusted) controlCue('ui-tap');
    });
  }

  function generateNoise(context, texture) {
    const rate = 24000;
    const length = rate*7;
    const buffer = context.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let slow = 0, fast = 0, grain = 0, previous = 0;
      for (let i = 0; i < length; i++) {
        const sample = random(-1, 1);
        slow += .025*(sample-slow);
        fast += .23*(sample-fast);
        if (Math.random() < .006) grain = random(.2, 1);
        grain *= .975;
        if (texture === 'air') data[i] = .19*sample + .58*fast + 1.45*slow;
        else data[i] = (sample-.7*previous)*(.12+.85*grain) + .18*fast;
        previous = sample;
      }
      // Fold the tail into the head to avoid an audible loop seam.
      const overlap = 960;
      for (let i = 0; i < overlap; i++) {
        const t = i/overlap;
        data[i] = data[length-overlap+i]*(1-t) + data[i]*t;
      }
    }
    return buffer;
  }

  function build() {
    const context = new Context();
    const gain = value => {
      const node = context.createGain();
      node.gain.value = value;
      return node;
    };
    const buses = Object.fromEntries(Object.entries(volume).map(([key, v]) => [key,gain(trim[key]*v*v)]));
    const output = gain(1);
    const limit = context.createDynamicsCompressor();
    limit.threshold.value = -9;
    limit.knee.value = 8;
    limit.ratio.value = 10;
    limit.attack.value = .004;
    limit.release.value = .16;
    buses.master.connect(limit).connect(output).connect(context.destination);
    const musicDuck = createAnnouncementDuck(context);
    buses.music.connect(musicDuck.node).connect(buses.master);
    const announcements = createDistrictAnnouncements(context,buses.announcements,volume,musicDuck);
    for (const key of ['announcements','vehicle','environment','interface']) buses[key].connect(buses.master);

    const motion = gain(0), atmosphere = gain(0), duck = gain(1);
    const hull = context.createBiquadFilter();
    hull.type = 'lowpass';
    hull.frequency.value = 12000;
    atmosphere.connect(hull).connect(duck).connect(buses.environment);
    motion.connect(buses.vehicle);
    const noise = generateNoise(context, 'air');
    const grains = generateNoise(context, 'grit');
    function layer(destination, buffer, type, hz, q, rate, spatial = false) {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      source.loopEnd = buffer.duration-.04;
      source.playbackRate.value = rate;
      const filter = context.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = hz;
      filter.Q.value = q;
      const level = gain(0);
      const pan = spatial ? context.createStereoPanner?.() : null;
      source.connect(filter).connect(level);
      if (pan) level.connect(pan).connect(destination);
      else level.connect(destination);
      source.start(0, random(0, 4));
      return {filter, level, pan};
    }
    function motor() {
      const osc = context.createOscillator();
      const wave = context.createPeriodicWave(new Float32Array(8),
        new Float32Array([0,.90,.32,.15,.20,.05,.09,.045]));
      osc.setPeriodicWave(wave);
      osc.frequency.value = 43;
      const low = context.createBiquadFilter();
      low.type = 'lowpass';
      low.frequency.value = 350;
      const level = gain(0);
      osc.connect(low).connect(level).connect(motion);
      osc.start();
      return {osc, low, level};
    }

    return {
      context, buses, musicDuck, announcements, output, motion, atmosphere, duck, hull, noise, grains,
      motor:motor(),
      thrust:layer(motion,noise,'bandpass',280,.7,.89,true),
      slip:layer(motion,noise,'bandpass',660,.55,1.25,true),
      air:layer(atmosphere,noise,'lowpass',610,.28,.73),
      rain:layer(atmosphere,noise,'bandpass',1450,.50,1.10),
      snow:layer(atmosphere,noise,'bandpass',570,.85,.82),
      sand:layer(atmosphere,noise,'bandpass',780,.61,.76),
      water:layer(atmosphere,noise,'bandpass',1100,.45,1.13,true),
      carrier:layer(atmosphere,noise,'bandpass',112,1.8,.66,true),
      grid:layer(atmosphere,noise,'bandpass',235,3.6,.95,true)
    };
  }

  function playback(active) {
    sceneActive = active;
    AfterlightMusic.playback(active);
    if (!graph) return;
    const visible = !document.hidden;
    if (!active || !visible) graph.announcements.stop();
    smooth(graph.motion.gain, Number(active && visible), .075);
    smooth(graph.atmosphere.gain, visible ? active ? 1 : .13 : 0, .16);
    smooth(graph.output.gain, Number(visible), .04);
  }

  function unlock(event) {
    if (!Context || document.hidden || event?.repeat ||
        (event?.type === 'keydown' && (event.metaKey || event.ctrlKey || event.altKey))) return;
    if (!graph) {
      graph = build();
      playback(sceneActive);
      AfterlightMusic.attach(graph.context,graph.buses.music,graph.musicDuck.node.gain);
    }
    if (graph.context.state === 'running') {
      if (enable) enable.hidden = true;
      return;
    }
    if (opening && event?.type !== 'click') return;
    const resuming = graph.context.resume().then(() => {
      if (enable) enable.hidden = graph.context.state === 'running';
      playback(sceneActive);
    }).catch(() => {}).finally(() => { if (opening === resuming) opening = null; });
    opening = resuming;
  }
  if (Context) {
    document.addEventListener('pointerdown', unlock, true);
    // A tap may only grant activation on click, after pointerdown.
    document.addEventListener('click', event => {
      if (event.isTrusted && graph?.context.state !== 'running') unlock(event);
    }, true);
    document.addEventListener('keydown', unlock, true);
    if (enable) {
      enable.hidden = ['play','typing','lab'].includes(new URLSearchParams(location.search).get('mode'));
      enable.addEventListener('click', unlock);
    }
  }
  document.addEventListener('visibilitychange', () => playback(sceneActive));

  // Each cue is a filtered mechanical transient with an optional resonant
  // decay. The two stronger signals briefly clear room in the ambience.
  const cues = {
    'ui-tap': [.077, 1850, 1050, .75, 496, 352],
    'ui-open': [.126, 1330, 2350, .93, 391, 621],
    'ui-back': [.106, 1650, 780, .84, 523, 330],
    switch: [.064, 1800, 850, .050, 0, 0],
    select: [.13, 890, 380, .48, 190, 115],
    error: [.135, 630, 310, .135, 141, 86],
    radio: [.235, 2350, 680, .115, 420, 190],
    lock: [.39, 690, 350, .14, 128, 206],
    correct: [.24, 810, 440, .095, 213, 294],
    release: [.24, 980, 400, .11, 203, 92],
    boost: [.73, 735, 1320, .17, 79, 148],
    start: [.94, 410, 950, .23, 46, 112],
    scrape: [.26, 1700, 430, .40, 0, 0],
    impact: [.39, 590, 110, .70, 127, 43],
    brake: [.36, 620, 230, .12, 0, 0],
    steel: [1.58, 285, 142, .23, 88, 54],
    drip: [.31, 1480, 510, .17, 510, 184],
  };

  function cue(name, bus = 'interface', pan = 0, scale = 1) {
    if (!graph || document.hidden || !volume.master || !volume[bus] || activeShots >= 6) return;
    const {context} = graph;
    const t = context.currentTime;
    const [duration, from, to, level, pitch, end] = cues[name];
    const variation = random(.88,1.14);
    const noise = context.createBufferSource();
    noise.buffer = graph.grains;
    noise.playbackRate.value = variation;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = .84;
    filter.frequency.setValueAtTime(from*variation,t);
    filter.frequency.exponentialRampToValueAtTime(to*variation,t+duration);
    const envelope = context.createGain();
    const attack = name === 'start' || name === 'boost' || name === 'steel' ? duration*.23 : .006;
    envelope.gain.setValueAtTime(.0001,t);
    envelope.gain.exponentialRampToValueAtTime(level*scale,t+attack);
    if (name === 'radio') {
      // Two uneven bursts of carrier noise suggest a receiver opening.
      envelope.gain.exponentialRampToValueAtTime(.003,t+.052);
      envelope.gain.exponentialRampToValueAtTime(level*.6*scale,t+.075);
    }
    envelope.gain.exponentialRampToValueAtTime(.0001,t+duration);
    const position = pan ? context.createStereoPanner?.() : null;
    const target = bus === 'environment' ? graph.atmosphere : bus === 'vehicle' ? graph.motion : graph.buses.interface;
    noise.connect(filter).connect(envelope);
    if (position) {
      position.pan.value = pan;
      envelope.connect(position).connect(target);
    } else envelope.connect(target);
    let resonance;
    if (pitch) {
      resonance = context.createOscillator();
      resonance.type = 'triangle';
      resonance.frequency.setValueAtTime(pitch*variation,t);
      resonance.frequency.exponentialRampToValueAtTime(end*variation,t+duration);
      const body = context.createGain();
      body.gain.value = name === 'radio' ? .07 : .20;
      resonance.connect(body).connect(envelope);
      resonance.start(t);
      resonance.stop(t+duration);
      resonance.onended = () => { resonance.disconnect(); body.disconnect(); };
    }
    activeShots++;
    noise.start(t, random(0, 4));
    noise.stop(t+duration);
    noise.onended = () => {
      activeShots--;
      noise.disconnect();
      filter.disconnect();
      envelope.disconnect();
      position?.disconnect();
    };
    if (name === 'radio' || name === 'lock' || name === 'boost') {
      graph.duck.gain.cancelScheduledValues(t);
      smooth(graph.duck.gain, .67, .055);
      graph.duck.gain.setTargetAtTime(1,t+duration,.3);
    }
  }

  function update({world,camera,region,travelSpeed,suppressed,drive, cockpit, speed, throttle, acceleration, bank, braking,
    winter, dust, reclaimed, salvage, projection, rain, gust, squall, snowfall=1, falls, carrier, distance, autopilot}) {
    if (!graph || document.hidden || graph.context.state === 'closed') return;
    const t = graph.context.currentTime;
    if (t-lastUpdate < .045) return;
    lastUpdate = t;
    AfterlightMusic.observe({speed,throttle,winter,projection,dust,autopilot});
    graph.announcements.update(world,camera,region,travelSpeed,!sceneActive || autopilot || suppressed,cockpit);
    const fast = clamp(speed/105);
    const load = clamp(throttle);
    const surge = clamp(acceleration/13);
    const lean = clamp(bank*1.5,-.7,.7);
    const rush = drive && !autopilot ? clamp((speed-68)/88) : 0;
    const draft = fast**1.65;
    const bustle = .64+.22*Math.sin(t*.57)+.14*Math.sin(t*.93+.4);
    const openAir = .68+.32*Math.sin(t*.26+distance*.013)**2;
    const strength = (node, level, tau) => smooth(node.level.gain, level, tau);
    smooth(graph.hull.frequency, cockpit ? 1450 : 14500, .25);

    const {motor, thrust, slip} = graph;
    if (drive && !hasDriven) cue('start','vehicle');
    hasDriven = drive;
    const brakeAudible = drive && braking > .35 && fast > .12;
    if (brakeAudible && !wasBraking) cue('brake','vehicle');
    wasBraking = brakeAudible;
    smooth(motor.osc.frequency, 42+20*load+29*fast+4*surge+15*rush, .17);
    smooth(motor.low.frequency, (cockpit ? 185 : 330)+160*load, .16);
    strength(motor, drive ? .014+.021*load+.008*surge+(cockpit?.009:0) : 0, .17);
    smooth(thrust.filter.frequency, 210+370*load+240*surge+195*braking+310*rush, .16);
    strength(thrust, drive ? (.044+.17*load+.13*surge+.10*braking)*(cockpit?.57:1) : 0, .16);
    strength(slip, (drive ? .28*draft : .018*fast)*(cockpit?.28:1), .17);
    smooth(slip.filter.frequency, 490+860*draft+120*Math.abs(lean)+850*rush*rush, .18);
    if (slip.pan) smooth(slip.pan.pan, lean, .18);
    if (thrust.pan) smooth(thrust.pan.pan, -.34*lean, .18);

    const forest = clamp(reclaimed-winter);
    const city = clamp(1-Math.max(reclaimed,salvage,dust,winter));
    const {air, grid, sand, snow, water} = graph;
    strength(air, (.09+.14*winter+.10*dust+.085*salvage)*openAir, .7);
    smooth(air.filter.frequency, 380+330*winter+175*dust-130*forest, .7);
    strength(graph.rain, rain*(.17+.10*bustle)*(cockpit?.74:1), .65);
    strength(snow, snowfall*winter*(.10+.39*squall)*(.75+.14*gust)*openAir, .7);
    smooth(snow.filter.frequency, 385+435*squall+55*gust, .7);
    strength(sand, dust*(.10+.28*bustle)+salvage*.07*bustle, .7);
    smooth(sand.filter.frequency, 750+250*bustle+180*gust, .65);
    strength(water, forest*(.05+.68*falls.level)*(cockpit ? .72 : 1), .30);
    smooth(water.filter.frequency, 550+1120*falls.level, .30);
    if (water.pan) smooth(water.pan.pan, falls.pan, .22);
    strength(graph.carrier, salvage*(.08+.60*carrier.level), .37);
    if (graph.carrier.pan) smooth(graph.carrier.pan.pan,carrier.pan,.30);
    strength(grid, city*(.027+.050*projection)*bustle+salvage*.045, .8);
    smooth(grid.filter.frequency, 155+110*projection+24*Math.sin(t*1.4), .65);
    if (grid.pan) smooth(grid.pan.pan, .29*Math.sin(t*.41), .8);

    if (t > nextDetail && sceneActive) {
      const detail = forest>.55 ? 'drip' : salvage>.55 ? 'steel' : null;
      if (detail) cue(detail, 'environment', random(-.75,.75), random(.20,.44));
      nextDetail = t+random(16,36);
    }
  }

  function controlCue(name) {
    if (!graph) return;
    if (graph.context.state === 'running') {
      cue(name);
    } else if (opening) {
      const activatedAt = performance.now();
      opening.then(() => {
        if (graph.context.state === 'running' && performance.now()-activatedAt < 450) cue(name);
      });
    }
  }

  document.addEventListener('click', event => {
    if (!event.isTrusted) return;
    const item = event.target.closest?.('button,a[href],summary');
    if (!item || item.matches(':disabled,[aria-disabled="true"]')) return;

    // Flight actions and graded responses already have their own sound.
    const typingAction = document.body.dataset.mode === 'typing' &&
      item.matches('#pilot-action,#pilot-restart');
    const menu = item.closest('#pilot-panel,#system-menu,#district-browser,.music-controls');
    if (typingAction || item.matches('#resume-flight,#test-checkpoint')) return;
    if (!menu && !item.matches('#relay [data-undo],#relay [data-leave]')) return;

    const closes = item.matches('#district-back,[data-back],[data-radio-close],#relay [data-leave]') ||
      item.matches('#music-button[aria-expanded="true"], details[open] > summary');
    const opens = item.matches('#pilot-action,[data-flight-mode],[data-settings],#district-launch,#music-button,summary');
    controlCue(closes ? 'ui-back' : opens ? 'ui-open' : 'ui-tap');
  },true);
  document.addEventListener('change', event => {
    if (event.isTrusted && event.target.matches(
      '#district-choices input,#settings-page input:is([type="radio"],[type="checkbox"]),#flight-motion,#music-panel select'
    )) controlCue('ui-tap');
  });
  // One quiet, pooled motor per nearby hull. Routing through motion
  // applies existing vehicle controls, master, pause and visibility fades.
  function peer(){
    let motor,level,pan;
    return (distance,side,speed,load)=>{
      if(!graph)return;
      if(!motor){
        if(distance>220)return;
        const ctx=graph.context;
        motor=ctx.createOscillator();
        level=ctx.createGain();
        level.gain.value=0;
        pan=ctx.createStereoPanner();
        motor.type='triangle';
        motor.connect(level).connect(pan).connect(graph.motion);
        motor.start();
      }
      smooth(motor.frequency,64+speed*.55+load*23);
      smooth(level.gain,.032*(.4+.6*load)*Math.max(0,1-distance/220)**2);
      smooth(pan.pan,Math.min(1,Math.max(-1,side)));
    };
  }
  return {peer, cue, playback, update, broadcast:()=>graph?.announcements.stats(), get ready(){return !!graph;}};
})();
