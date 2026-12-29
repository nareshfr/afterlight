'use strict';

const districts = [
  {id:'midnight', name:'Midnight', description:'Rain and warm industrial lights between concrete towers.', speed:323, thrust:24, bearing:10, km:'0.30'},
  {id:'holographic', name:'Holographic', description:'Illuminated advertisements above a rain-soaked city.', speed:329, thrust:13, bearing:357, km:'0.37'},
  {id:'salvage', name:'The Salvage Wastes', description:'Scrap fields and salvage carriers under a heavy sky.', speed:331, thrust:8, bearing:4, km:'0.46'},
  {id:'reclaimed', name:'Reclaimed', description:'Flooded megastructures and overgrown terraces.', speed:333, thrust:9, bearing:7, km:'0.54'},
  {id:'whiteout', name:'Whiteout', description:'An alpine valley between frozen industrial outposts.', speed:334, thrust:7, bearing:6, km:'0.63'},
  {id:'amber', name:'Amber', description:'Windblown dunes and isolated stone monuments.', speed:336, thrust:7, bearing:11, km:'0.72'}
];

const frame = document.querySelector('#frame');
const direction = document.querySelector('#direction');
const hudLocation = document.querySelector('#hud-location');
const hudDistrict = document.querySelector('#hud-district');
const query = new URLSearchParams(location.search);
const standalone = query.get('clean') === '1';
const validScreens = ['home', 'districts', 'hud'];
const districtIndex = (id, fallback) => {
  const index = districts.findIndex(district => district.id === id);
  return index < 0 ? fallback : index;
};
const state = {
  study: query.get('study') === 'b' ? 'b' : 'a',
  screen: validScreens.includes(query.get('screen')) ? query.get('screen') : 'home',
  ratio: query.get('ratio') === 'classic' ? 'classic' : 'wide',
  district: districtIndex(query.get('district'), 3),
  hud: districtIndex(query.get('district'), 1),
  mode: 'Start Flight'
};
const notes = {
  a: 'Optical pairs Space Grotesk with Michroma numerals. Frosted glass is reserved for the action dock and district browser.',
  b: 'Night Signal pairs Oxanium display type with Space Grotesk labels. A vertical district index and amber focus accents give it a more technical character.'
};

if (standalone) document.body.classList.add('standalone');
for (const district of districts) {
  const option = document.createElement('option');
  option.value = district.id;
  option.textContent = district.name;
  hudDistrict.append(option);
}
const scene = id => 'scenes/' + id + '.jpg';

function home() {
  return `<div class="scene-background" style="--scene:url('${scene('home')}')"></div>
    <div class="home-vignette"></div>
    <h2 class="wordmark">AFTERLIGHT</h2>
    <nav class="flight-menu" aria-label="Flight menu">
      <button class="start-flight" data-mode="Start Flight" type="button"><span>Start Flight</span><span class="arrow" aria-hidden="true">→</span></button>
      <div class="home-secondary">
        <button data-mode="Typing Flight" type="button">Typing Flight</button>
        <button data-mode="Ambient Flight" type="button">Ambient Flight</button>
        <span class="settings-sample" title="Visual sample">Settings</span>
      </div>
    </nav>`;
}

function districtBrowser() {
  return `<header class="browser-header">
      <button class="back" data-back type="button"><span aria-hidden="true">←</span> Back</button>
      <h2>Choose district</h2>
      <span class="mode-name"></span>
    </header>
    <div class="district-hero">
      <div class="hero-image" aria-hidden="true"></div>
      <div class="hero-vignette"></div>
      <div class="district-story">
        <div class="destination" aria-live="polite"><h3></h3><p></p></div>
        <button class="launch" type="button">Launch flight <span aria-hidden="true">→</span></button>
      </div>
    </div>
    <div class="district-list" role="group" aria-label="Starting district">
      ${districts.map((district,index) => `<button type="button" class="district" data-district="${index}" aria-pressed="false">
        <img src="${scene(district.id)}" alt="">
        <span>${district.name}</span>
      </button>`).join('')}
    </div>`;
}

function cockpit() {
  const district = districts[state.hud];
  frame.dataset.climate = district.id;
  const heading = String(district.bearing).padStart(3,'0');
  const digits = String(district.speed).split('').map(digit => `<span>${digit}</span>`).join('');
  return `<div class="scene-background" style="--scene:url('${scene(district.id)}')"></div>
    <div class="hud-location optical-contrast">
      <h2>${district.name}</h2><p>${district.km} km</p>
    </div>
    <div class="heading optical-contrast" aria-label="Heading ${district.bearing} degrees">
      <span class="heading-needle" aria-hidden="true" style="--bearing:${district.bearing}deg"></span>
      <span>${heading}°</span>
    </div>
    <span class="pause-sample optical-contrast" aria-label="Pause"><i aria-hidden="true"></i></span>
    <div class="instrument speed optical-contrast" aria-label="${district.speed} kilometres per hour">
      <strong class="value" aria-hidden="true">${digits}</strong><span class="unit">km/h</span>
    </div>
    <div class="instrument thrust optical-contrast" aria-label="Thrust ${district.thrust} percent">
      <strong class="value">${district.thrust}<small>%</small></strong><span class="unit">Thrust</span>
      <span class="thrust-scale" aria-hidden="true" style="--thrust:${district.thrust}%"><i></i></span>
    </div>
    <span class="music-sample optical-contrast">Music</span>`;
}

function selectDistrict(index, focus = false) {
  state.district = index;
  const district = districts[index];
  const hero = frame.querySelector('.hero-image');
  const next = new Image();
  next.alt = '';
  next.src = scene(district.id);
  hero.replaceChildren(next);
  frame.querySelector('.mode-name').textContent = state.mode;
  frame.querySelector('.destination h3').textContent = district.name;
  frame.querySelector('.destination p').textContent = district.description;
  for (const button of frame.querySelectorAll('[data-district]')) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.district) === index));
  }
  if (focus) frame.querySelector(`[data-district="${index}"]`).focus();
}

function refresh() {
  frame.dataset.study = state.study;
  frame.dataset.screen = state.screen;
  frame.dataset.ratio = state.ratio;
  frame.dataset.climate = '';
  frame.innerHTML = state.screen === 'home' ? home() : state.screen === 'districts' ? districtBrowser() : cockpit();
  frame.setAttribute('aria-label', {home:'Main menu', districts:'District selection', hud:'First-person flight HUD'}[state.screen]);
  if (state.screen === 'districts') selectDistrict(state.district);
  direction.textContent = notes[state.study];
  hudLocation.hidden = state.screen !== 'hud';
  hudDistrict.value = districts[state.hud].id;
  for (const button of document.querySelectorAll('.review-controls button, .review-ratio button')) {
    const key = Object.keys(button.dataset)[0];
    button.setAttribute('aria-pressed', String(button.dataset[key] === state[key]));
  }
}

function open(screen, focusSelector) {
  state.screen = screen;
  refresh();
  if (focusSelector) frame.querySelector(focusSelector)?.focus();
}

document.querySelectorAll('.review-controls button, .review-ratio button').forEach(button => {
  button.addEventListener('click', () => {
    const key = Object.keys(button.dataset)[0];
    state[key] = button.dataset[key];
    refresh();
  });
});
hudDistrict.addEventListener('change', () => {
  state.hud = districtIndex(hudDistrict.value, 1);
  refresh();
});
frame.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.mode) {
    state.mode = button.dataset.mode;
    open('districts', `[data-district="${state.district}"]`);
  } else if (button.hasAttribute('data-district')) {
    selectDistrict(Number(button.dataset.district));
  } else if (button.hasAttribute('data-back')) {
    open('home', '.start-flight');
  } else if (button.matches('.launch')) {
    state.hud = state.district;
    open('hud');
    if (!standalone) hudDistrict.focus();
  }
});
frame.addEventListener('keydown', event => {
  const tile = event.target.closest('[data-district]');
  const keys = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
  if (!tile || !keys.includes(event.key)) return;
  event.preventDefault();
  const delta = ['ArrowLeft','ArrowUp'].includes(event.key) ? -1 : 1;
  selectDistrict((Number(tile.dataset.district) + delta + districts.length) % districts.length, true);
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  if (state.screen === 'districts') open('home', '.start-flight');
  if (state.screen === 'hud') open('districts', `[data-district="${state.district}"]`);
});
refresh();
