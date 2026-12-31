'use strict';

const checkpointTuning = {
  firstOffer:[35,50], nextOffer:[55,80], offerTime:18,
  answerTime:28, recoveryTime:34, bonusTime:10, handoffTime:1, receiptTime:3.5,
  terminal:120,
  rewards:{
    partial:{percent:5,seconds:10},
    assisted:{percent:8,seconds:12},
    full:{percent:10,seconds:15},
    assistedBonus:{percent:18,seconds:20},
    bonus:{percent:30,seconds:25}
  }
};

function normalizeCheckpointAnswer(text) {
  return text.normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'')
    .replace(/[.!?]+$/,'').replace(/[-‐‑]+/g,' ').trim().replace(/\s+/g,' ');
}

function checkpointMatch(groups,text) {
  const answer=normalizeCheckpointAnswer(text.trim());
  return groups.find(group=>group.some(alias=>normalizeCheckpointAnswer(alias)===answer));
}

function gradeEstimate(question,text) {
  let number=text.normalize('NFKC').trim().toLowerCase();
  const unit=question.unit.toLowerCase();
  if(number.endsWith(unit))number=number.slice(0,-unit.length).trim();
  // Accept a decimal point or comma, and properly grouped thousands.
  if(/^\d{1,3}([, ]\d{3})+(\.\d+)?$/.test(number)){
    number=number.replace(/[, ]/g,'');
  }else if(/^\d+,\d+$/.test(number)){
    number=number.replace(',','.');
  }
  if(!/^\d+(\.\d+)?$/.test(number))return null;
  const error=Math.abs(Number(number)-question.target);
  if(error<=question.full+1e-8)return 'full';
  if(error<=question.partial+1e-8)return 'partial';
  return 'miss';
}

function gradeOrder(items,response){
  if(response.length!==items.length||new Set(response).size!==items.length)return null;
  const positions=response.map(item=>items.indexOf(item));
  if(positions.includes(-1))return null;
  let inversions=0;
  for(let i=0;i<positions.length;i++){
    for(let j=i+1;j<positions.length;j++){
      if(positions[i]>positions[j])inversions++;
    }
  }
  if(inversions===0)return 'full';
  return inversions===1?'partial':'miss';
}

function checkpointShuffle(items,random){
  const result=items.slice();
  for(let i=result.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}

function createCheckpointRotation(random=Math.random) {
  const decks=checkpointGames.map(game=>checkpointShuffle(game.questions,random));
  let index=0, failures=0, cleanWins=0;
  return {
    offer() {
      const next=index;
      index=(index+1)%checkpointGames.length;
      return next;
    },
    draw(game) {
      const deck=decks[game];
      const supported=failures>=2;
      const previous=deck[deck.length-1];
      const preference=question=>supported ? question.difficulty===0 :
        cleanWins>=2 ? question.difficulty>=1 : question.difficulty<=1;
      let pick=deck.findIndex(question=>question!==previous&&preference(question));
      if(pick<0)pick=0;
      const [question]=deck.splice(pick,1);
      deck.push(question);
      return {question,supported};
    },
    record(result) {
      if(result==='skip')return;
      failures=result==='miss'?failures+1:0;
      cleanWins=result==='full'?cleanWins+1:0;
    }
  };
}

function checkpointBonus(question,base) {
  if(question.extra==='@opposite'||question.extra==='@suit'){
    const index=question.answers.indexOf(base);
    const pair=question.extra==='@opposite'?(index+2)%4:index^1;
    return {prompt:question.bonus,answers:[question.answers[pair]]};
  }
  let answers=checkpointAnswers(question.extra);
  if(question.kind!=='category')return {prompt:question.bonus,answers};
  // The bonus is a new response, even when a first answer fits its rule.
  answers=answers.filter(group=>!checkpointMatch([base],group[0]));
  if(!answers.length)return {
    prompt:'Name a different valid answer to the first question.',
    answers:question.answers.filter(group=>group!==base)
  };
  const prefix=question.answers.some(group=>checkpointMatch([group],answers[0][0]))?'Different answer: ':'';
  return {prompt:prefix+question.bonus,answers};
}

function createCategoryRelay(T,scene,world,debug,isPaused,cue=()=>{}){
  const ui=document.createElement('aside');
  ui.id='relay';ui.hidden=true;ui.setAttribute('aria-label','Flight checkpoint');
  ui.innerHTML=`
    <header>
      <svg class="relay-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path class="relay-question-icon" d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6l-5 4v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z M9 9a3 3 0 0 1 6 0c0 1.5-3 2-3 3.5 M12 15h.01"/>
        <path class="relay-sequence-icon" d="M3 19h4v-4H3z M10 19h4V9h-4z M17 19h4V4h-4z"/>
      </svg>
      <strong data-title></strong>
      <output data-clock aria-live="off"></output>
    </header>
    <div data-offer>
      <p>Incoming checkpoint</p>
      <p data-intro></p>
      <button data-accept>Accept</button><button data-skip>Ignore</button>
    </div>
    <form>
      <progress data-time max="28" value="28" aria-label="Time remaining"></progress>
      <label><span id="checkpoint-question" data-question></span>
        <span id="checkpoint-clues" data-clues></span>
        <input required maxlength="64" autocomplete="off" spellcheck="false"
          autocapitalize="off" aria-describedby="checkpoint-rules checkpoint-help">
      </label>
      <p id="checkpoint-rules" data-rules></p>
      <p id="checkpoint-help" data-options role="status"></p>
      <div data-choices role="group" aria-labelledby="checkpoint-question"
        aria-describedby="checkpoint-clues checkpoint-rules" hidden></div>
      <p data-order role="status"></p>
      <footer>
        <button data-transmit>Transmit <span aria-hidden="true">↵</span></button>
        <button type="button" data-undo hidden>Undo</button>
        <button type="button" data-hint>Hint</button>
        <button type="button" data-leave>Leave</button>
        <small>Autopilot</small>
      </footer>
    </form>
    <p data-message role="status"></p>`;
  document.body.append(ui);
  const find=key=>ui.querySelector('[data-'+key+']');
  const form=ui.querySelector('form'), input=form.querySelector('input');
  const clock=find('clock'), time=find('time'), message=find('message');
  const options=find('options'), choices=find('choices'), hint=find('hint'), leave=find('leave');
  const orderDisplay=find('order'), undo=find('undo'), transmit=find('transmit');
  const trigger=document.createElement('button');
  if(debug){
    trigger.textContent='Test checkpoint';trigger.hidden=true;trigger.id='test-checkpoint';
    document.querySelector('#dev-page').append(trigger);
  }
  const ring=new T.Mesh(new T.TorusGeometry(17,.45,6,48),new T.MeshBasicMaterial({color:0xffca7e}));
  ring.visible=false;scene.add(ring);
  let phase='ready', wait=0, remaining=0, station=0, cruiseSpeed=32;
  let rotation, game, question, bonus, assisted, attempts, hintLevel;
  let order=[], orderButtons=[];
  let earned=null, reward=null, boostTime=0, blend=0, receipt=0, outcome='';
  const active=()=>phase==='answer';
  const responseMode=()=>bonus?'text':
    question.kind==='order'?'order':
    ['sequence','odd'].includes(question.kind)?'pick':'text';
  const baseReward=()=>checkpointTuning.rewards[assisted?'assisted':'full'];
  const boostText=entry=>'+'+entry.percent+'% for '+entry.seconds+' s';
  const targetText=()=>question.target.toLocaleString('en-US',{maximumFractionDigits:3})+' '+question.unit;

  function cooldown([minimum,maximum]=checkpointTuning.nextOffer){
    phase='flight';wait=minimum+Math.random()*(maximum-minimum);ring.visible=false;
    find('offer').hidden=true;form.hidden=true;trigger.disabled=false;
    clock.textContent='';ui.hidden=true;
  }
  const travelScale=AfterlightWorld.manualTravelScale;
  const rangeText=distance=>Math.round(distance/travelScale)+' m';
  function offer(speed){
    if(phase!=='flight'||isPaused())return;
    cue('radio');
    const distance=Math.min(1600,Math.max(820,speed*12))*travelScale;
    ui.className='incoming';phase='offer';station=world.distance+distance;
    remaining=checkpointTuning.offerTime;receipt=0;
    game=rotation.offer();
    ui.setAttribute('data-kind',checkpointGames[game].questions[0].kind);
    ui.hidden=false;find('offer').hidden=false;form.hidden=true;
    trigger.disabled=true;
    find('title').textContent=checkpointGames[game].name;
    find('intro').textContent=checkpointGames[game].intro;
    message.textContent='';
    clock.textContent=rangeText(distance);
    placeRing(distance);
  }
  function placeRing(distance){
    // The radio offer can arrive before the marker is in view.
    ring.visible=distance<AfterlightWorld.horizon;
    if(!ring.visible)return;
    const p=world.point(distance);
    ring.position.set(p.x,p.y,-world.offset-distance);
  }
  function updateClock(){
    time.value=Math.max(0,remaining);
    time.setAttribute('data-urgent',String(remaining<=6));
    const label=Math.ceil(Math.max(0,remaining))+' s';
    if(clock.textContent!==label)clock.textContent=label;
  }
  function beginStage(seconds,isBonus=false){
    remaining=seconds;time.max=seconds;updateClock();
    find('title').textContent=checkpointGames[game].name+(isBonus?' · Bonus':'');
    find('question').textContent=isBonus?bonus.prompt:question.prompt;
    find('clues').textContent=isBonus?'':question.clues||'';
    input.value='';input.removeAttribute('aria-invalid');
    const numerical=!isBonus&&question.kind==='estimate';
    const mode=responseMode();
    input.hidden=mode!=='text';input.required=mode==='text';
    transmit.hidden=mode==='pick';transmit.disabled=false;
    undo.hidden=mode!=='order';orderDisplay.textContent='';
    input.placeholder=numerical?'Estimate in '+question.unit:'Type an answer';
    input.inputMode=numerical?'decimal':'text';
    options.textContent='';
    find('rules').textContent=numerical?
      'Full credit within '+question.full+' '+question.unit+' · Partial within '+question.partial+' '+question.unit:
      mode==='order'?'Select each item in order, then transmit. One neighboring swap earns partial credit.':'';
    choices.replaceChildren();choices.hidden=true;
    hint.hidden=isBonus;hint.disabled=false;
    hint.textContent=question.kind==='connection'?'Extra clue':'Hint';
    leave.textContent=isBonus?'Collect '+baseReward().percent+'%':'Leave';
    if(mode==='pick'){
      showChoices();
    }else if(mode==='order'){
      order=[];
      choices.hidden=false;
      const items=checkpointShuffle(question.items,Math.random);
      if(gradeOrder(question.items,items)==='full')items.push(items.shift());
      orderButtons=items.map(item=>choiceButton(item,()=>{
        if(!active()||isPaused()||order.includes(item))return;
        order.push(item);
        cue('switch');
        updateOrder();
        focusAnswer();
      }));
      updateOrder();
    }
    focusAnswer();
  }
  function accept(){
    if(phase!=='offer'||isPaused())return;
    cue('lock');
    const draw=rotation.draw(game);
    question=draw.question;assisted=false;attempts=0;hintLevel=0;bonus=null;earned=null;
    ui.className='transmission';phase='answer';ring.visible=false;
    find('offer').hidden=true;form.hidden=false;
    message.textContent='';
    beginStage(draw.supported?checkpointTuning.recoveryTime:checkpointTuning.answerTime);
    if(draw.supported)giveHelp(false);
  }
  function finish(result,summary,level){
    if(!active()||isPaused())return;
    rotation.record(result);
    earned=level?checkpointTuning.rewards[level]:null;
    outcome=summary;
    phase='recover';remaining=checkpointTuning.handoffTime;form.hidden=true;input.blur();
    ui.className='handoff';
    find('title').textContent='Returning to manual flight';
    message.textContent=summary;clock.textContent='';
  }
  function collect(summary){
    finish(assisted?'assisted':'full',summary,assisted?'assisted':'full');
  }
  function focusAnswer(){
    const mode=responseMode();
    if(mode==='text')input.focus();
    else (choices.querySelector('button:not(:disabled)')||transmit).focus();
  }
  function choiceButton(answer,onClick){
    const button=document.createElement('button');
    button.type='button';button.textContent=answer;button.onclick=onClick;
    choices.append(button);
    return button;
  }
  function updateOrder(){
    orderDisplay.textContent=order.map((item,index)=>(index+1)+'. '+item).join('  →  ');
    for(const button of orderButtons)button.disabled=order.includes(button.textContent);
    undo.disabled=order.length===0;
    transmit.disabled=order.length!==question.items.length;
  }
  function showChoices(){
    choices.hidden=false;
    const offered=question.options || [
      question.answers[Math.floor(Math.random()*question.answers.length)][0],
      ...question.distractors
    ];
    const answers=checkpointShuffle(offered,Math.random);
    for(const answer of answers){
      choiceButton(answer,()=>{
        input.value=answer;
        acceptAnswer(answer);
      });
    }
  }
  function giveHelp(playCue=true){
    if(!active()||isPaused()||bonus||hint.disabled)return;
    assisted=true;hintLevel++;
    if(playCue)cue('switch');
    const moreHelp=responseMode()==='text'&&question.kind!=='estimate';
    if(moreHelp&&hintLevel===2){
      showChoices();hint.hidden=true;hint.disabled=true;
    }else{
      options.textContent=(question.kind==='connection'?'Extra clue: ':'Hint: ')+question.hint+
        ' · Assisted credit +'+checkpointTuning.rewards.assisted.percent+'% for a full answer';
      hint.disabled=!moreHelp;
      hint.textContent='Show choices';
      if(hint.disabled)hint.textContent='Hint';
    }
    focusAnswer();
  }
  function answerReveal(){
    if(question.kind==='estimate')return 'Target: '+targetText();
    if(question.kind==='order')return 'Order: '+question.items.join(' → ');
    const label=question.kind==='category'?'Example: ':
      question.kind==='connection'?'Connection: ':'Answer: ';
    return label+question.answers[0][0];
  }
  function acceptAnswer(text){
    if(!active()||isPaused())return;
    if(bonus){
      if(checkpointMatch(bonus.answers,text)){
        cue('correct');finish(assisted?'assisted':'full','Bonus complete',assisted?'assistedBonus':'bonus');
      }else{
        cue('error');collect('Bonus answer: '+bonus.answers[0][0]+'.');
      }
      return;
    }
    const numerical=question.kind==='estimate';
    const mode=responseMode();
    const match=mode!=='order'&&!numerical?checkpointMatch(question.answers,text):null;
    const result=mode==='order'?gradeOrder(question.items,order):
      numerical?gradeEstimate(question,text):match?'full':'miss';
    if(result==='full'){
      cue('correct');
      ui.className='correct';bonus=checkpointBonus(question,match);
      beginStage(checkpointTuning.bonusTime,true);
      message.textContent=(numerical?'Target '+targetText()+' · ':'Correct · ')+boostText(baseReward())+' secured';
      return;
    }
    if(result==='partial'){
      cue('correct');
      finish('partial','Close · '+answerReveal(),'partial');
      return;
    }
    cue('error');
    if(result!==null&&++attempts>=(numerical||mode==='pick'?1:2)){
      finish('miss',answerReveal()+'.');
      return;
    }
    ui.className='error';
    if(mode==='order'){
      order=[];
      updateOrder();
      message.textContent=result===null?'Select all four items.':'One more try. Select the items in a new order.';
      focusAnswer();
    }else{
      input.setAttribute('aria-invalid','true');
      message.textContent=result===null?'Enter a number in '+question.unit+'.':'One more try. Use a hint if you like.';
      input.focus();input.select();
    }
  }

  find('accept').onclick=accept;
  find('skip').onclick=()=>{if(!isPaused()){cue('switch');cooldown();}};
  leave.onclick=()=>bonus?collect('Base reward collected'):finish('skip','Checkpoint left');
  hint.onclick=()=>giveHelp();
  undo.onclick=()=>{
    if(!active()||isPaused()||responseMode()!=='order')return;
    const item=order.pop();
    updateOrder();
    orderButtons.find(button=>button.textContent===item)?.focus();
  };
  form.onsubmit=event=>{event.preventDefault();acceptAnswer(input.value);};
  trigger.onclick=()=>{FlightInterface.returnToFlight();offer(latestSpeed);};

  let latestSpeed=0;
  function tick(dt,speed){
    if(phase==='ready'||isPaused())return;
    latestSpeed=speed;
    boostTime=Math.max(0,boostTime-dt);
    if(phase==='flight'){
      if(speed>1)wait-=dt;
      if(wait<=0)offer(speed);
      if(phase==='flight'){
        receipt=Math.max(0,receipt-dt);
        ui.hidden=receipt===0;
      }
    }else if(phase==='offer'){
      remaining-=dt;
      const distance=station-world.distance;
      if(distance<=0||remaining<=0){cooldown();return;}
      cruiseSpeed=Math.max(32,Math.min(speed,85));
      placeRing(distance);
      clock.textContent=rangeText(distance);
    }else if(active()){
      remaining-=dt;updateClock();
      if(remaining<=0){
        if(bonus)collect('Base reward collected');
        else finish('miss','Time expired · '+answerReveal());
      }
    }else if(phase==='recover'&&(remaining-=dt)<=0){
      cooldown();receipt=checkpointTuning.receiptTime;ui.hidden=false;
      ui.className=earned?'reward':'handoff';
      find('title').textContent=earned?'Speed boost '+boostText(earned):'Manual flight';
      message.textContent=outcome;
      if(earned){reward=earned;boostTime=earned.seconds;}
      cue(earned?'boost':'release');
    }
    const target=boostTime>0?reward.percent/100:0;
    blend+=(target-blend)*(1-Math.exp(-dt*4));
  }
  return {
    start(){
      rotation=createCheckpointRotation();reward=null;boostTime=blend=receipt=latestSpeed=0;
      cooldown(checkpointTuning.firstOffer);trigger.hidden=false;
    },
    pause(paused){ui.inert=paused;if(!paused&&active())focusAnswer();},
    tick,
    get boostLabel(){
      if(phase!=='flight'||boostTime<=0||receipt>0)return '';
      return '+'+reward.percent+'% boost · '+Math.ceil(boostTime)+' s';
    },
    get started(){return phase!=='ready';},
    get locked(){return active()||phase==='recover';},
    get cruise(){return this.locked?cruiseSpeed:null;},
    get boostFraction(){return phase==='flight' && boostTime>0 ? reward.percent/100 : 0;},
    get terminal(){return checkpointTuning.terminal*(1+blend);}
  };
}
