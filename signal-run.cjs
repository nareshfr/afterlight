'use strict';

// Scene units are half metres. Time here is monotonic server milliseconds.
const {createDistribution,dist}=require('./signal-distribution.cjs');
const {createScoring,tuning,rules}=require('./signal-scoring.cjs');

// First entry along the swept segment, including a pilot already inside.
function entry(a,b,s){
  const x=b.x-a.x,y=b.altitude-a.altitude,z=b.depth-a.depth;
  const u=s.x-a.x,v=s.altitude-a.altitude,w=s.depth-a.depth;
  const c=u*u+v*v+w*w-s.radius*s.radius;
  if(c<=0)return 0;
  const l=x*x+y*y+z*z,d=x*u+y*v+z*w;
  if(d<=0 || d*d<l*c)return Infinity;
  const t=(d-Math.sqrt(d*d-l*c))/l;
  return t<=1?t:Infinity;
}

function createRun(options={}){
  const cfg={mode:'run',...tuning,...options};
  const draw=createDistribution(cfg),score=createScoring(cfg),instructions=rules(cfg);
  const dead=cfg.mode==='dead',rush=cfg.mode==='rush';
  const overtime=cfg.mode==='run'?'Next delivery wins':'Next point wins';
  let phase='practice',end=0,carrier=null,protectedUntil=0,expires=0;
  let event=null,serial=0,round=0,winner=null,previous=0,revision=cfg.revision||0;
  let locks=[],roster=[],lastKnown=new Map(),pickup=null,receiver=null;
  const active=()=>phase==='live'||phase==='overtime';
  const frozen=()=>phase==='countdown'||phase==='results';
  const announce=(kind,text)=>{event={kind,text,seq:++serial};};
  function clear(){
    carrier=null;locks=[];lastKnown.clear();
    for(const a of roster){a.lock=null;a.status='';}
  }
  function possess(p,now,steal=false){
    clear();
    carrier=p;
    protectedUntil=steal?now+cfg.shield:0;
    expires=now+(dead?cfg.relay:cfg.charge);
    score.take(roster,p,receiver,steal,now);
  }
  function nextLeg(field,opening=false){
    clear();
    score.leg(roster);
    pickup=opening?draw.opening():draw.pickup(field);
    receiver=dead?null:draw.receiver(pickup);
  }
  function practice(online=[]){
    phase='practice';winner=null;clear();revision++;
    for(const p of [...roster,...online])Object.assign(p,{score:0,eligible:false,ready:false});
    roster=[];
    announce('cancel','Returned to practice');
  }
  function vote(p,value){
    if(cfg.mode!=='free'&&(phase==='practice'||phase==='results'))p.ready=value;
  }
  function drop(text){
    // Keep progress and pursuit limits on restoration. Otherwise two pilots
    // could repeatedly time out the signal to farm the same approach.
    const field=roster.filter(p=>p.eligible&&p.current);
    pickup=draw.pickup(field,receiver);
    clear();announce('drop',text);
  }
  function leave(p){
    p.ready=false;p.lock=null;p.interact=false;
    lastKnown.delete(p);
    if(p===carrier)drop('Carrier left · Signal restored');
  }
  function finish(p){
    phase='results';winner=p?.id??null;clear();revision++;
    for(const a of roster){
      a.pilot.park?.();
      a.epoch++;
    }
    announce('results',p?p.name+' wins':'Draw');
  }
  function target(){return active()||phase==='countdown'?(carrier?receiver:pickup):null;}
  function tick(now,online){
    if(cfg.mode==='free')return;
    const dt=Math.max(0,Math.min(100,now-previous));
    previous=now;
    if(phase==='practice'||phase==='results'){
      if(online.length<2 || !online.every(p=>p.ready))return;
      roster=online.slice();round++;revision++;winner=null;
      roster.forEach((p,i)=>{
        p.pilot.launch((i+round)%roster.length);
        p.epoch++;p.sampleTime=now;score.reset(p);
        Object.assign(p,{eligible:true,ready:false,interact:false,lock:null});
      });
      nextLeg(roster,true);
      phase='countdown';end=now+cfg.countdown;
      announce('countdown','Race to '+pickup.name);
      return;
    }
    const field=online.filter(p=>roster.includes(p)&&p.eligible);
    if(field.length<2){
      if(phase==='overtime'&&field.length===1&&online.filter(p=>roster.includes(p)).length>=2)finish(field[0]);
      else practice(online);
      return;
    }
    if(phase==='countdown'){
      if(now<end)return;
      phase='live';end=now+cfg.duration;
      announce('start','Signal online');
    }
    if(now>=end){
      if(phase==='overtime')return finish(null);
      const high=Math.max(...field.map(p=>p.score));
      for(const p of roster)p.eligible=field.includes(p)&&p.score===high;
      const leaders=field.filter(p=>p.eligible);
      if(leaders.length===1)return finish(leaders[0]);
      phase='overtime';end=now+cfg.extraTime;
      if(carrier&&!carrier.eligible)nextLeg(leaders);
      locks=locks.filter(l=>leaders.some(p=>p.id===l.id));
      announce('overtime',overtime);
      return;
    }
    play(now,field,dt);
    if(phase==='overtime'){
      const high=Math.max(...field.map(p=>p.score));
      const leaders=field.filter(p=>p.score===high);
      if(leaders.length===1)finish(leaders[0]);
    }
  }
  function play(now,field,dt){
    const station=target();
    const fresh=p=>now-p.lastInput<300 && !p.current.recovery;
    if(!carrier){
      let first=null,best=Infinity;
      for(const p of field){
        if(!fresh(p)||p.before?.recovery)continue;
        const t=entry(p.before||p.current,p.current,station);
        if(t<best){first=p;best=t;}
      }
      if(first){
        possess(first,now);
        announce('pickup',first.name+' acquired the signal');
      }
      return;
    }
    if(!field.includes(carrier)||carrier.current.recovery||now-carrier.lastInput>1800||now>=expires){
      drop(now>=expires?(dead?'Signal relocated':'Signal expired'):'Signal lost · Reacquire');
      return;
    }
    if(dead){
      if(score.onAir(carrier,now,dt,fresh(carrier)))return drop('Off air · Signal relocated');
    }else if(fresh(carrier)){
      const arrived=entry(carrier.before||carrier.current,carrier.current,station)<=1;
      score.advance(carrier,receiver,arrived,now);
      if(arrived){
        const points=score.deliver(carrier);
        announce('score',carrier.name+' delivered · +'+points);
        nextLeg(field);
        return;
      }
    }
    locks=[];
    let best=null;
    for(const p of field){
      if(p===carrier)continue;
      const a=p.current,b=carrier.current,x=b.x-a.x,z=b.depth-a.depth;
      const forward=z*Math.cos(a.heading)-x*Math.sin(a.heading);
      const distance=dist(a,b)/2;
      const facing=forward>=Math.max(1,Math.hypot(x,z)*.76,Math.abs(b.altitude-a.altitude)*.48);
      const nearby=distance<=cfg.range || (rush && distance<=cfg.pursuitRange);
      const visible=nearby&&facing&&fresh(p)&&p.pilot.sees(b);
      score.chase(p,carrier,visible&&fresh(carrier)&&distance<=cfg.pursuitRange,dt);
      const reason=now<protectedUntil?'Protected':!fresh(p)?'Recovering':
        distance>cfg.range?'Close to '+cfg.range+' m':!facing?'Face carrier':!visible?'Sight blocked':'';
      const holding=!!p.interact && fresh(p);
      if(!holding)p.lock=null;
      else if(!reason){
        const lock=p.lock??={ms:0};
        lock.good=now;
        lock.ms+=Math.min(dt,now-p.heldSince);
        if(lock.ms>=cfg.lock && (!best||lock.ms>best.lock.ms))best=p;
      }else if(p.lock && now-p.lock.good>cfg.grace)p.lock=null;
      locks.push({id:p.id,progress:(p.lock?.ms||0)/cfg.lock,holding,reason});
    }
    if(best){
      possess(best,now,true);
      announce('steal',best.name+' intercepted');
    }
  }
  function state(online,now){
    const results=phase==='results';
    const players=online.map(p=>{
      const playing=roster.includes(p);
      return {id:p.id,name:p.name,ready:!!p.ready,eligible:playing&&!!p.eligible,
        score:playing?p.score:0,status:playing?p.status:'',
        detail:results?(playing?score.detail(p):'Joined late'):undefined};
    });
    // Keep departed contestants in the results without counting them as voters.
    if(results)for(const p of roster)if(!online.includes(p)){
      players.push({id:p.id,name:p.name,score:p.score,offline:true,detail:score.detail(p)});
    }
    return {phase,revision,mode:cfg.mode,duration:cfg.duration/1000,overtime,
      airRadius:active()&&dead?cfg.radius:undefined,
      rules:phase==='practice'||results?instructions:undefined,
      remaining:active()||phase==='countdown'?Math.max(0,end-now)/1000:0,
      players,
      carrier:carrier?.id??null,target:target(),protection:carrier?Math.max(0,protectedUntil-now)/1000:0,
      charge:carrier?(expires-now)/1000:null,locks,event,winner};
  }
  function view(observer,players,now){
    if(!carrier||carrier===observer)return players;
    const range=dist(observer.current,carrier.current);
    // At long range give a periodic radio fix. In town, freeze at last
    // sight rather than transmitting a hidden pose or velocity.
    let fix=lastKnown.get(observer);
    if(range<=1300 && observer.pilot.sees(carrier.current)){
      lastKnown.set(observer,{pose:carrier.current,at:now});
      return players;
    }
    if(!fix || ((dead||range>1300) && now-fix.at>=cfg.fix)){
      fix={pose:carrier.current,at:now};lastKnown.set(observer,fix);
    }
    const {x,depth,altitude}=fix.pose;
    return players.map(p=>p.id===carrier.id?{id:p.id,name:p.name,stale:true,pose:{x,depth,altitude,heading:0}}:p);
  }
  return {tick,view,state,vote,leave,active,frozen,editable:()=>phase==='practice'||phase==='results',get revision(){return revision;},practice(online){if(phase==='results')practice(online);}};
}
module.exports={createRun,entry};
