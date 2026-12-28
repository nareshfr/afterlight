'use strict';

// Each list is a closed category. The first spelling is the display name.
const relayBank=[
  ['a planet in our solar system','Mercury Venus Earth Mars Jupiter Saturn Uranus Neptune','s'],
  ['a day of the week','Monday Tuesday Wednesday Thursday Friday Saturday Sunday','t'],
  ['a month of the year','January February March April May June July August September October November December','j'],
  ['one of the four seasons','Spring Summer Autumn/Fall Winter','s'],
  ['a compass direction (four main points)','North East South West','w'],
  ['a vowel letter (A, E, I, O or U)','A E I O U','o'],
  ['a number from one to ten','One/1 Two/2 Three/3 Four/4 Five/5 Six/6 Seven/7 Eight/8 Nine/9 Ten/10','t'],
  ['a rainbow colour (the traditional seven)','Red Orange Yellow Green Blue Indigo Violet','b'],
  ['one of the five traditional senses','Sight/Vision Hearing/Sound Smell Taste Touch','s'],
  ['a suit in a standard deck of cards','Hearts/Heart Diamonds/Diamond Clubs/Club Spades/Spade','s'],
  ['a chess piece','King Queen Rook/Castle Bishop Knight Pawn','k'],
  ['a medal colour at the Olympics','Gold Silver Bronze','b'],
  ['a primary colour of light','Red Green Blue','g'],
  ['a traditional state of matter (three common states)','Solid Liquid Gas','s'],
  ['an ocean (five-ocean model)','Pacific Atlantic Indian Southern/Antarctic Arctic','a'],
  ['a face card in a standard deck','Jack/Knave Queen King','q']
].map(([category,words,letter])=>({category,letter,answers:words.split(' ').map(word=>word.split('/'))}));

function createCategoryRelay(T,scene,world,debug,isPaused){
  const ui=document.createElement('aside');
  ui.id='relay';ui.hidden=true;ui.setAttribute('aria-label','Category Relay');
  ui.innerHTML=`
    <header>
      <svg class="signal" aria-hidden="true"><use href="#signal"/></svg>
      <strong data-title>Category relay</strong>
      <output data-clock aria-live="off"></output>
    </header>
    <div data-offer>
      <p>Incoming checkpoint</p>
      <button data-accept>Accept relay</button><button data-skip>Ignore</button>
    </div>
    <form>
      <progress data-time max="30" value="30" aria-label="Time remaining"></progress>
      <label><span data-question></span>
        <input required maxlength="48" autocomplete="off" placeholder="Answer" aria-label="Relay answer">
      </label>
      <p data-options></p>
      <footer>
        <button>Transmit <span aria-hidden="true">↵</span></button>
        <button type="button" data-hint>Hint</button>
        <button type="button" data-leave>Leave</button>
        <small>Autopilot</small>
      </footer>
    </form>
    <p data-message role="status"></p>`;
  document.body.append(ui);
  const find=k=>ui.querySelector('[data-'+k+']');
  const form=ui.querySelector('form'), input=form.querySelector('input');
  const trigger=document.createElement('button');
  if(debug){trigger.textContent='Test checkpoint';trigger.hidden=true;trigger.id='test-checkpoint';document.querySelector('#dev-page').append(trigger);}
  const ring=new T.Mesh(new T.TorusGeometry(17,.45,6,48),new T.MeshBasicMaterial({color:0xffca7e}));
  ring.visible=false;scene.add(ring);
  let phase='ready', wait=0,remaining=0,station=0,failures=0,question,base=null;
  let boost=0,boostTime=0,blend=0,cruiseSpeed=32,deck=[],assisted=false;
  const active=()=>phase==='answer';
  function flight(){
    phase='flight';wait=90+Math.random()*60;ring.visible=false;
    find('offer').hidden=true;form.hidden=true;trigger.disabled=false;
    find('clock').textContent='';ui.hidden=true;
  }
  function offer(){
    if(phase!=='flight'||isPaused())return;
    ui.className='incoming';phase='offer';station=world.distance+820;remaining=22;
    ring.visible=true;ui.hidden=false;find('offer').hidden=false;form.hidden=true;
    trigger.disabled=true;
    find('title').textContent='Category relay';
    find('message').textContent='';
    find('clock').textContent='820 m';
  }
  function accept(){
    if(phase!=='offer'||isPaused())return;
    assisted=failures>=2;
    if(!deck.length)deck=relayBank.slice();
    question=assisted?relayBank[3]:deck.splice(Math.floor(Math.random()*deck.length),1)[0];
    ui.className='transmission';base=null;phase='answer';remaining=30;ring.visible=false;
    find('offer').hidden=true;form.hidden=false;input.value='';
    find('question').textContent='Name '+question.category+'.';
    find('message').textContent='';find('time').value=30;find('time').setAttribute('data-urgent','false');find('clock').textContent='30 s';
    find('options').textContent=assisted?'Choose from '+question.answers.map(a=>a[0]).join(', ')+'.':'';
    find('leave').textContent='Leave';input.focus();
  }
  function finish(bonus=false){
    if(!active()||isPaused())return;
    failures=base?0:failures+1;
    boost=bonus ? .30 : base ? .10 : 0;
    phase='recover';remaining=1;form.hidden=true;input.blur();
    ui.className='handoff';
    find('title').textContent=boost?'Relay complete':'Relay closed';
    find('message').textContent='Returning to manual flight…';find('clock').textContent='';
  }
  find('accept').onclick=accept;
  find('skip').onclick=()=>{if(!isPaused())flight();};
  find('leave').onclick=()=>finish();
  find('hint').onclick=()=>{
    if(!active()||isPaused())return;
    const answer=question.answers.find(a=>a!==base&&(!base||a[0][0].toLowerCase()===question.letter));
    find('options').textContent='Try '+answer[0]+'.';input.focus();
  };
  form.onsubmit=e=>{
    e.preventDefault();if(!active()||isPaused())return;
    const normalize=s=>s.trim().toLowerCase().replace(/\s+ocean$/,'');
    const answer=question.answers.find(a=>a.some(alias=>normalize(alias)===normalize(input.value)));
    if(!answer||base&&(base===answer||answer[0][0].toLowerCase()!==question.letter)){
      ui.className='error';find('message').textContent='Try another answer or use the hint.';input.select();return;
    }
    if(base){finish(true);return;}
    ui.className='correct';base=answer;input.value='';input.focus();
    // If the only matching answer was used first, choose another initial.
    const bonusLetter=question.answers.find(a=>a!==base&&a[0][0].toLowerCase()===question.letter)?.[0][0].toLowerCase()
      ?? question.answers.find(a=>a!==base)[0][0].toLowerCase();
    question={...question,letter:bonusLetter};
    find('title').textContent='Bonus relay';
    find('question').textContent='Name another starting with '+bonusLetter.toUpperCase()+'.';
    find('message').textContent='Correct · +10% secured';find('options').textContent='';
    find('leave').textContent='Collect +10%';
  };
  trigger.onclick=()=>{FlightInterface.returnToFlight();offer();};
  const showingReward=()=>boostTime>=(boost===.30?25:15)-3;
  function tick(dt,speed){
    if(phase==='flight'){
      if(speed>1)wait-=dt;
      if(wait<=0)offer();
      boostTime=Math.max(0,boostTime-dt);
      if(phase==='flight')ui.hidden=!showingReward();
    }else if(phase==='offer'){
      remaining-=dt;const distance=station-world.distance;
      if(distance<0||remaining<=0){flight();return;}
      const p=world.point(distance);
      ring.position.set(p.x,p.y,-world.offset-distance);
      find('clock').textContent=Math.round(distance)+' m';
      cruiseSpeed=Math.max(32,Math.min(speed,85));
    }else if(active()){
      remaining-=dt;find('time').value=Math.max(0,remaining);find('time').setAttribute('data-urgent',String(remaining<=6));find('clock').textContent=Math.ceil(Math.max(0,remaining))+' s';
      if(remaining<=0)finish();
    }else if(phase==='recover'&&(remaining-=dt)<=0){
      flight();boostTime=boost===.30?25:boost?15:0;
      if(boost){find('clock').textContent=boostTime+' s';ui.className='reward';ui.hidden=false;find('message').textContent='Speed boost +'+Math.round(boost*100)+'%';}
    }
    const target=boostTime>0?boost:0;
    blend+=(target-blend)*(1-Math.exp(-dt*4));
  }
  return {start(){flight();wait=60+Math.random()*30;trigger.hidden=false;},
    pause(paused){form.inert=paused;if(!paused&&active())input.focus();},
    tick,
    get boostLabel(){
      if(phase!=='flight'||boostTime<=0||showingReward())return '';
      return '+'+Math.round(boost*100)+'% boost · '+Math.ceil(boostTime)+' s';
    },
    get started(){return phase!=='ready';},get locked(){return active()||phase==='recover';},
    get cruise(){return this.locked?cruiseSpeed:null;},get terminal(){return 105*(1+blend);}};
}
