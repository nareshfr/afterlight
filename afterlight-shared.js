'use strict';

// Input authority. Local flight runs immediately. Compare each server reply
// with the prediction at its sequence number, never with the current frame.
function sharedFlight(T,scene,camera,weather,world,lab,navigation){
  const {flight}=lab;
  let join;
  try{join=JSON.parse(sessionStorage.flightJoin);}catch{}
  const panel=createCrewPanel(()=>{
    if(ready && socket.readyState===1)send({type:'leave'});
    done=true;
    socket?.close();
    sessionStorage.removeItem('flightJoin');
    location.replace('crew.html');
  });
  let match=null;
  const hud=createMatchHud(packet=>{if(ready && socket?.readyState===1)send(packet);});
  const beacon=createSignalBeacon(T,scene,world);
  const history=[],peers=new Map(),pool=[];
  let socket,id,ready=false,done=false,seq=0,epoch=0,retries=0,timer;
  let offset=0,lastMessage=0,lastFrame=0,rtt=0,jitter=0,lastDraw=0;
  const metrics={tx:0,rx:0,acks:0,error:0,corrections:0,resumes:0};
  const time=()=>performance.now()+offset;
  function send(packet){
    const text=JSON.stringify(packet);
    metrics.tx+=text.length;
    socket.send(text);
  }
  function input(dt){
    if(!ready||dt<=0 || match?.phase==='countdown' || match?.phase==='results')return;
    if(socket.readyState!==1 || socket.bufferedAmount>16384 || history.length>=300){
      socket.close();
      return;
    }
    const command={type:'input',seq:++seq,dt,mask:flightControls.mask(flight),interact:lab.intercepting()};
    send(command);
    flight.advance(dt);
    const {x,depth,altitude,heading,speed}=flight.state;
    history.push({command,x,depth,altitude,heading,speed,reserve:flight.state.flow.reserve});
  }
  function reset(){
    if(!ready || socket.readyState!==1)return false;
    if(match && match.phase!=='practice')return false;
    send({type:'reset'});
    ready=false;
    history.length=0;
    epoch++;
    return true;
  }
  function reconcile(p){
    if(p.epoch<epoch)return;
    if(p.epoch>epoch){
      history.length=0;
      epoch=p.epoch;
      ready=false;
    }
    if(!ready){
      flight.restore(p.pose);
      ready=true;
      return;
    }
    let ack;
    while(history.length && history[0].command.seq<=p.seq)ack=history.shift();
    if(!ack)return;
    const a=p.pose;
    const error=Math.hypot(a.x-ack.x,a.depth-ack.depth,a.altitude-ack.altitude);
    metrics.acks++;
    metrics.error=Math.max(metrics.error,error);
    if(error<.1 && Math.abs(a.heading-ack.heading)<.001 && Math.abs(a.speed-ack.speed)<.05 && Math.abs(a.reserve-ack.reserve)<.02)return;
    metrics.corrections++;
    const held=flightControls.mask(flight);
    flight.restore(a);
    for(const item of history){
      flightControls.apply(flight,item.command.mask);
      flight.advance(item.command.dt);
      const {x,depth,altitude,heading,speed}=flight.state;
      Object.assign(item,{x,depth,altitude,heading,speed,reserve:flight.state.flow.reserve});
    }
    flightControls.apply(flight,held);
  }

  function remove(key,peer){
    peers.delete(key);
    if(peer.model){
      peer.model.hide();
      pool.push(peer.model);
    }
  }
  function frame(msg){
    const now=performance.now();
    if(lastFrame)jitter+=.12*(Math.min(150,Math.abs(now-lastFrame-50))-jitter);
    lastFrame=now;
    panel.connected(join.code,msg.players.length);
    match=msg.match;
    hud.update(match,id);
    navigation.signal(match);
    for(const [key,peer] of peers)if(!msg.players.some(p=>p.id===key))remove(key,peer);
    for(const p of msg.players){
      if(p.id===id){reconcile(p);continue;}
      let peer=peers.get(p.id);
      if(!peer){
        peer={name:p.name,samples:[],pose:p.pose};
        peers.set(p.id,peer);
      }
      peer.id=p.id;
      peer.carrier=match?.carrier===p.id;
      peer.stale=!!p.stale;
      if(p.stale){
        peer.samples.length=0;
        peer.pose=p.pose;
        peer.model?.hide();
        continue;
      }
      const q=peer.samples;
      if(peer.epoch!==p.epoch || (q.length && msg.now-q.at(-1).t>450)){
        q.length=0;
        peer.epoch=p.epoch;
        peer.model?.craft.resetThrust();
      }
      const prior=q.at(-1);
      if(prior?.seq===p.seq){
        // A paused pilot must not drift beyond their last position.
        prior.hold=true;
        continue;
      }
      q.push({t:p.at,pose:p.pose,seq:p.seq});
      if(q.length>12)q.shift();
    }
    if(navigation.open)for(const peer of peers.values())if(!peer.stale)peer.pose=peer.samples.at(-1).pose;
    navigation.refresh();
  }
  function stop(message){
    done=true;
    socket?.close();
    panel.error(message);
  }
  function connect(){
    if(!join?.name || !/^https?:$/.test(location.protocol))return stop('Open Private Room from the flight server.');
    const ws=socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/flight');
    lastMessage=performance.now();
    ws.onopen=()=>ws===socket && !done && send({type:'join',v:3,mode:join.mode,duration:join.duration,limit:join.limit,name:join.name,code:join.code,token:join.token});
    ws.onmessage=event=>{
      if(ws!==socket || done)return;
      const msg=JSON.parse(event.data),now=performance.now();
      lastMessage=now;
      metrics.rx+=event.data.length;
      if(msg.type==='error')return stop(msg.message);
      if(msg.type==='notice')return FlightInterface.notice(msg.message);
      if(msg.type==='welcome'){
        if(msg.seed!==658)return stop('World version mismatch. Refresh the game.');
        if(join.token)metrics.resumes++;
        Object.assign(join,{code:msg.code,token:msg.token});
        sessionStorage.flightJoin=JSON.stringify(join);
        id=msg.id;
        seq=msg.seq;
        epoch=msg.epoch;
        offset=msg.now-now;
        lastFrame=retries=0;
        flight.restore(msg.pose);
        ready=true;
        send({type:'ping',sent:now});
      }else if(msg.type==='pong'){
        const round=now-msg.sent;
        if(round<1500){
          offset+=(msg.now+round/2-now-offset)*(rtt ? .2 : 1);
          rtt=round;
        }
      }else if(msg.type==='frame')frame(msg);
    };
    ws.onclose=()=>disconnect(ws);
  }
  function disconnect(ws){
    if(ws!==socket)return;
    socket=null;
    ready=false;
    history.length=0;
    lab.release();
    match=null;hud.disconnect();navigation.signal(null);
    for(const [key,p] of peers)remove(key,p);
    if(done)return;
    if(++retries>10)return stop('Connection lost. Return to Private Room to try again.');
    panel.status('Reconnecting…');
    timer=setTimeout(connect,Math.min(3000,250*2**retries));

  }
  const heartbeat=setInterval(()=>{
    if(done||!socket)return;
    const now=performance.now();
    if(now-lastMessage>4500){
      // A half-open TCP socket may take longer than the seat lease to
      // acknowledge close. Detach it immediately and ignore stale events.
      socket.close();
      disconnect(socket);
    }else if(ready && socket.readyState===1)send({type:'ping',sent:now});
  },1500);
  window.addEventListener('pagehide',()=>{
    done=true;
    clearInterval(heartbeat);
    clearTimeout(timer);
    socket?.close();
  });
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  const cues=pilotAwareness(T,camera,world,lab);
  lab.connect({input,reset,syncZoom:cues.syncZoom,carrying:()=>!!id && match?.carrier===id});
  connect();

  function draw(){
    const now=time(),dt=Math.max(.001,Math.min(.1,(now-lastDraw)/1000));
    lastDraw=now;
    // Ease the delay itself. RTT fluctuations must not reverse playback.
    const target=now-85-Math.min(130,jitter*2+rtt*.5);
    camera.updateMatrixWorld();
    cues.begin();
    beacon.draw(match,now/1000);
    if(match?.target){
      const t=match.target;
      const z=world.distance-world.offset-t.depth;
      cues.place({name:t.name,objective:match.carrier?'run-destination':'pickup'},t,z,
        Math.hypot(camera.position.x-t.x,camera.position.y-t.altitude,camera.position.z-z),now);
    }
    for(const peer of peers.values()){
      const elapsed=target-(peer.cursor??target);
      peer.cursor=elapsed>300?target:(peer.cursor??target)+Math.max(0,Math.min(1.18*dt*1000,elapsed));
      const p=peer.pose=peer.stale?peer.pose:samplePilot(peer.samples,peer.cursor);
      const z=world.distance-world.offset-p.depth;
      const range=Math.hypot(camera.position.x-p.x,camera.position.y-p.altitude,camera.position.z-z);
      cues.place(peer,p,z,range,now);
      if(peer.stale)continue;
      if(range>1150){peer.model?.hide();continue;}
      if(!peer.model){
        peer.model=pool.pop()||pilotModel(T,scene,weather);
        peer.model.craft.resetThrust();
      }
      peer.model.show(p,z,range,dt,camera,peer.carrier);
    }
    cues.end();
  }
  const pilots=()=>Array.from(peers.values(),peer=>({id:peer.id,stale:peer.stale,carrier:peer.carrier,name:peer.name,...peer.pose}));
  navigation.track(pilots);
  return {draw,seconds:()=>time()/1000,stats:()=>({match,id,markers:cues.stats(),...metrics,seq,ready,rtt,jitter,epoch,pilots:pilots()})};
}

// Buffered world-space samples survive origin changes. Wrap heading on
// the short arc. Coast at most 65 ms if a packet misses the buffer.
function samplePilot(q,t){
  while(q.length>1 && q[1].t<=t)q.shift();
  const {pose:a,t:start}=q[0],b=q[1]?.pose;
  if(t<=start || (!b && q[0].hold))return a;
  const p={...a};
  if(!b){
    const h=a.recovery?0:Math.min(.065,(t-start)/1000);
    p.x+=a.vx*h;
    p.depth-=a.vz*h;
    p.altitude+=a.verticalSpeed*h;
    p.heading+=a.turn*h;
  }else{
    const k=(t-start)/(q[1].t-start);
    for(const key of flightControls.fields)if(key!=='reverse')p[key]+=(b[key]-a[key])*k;
    const angle=b.heading-a.heading;
    p.heading=a.heading+k*Math.atan2(Math.sin(angle),Math.cos(angle));
  }
  return p;
}

function pilotModel(T,scene,weather){
  const craft=createAfterlightVehicle(T,weather),input=labDefaults(true);
  craft.installSignals();
  const audio=AfterlightAudio.peer();
  scene.add(craft);
  function show(p,z,d,dt,camera,carrying){
    craft.position.set(p.x,p.altitude,z);
    craft.rotation.set(p.pitch,p.heading,p.bank,'YXZ');
    craft.visible=true;
    Object.assign(input,p,{carrying,throttle:Math.max(p.throttle,p.boostThrust),rear:1-.75*p.impact});
    craft.setThrust(p.speed,0,p.hover,p.impact,dt,input);
    const right=camera.matrixWorld.elements,v=camera.position;
    const pan=((p.x-v.x)*right[0]+(p.altitude-v.y)*right[1]+(z-v.z)*right[2])/Math.max(d,1);
    audio(d,pan,p.speed,input.throttle);
  }
  return {craft,show,hide(){craft.visible=false;audio(Infinity,0,0,0);}};
}

// Project in camera space, including free look and roll. For a rear
// contact the horizontal bearing continues around the sides, never mirrors.
function pilotBearing(x,y,z,w,h,fov){
  const focal=h/(2*Math.tan(fov*Math.PI/360));
  const front=z<-.01;
  const u=front?x*focal/-z:0,v=front?-y*focal/-z:0;
  const rx=w*.5-Math.min(95,w*.24),ry=h*.5-Math.min(106,h*.27);
  if(front && Math.abs(u)<rx && Math.abs(v)<ry)
    return {x:w/2+u,y:h/2+v,edge:false};
  let dx=x,dy=-y;
  if(!front){
    // Directly aft belongs at the bottom. Preserve overhead/underpass cues.
    if(Math.hypot(x,y)<z*.2)dy+=z*.3;
    if(Math.abs(dx)+Math.abs(dy)<.01)dy=1;
  }
  const k=1/Math.max(Math.abs(dx)/rx,Math.abs(dy)/ry);
  return {x:w/2+dx*k,y:h/2+dy*k,edge:true,rear:!front,angle:Math.atan2(dy,dx)};
}

// Visual occlusion only. This is a local camera ray, never an interception
// decision. Trace the streamed collision proxies, including tapered towers.
function pilotSight(T,world){
  const eye=new T.Vector3(),ray=new T.Vector3(),delta=new T.Vector3();
  function clips(box){
    delta.subVectors(eye,box.center);
    let lo=0,hi=1;
    for(let i=0;i<3;i++){
      const d=ray.dot(box.axes[i]),o=delta.dot(box.axes[i]),r=box.half[i];
      if(Math.abs(d)<1e-7){if(Math.abs(o)>r)return false;continue;}
      const a=(-r-o)/d,b=(r-o)/d;
      lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
      if(lo>hi)return false;
    }
    if(!box.profile)return true;
    for(const part of flightPlanes(T,box)){
      let start=lo,end=hi;
      for(const {n,limit} of part){
        const d=ray.dot(n),gap=limit-delta.dot(n);
        if(Math.abs(d)<1e-7){if(gap<0){end=-1;break;}}
        else if(d>0)end=Math.min(end,gap/d);
        else start=Math.max(start,gap/d);
      }
      if(start<=end)return true;
    }
    return false;
  }
  return (camera,p)=>{
    eye.copy(camera.position);eye.z-=world.distance-world.offset;
    ray.set(p.x,p.altitude,-p.depth).sub(eye);
    for(const {data,id} of world.slots){
      const reach=data.extent??270;
      const cx=data.column*480,cz=-id*480-240;
      if(cx+reach<Math.min(eye.x,p.x)||cx-reach>Math.max(eye.x,p.x)||
         cz+reach<Math.min(eye.z,-p.depth)||cz-reach>Math.max(eye.z,-p.depth))continue;
      for(const b of data.resolveSolids())if(clips(b))return false;
      if(data.relief && Math.min(eye.y,p.altitude)<0){
        const {x,z,p:mesh}=data.relief;
        const steps=Math.ceil(ray.length()/10);
        for(let i=1;i<steps;i++){
          const u=(eye.x+ray.x*i/steps-x)/40,v=(z-eye.z-ray.z*i/steps)/40;
          if(u<0||v<0||u>=12||v>=12)continue;
          const a=Math.floor(u),b=Math.floor(v),k=b*13+a,f=u-a,g=v-b;
          const height=mesh.getY(k+1)*f+mesh.getY(k+13)*g+
            (f+g<1?mesh.getY(k)*(1-f-g):(mesh.getY(k+14)-mesh.getY(k+1)-mesh.getY(k+13))*(f+g-1));
          if(eye.y+ray.y*i/steps<height)return false;
        }
      }
    }
    return true;
  };
}

function pilotAwareness(T,camera,world,lab){
  const root=document.createElement('div'),dev=document.createElement('div');
  root.id='pilot-guides';root.setAttribute('aria-hidden','true');
  document.body.append(root);
  dev.id='guide-tuning';
  document.getElementById('dev-page').prepend(dev);
  const tune={size:14,inset:0,range:575};
  function slider(label,target,key,min,max,step=1){
    const row=document.createElement('label'),el=document.createElement('input'),out=document.createElement('output');
    Object.assign(el,{type:'range',min,max,step,value:target[key]});
    el.oninput=()=>{target[key]=Number(el.value);out.value=el.value;};
    el.oninput();row.append(label,el,out);dev.append(row);
    return ()=>{el.value=out.value=target[key];};
  }
  slider('Pilot text · px',tune,'size',11,18);
  slider('Edge inset · px',tune,'inset',0,65);
  slider('Sight range · m',tune,'range',120,575);
  slider('Chase FOV',lab.cameraTune.views[6],'fov',42,66);
  const syncZoom=slider('Chase arm',lab.cameraTune.views[6],'distance',14,55,.1);
  slider('Chase lag',lab.cameraTune,'lag',0,.4,.01);
  slider('Look gain',lab.cameraTune,'lookGain',.5,2,.05);
  slider('Recenter',lab.cameraTune,'returnRate',2,9,.5);
  slider('Canopy FOV',lab.cameraTune,'cockpitFov',60,83);
  const local=new T.Vector3(),visible=pilotSight(T,world),pool=[],placed=[];
  const units=AfterlightWorld.manualTravelScale;
  function marker(){
    const el=document.createElement('div');
    el.innerHTML='<i></i><span><b></b><small></small></span><em></em>';
    root.append(el);
    return {el,pin:el.firstChild,line:el.lastChild,label:el.children[1],name:el.querySelector('b'),info:el.querySelector('small')};
  }
  function place(peer,p,z,d,now){
    const self=lab.flight.state,w=innerWidth,h=innerHeight;
    const range=Math.hypot(self.x-p.x,self.depth-p.depth,self.altitude-p.altitude)/units;
    const height=Math.round((p.altitude-self.altitude)/units);
    local.set(p.x,p.altitude,z).applyMatrix4(camera.matrixWorldInverse);
    const a=pilotBearing(local.x,local.y,local.z,w,h,camera.fov);
    const remote=!!peer.objective || peer.stale || range>tune.range || d>1150;
    if(!remote && !a.edge && (!peer.tested || now-peer.tested>85)){
      peer.clear=visible(camera,p);peer.tested=now;
    }
    const covered=!remote&&!a.edge && peer.clear===false;
    const index=placed.length,m=pool[index]??=marker();
    const size=Math.min(tune.size,w<600?12:18);
    const distance=range<1000?Math.round(range)+' m':(range/1000).toFixed(2)+' km';
    const info=(peer.stale?'LAST · ':peer.carrier?'◆ ':'')+(covered?'COVER · ':'')+(a.rear?'AFT · ':'')+distance+(Math.abs(height)>5?'  '+(height>0?'↑':'↓')+Math.abs(height)+' m':'');
    const width=Math.min(w*.45,Math.max(92,peer.name.length*size*.75+18,info.length*size*.46+18));
    const x=a.x,y=a.y;
    const margin=width/2+10;
    let u=x,v=y;
    if(a.edge){
      const k=1-tune.inset/Math.max(w,h)*2;
      u=w/2+(u-w/2)*k;v=h/2+(v-h/2)*k;
      if(u<w*.24 && v<Math.min(h*.51,260))u=Math.min(235,w*.31);
    }else{
      const lift=Math.min(h*.25,Math.max(42,30+1.9*h/Math.max(1,-local.z)));
      v=y-lift>66?y-lift:y+lift;
    }
    u=Math.max(margin,Math.min(w-margin,u));
    const base=Math.min(h-80,Math.max(80,v));
    v=base;
    for(const dy of [0,-52,52,-104,104,-156,156]){
      if(base+dy<61 || base+dy>h-65)continue;
      if(!a.edge && Math.abs(base+dy-y)<38)continue;
      if(placed.some(b=>!b.edge && Math.abs(u-b.x)<width/2+22 && Math.abs(base+dy-b.y)<40))continue;
      if(placed.some(b=>Math.abs(u-b.u)<(width+b.width)/2+5 && Math.abs(base+dy-b.v)<49))continue;
      v=base+dy;break;
    }
    placed.push({name:peer.name,x,y,u,v,width,range,height,edge:a.edge,rear:!!a.rear,covered,remote});
    m.el.hidden=false;
    m.el.className=a.edge?'edge':covered?'covered':remote?'remote':'direct';
    if(peer.objective)m.el.classList.add(peer.objective);
    if(peer.carrier)m.el.classList.add(peer.stale?'stale':'carrier');
    m.el.style.transform='translate3d('+u+'px,'+v+'px,0)';
    m.label.style.maxWidth=width+'px';
    m.label.style.fontSize=size+'px';
    if(m.name.textContent!==peer.name)m.name.textContent=peer.name;
    if(m.info.textContent!==info)m.info.textContent=info;
    const cos=Math.cos(a.angle||0),sin=Math.sin(a.angle||0);
    const dx=a.edge?cos*Math.min((width/2+7)/Math.max(.001,Math.abs(cos)),29/Math.max(.001,Math.abs(sin))):x-u;
    const dy=a.edge?sin*Math.min((width/2+7)/Math.max(.001,Math.abs(cos)),29/Math.max(.001,Math.abs(sin))):y-v;
    m.pin.style.transform='translate('+dx+'px,'+dy+'px) rotate('+(a.edge?a.angle:0)+'rad)';
    const length=Math.hypot(dx,dy);
    m.line.hidden=a.edge || length<62;
    if(!m.line.hidden){
      m.line.style.width=(length-44)+'px';
      m.line.style.transform='rotate('+Math.atan2(dy,dx)+'rad) translateX(23px)';
    }
    m.pin.hidden=!a.edge && (peer.objective?d<450:!covered && !remote && d<105);
    if(peer.objective && !a.edge && d<p.radius*2.3)m.el.hidden=true;
  }
  return {syncZoom,begin(){placed.length=0;},place,end(){
    for(let i=placed.length;i<pool.length;i++)pool[i].el.hidden=true;
  },stats:()=>placed.slice()};
}
