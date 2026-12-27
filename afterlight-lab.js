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
  return {width:20,retraction:80,preset:1,damping:5,maxSpeed:90,power:18,brake:32,
    steering:1,banking:23,vertical:1,rear:1,length:1,views:labPresets.map(p=>({...p}))};
}

// Integrate in route metres. The preview pace varies with openness, so use
// seek directly and compensate for path slope to keep the instruments honest.
function manualFlight(world,config){
  const held=new Set();
  const clampSteer=value=>Math.max(-1,Math.min(1,value));
  const state={};
  function reset(){
    held.clear();
    Object.assign(state,{speed:0,throttle:0,acceleration:0,lateral:0,sideSpeed:0,bank:0,pitch:0,hover:0});
  }
  reset();
  function advance(dt){
    const steps=Math.max(1,Math.ceil(dt*120));
    const h=dt/steps;
    const brake=held.has('s'), gas=held.has('w')&&!brake;
    const steer=Number(held.has('d'))-Number(held.has('a'));
    for(let i=0;i<steps;i++){
      const damp=(x,target,rate)=>x+(target-x)*(1-Math.exp(-rate*h));
      state.throttle=damp(state.throttle,Number(gas),brake?10:4.6);
      const previous=state.speed;
      const drag=Math.min(previous*2,1.4+previous*.055);
      const target=brake || previous>config.maxSpeed ? -config.brake :
        state.throttle*config.power-(1-state.throttle)*drag;
      const limit=Math.max(config.maxSpeed,previous-config.brake*h);
      state.speed=Math.min(limit,Math.max(0,previous+target*h));
      if(state.speed<.01&&!gas)state.speed=0;
      state.acceleration=(state.speed-previous)/h;
      const sideLimit=10;
      const edge=Math.max(0,steer*state.lateral-sideLimit+3)/3;
      state.sideSpeed=damp(state.sideSpeed,steer*config.steering*8*(1-edge),steer?5:6);
      state.lateral=Math.max(-sideLimit,Math.min(sideLimit,state.lateral+state.sideSpeed*h));
      if(Math.abs(state.lateral)===sideLimit)state.sideSpeed=0;
      state.bank=damp(state.bank,-clampSteer(state.sideSpeed/8)*config.banking*Math.PI/180,5.4);
      state.pitch=damp(state.pitch,-.075*state.acceleration/(state.acceleration<0?config.brake:config.power),4);
      const a=world.point(14), b=world.point(15);
      const slope=Math.hypot(1,b.x-a.x,b.y-a.y);
      if(state.speed || previous)world.seek(world.distance+(previous+state.speed)*.5*h/slope);
    }
  }
  return {state,held,reset,advance};
}

function createFlightLab(craft,camera,world,canvas,pause,district,isPaused){
  const config=labDefaults();
  const flight=manualFlight(world,config), {state,held}=flight;
  const view=()=>config.views[config.preset-1];
  const current={...view(),speed:0};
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
      <p>W drive · S brake · A/D steer · R reset<br>1–5 or C camera · Esc pause<br>Orbit with drag and scroll in view 5</p>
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
  const fields=[
    ['width','Width +%',0,35,1],['retraction','Gear in %',0,100,1],
    ['distance','Distance m',8,23,.1],['height','Height m',-7,10,.05],
    ['yaw','Yaw °',-180,180,1],['pitch','Pitch °',-10,12,.5],
    ['fov','FOV °',34,70,1],['damping','Damping',2,12,.5],
    ['maxSpeed','Max m/s',20,120,1],['power','Accel m/s²',5,40,1],
    ['brake','Brake m/s²',8,60,1],['steering','Steering',.4,1.6,.05],
    ['banking','Bank °',0,32,1],['vertical','Lift',0,1.6,.05],
    ['rear','Drive',0,1.6,.05],['length','Trail',.25,1.8,.05]
  ];
  const sliders=fields.map(([key,label,min,max,step])=>{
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
    get('sliders').append(row);
    return ()=>{ input.value=group()[key]; output.value=input.value; };
  });
  function refresh(){
    presets.value=config.preset;
    sliders.forEach(sync=>sync());
    canvas.style.cursor=config.preset===5?'grab':'';
  }
  function select(n){config.preset=n;refresh();}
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
    else if(k==='c')select(config.preset%5+1);
    else if(/^[1-5]$/.test(k))select(Number(k));
    else if(!frozen&&['a','d','w','s'].includes(k))held.add(k);
    else return;
    e.preventDefault();
  });
  window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()));
  canvas.addEventListener('pointerdown',e=>{
    document.activeElement?.blur();
    if(config.preset!==5)return;
    drag={x:e.clientX,y:e.clientY};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;});
  canvas.addEventListener('pointermove',e=>{
    if(!drag||config.preset!==5)return;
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
    craft.rotation.set(slope+state.pitch+.007*Math.sin(time*1.8),heading-state.sideSpeed*.016,state.bank,'YXZ');
    const angle=current.yaw*rad+heading;
    const radius=current.distance+.8*speed;
    const dx=Math.sin(angle)*radius,dz=Math.cos(angle)*radius;
    // Keep the camera inside the generator's reserved route envelope.
    const corridor=world.point(14-dz);
    const height=current.height-Math.sin(slope)*Math.cos(current.yaw*rad)*radius;
    camera.position.set(clamp(craft.position.x+dx,corridor.x-25,corridor.x+25),
      clamp(craft.position.y+height,corridor.y-20,corridor.y+20),craft.position.z+dz);
    camera.lookAt(craft.position.x,craft.position.y+Math.tan(current.pitch*rad)*radius,craft.position.z);
    camera.fov=current.fov+3*speed;
    camera.updateProjectionMatrix();
  }
  return {craft,step,pose,get speed(){return state.speed;},get frozen(){return frozen;},stats:()=>({...state,preset:config.preset,frozen})};
}
