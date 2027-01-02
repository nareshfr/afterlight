'use strict';

// The room owns the rules, clocks and standings. Keep only an unapplied
// settings draft and presentation state here, including during reconnects.
function createMatchHud(send){
  const hud=document.createElement('section');
  hud.id='run-hud';
  hud.hidden=true;
  hud.setAttribute('aria-label','Private match');
  hud.innerHTML=`
    <div id="run-lobby" class="run-glass">
      <div>
        <strong></strong>
        <span id="run-votes"></span>
        <small id="run-hint"></small>
      </div>
      <button id="run-options" class="run-secondary" aria-haspopup="dialog">Rules</button>
      <button id="run-ready">Ready</button>
    </div>
    <div id="run-strip" class="run-glass">
      <div id="run-standing"><time></time><span id="run-scores"></span></div>
      <div id="run-action" role="status"></div>
      <small id="run-status"></small>
      <div id="run-meter" hidden><div></div></div>
    </div>
    <div id="run-start" class="run-glass">
      <small></small>
      <strong></strong>
      <div></div>
      Hold <b>right mouse</b> or <b>F</b> to intercept. Keep the carrier in sight.
    </div>
    <div id="run-results" class="run-glass">
      <small></small>
      <h2></h2>
      <div id="run-table"></div>
      <div class="run-buttons">
        <button id="run-rematch">Rematch</button>
        <button id="run-practice" class="run-secondary" title="Return everyone to practice in this mode">Practice</button>
        <button id="run-edit" class="run-secondary" aria-haspopup="dialog">Room setup</button>
      </div>
      <p></p>
    </div>`;
  const setup=document.createElement('dialog');
  setup.id='run-setup';
  setup.setAttribute('aria-labelledby','run-title');
  setup.innerHTML=`
    <h2 id="run-title"></h2>
    <div id="run-rules"></div>
    <div id="run-config"></div>
    <p id="run-note"></p>
    <div class="run-buttons">
      <button id="run-cancel" class="run-secondary">Close</button>
      <button id="run-apply">Apply</button>
    </div>`;
  document.body.append(hud,setup);
  const get=s=>hud.querySelector(s);
  const lobby=get('#run-lobby'),ready=get('#run-ready'),votes=get('#run-votes'),hint=get('#run-hint'),options=get('#run-options');
  const start=get('#run-start'),count=get('#run-start strong');
  const strip=get('#run-strip'),timer=get('time'),scores=get('#run-scores'),action=get('#run-action'),meter=get('#run-meter'),info=get('#run-status');
  const results=get('#run-results'),title=get('h2'),table=get('#run-table'),rematch=get('#run-rematch'),status=get('p'),edit=get('#run-edit');
  const config=setup.querySelector('#run-config'),apply=setup.querySelector('#run-apply'),note=setup.querySelector('#run-note');
  const controls=createRoomOptions(config,'run');
  let match,host,voted=false,lastEvent,expires=0,lastScores='',lastTable='',lastCount=0,warning=false;
  const write=(el,t)=>{if(el.textContent!==t)el.textContent=t;};
  const duration=m=>m.duration%60?m.duration+' s':m.duration/60+' min';
  function click(btn,fn){
    btn.onclick=()=>{
      btn.blur();
      fn();
      AfterlightAudio.cue('ui-tap');
    };
  }
  for(const btn of [ready,rematch])click(btn,()=>send({type:'ready',value:!voted,revision:match.revision}));
  click(get('#run-practice'),()=>send({type:'practice',revision:match.revision}));

  function preview(){
    const draft=controls.read();
    const changed=host && Object.keys(draft).some(key=>draft[key]!==match[key]);
    apply.disabled=!changed;
    setup.querySelector('#run-rules').hidden=draft.mode!==match.mode;
    write(setup.querySelector('h2'),flightModes[draft.mode].name+(host?' · Setup':' · Rules'));
    write(note,changed?'Changes clear ready votes and return everyone to practice.':
      (host?'You host this room. ':'')+(match.mode==='free'?'':duration(match)+' · ')+
      match.seats+' / '+match.limit+' seats in use');
  }
  function showSetup(){
    controls.set(match);
    apply.hidden=config.hidden=!host;
    const rules=setup.querySelector('#run-rules');
    rules.replaceChildren();
    for(const text of match.rules||[]){
      const p=document.createElement('p');
      p.textContent=text;
      rules.append(p);
    }
    preview();
    setup.showModal();
    setup.scrollTop=0;
  }
  config.onchange=preview;
  click(options,showSetup);
  click(edit,showSetup);
  click(setup.querySelector('#run-cancel'),()=>setup.close());
  click(apply,()=>{
    send({type:'configure',...controls.read(),revision:match.revision});
    setup.close();
  });

  function renderScores(m,id){
    const players=m.players.filter(p=>p.eligible);
    const key=JSON.stringify(players.map(p=>[p.id,p.name,p.score,p.id===m.carrier,p.id===id]));
    if(key===lastScores)return;
    lastScores=key;
    scores.replaceChildren();
    for(const p of players){
      const row=document.createElement('span');
      row.innerHTML='<span></span><b></b>';
      row.classList.toggle('carrying',p.id===m.carrier);
      row.firstChild.textContent=p.id===id?'You':p.name;
      row.lastChild.textContent=p.score;
      scores.append(row);
    }
  }

  function renderResults(m,id,readyCount,mode){
    const key=JSON.stringify([m.players,id,m.winner,m.mode,m.host]);
    if(key===lastTable)return;
    lastTable=key;
    const winner=m.players.find(p=>p.id===m.winner);
    edit.hidden=!host;
    write(get('#run-results>small'),mode.name+'  /  '+mode.goal);
    write(title,m.winner===id?'You won':winner?winner.name+' won':m.winner==null?'Draw':'Match complete');
    table.replaceChildren();
    for(const p of [...m.players].sort((a,b)=>b.score-a.score)){
      const row=document.createElement('div');
      row.innerHTML='<span><bdi></bdi><small></small></span><small></small><b></b>';
      row.classList.toggle('run-first',p.id===m.winner);
      row.querySelector('bdi').textContent=p.name+(p.id===id?' · You':'');
      row.querySelector('small').textContent=p.detail||'';
      row.children[1].textContent=p.offline?'Left':p.ready?'Ready':'';
      row.lastChild.textContent=p.score;
      table.append(row);
    }
    write(rematch,voted?'Cancel vote':'Rematch');
    write(status,readyCount+' ready · All pilots must agree to rematch.');
  }

  function update(m,id){
    const me=m?.players.find(p=>p.id===id);
    if(!me){disconnect();return;}
    const previous=match;
    match=m;
    host=m.host===id;
    if(setup.open){
      if(m.phase!==previous.phase||m.revision!==previous.revision||m.host!==previous.host)setup.close();
      else if(m.seats!==previous.seats){
        controls.seats(m.seats);
        preview();
      }
    }
    const now=performance.now(),n=m.players.filter(p=>!p.offline).length;
    const readyCount=m.players.filter(p=>p.ready).length+' / '+n;
    const mode=flightModes[m.mode],free=m.mode==='free',dead=m.mode==='dead';
    voted=me.ready;
    if(hud.hidden||hud.dataset.phase!==m.phase||hud.dataset.mode!==m.mode){
      hud.hidden=false;
      hud.dataset.phase=m.phase;
      hud.dataset.mode=m.mode;
      lobby.hidden=m.phase!=='practice';
      start.hidden=m.phase!=='countdown';
      results.hidden=m.phase!=='results';
      strip.hidden=m.phase!=='live'&&m.phase!=='overtime';
      warning=false;
      lastCount=expires=0;
      write(get('#run-lobby strong'),mode.name);
      write(get('#run-start small'),mode.name+' · '+duration(m));
      write(get('#run-start div'),mode.intro+' '+mode.goal+'.');
    }
    const ev=m.event;
    if(ev&&ev.seq!==lastEvent){
      if(lastEvent!==undefined){
        const cue={start:'release',pickup:'correct',steal:'radio',score:'boost',drop:'error',overtime:'start',results:'boost'}[ev.kind];
        if(cue)AfterlightAudio.cue(cue);
        expires=now+1850;
      }
      lastEvent=ev.seq;
    }else if(!ev)lastEvent=null;
    if(!lobby.hidden){
      options.hidden=free&&!host;
      write(options,host?'Setup':'Rules');
      options.title=host?'View rules or change room settings':'View room rules';
      votes.hidden=hint.hidden=ready.hidden=free;
      if(free)return;
      write(ready,voted?'Cancel':'Ready');
      ready.setAttribute('aria-pressed',String(!!voted));
      write(votes,readyCount+' ready');
      write(hint,ev?.kind==='cancel'&&now<expires?ev.text:n===1?'Invite a pilot from the room menu.':
        duration(m)+' · '+mode.goal);
      return;
    }
    if(!results.hidden){renderResults(m,id,readyCount,mode);return;}
    if(!start.hidden){
      const t=Math.ceil(m.remaining);
      if(t!==lastCount){AfterlightAudio.cue('select');lastCount=t;}
      write(count,String(Math.max(1,t)));
      return;
    }

    renderScores(m,id);
    const t=Math.ceil(Math.max(0,m.remaining)),overtime=m.phase==='overtime';
    write(timer,overtime?'OT '+t:Math.floor(t/60)+':'+String(t%60).padStart(2,'0'));
    timer.classList.toggle('urgent',overtime||t<16);
    const own=m.carrier===id,lock=m.locks.find(l=>l.id===id);
    const threat=own?m.locks.reduce((best,l)=>l.progress>best.progress?l:best,{progress:0}):null;
    const progress=own?threat.progress:lock?.progress||0;
    const danger=own&&progress>0;
    if(!warning&&danger)AfterlightAudio.cue('lock');
    warning=danger;
    meter.hidden=!progress;
    if(progress)meter.firstChild.style.transform='scaleX('+progress+')';
    const fading=m.charge!=null&&m.charge<=(dead?5:10);
    const charge=m.charge!=null&&(dead||fading)?(dead?'Relocates in ':'')+Math.ceil(m.charge)+(dead?'s':'s left'):'';
    let text;
    if(!me.eligible)text=overtime?'Overtime · Leaders only':'In progress · Join next match';
    else if(danger)text='Being intercepted · Break sight';
    else if(lock?.holding&&m.carrier!=null&&!own)text=lock.reason||'Intercepting · Keep facing carrier';
    else if(ev&&now<expires&&['score','drop','overtime','pickup','steal'].includes(ev.kind))text=ev.text;
    else if(m.carrier==null)text='Acquire · '+m.target.name;
    else if(own)text=(dead?'Evade pursuit':'Deliver · '+m.target.name)+(m.protection>0?' · Protected':'');
    else text='Hold RMB or F to intercept'+(lock?.reason?' · '+lock.reason:'');
    write(action,text);
    write(info,me.eligible?[overtime&&m.overtime,me.status,charge].filter(Boolean).join(' · '):'');
    strip.classList.toggle('warning',danger||fading);
  }
  function disconnect(){
    if(setup.open)setup.close();
    hud.hidden=true;
    lastEvent=undefined;
    expires=0;
  }
  return {update,disconnect};
}
