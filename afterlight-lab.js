'use strict';

// Temporary development utility. Disable both the entry link and the route here.
const flightLabEnabled = true;
const labPresets = [
  {name:'Cinematic chase',distance:14,height:2.35,yaw:0,pitch:6,fov:46},
  {name:'Close chase',distance:10.5,height:1.35,yaw:0,pitch:4,fov:48},
  {name:'Wide exploration',distance:21,height:4.9,yaw:0,pitch:7,fov:57},
  {name:'Offset cinematic',distance:13,height:2.25,yaw:32,pitch:4,fov:47},
  {name:'Inspection orbit',distance:12,height:1.2,yaw:62,pitch:0,fov:42}
];
function labDefaults(){
  return {width:0,retraction:100,preset:1,damping:5,maxSpeed:120,power:13,brake:25,
    rise:1.35,fall:2.6,coast:.038,steering:1,sideLimit:16,sidePower:32,sideDamping:3.3,
    range:22,routeBank:1,banking:36,recovery:4.5,rollFollow:.16,speedFov:4,
    cockpitFov:70,eyeHeight:.56,eyeZ:-1.35,stabilize:.72,
    vertical:1,rear:1,length:1,views:labPresets.map(p=>({...p}))};
}

// Buildings clear the path envelope by 30 m. Reserve 8 m for the widest
// hull, its yaw sweep and the change of centreline over half its length.
const maxLabOffset=22;
function manualFlight(world,config){
  const held=new Set(), state={};
  const unit=x=>Math.max(-1,Math.min(1,x));
  function reset(){
    held.clear();
    Object.assign(state,{speed:0,throttle:0,braking:0,acceleration:0,lateral:0,sideSpeed:0,
      bank:0,pitch:0,yaw:0,routeTurn:0,hover:0});
  }
  reset();
  function advance(dt){
    if(dt<=0)return;
    const steps=Math.ceil(dt*120), h=dt/steps;
    const brake=held.has('s'), gas=held.has('w')&&!brake;
    const steer=Number(held.has('d'))-Number(held.has('a'));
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
      const ratio=previous/(config.maxSpeed*(1-.23*fog));
      const drive=state.throttle*config.power*(1-ratio*ratio);
      const drag=config.coast*previous*(1-state.throttle)+.034*fog*previous;
      const force=drive-drag-state.braking*config.brake;
      state.speed=Math.max(0,Math.min(140,previous+h*Math.max(-config.brake,force)));
      if(state.speed<.01&&!gas)state.speed=0;
      state.acceleration=(state.speed-previous)/h;
      const run=Math.min(1,state.speed/config.maxSpeed);

      const before=state.sideSpeed;
      const outward=state.lateral*steer>0;
      const desired=steer*config.sideLimit*(.63+.37*run)*(outward?1-fog:1);
      const response=steer?5*config.steering:config.sideDamping;
      const maxDelta=h*config.sidePower*config.steering;
      let lateralSpeed=before+maxDelta*unit((damp(before,desired,response)-before)/maxDelta);
      // Bleed outward inertia near the wall. Always allow an inward turn.
      if(lateralSpeed*state.lateral>0)lateralSpeed*=Math.exp(-h*9*fog);
      if(Math.abs(state.lateral)>limit)lateralSpeed=damp(lateralSpeed,-Math.sign(state.lateral)*4,6);
      state.lateral=maxLabOffset*unit((state.lateral+lateralSpeed*h)/maxLabOffset);
      state.sideSpeed=lateralSpeed;
      const a=world.point(4), b=world.point(14), c=world.point(24);
      const dx=(c.x-a.x)/20, dy=(c.y-a.y)/20;
      const slope=Math.hypot(1,dx,dy);
      const curvature=(c.x-2*b.x+a.x)/(100*Math.pow(1+dx*dx,1.5));
      state.routeTurn=config.routeBank*curvature*state.speed**2/18;
      const sideAccel=(lateralSpeed-before)/h;
      const manual=.55*lateralSpeed/config.sideLimit+.28*unit(sideAccel/config.sidePower)
        +.36*steer*(outward?1-fog:1);
      // Let countersteering override a bend even at high speed.
      const curve=.85*Math.tanh(state.routeTurn/.85);
      const lean=unit(curve*(1-.65*Math.abs(manual))+manual);
      state.bank=damp(state.bank,-lean*config.banking*Math.PI/180,config.recovery);
      state.pitch=damp(state.pitch,-.065*unit(state.acceleration/(state.acceleration<0?config.brake:config.power)),4);
      const forward=state.speed/slope;
      const heading=Math.atan2(forward*dx+lateralSpeed,Math.max(1,forward))-Math.atan2(forward*dx,Math.max(1,forward));
      state.yaw=damp(state.yaw,-.36*Math.tanh(heading/.36),5);
      if(previous||state.speed)world.seek(world.distance+(previous+state.speed)*.5*h/slope);
    }
  }
  return {state,held,reset,advance};
}

function createFlightLab(craft,camera,world,canvas,pause,district,isPaused){
  const config=labDefaults();
  const flight=manualFlight(world,config), {state,held}=flight;
  const view=()=>config.views[config.preset===6?0:config.preset-1];
  let cockpit;
  let lookX=0,lookY=0;
  const head={x:0,y:0};
  const current={...view(),speed:0,lag:0,roll:0,lead:0};
  const rad=Math.PI/180, clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
  let frozen=false, drag=null, frames=0, period=0;
  const panel=document.createElement('aside');
  panel.id='flight-lab';
  panel.innerHTML=`
    <header><strong>Flight Lab</strong><button id="lab-toggle" aria-expanded="true">Hide · H</button></header>
    <div id="lab-controls">
      <label>District<select id="lab-district"></select></label>
      <label>Camera<select id="lab-camera"></select></label>
      <div id="lab-sliders"></div>
      <footer><button id="lab-freeze">Freeze</button><button id="lab-default">Defaults</button><button id="lab-copy">Copy JSON</button></footer>
      <p>W drive · S brake · A/D steer · R reset<br>1–6 or C camera · Esc pause<br>5 orbit and zoom · 6 cockpit, drag to look</p>
    </div>`;
  document.body.append(panel);
  const meter=document.createElement('div');
  meter.id='lab-meter';
  document.body.append(meter);
  const get=id=>panel.querySelector('#lab-'+id);
  const choices=get('district'), presets=get('camera');
  for(const [id,item] of Object.entries(afterlightDistricts))choices.add(new Option(item.label,id));
  choices.value=district;
  choices.onchange=()=>{
    const url=new URL(location.href);
    url.searchParams.set('test-district',choices.value);
    location.assign(url);
  };
  labPresets.forEach((p,i)=>presets.add(new Option((i+1)+' · '+p.name,i+1)));
  presets.add(new Option('6 · Cockpit',6));
  const fields=[
    'Vehicle',['width','Width +%',0,35,1],['retraction','Gear in %',0,100,1],
    'Physics',['maxSpeed','Terminal m/s',45,135,1],['power','Accel m/s²',5,30,1],
    ['rise','Rise /s',.4,5,.05],['fall','Fall /s',.5,6,.1],['coast','Drag /s',.01,.1,.002],
    ['brake','Brake m/s²',8,60,1],['steering','Steering',.4,1.6,.05],
    ['sideLimit','Side m/s',6,23,1],['sidePower','Side m/s²',12,55,1],
    ['sideDamping','Side damp /s',1,8,.1],['range','Range ±m',8,maxLabOffset,1],
    ['routeBank','Route bank',0,2,.05],['banking','Max bank °',0,42,1],['recovery','Roll rate /s',1,9,.1],
    'Camera',['distance','Distance m',8,23,.1],['height','Height m',-7,10,.05],
    ['yaw','Yaw °',-180,180,1],['pitch','Pitch °',-10,12,.5],
    ['fov','FOV °',34,70,1],['damping','Damping',2,12,.5],
    ['rollFollow','Roll follow',0,.65,.01],['speedFov','Speed FOV °',0,9,.5],
    ['cockpitFov','Cabin FOV °',60,83,1],['eyeHeight','Eye Y m',.49,.63,.01],
    ['eyeZ','Eye Z m',-1.43,-1.27,.01],['stabilize','Stabilization',0,1,.01],
    'Propulsion',['vertical','Lift',0,1.6,.05],['rear','Drive',0,1.6,.05],['length','Trail',.25,1.8,.05]
  ];
  let section;
  const sliders=[];
  for(const field of fields){
    if(typeof field==='string'){
      section=document.createElement('details');
      section.innerHTML='<summary>'+field+'</summary>';
      get('sliders').append(section);
      if(field==='Vehicle'){
        section.open=true;
        const old=document.createElement('button');
        old.textContent='Load 7B settings';
        old.onclick=()=>{
          Object.assign(config,labDefaults(),{width:20,retraction:80,maxSpeed:90,power:18,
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
    Object.assign(input,{id:'lab-'+key,type:'range',min,max,step});
    const group=()=>Object.hasOwn(view(),key)?view():config;
    input.oninput=()=>{
      group()[key]=Number(input.value);
      output.value=input.value;
      if(key==='width'||key==='retraction')craft.configure(config.width,config.retraction);
    };
    input.onpointerup=()=>input.blur();
    row.append(input,output);
    section.append(row);
    sliders.push(()=>{
      row.hidden=config.preset===6 && Object.hasOwn(view(),key);
      input.value=group()[key];
      output.value=input.value;
    });
  }
  function refresh(){
    presets.value=config.preset;
    sliders.forEach(sync=>sync());
    canvas.style.cursor=config.preset>=5?'grab':'';
  }
  function select(n){
    drag=null;
    lookX=lookY=0;
    // Cut at the windshield instead of moving a camera through the shell.
    if(config.preset===6 && n!==6)Object.assign(current,config.views[n-1]);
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
    Object.assign(config,labDefaults());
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
    held.clear();
    frozen=value;
    get('freeze').textContent=frozen?'Unfreeze':'Freeze';
  }
  get('freeze').onclick=()=>freeze(!frozen);
  function reset(){
    flight.reset();
    current.lag=current.lead=current.roll=current.speed=head.x=head.y=0;
    craft.resetThrust();
    freeze(false);
  }
  refresh();
  function release(){held.clear();drag=null;}
  window.addEventListener('blur',release);
  document.addEventListener('visibilitychange',release);
  pause.addEventListener('click',release);
  panel.addEventListener('focusin',e=>{if(e.target.matches('input,select'))release();});
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing||e.target.isContentEditable||
      e.target.matches?.('input,select,textarea'))return;
    const k=e.key.toLowerCase();
    if(e.repeat)return;
    if(k==='escape')pause.click();
    else if(k==='h')get('toggle').click();
    else if(isPaused())return;
    else if(k==='r')reset();
    else if(k==='c')select(config.preset%6+1);
    else if(/^[1-6]$/.test(k))select(Number(k));
    else if(!frozen&&['a','d','w','s'].includes(k))held.add(k);
    else return;
    e.preventDefault();
  });
  window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()));
  canvas.addEventListener('pointerdown',e=>{
    document.activeElement?.blur();
    if(config.preset<5)return;
    drag={x:e.clientX,y:e.clientY};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;});
  canvas.addEventListener('pointermove',e=>{
    if(!drag)return;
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
    if(config.preset!==5)return;
    e.preventDefault();
    view().distance=clamp(view().distance*Math.exp(e.deltaY*.001),8,23);
    refresh();
  },{passive:false});

  function step(dt,time){
    if(!frozen){
      flight.advance(dt);
      const here=world.point(14), ahead=world.point(24), far=world.point(34);
      const rise=state.speed**2*(far.y-2*ahead.y+here.y)/100;
      state.hover=clamp(rise/12-.06*Math.sin(time*1.8),-.55,.55);
      craft.setThrust(state.speed,0,state.hover,0,dt,{...config,...state});
    }
    // Interpolate polar coordinates so even a half turn clears the hull.
    const weight=1-Math.exp(-dt*config.damping);
    current.speed+=(Math.min(1,state.speed/config.maxSpeed)-current.speed)*weight;
    for(const key of ['height','pitch','distance','fov','yaw']){
      let delta=view()[key]-current[key];
      if(key==='yaw')delta=((delta+540)%360+360)%360-180;
      current[key]+=delta*weight;
    }
    current.lag+=(state.sideSpeed*.17-current.lag)*weight;
    current.lead+=(state.yaw*.32-current.lead)*weight;
    current.roll+=(state.bank-current.roll)*weight;
    head.x+=((drag?lookX:0)-head.x)*weight;
    head.y+=((drag?lookY:0)-head.y)*weight;
    frames++;
    period+=dt;
    if(period>.16){
      meter.textContent=Math.round(state.speed*3.6)+' km/h   ·   '+Math.round(state.throttle*100)+
        '% throttle   ·   '+state.acceleration.toFixed(1)+' m/s²   ·   '+Math.round(frames/period)+' FPS'+(frozen?'   ·   Frozen':'');
      frames=period=0;
    }
  }
  function pose(time){
    const here=world.point(14), ahead=world.point(24);
    const heading=-Math.atan2(ahead.x-here.x,10);
    const slope=Math.atan2(ahead.y-here.y,Math.hypot(10,ahead.x-here.x));
    const speed=current.speed;
    craft.position.set(here.x+state.lateral,here.y-2.35+.09*Math.sin(time*1.8),-world.offset-14);
    craft.rotation.set(slope+state.pitch+.007*Math.sin(time*1.8),heading+state.yaw,state.bank,'YXZ');
    craft.visible=config.preset!==6;
    if(!craft.visible){
      cockpit??=createLabCockpit(THREE,district);
      cockpit.pose(camera,craft,config,state,head,speed);
      return;
    }
    const angle=current.yaw*rad+heading+current.lead;
    const radius=current.distance+1.35*speed;
    const dx=Math.sin(angle)*radius-current.lag,dz=Math.cos(angle)*radius;
    // Keep the camera inside the generator's reserved route envelope.
    const corridor=world.point(14-dz);
    const height=current.height-Math.sin(slope)*Math.cos(current.yaw*rad)*radius;
    camera.position.set(clamp(craft.position.x+dx,corridor.x-27.5,corridor.x+27.5),
      clamp(craft.position.y+height,corridor.y-20,corridor.y+20),craft.position.z+dz);
    camera.lookAt(craft.position.x,craft.position.y+Math.tan(current.pitch*rad)*radius,craft.position.z);
    camera.rotateZ(current.roll*config.rollFollow);
    camera.fov=current.fov+config.speedFov*speed;
    camera.updateProjectionMatrix();
  }
  return {craft,step,pose,interior:(renderer,air)=>config.preset===6 && cockpit.render(renderer,air),get speed(){return state.speed;},get frozen(){return frozen;},stats:()=>({...state,preset:config.preset,frozen})};
}
