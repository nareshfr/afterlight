'use strict';

// The music clock belongs to the decks. World regeneration only supplies
// district and intensity inputs and never starts or seeks a track.
const AfterlightMusic = (() => {
  const library = AfterlightRadioLibrary;
  const panel = document.querySelector('#music-panel');
  const button = document.querySelector('#music-button');
  const modeInput = document.querySelector('#music-mode');
  const stationInput = document.querySelector('#radio-station');
  const skip = document.querySelector('#radio-skip');
  const readout = document.querySelector('#music-status');
  const scoreDistricts = {
    midnight:'Midnight', holographic:'Holographic', salvage:'The Salvage Wastes',
    reclaimed:'Reclaimed', whiteout:'Whiteout', amber:'Amber'
  };
  let shapeScore;
  const key = 'afterlight-listening';
  let saved;
  try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
  let mode = ['score','radio','off'].includes(saved?.mode) ? saved.mode : 'score';
  let station = Object.hasOwn(library.stations,saved?.station) ? saved.station : 'auto';
  let canPlay = false, paused = false, context, mix, master = .8, volume = .82;
  let district = 'midnight', pendingDistrict, districtSince = 0, climateColor = 0;
  let concentration = false, intensity = 0, observedAt = 0, previousFocus;
  let current, incoming, fade, requested = false, blocked = false;
  let activeList, nextAttempt = 0, pauseGain = 1, concentrationGain = 1, status = '';
  const lastTrack = new Map();
  const unavailable = new Set();
  const decks = [];
  let time = performance.now();
  const seconds = () => performance.now()/1000;
  const fadeSeconds = 4;
  const local = location.protocol === 'file:';

  function configured(track) {
    if (typeof track.src !== 'string' || !track.src.trim() || unavailable.has(track.src)) return false;
    try {
      const path = new URL(track.src, location.href);
      return local ? path.protocol === 'file:' && path.href.startsWith(new URL('./',location.href).href) :
        path.origin === location.origin && /^https?:$/.test(path.protocol);
    } catch { return false; }
  }

  for (const [value, entry] of Object.entries(library.stations)) {
    stationInput.add(new Option(entry.name,value));
  }
  modeInput.value = mode;
  stationInput.value = station;
  function display() {
    stationInput.disabled = mode !== 'radio';
    skip.disabled = mode !== 'radio' || !!incoming || !!fade || playlist().tracks.filter(configured).length < 2;
    const title = current?.track;
    let line = status;
    if (!line) {
      if (mode === 'off') line = 'Music off';
      else if (mode === 'score') line = 'Cinematic score · '+scoreDistricts[district];
      else {
        const name = playlist().name;
        line = !playlist().tracks.some(configured) ? name+' · No local tracks' :
          title && activeList === playlist() ? [title.title,title.artist,title.version].filter(Boolean).join(' · ') : name;
      }
    }
    if (readout.textContent !== line) readout.textContent = line;
  }
  function save() {
    try { localStorage.setItem(key, JSON.stringify({mode,station})); } catch {}
  }
  const playlist = () => library.stations[station === 'auto' ? library.byDistrict[district] : station];

  function openPanel() {
    const focus = document.activeElement;
    previousFocus = focus === button ? null : focus;
    panel.hidden = false;
    button.setAttribute('aria-expanded','true');
    modeInput.focus();
  }
  function closePanel(restore = true) {
    panel.hidden = true;
    button.setAttribute('aria-expanded','false');
    if (!restore) return;
    if (previousFocus?.isConnected && !previousFocus.closest('[hidden]')) previousFocus.focus();
    else if (!document.querySelector('#pilot-entry').closest('[hidden]')) document.querySelector('#pilot-entry').focus();
    else document.activeElement?.blur();
  }
  button.onclick = () => panel.hidden ? openPanel() : closePanel();
  panel.querySelector('[data-radio-close]').onclick = () => closePanel();
  panel.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closePanel();
    }
  });
  document.addEventListener('pointerdown', e => {
    if (!panel.hidden && !e.target.closest('#music-panel,#music-button')) closePanel(false);
  });

  function makeDeck() {
    const media = new Audio();
    media.preload = 'none';
    media.volume = 0;
    const deck = {media, gain:null, weight:0, track:null};
    // Native volume avoids Web Audio security muting of file:// media. The
    // regular served game shares the Web Audio master and limiter with SFX.
    if (mix && !local) {
      const source = context.createMediaElementSource(media);
      const gain = context.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(mix);
      deck.gain = gain;
      media.volume = 1;
    }
    return deck;
  }

  function attemptPlay(deck) {
    // Leave the outgoing deck playing until the promise resolves.
    return deck.media.play();
  }
  function clear(deck) {
    if (!deck) return;
    deck.weight = 0;
    if (deck.gain) deck.gain.gain.value = 0;
    else deck.media.volume = 0;
    deck.media.pause();
    deck.media.removeAttribute('src');
    deck.media.load();
    deck.track = null;
  }

  function choose(list, anchor) {
    const tracks = list.tracks.filter(configured);
    if (!tracks.length) return null;
    const index = tracks.indexOf(anchor || lastTrack.get(list));
    return tracks[(index+1)%tracks.length];
  }

  function begin(track, list) {
    const deck = decks.find(candidate => candidate !== current);
    const token = {deck,track,start:seconds()};
    incoming = token;
    deck.track = track;
    deck.media.src = track.src;
    deck.media.preload = 'auto';
    deck.weight = 0;
    if (deck.gain) deck.gain.gain.value = 0;
    else deck.media.volume = 0;
    status = '';
    attemptPlay(deck).then(() => {
      if (incoming !== token) return;
      incoming = null;
      const previous = current;
      current = deck;
      activeList = list;
      if (list) lastTrack.set(list,track);
      fade = {out:previous,start:seconds(), duration:previous && !previous.media.ended ? fadeSeconds : 1.3};
      display();
    }).catch(error => {
      if (incoming !== token) return;
      incoming = null;
      clear(deck);
      if (error.name === 'NotAllowedError') {
        blocked = true;
        status = 'Select a listening mode to enable playback';
      } else {
        unavailable.add(track.src);
        status = 'A local track could not be played';
        nextAttempt = seconds()+.5;
        requested = true;
      }
      display();
    });
  }

  function request() {
    if (incoming) {
      clear(incoming.deck);
      incoming = null;
    }
    blocked = false;
    status = '';
    requested = true;
    step();
    display();
  }
  modeInput.onchange = () => { mode = modeInput.value; save(); request(); };
  stationInput.onchange = () => { station = stationInput.value; save(); request(); };
  skip.onclick = () => { if (!incoming && !fade) request(); };
  document.addEventListener('pointerdown', () => { if (blocked) request(); },true);
  document.addEventListener('keydown', e => { if (blocked && !e.repeat) request(); },true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      for (const deck of decks) deck.media.pause();
    } else {
      for (const deck of [current,fade?.out]) if (deck && !deck.media.ended) {
        attemptPlay(deck).catch(() => {blocked = true;});
      }
      if (incoming) request();
      else step();
    }
  });

  function step() {
    const now = seconds();
    const dt = Math.min(.25,(performance.now()-time)/1000);
    time = performance.now();
    if (!canPlay || document.hidden) return;
    pauseGain += ((paused ? .52 : 1)-pauseGain)*(1-Math.exp(-dt*4));
    concentrationGain += ((concentration ? .71 : 1)-concentrationGain)*(1-Math.exp(-dt*(concentration ? 3 : 1.6)));

    const list = mode === 'radio' ? playlist() : null;
    if (incoming && now-incoming.start > 12) {
      unavailable.add(incoming.track.src);
      clear(incoming.deck);
      incoming = null;
      status = 'A local track did not load';
    }
    const wanted = !!list && list.tracks.some(configured);
    if (mode === 'score' && !shapeScore) shapeScore = createAfterlightScore(context,mix);
    const scoreGain = mode === 'score' ? pauseGain*concentrationGain : 0;
    shapeScore?.({district,gain:scoreGain,intensity,climate:climateColor});
    if (fade) {
      const t = Math.min(1,(now-fade.start)/fade.duration);
      if (current) current.weight = Math.sin(t*Math.PI/2);
      if (fade.out) fade.out.weight = (fade.from ?? 1)*Math.cos(t*Math.PI/2);
      if (t === 1) { clear(fade.out); fade = null; }
    }
    if (!wanted && (current || incoming)) {
      if (incoming) { clear(incoming.deck); incoming = null; }
      clear(fade?.out);
      fade = current ? {out:current,from:current.weight,start:now,duration:1.4} : null;
      current = null;
      activeList = null;
    } else if (wanted && !incoming && !fade && !blocked && now >= nextAttempt) {
      const remaining = current ? current.media.duration-current.media.currentTime : 0;
      if (requested || !current || activeList !== list || current.media.ended || remaining < fadeSeconds) {
        const next = choose(list,current?.track);
        if (next && (next !== current?.track || activeList !== list || current.media.ended || remaining < fadeSeconds)) {
          begin(next,list);
        }
        requested = false;
      }
    }

    for (const deck of decks) {
      if (!deck.track) continue;
      const trim = Number.isFinite(deck.track.gain) ? Math.max(0,Math.min(1,deck.track.gain)) : .64;
      const level = Math.min(1,deck.weight*trim*pauseGain*concentrationGain);
      if (deck.gain) deck.gain.gain.setTargetAtTime(level,context.currentTime,.045);
      else deck.media.volume = level*master*master*volume*volume;
    }
    display();
  }

  return {
    attach(ctx,bus) {
      if (canPlay) return;
      context = ctx;
      mix = bus;
      decks.push(makeDeck(),makeDeck());
      canPlay = true;
      step();
      setInterval(step,70);
    },
    levels(masterLevel,musicLevel) {
      master = masterLevel;
      volume = musicLevel;
    },
    playback(active) { paused = !active; },
    observe(input) {
      const now = seconds();
      if (now-observedAt < .16) return;
      observedAt = now;
      if (!pendingDistrict && Object.hasOwn(scoreDistricts,input.region)) district = input.region;
      if (pendingDistrict !== input.region) {
        pendingDistrict = input.region;
        districtSince = now;
      } else if (now-districtSince >= (mode === 'radio' ? 6 : 2) && Object.hasOwn(scoreDistricts,pendingDistrict)) {
        district = pendingDistrict;
      }
      intensity = Math.min(1,input.speed/110)*.55+input.throttle*.45;
      climateColor = input.winter*.7+input.projection*.45-input.dust*.4;
      concentration = input.autopilot;
    }
  };
})();
