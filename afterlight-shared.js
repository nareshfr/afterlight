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
    if(!ready||dt<=0)return;
    if(socket.readyState!==1 || socket.bufferedAmount>16384 || history.length>=300){
      socket.close();
      return;
    }
    const command={type:'input',seq:++seq,dt,mask:flightControls.mask(flight)};
    send(command);
    flight.advance(dt);
    const {x,depth,altitude,heading,speed}=flight.state;
    history.push({command,x,depth,altitude,heading,speed,reserve:flight.state.flow.reserve});
  }
  function reset(){
    if(!ready || socket.readyState!==1)return false;
    send({type:'reset'});
    ready=false;
    history.length=0;
    epoch++;
    return true;
  }
  function reconcile(p){
    if(p.epoch!==epoch)return;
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
    for(const [key,peer] of peers)if(!msg.players.some(p=>p.id===key))remove(key,peer);
    for(const p of msg.players){
      if(p.id===id){reconcile(p);continue;}
      let peer=peers.get(p.id);
      if(!peer){
        peer={name:p.name,samples:[],pose:p.pose};
        peers.set(p.id,peer);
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
    if(navigation.open)for(const peer of peers.values())peer.pose=peer.samples.at(-1).pose;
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
    ws.onopen=()=>ws===socket && !done && send({type:'join',v:1,name:join.name,code:join.code,token:join.token});
    ws.onmessage=event=>{
      if(ws!==socket || done)return;
      const msg=JSON.parse(event.data),now=performance.now();
      lastMessage=now;
      metrics.rx+=event.data.length;
      if(msg.type==='error')return stop(msg.message);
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
  lab.connect({input,reset});
  connect();

  function draw(){
    const now=time(),dt=Math.max(.001,Math.min(.1,(now-lastDraw)/1000));
    lastDraw=now;
    // Ease the delay itself. RTT fluctuations must not reverse playback.
    const target=now-85-Math.min(130,jitter*2+rtt*.5);
    camera.updateMatrixWorld();
    for(const peer of peers.values()){
      const elapsed=target-(peer.cursor??target);
      peer.cursor=elapsed>300?target:(peer.cursor??target)+Math.max(0,Math.min(1.18*dt*1000,elapsed));
      const p=peer.pose=samplePilot(peer.samples,peer.cursor);
      const z=world.distance-world.offset-p.depth;
      const range=Math.hypot(camera.position.x-p.x,camera.position.y-p.altitude,camera.position.z-z);
      if(range>1150){peer.model?.hide();continue;}
      if(!peer.model){
        peer.model=pool.pop()||pilotModel(T,scene,weather);
        peer.model.identify(peer.name);
      }
      peer.model.show(p,z,range,dt,camera);
    }
  }
  const pilots=()=>Array.from(peers.values(),peer=>({name:peer.name,...peer.pose}));
  navigation.track(pilots);
  return {draw,seconds:()=>time()/1000,stats:()=>({...metrics,seq,ready,rtt,jitter,epoch,pilots:pilots()})};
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
  const canvas=document.createElement('canvas');
  canvas.width=384;canvas.height=64;
  const c=canvas.getContext('2d'),map=new T.DataTexture(null,384,64,T.RGBAFormat);
  map.flipY=true;
  map.magFilter=map.minFilter=T.LinearFilter;
  map.colorSpace=T.SRGBColorSpace;
  // Depth-tested nameplates disappear behind the city, just like the hull.
  const tag=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,fog:false,toneMapped:false}));
  const audio=AfterlightAudio.peer();
  scene.add(craft,tag);
  function identify(name){
    craft.resetThrust();
    c.clearRect(0,0,384,64);
    c.font='600 34px Geist, sans-serif';
    c.textAlign='center';c.textBaseline='middle';
    c.shadowBlur=8;c.shadowColor='#03121f';
    c.fillStyle='#ffdeac';
    c.fillText(name,192,32,360);
    const pixels=c.getImageData(0,0,384,64).data;
    map.image.data=new Uint8Array(pixels.buffer);
    map.needsUpdate=true;
  }
  function show(p,z,d,dt,camera){
    craft.position.set(p.x,p.altitude,z);
    craft.rotation.set(p.pitch,p.heading,p.bank,'YXZ');
    craft.visible=true;
    Object.assign(input,p,{throttle:Math.max(p.throttle,p.boostThrust),rear:1-.75*p.impact});
    craft.setThrust(p.speed,0,p.hover,p.impact,dt,input);
    tag.visible=d>6 && d<480;
    if(tag.visible){
      const h=d*Math.tan(camera.fov*Math.PI/360)*120/Math.max(480,innerHeight);
      tag.scale.set(h*2.4,h*.4,1);
      tag.quaternion.copy(camera.quaternion);
      tag.position.copy(craft.position);
      tag.position.y+=2.9+h*.42;
      tag.material.opacity=Math.min(1,(480-d)/180);
    }
    const right=camera.matrixWorld.elements,v=camera.position;
    const pan=((p.x-v.x)*right[0]+(p.altitude-v.y)*right[1]+(z-v.z)*right[2])/Math.max(d,1);
    audio(d,pan,p.speed,input.throttle);
  }
  return {craft,show,identify,hide(){craft.visible=tag.visible=false;audio(Infinity,0,0,0);}};
}
