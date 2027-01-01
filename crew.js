'use strict';

(() => {
  const $ = id => document.getElementById(id);
  if (document.body.dataset.mode === 'play') {
    const entry = document.createElement('button');
    entry.type = 'button';
    entry.className = 'main-only';
    entry.id = 'crew-entry';
    entry.textContent = 'Private Room';
    entry.onclick = () => location.assign('crew.html');
    $('pilot-panel').querySelector('[data-settings]').before(entry);
  }

  const form = $('crew-form');
  if (!form) return;
  const pilot = $('crew-name'), room = $('crew-code'), warning = $('crew-warning');
  function update() {
    $('crew-submit').textContent = room.value.trim() ? 'Join room' : 'Create room';
    warning.textContent = '';
    pilot.removeAttribute('aria-invalid');
    room.removeAttribute('aria-invalid');
  }
  function invalid(field, message) {
    field.setAttribute('aria-invalid', 'true');
    field.focus();
    warning.textContent = message;
  }
  function invitation() {
    room.value = location.hash.slice(1).toUpperCase();
    update();
  }
  invitation();
  window.addEventListener('hashchange', invitation);
  window.addEventListener('pageshow', update);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) $('crew-back').click();
  });
  form.oninput = update;
  form.onsubmit = event => {
    event.preventDefault();
    const name = pilot.value.trim().normalize('NFC');
    const code = room.value.trim().toUpperCase();
    if (!/^(?=.*[\p{L}\p{N}])[\p{L}\p{N}\p{M} _-]{1,16}$/u.test(name)) {
      return invalid(pilot, 'Use 1–16 characters with at least one letter or number. Spaces, hyphens and underscores are allowed.');
    }
    if (code && !/^[A-Z0-9]{8}$/.test(code)) {
      return invalid(room, 'Enter the eight letters or numbers from your invite.');
    }
    try {
      sessionStorage.setItem('flightJoin', JSON.stringify({name, code}));
    } catch {
      warning.textContent = 'Allow session storage in this browser to enter a private room.';
      return;
    }
    location.assign('afterlight.html?mode=explore&shared=1');
  };
})();

function createCrewPanel(onLeave) {
  const panel = document.createElement('section');
  panel.id = 'crew-panel';
  panel.setAttribute('aria-label', 'Private room');
  panel.innerHTML = `
    <button id="crew-toggle" type="button" aria-controls="crew-actions" aria-expanded="false">
      <span id="crew-status" role="status"></span>
      <span id="crew-count" hidden></span>
    </button>
    <div id="crew-actions" hidden>
      <p id="crew-error" role="alert" hidden></p>
      <button id="crew-copy" type="button" hidden>Copy code</button>
      <button id="crew-invite" type="button" hidden>Copy invite link</button>
      <button id="crew-leave" type="button">Leave room</button>
      <p id="crew-feedback" role="status"></p>
      <input id="crew-manual" aria-label="Copy manually" readonly hidden>
    </div>`;
  document.body.append(panel);
  const $ = id => panel.querySelector('#crew-' + id);
  const toggle = $('toggle'), actions = $('actions'), info = $('status'), count = $('count');
  const feedback = $('feedback'), manual = $('manual');
  let roomCode = '', pilotCount = 0;
  function expand(open) {
    toggle.setAttribute('aria-expanded', String(open));
    actions.hidden = !open;
    manual.hidden = true;
    feedback.textContent = '';
  }
  function closeOutside(event) {
    if (!actions.hidden && !panel.contains(event.target)) expand(false);
  }
  toggle.onclick = () => expand(actions.hidden);
  $('leave').onclick = () => onLeave();
  document.addEventListener('pointerdown', closeOutside);
  document.addEventListener('focusin', closeOutside);
  // A pointer click must leave Space free for climbing. Preserve Tab and
  // keyboard activation, and let keyup reach the controller for held keys.
  panel.onmousedown = event => {
    if (event.target.closest('button')) event.preventDefault();
  };
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !actions.hidden) {
      event.preventDefault();
      event.stopPropagation();
      expand(false);
      document.getElementById('city').focus({preventScroll:true});
    } else if (event.target === manual || (panel.contains(event.target) && [' ', 'Enter'].includes(event.key))) {
      event.stopPropagation();
    }
  });
  async function copy(value, message) {
    feedback.textContent = '';
    manual.hidden = true;
    try {
      await navigator.clipboard.writeText(value);
      if (!actions.hidden && roomCode) feedback.textContent = message;
    } catch {
      // The clipboard API may be unavailable on a local HTTP server.
      if (actions.hidden || !roomCode) return;
      manual.hidden = false;
      manual.value = value;
      manual.select();
      feedback.textContent = 'Copy the selected text.';
    }
  }
  $('copy').onclick = () => copy(roomCode, 'Code copied');
  $('invite').onclick = () => copy(new URL('crew.html#' + roomCode, location.href).href, 'Invite link copied');

  function status(text) {
    roomCode = '';
    panel.dataset.state = 'waiting';
    toggle.removeAttribute('aria-label');
    toggle.removeAttribute('title');
    info.textContent = text;
    count.hidden = $('copy').hidden = $('invite').hidden = $('error').hidden = true;
    manual.hidden = true;
    feedback.textContent = '';
  }
  status('Connecting…');
  return {
    status,
    connected(code, pilots) {
      if (roomCode === code && pilotCount === pilots) return;
      roomCode = code;
      pilotCount = pilots;
      panel.dataset.state = 'online';
      info.textContent = code;
      count.textContent = pilots + (pilots === 1 ? ' pilot' : ' pilots');
      count.hidden = $('copy').hidden = $('invite').hidden = false;
      $('error').hidden = true;
      toggle.title = 'Copy room code, invite a pilot or leave';
      toggle.setAttribute('aria-label', 'Room ' + code + ', ' + count.textContent);
    },
    error(message) {
      status('Room unavailable');
      panel.dataset.state = 'error';
      $('error').textContent = message;
      $('error').hidden = false;
      expand(true);
    }
  };
}
