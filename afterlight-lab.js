'use strict';

// Temporary development utility. Disable both the entry link and the route here.
const flightLabEnabled = true;
const labPresets = [
  {name:'Cinematic chase',distance:14,height:2.35,yaw:0,pitch:6,fov:46},
  {name:'Close chase',distance:10.5,height:1.35,yaw:0,pitch:4,fov:48},
  {name:'Wide exploration',distance:21,height:4.9,yaw:0,pitch:7,fov:57},
  {name:'Offset cinematic',distance:13,height:2.25,yaw:32,pitch:4,fov:47},
  {name:'Inspection orbit',distance:12,height:1.2,yaw:62,pitch:0,fov:42},
  {name:'Cockpit'},
  {name:'Distant chase',distance:31,height:5.2,yaw:0,pitch:8,fov:51}
];
function labDefaults(exploring=false){
  return {width:0,retraction:100,preset:7,damping:5,lag:.22,pullback:2.8,maxSpeed:120,power:17,brake:33,
    rise:1.7,fall:3.4,coast:.03,steering:1,sideLimit:19,sidePower:39,sideDamping:3.6,
    range:22,routeBank:1,banking:38,recovery:5,rollFollow:.16,speedFov:6,
    canopyFovGain:10,buffet:.55,airflow:1,
    cockpitFov:70,eyeHeight:.56,eyeZ:-1.35,stabilize:.72,
    ...(exploring?{
      maxSpeed:76,power:16,rise:3.6,fall:5.6,brake:36,airBrake:58,boostRatio:1.32,
      turnRate:96,turnFalloff:.72,turnResponse:10,grip:4.8,assist:.35,banking:32,recovery:7,
      climbRate:48,liftAccel:100,lag:.14,rollFollow:.12,lookGain:1,returnRate:5
    }:{}),
    cinematic:true,beacons:true,blur:1,glass:1,vertical:1,rear:1,length:1,views:labPresets.map(p=>({...p}))};
}

// Buildings clear the path envelope by 30 m. Reserve 8 m for the widest
// hull, its yaw sweep and the change of centreline over half its length.
const maxLabOffset=22;
const flightSafetySpeed=160; // Indicated m/s after bonuses.
function manualFlight(world,config){
  const held=new Set(), state={};
  const travelScale=AfterlightWorld.manualTravelScale;
  const unit=x=>Math.max(-1,Math.min(1,x));
  function reset(){
    held.clear();
    Object.assign(state,{speed:0,travelSpeed:0,trip:0,motion:0,throttle:0,braking:0,acceleration:0,lateral:0,sideSpeed:0,
      bank:0,pitch:0,yaw:0,course:(world.point(15).x-world.point(13).x)/2,
      line:0,boundary:0,routeTurn:0,hover:0,boost:0,boostTarget:0,boostFlash:0,boostThrust:0});
    state.travelSlope=state.course;
  }
  reset();
  function advance(dt, cruise = null, boost = 0){
    if(dt<=0)return;
    const startTrip=state.trip;
    // Match the previous spatial step limit even at twice the scene speed.
    const steps=Math.ceil(dt*120*travelScale), h=dt/steps;
    const brake=cruise===null && held.has('s');
    if(boost>0 && state.boost===0){
      state.boostTarget=Math.min(flightSafetySpeed,state.speed*(1+boost));
      state.boostFlash=1;
    }
    state.boost=boost;
    if(brake || !boost)state.boostTarget=0;
    state.boostFlash=Math.max(0,state.boostFlash-dt/(brake?.18:.95));
    const gas=cruise===null ? Number(held.has('w')&&!brake) : Math.max(0,Math.min(1,(cruise-state.speed)/8));
    const steer=cruise!==null ? 0 : Number(held.has('d'))-Number(held.has('a'));
    const damp=(x,target,rate)=>x+(target-x)*(1-Math.exp(-rate*h));
    const limit=Math.min(maxLabOffset,config.range);
    for(let i=0;i<steps;i++){
      state.throttle=damp(state.throttle,Number(gas),gas?config.rise:brake?8:config.fall);
      state.braking=damp(state.braking,Number(brake),7);
      const previous=state.speed;
      const edge=Math.max(0,Math.min(1,(Math.abs(state.lateral)/limit-.64)/.36));
      const fog=edge*edge*(3-2*edge);
      // Drag balances the motor at terminal speed. A released motor
      // freewheels with a smaller resistance and no residual speed target.
      state.boundary=Math.sign(state.lateral)*fog;
      const outward=state.lateral*steer>0;
      const resistance=outward?fog:0;
      const ratio=previous/(config.maxSpeed*(1-.23*resistance));
      // Bring the second part of the thrust curve in through the midrange.
      // Use absolute speed for spool so a reward never resets the motor.
      const spool=Math.min(1,previous/76);
      const torque=.88+.49*spool*spool*(3-2*spool);
      const drive=state.throttle*config.power*torque*(1-ratio*ratio);
      const drag=config.coast*previous*(1-state.throttle)+.034*resistance*previous;
      let force=drive-drag-state.braking*config.brake;
      state.boostThrust=0;
      if(state.boostTarget>0){
        const target=Math.min(state.boostTarget,config.maxSpeed*(1-.23*resistance));
        if(previous<=target){
          const assist=Math.max(0,10*(target-previous)-force);
          state.boostThrust=Math.min(1,assist/config.power);
          force+=assist;
        }
      }
      state.speed=Math.max(0,Math.min(flightSafetySpeed,previous+h*Math.max(-config.brake,force)));
      if(state.speed<.01&&!gas)state.speed=0;
      state.acceleration=(state.speed-previous)/h;
      const run=Math.min(1,state.speed/120);

      // Hold a world heading on open stretches. Only bend the course when
      // its projection would leave the safe strip. Never target x = centre.
      const here=world.point(14), next=world.point(15);
      const dx=next.x-here.x, dy=next.y-here.y;
      const look=55+.55*state.speed*travelScale;
      const x=here.x+state.lateral;
      const projected=x+state.course*look-world.point(14+look).x;
      const margin=Math.min(6,limit*.36);
      const goal=Math.max(-limit,Math.min(limit,state.line));
      const excess=projected-Math.min(limit,Math.max(-limit,
        goal+margin*unit((projected-goal)/margin)));
      const oldCourse=state.course;
      state.course=damp(oldCourse,oldCourse-excess/look,run*4);
      // Slide along the clearance envelope instead of shoving the player
      // back to the middle. Countersteering has priority over outward drift.
      const slip=state.course-dx;
      if(slip*state.lateral>0 || slip*steer<0)
        state.course=damp(state.course,dx,run*(fog*9+(steer?7:0)));
      const before=state.sideSpeed;
      const desired=steer*config.sideLimit*(.63+.37*run)*(outward?1-fog:1);
      const response=steer?5*config.steering:config.sideDamping;
      const maxDelta=h*config.sidePower*config.steering;
      let lateralSpeed=before+maxDelta*unit((damp(before,desired,response)-before)/maxDelta);
      if(lateralSpeed*state.lateral>0)lateralSpeed*=Math.exp(-h*9*fog);
      if(Math.abs(state.lateral)>limit)lateralSpeed=damp(lateralSpeed,-Math.sign(state.lateral)*4,6);
      // Let the heading wander inside the player's chosen band.
      const wander=state.lateral-goal;
      let freedom=steer*(state.course-dx)<0?0:1-fog;
      if(wander*(state.course-dx)>0 && Math.abs(wander)>margin*.6)
        freedom*=1-unit((Math.abs(wander)/margin-.6)/.4)**2;

      // Solve |(slope*vz + strafe, dy*vz, vz)| = motor speed. Otherwise
      // steering down a bend adds free speed. Blend in above hover so that
      // strafing at rest never forces the craft down the route.
      const slope=dx+(state.course-dx)*freedom;
      const motor=(previous+state.speed)*.5*travelScale;
      const norm=1+slope*slope+dy*dy;
      const cross=slope*lateralSpeed;
      let forward=motor/Math.sqrt(norm);
      if(motor>Math.max(24*travelScale,Math.abs(lateralSpeed))){
        const directed=(Math.sqrt(cross*cross+norm*(motor*motor-lateralSpeed*lateralSpeed))-cross)/norm;
        const blend=Math.min(1,(motor/travelScale-24)/18);
        forward+=(directed-forward)*blend*blend*(3-2*blend);
      }
      if(forward)world.seek(world.distance+forward*h);
      const end=world.point(14), centre=end.x;
      const drift=(here.x+state.course*forward*h-centre)*freedom;
      state.lateral=maxLabOffset*unit((state.lateral+drift+lateralSpeed*h)/maxLabOffset);
      // Convert the flown path to the same arcade scale as the speedometer.
      state.trip+=Math.hypot(centre+state.lateral-x,end.y-here.y,forward*h)/travelScale;
      if(steer || Math.abs(lateralSpeed)>.1)state.line=state.lateral;
      state.sideSpeed=lateralSpeed;
      const sideAccel=(lateralSpeed-before)/h;
      const trueSlope=dx+(forward>.01?drift/(forward*h):0);
      state.routeTurn=config.routeBank*(trueSlope-state.travelSlope)*forward/(h*18*travelScale);
      state.travelSlope=trueSlope;
      const manual=.56*lateralSpeed/config.sideLimit+.4*unit(sideAccel/config.sidePower)
        +.32*steer*(outward?1-fog:1);
      const lean=unit(.76*Math.tanh(state.routeTurn)*(1-.72*Math.abs(manual))+manual);
      state.bank=damp(state.bank,-lean*config.banking*Math.PI/180,config.recovery);
      state.pitch=damp(state.pitch,-.065*unit(state.acceleration/(state.acceleration<0?config.brake:config.power)),4);
      const turn=Math.atan2(lateralSpeed+drift/h,Math.max(20,forward));
      state.yaw=damp(state.yaw,-.47*Math.tanh(turn/.47),5);
    }
    state.travelSpeed=(state.trip-startTrip)/dt;
  }
  return {state,held,reset,advance};
}

// Shared by the Flight Lab and the primary gameplay chase camera.
function poseAfterlightChase(T,camera,craft,world,lead,current,config,heading,slope,speed,throttle){
  const rad=Math.PI/180;
  const clamp=T.MathUtils.clamp;
  const angle=current.yaw*rad+heading+current.lead;
  // Keep the long chase arm and compensate for the wider lens at speed.
  // Thrust loads the arm briefly. Coasting keeps the velocity contribution.
  const manual=current.load!==undefined;
  const pull=!config.cinematic?0:manual?
    config.pullback*(Math.min(1.18,speed*speed)+.31*current.load):
    config.pullback*speed*speed+.38*throttle;
  // Portrait needs more standoff to keep the same horizontal composition.
  const fit=1+current.far*(clamp(1.32/camera.aspect,1,2.4)-1);
  const radius=Math.min(80,(current.distance+pull)*fit);
  const lag=clamp(current.lag,7.8-radius,radius-7.8);
  const dz=Math.cos(angle)*radius, dx=Math.sin(angle)*radius-lag;
  // Keep the camera inside the generator's reserved route envelope.
  const corridor=config.turnRate ? null : world.point(lead-dz);
  const height=(current.height-(manual ? .55*speed : 0))*fit-Math.sin(slope)*Math.cos(current.yaw*rad)*radius;
  if(!corridor){
    camera.position.set(craft.position.x+dx,craft.position.y+height,craft.position.z+dz);
  }else camera.position.set(clamp(craft.position.x+dx,corridor.x-27.5,corridor.x+27.5),
    clamp(craft.position.y+height,corridor.y-20,corridor.y+20),craft.position.z+dz);
  const separation=Math.hypot(camera.position.x-craft.position.x,dz);
  camera.lookAt(craft.position.x,craft.position.y+Math.tan((current.pitch+(manual ? .63*speed : 0))*rad)*separation,craft.position.z);
  camera.rotateZ(current.roll*config.rollFollow);
  camera.fov=current.fov+(config.cinematic?config.speedFov*speed:0);
  // In a side-on orbit at the boundary the safe camera arm can shorten
  // to 5.5 m. Widen just enough to accommodate the length of the hull.
  const compression=T.MathUtils.smoothstep(Math.hypot(dx,dz)-separation,0,3);
  const fitHull=2*Math.atan(6.5/(camera.aspect*separation))/rad;
  camera.fov+=compression*Math.max(0,Math.min(65,fitHull)-camera.fov);
  camera.updateProjectionMatrix();
}

function createFlightLab(craft,camera,world,canvas,pause,district,isPaused,weather,relay=null,exploring=false){
  const config=labDefaults(exploring);
  if(relay)config.maxSpeed=relay.terminal;
  function contact(event){
    window.dispatchEvent(new CustomEvent('afterlight:'+event.type,{detail:{...event}}));
    if(event.type==='flow')AfterlightAudio.cue('release','vehicle',0,.58);
    if(event.type==='surge')AfterlightAudio.cue('boost','vehicle',0,.72);
    if(event.type!=='impact')return;
    const scrape=event.severity==='scrape';
    AfterlightAudio.cue(scrape?'scrape':'impact','vehicle',-event.side*.65,.42+.58*event.strength);
    if(!scrape)FlightInterface.notice(event.severity==='severe'?'Stabilizing':'Impact');
  }
  const flight=exploring ? explorationFlight(THREE,world,config,contact) : manualFlight(world,config);
  const {state,held}=flight;
  const updateFlow=flight.flow?mountFlightFlow(flight):null;
  const view=()=>config.views[config.preset===6?0:config.preset-1];
  const effects=createLabEffects(THREE,weather.quality);
  craft.installSignals();
  const cockpit=createAfterlightCockpit(THREE,weather);
  let lookX=0,lookY=0;
  const head={x:0,y:0};
  const current={...view(),speed:0,load:0,lag:0,roll:0,lead:0,far:1};
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
  let frozen=false, drag=null, frames=0, period=0, fps=0;
  const panel=document.createElement('aside');
  panel.id='flight-lab';
  panel.innerHTML=`
    <header><strong>Flight Lab</strong><button id="lab-toggle" aria-expanded="true">Hide · H</button></header>
    <div id="lab-controls">
      <label>District<select id="lab-district"></select></label>
      <label>Camera<select id="lab-camera"></select></label>
      <div id="lab-sliders"></div>
      <footer><button id="lab-freeze">Freeze</button><button id="lab-default">Defaults</button><button id="lab-copy">Copy JSON</button></footer>
      <p>W drive · S brake · A/D steer · R reset<br>1–7 or C camera · Esc pause<br>5 orbit and zoom · 6 cockpit, drag to look<br>7 distant chase</p>
    </div>`;
  if(!relay)document.body.append(panel);
  const meter=document.createElement('div');
  meter.id='lab-meter';
  if(!relay)document.body.append(meter);
  const get=id=>panel.querySelector('#lab-'+id);
  const choices=get('district'), presets=get('camera');
  for(const [id,item] of Object.entries(afterlightDistricts))choices.add(new Option(item.label,id));
  choices.add(new Option('Automatic route','route'));
  if(exploring){
    choices.parentElement.style.display='none';
    panel.querySelector('strong').textContent='Free flight';
    panel.querySelector('p').textContent='W/S speed and reverse · A/D turn · Arrow keys also fly · E up · Q down · Space air brake · C camera · Drag to look · Scroll to zoom in chase · R reset · Esc pause. Fly north (000°) for Holographic. Skim bridges, pass close to towers or bank through intersections at speed. Change your line within 10 s to link passes. Hold Shift to spend Flow. Disable Flow in Settings for a quiet flight.';
  }
  choices.value=district;
  choices.onchange=()=>{
    const url=new URL(location.href);
    url.searchParams.set('test-district',choices.value);
    location.assign(url);
  };
  labPresets.forEach((p,i)=>{
    if(!exploring || i>=5)presets.add(new Option((i+1)+' · '+p.name,i+1));
  });
  const fields=[
    'Vehicle',['width','Width +%',0,35,1],['retraction','Gear in %',0,100,1],
    'Physics',['maxSpeed','Terminal m/s',45,135,1],['power','Accel m/s²',5,30,1],
    ['rise','Rise /s',.4,5,.05],['fall','Fall /s',.5,6,.1],['coast','Drag /s',.01,.1,.002],
    ['brake','Brake m/s²',8,60,1],['steering','Steering',.4,1.6,.05],
    ['sideLimit','Side m/s',6,23,1],['sidePower','Side m/s²',12,55,1],
    ['sideDamping','Side damp /s',1,8,.1],['range','Range ±m',8,maxLabOffset,1],
    ['routeBank','Route bank',0,2,.05],['banking','Max bank °',0,42,1],['recovery','Roll rate /s',1,9,.1],
    'Camera',['distance','Distance m',8,55,.1],['height','Height m',-7,10,.05],
    ['yaw','Yaw °',-180,180,1],['pitch','Pitch °',-10,12,.5],
    ['fov','FOV °',34,70,1],['damping','Damping',2,12,.5],
    ['lag','Lag s',0,.4,.01],['pullback','Pullback m',0,7,.1],
    ['rollFollow','Roll follow',0,.65,.01],['speedFov','Chase gain °',0,10,.5],
    ['canopyFovGain','Cockpit gain °',0,14,.5],
    ['cockpitFov','Cabin FOV °',60,83,1],['eyeHeight','Eye Y m',.49,.63,.01],
    ['eyeZ','Eye Z m',-1.43,-1.27,.01],['stabilize','Stabilization',0,1,.01],
    'Cinematic effects',['cinematic','Effects'],['beacons','Blink beacons'],
    ['buffet','Vibration',0,1,.05],['airflow','Airflow',0,1.5,.05],
    ['blur','Motion blur',0,1.5,.05],['glass','Windshield',0,1.5,.05],
    'Propulsion',['vertical','Lift',0,1.6,.05],['rear','Drive',0,1.6,.05],['length','Trail',.25,1.8,.05]
  ];
  if(exploring){
    const from=fields.findIndex(field=>field[0]==='steering');
    const end=fields.findIndex(field=>field[0]==='banking');
    fields.splice(from,end-from,['airBrake','Air brake m/s²',30,85,1],
      ['boostRatio','Boost limit ×',1.1,1.6,.01],['turnResponse','Yaw response',5,18,.5],
      ['turnRate','Yaw °/s',50,150,1],['turnFalloff','Speed damping',.3,1.4,.01],['grip','Turn grip',2,9,.1],
      ['assist','Cruise assist',0,1,.05],['climbRate','Climb speed',15,80,1],['liftAccel','Lift accel',30,160,1]);
    fields.splice(fields.indexOf('Cinematic effects'),0,
      ['lookGain','Look sensitivity',.5,2,.05],['returnRate','Recenter /s',2,9,.5]);
  }
  let section;
  const sliders=[];
  for(const field of fields){
    if(typeof field==='string'){
      section=document.createElement('details');
      section.innerHTML='<summary>'+field+'</summary>';
      get('sliders').append(section);
      if(exploring && field==='Physics')section.open=true;
      if(field==='Vehicle' && !exploring){
        section.open=true;
        const old=document.createElement('button');
        old.textContent='Load 7B settings';
        old.onclick=()=>{
          Object.assign(config,labDefaults(),{preset:1,width:20,retraction:80,maxSpeed:90,power:18,
            brake:32,banking:23,sideLimit:8,range:10,routeBank:0,rollFollow:0,speedFov:3,rise:4.6,fall:4.6});
          craft.configure(config.width,config.retraction);
          refresh();
        };
        section.append(old);
      }
      continue;
    }
    const [key,label,min,max,step]=field;
    const row=document.createElement('label');
    row.textContent=label;
    const input=document.createElement('input'), output=document.createElement('output');
    const toggle=min===undefined;
    input.id='lab-'+key;
    if(toggle)input.type='checkbox';
    else Object.assign(input,{type:'range',min,max,step});
    const group=()=>Object.hasOwn(view(),key)?view():config;
    input.oninput=()=>{
      group()[key]=toggle?input.checked:Number(input.value);
      output.value=toggle?(input.checked?'On':'Off'):input.value;
      if(key==='width'||key==='retraction')craft.configure(config.width,config.retraction);
    };
    input.onpointerup=()=>input.blur();
    row.append(input,output);
    section.append(row);
    sliders.push(()=>{
      row.hidden=config.preset===6 && Object.hasOwn(view(),key);
      if(toggle)input.checked=config[key];
      else input.value=group()[key];
      output.value=toggle?(input.checked?'On':'Off'):input.value;
    });
  }
  function refresh(){
    presets.value=config.preset;
    sliders.forEach(sync=>sync());
    canvas.style.cursor=exploring||[5,6].includes(config.preset)?'grab':'';
  }
  function select(n){
    drag=null;
    head.x=head.y=lookX=lookY=0;
    // Cut at the windshield instead of moving a camera through the shell.
    if(config.preset===6 && n!==6)Object.assign(current,config.views[n-1],{far:n===7?1:0});
    config.preset=n;
    refresh();
  }
  presets.onchange=()=>{select(Number(presets.value));presets.blur();};
  get('toggle').onclick=()=>{
    const hide=!get('controls').hidden;
    get('controls').hidden=hide;
    get('toggle').textContent=hide?'Tune · H':'Hide · H';
    get('toggle').setAttribute('aria-expanded',!hide);
  };
  get('default').onclick=()=>{
    Object.assign(config,labDefaults(exploring));
    craft.configure(config.width,config.retraction);
    refresh();
  };
  get('copy').onclick=async()=>{
    const json=JSON.stringify({district,...config},null,2);
    try{
      await navigator.clipboard.writeText(json);
      get('copy').textContent='Copied';
    }catch{
      const a=document.createElement('a');
      a.download='flight-lab.json';
      a.href='data:application/json;charset=utf-8,'+encodeURIComponent(json);
      a.click();
      get('copy').textContent='Saved';
    }
    setTimeout(()=>get('copy').textContent='Copy JSON',1600);
  };
  function freeze(value){
    release();
    frozen=value;
    get('freeze').textContent=frozen?'Unfreeze':'Freeze';
  }
  get('freeze').onclick=()=>freeze(!frozen);
  let network;
  function reset(){
    if(network && !network.reset())return;
    flight.reset();
    current.lag=current.lead=current.roll=current.speed=current.load=head.x=head.y=0;
    craft.resetThrust();
    freeze(false);
  }
  if(exploring){
    get('toggle').click();
    get('toggle').addEventListener('click',()=>get('toggle').blur());
  }
  if(relay){
    try{if(localStorage.getItem('afterlight-camera')==='cockpit')select(6);}catch{}
  }
  refresh();
  // Keep aliases down independently and keep intercept out of physics replay.
  const down=new Map();
  const aliases={arrowup:'w',arrowdown:'s',arrowleft:'a',arrowright:'d'};
  let rightButton=false;
  function release(){
    held.clear();
    down.clear();
    rightButton=false;
    drag=null;
  }
  window.addEventListener('blur',release);
  document.addEventListener('visibilitychange',release);
  pause.addEventListener('click',release);
  panel.addEventListener('focusin',e=>{if(e.target.matches('input,select'))release();});
  window.addEventListener('keydown',e=>{
    if(e.target.closest?.('#music-panel,#music-button'))return;
    if(relay){
      if(!relay.started)return;
      if(e.key==='Escape' && !e.repeat){e.preventDefault();pause.click();return;}
      if(relay.locked || isPaused())return;
      if(e.key.toLowerCase()==='c' && !e.repeat && !e.ctrlKey && !e.metaKey){
        select(config.preset===6?7:6);
        try{localStorage.setItem('afterlight-camera',config.preset===6?'cockpit':'chase');}catch{}
        return;
      }
      if(!['w','a','s','d'].includes(e.key.toLowerCase()))return;
    }
    const raw=e.key.toLowerCase();
    const action=aliases[raw]||raw;
    const movement=exploring && (flightControls.keys.includes(action) || (network && action==='f'));
    if(exploring && (e.ctrlKey || e.target.closest?.('dialog')))return;
    if((e.ctrlKey&&!movement)||e.altKey||e.metaKey||e.isComposing||e.target.isContentEditable||
      e.target.matches?.('input,select,textarea'))return;
    const k=e.key.toLowerCase();
    if(movement && !isPaused() && !frozen){
      if(e.target.closest('button') && k===' ')return;
      e.preventDefault();
      if(!e.repeat){
        down.set(e.code||raw,action);
        if(action!=='f')held.add(action);
      }
      return;
    }
    if(e.repeat)return;
    if(k==='escape')pause.click();
    else if(k==='h')get('toggle').click();
    else if(isPaused())return;
    else if(k==='r')reset();
    else if(k==='c')select(exploring ? (config.preset===6?7:6) : config.preset%7+1);
    else if(/^[1-7]$/.test(k) && (!exploring||Number(k)>=6))select(Number(k));
    else if(!frozen&&['a','d','w','s'].includes(k))held.add(k);
    else return;
    e.preventDefault();
  });
  window.addEventListener('keyup',e=>{
    const key=e.code||e.key.toLowerCase(),action=down.get(key);
    if(!exploring)return held.delete(e.key.toLowerCase());
    down.delete(key);
    if(action && ![...down.values()].includes(action))held.delete(action);
  });
  // Mouse events also report the second button of a chord, unlike pointerdown.
  if(exploring){
    canvas.addEventListener('contextmenu',e=>e.preventDefault());
    canvas.addEventListener('mousedown',e=>{
      if(isPaused())return;
      if(e.button===0 && !drag)beginLook(e);
      if(network && e.button===2){
        e.preventDefault();
        rightButton=true;
      }
    });
    window.addEventListener('mouseup',e=>{
      if(e.button===2)rightButton=false;
      if(e.button===0)drag=null;
    });
    window.addEventListener('mousemove',e=>{
      if(!(e.buttons&2))rightButton=false;
    });
  }
  function beginLook(e){
    lookX=head.x;lookY=head.y;
    drag={x:e.clientX,y:e.clientY};
  }
  canvas.addEventListener('pointerdown',e=>{
    if(relay?.locked || isPaused())return;
    document.activeElement?.blur();
    if(exploring)canvas.setPointerCapture(e.pointerId);
    if(e.button!==0 || (!exploring && ![5,6].includes(config.preset)))return;
    beginLook(e);
    if(!exploring)canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;rightButton=false;});
  canvas.addEventListener('pointermove',e=>{
    if(!drag)return;
    if(exploring){
      // Half a viewport looks astern. Incremental deltas allow reversing
      // immediately at the vertical stops, even with pointer capture.
      const gain=config.lookGain*Math.PI*2/Math.min(1350,canvas.clientWidth);
      lookX-=(e.clientX-drag.x)*gain;
      lookY=clamp(lookY-(e.clientY-drag.y)*gain,-1.42,1.42);
      drag.x=e.clientX;drag.y=e.clientY;
      return;
    }
    if(config.preset===6){
      lookX=clamp((drag.x-e.clientX)*.002,-.48,.48);
      lookY=clamp((e.clientY-drag.y)*.0015,-.13,.2);
      return;
    }
    const v=view();
    v.yaw=((v.yaw+(e.clientX-drag.x)*.36+540)%360)-180;
    v.height=clamp(v.height+(e.clientY-drag.y)*.043,-7,10);
    drag.x=e.clientX;drag.y=e.clientY;
    refresh();
  });
  canvas.addEventListener('wheel',e=>{
    if(e.ctrlKey || isPaused() || (config.preset!==5 && !(exploring && config.preset===7)))return;
    e.preventDefault();
    const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?500:1);
    view().distance=clamp(view().distance*Math.exp(delta*.001),exploring?14:8,55);
    network?.syncZoom();
    refresh();
  },{passive:false});

  let frameTime=0;
  function step(dt,time){
    frameTime=dt;
    if(!frozen){
      if(relay){
        relay.tick(dt,state.speed);
        config.maxSpeed=relay.terminal;
        if(relay.locked)release();
      }
      if(network)network.input(dt);
      else flight.advance(dt,relay?.cruise ?? null,relay?.boostFraction ?? 0);
      if(!exploring){
        const here=world.point(14), ahead=world.point(24), far=world.point(34);
        const rise=state.speed**2*(far.y-2*ahead.y+here.y)/100;
        state.hover=clamp(rise/12-.06*Math.sin(time*1.8),-.55,.55);
      }
      const target=config.cinematic ? FlightInterface.motion*(relay?.locked ? .18 : 1) : 0;
      state.motion+=(target-state.motion)*(1-Math.exp(-dt*6));
      // Let a disabled chase effect skip the framebuffer copy after fading out.
      if(Math.abs(target-state.motion)<.001)state.motion=target;
      const disruption=exploring?state.impact:0;
      craft.setThrust(state.speed,0,state.hover,disruption,dt,{...config,...state,carrying:network?.carrying(),
        rear:config.rear*(1-.75*disruption),throttle:Math.max(state.throttle,state.boostThrust)});
    }
    // Interpolate polar coordinates so even a half turn clears the hull.
    const weight=1-Math.exp(-dt*config.damping);
    // Absolute airspeed prevents the lens from contracting when a new
    // checkpoint allowance raises the motor's terminal speed.
    const run=exploring?clamp((state.speed-8)/76,0,1.08):clamp((state.speed-12)/108,0,1.32);
    const load=clamp((state.reverse?-1:1)*state.acceleration/config.power,-.85,1)*state.motion;
    if(!frozen){
      current.load+=(load-current.load)*(1-Math.exp(-dt*3.8));
      current.speed+=((run+.30*state.boostFlash)*state.motion-current.speed)*weight;
    }
    for(const key of ['height','pitch','distance','fov','yaw']){
      let delta=view()[key]-current[key];
      if(key==='yaw')delta=((delta+540)%360+360)%360-180;
      current[key]+=delta*weight;
    }
    current.far+=((config.preset===7?1:0)-current.far)*weight;
    if(exploring){
      current.lag=0;
      // Track the actual course during a bank. Fade the slip term at low
      // speed and fold reverse back toward the nose to avoid a 180° swing.
      const slip=Math.atan2(state.sideSpeed*(state.reverse?-1:1),
        Math.max(36,state.speed*AfterlightWorld.manualTravelScale));
      const follow=clamp(-config.lag*(state.turn*.55+slip*3),-.29,.29);
      current.lead+=(follow-current.lead)*(1-Math.exp(-dt*10));
    }else{
      current.lag+=(state.sideSpeed*config.lag*(.66+.42*current.speed)-current.lag)*weight;
      current.lead+=(state.yaw*.42-current.lead)*weight;
    }
    current.roll+=(state.bank-current.roll)*weight;
    // Cap the initial return velocity from a rearward check, then ease
    // exponentially into the forward view without crossing the yaw seam.
    const lookWeight=exploring?1-Math.exp(-dt*(drag?24:config.returnRate)):weight;
    if(!drag && Math.abs(head.x)>Math.PI)head.x=Math.atan2(Math.sin(head.x),Math.cos(head.x));
    const recovery=exploring && !drag ? Math.min(lookWeight,4.8*dt/Math.max(.01,Math.hypot(head.x,head.y))) : lookWeight;
    head.x+=((drag?lookX:0)-head.x)*recovery;
    head.y+=((drag?lookY:0)-head.y)*recovery;
    frames++;
    period+=dt;
    if(period>.25){
      fps=Math.round(frames/period);
      frames=period=0;
    }
    updateFlow?.();
    if(frames%3===0){
      meter.textContent=(state.reverse?'R ':'')+Math.round(state.travelSpeed*3.6)+' km/h   ·   '+Math.round(Math.max(state.throttle,state.boostThrust)*100)+
        '% throttle   ·   '+(exploring?String((Math.round(-state.heading*180/Math.PI)+360)%360).padStart(3,'0')+'°':
          state.acceleration.toFixed(1)+' m/s²')+'   ·   '+fps+' FPS'+(frozen?'   ·   Frozen':'');
    }
  }
  function pose(time){
    let heading=state.heading, slope=state.pitch*.65;
    const speed=current.speed;
    if(exploring){
      craft.position.copy(flight.position);
      craft.position.z+=world.distance-world.offset;
      craft.rotation.set(state.pitch,state.heading,state.bank,'YXZ');
    }else{
      const here=world.point(14), ahead=world.point(24);
      heading=-Math.atan(world.point(15).x-here.x);
      slope=Math.atan2(ahead.y-here.y,Math.hypot(10,ahead.x-here.x));
      craft.position.set(here.x+state.lateral,here.y-2.35+.09*Math.sin(time*1.8),-world.offset-14);
      craft.rotation.set(slope+state.pitch+.007*Math.sin(time*1.8),heading+state.yaw,state.bank,'YXZ');
    }
    craft.visible=config.preset!==6;
    if(!craft.visible){
      const open=Math.max(weather.uniforms.dust.value,weather.uniforms.winter.value);
      cockpit.pose(camera,craft,config,state,head,speed*(1+.12*open),relay?.locked,current.load);
    }else{
      poseAfterlightChase(THREE,camera,craft,world,14,current,config,
        heading,slope,speed,state.throttle);
      if(exploring){
        // Orbit about the hull, keeping its lower-third composition. Resolve
        // the final boom against nearby solids, including during zoom/return.
        const arm=camera.position.sub(craft.position);
        const radius=Math.min(78,arm.length()),yaw=Math.atan2(arm.x,arm.z)+head.x;
        const elevation=clamp(Math.asin(arm.y/arm.length())-head.y,-1.48,1.48);
        arm.setFromSphericalCoords(radius,Math.PI/2-elevation,yaw).add(craft.position);
        camera.lookAt(craft.position);
        // Reveal the inside of the corner. A small screen-space shift
        // lets the bank read before the background catches up.
        camera.rotateY(-current.lead*.45*Math.min(1,state.speed/25)*Math.max(0,Math.cos(head.x)));
        camera.rotateX((current.pitch+.63*speed)*Math.PI/180);
        camera.rotateZ(current.roll*config.rollFollow);
        flight.cameraArm(camera,craft,frameTime);
      }
    }
    if(exploring && state.impact>.005){
      const amount=state.motion*(config.preset===6?.55:1);
      camera.rotateX(-.018*state.impact*amount);
      camera.rotateZ(.014*state.kick*amount);
    }
    // Continuous sub-pixel buffeting. No random frame impulses or horizon roll.
    if(config.preset===6||config.preset===7){
      const amplitude=config.buffet*state.motion*(config.preset===6?.00105:.00066)
        *THREE.MathUtils.smoothstep(state.speed,74,155);
      camera.rotateX(amplitude*(Math.sin(44*time)+.41*Math.sin(67*time)));
      camera.rotateY(amplitude*.6*Math.sin(51*time));
    }
  }
  function interior(renderer,air){
    effects(renderer,air,camera,world,craft,config,state,config.preset===6?cockpit.eye:null);
    if(config.preset===6 && !isPaused())cockpit.render(renderer);
  }
  return {craft,step,pose,interior,reset,release,flight,
    intercepting:()=>rightButton || [...down.values()].includes('f'),
    connect(session){network=session;panel.remove();},
    cameraTune:config,
    prepare(renderer){cockpit.prepare(renderer);effects.prepare(renderer,camera);},
    get speed(){return state.speed;},get frozen(){return frozen;},
    get streak(){return config.cinematic?(current.speed+.48*state.boostFlash*state.motion)*config.airflow*(weather.quality==='low'?.65:1):0;},
    stats:()=>({...state,preset:config.preset,frozen,lookX:head.x,lookY:head.y,
      arm:camera.position.distanceTo(craft.position),zoom:view().distance})};
}
