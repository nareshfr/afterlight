'use strict';

// Fixed-step flight rewards. Distances inside the grid use scene units.
// Event clearances and displayed distances use indicated metres.
function createFlightFlow(world,config,state,position,velocity,held,emit){
  const scale=AfterlightWorld.manualTravelScale;
  const capacity=5, linkTime=10;
  const recent=new Map();
  const nearby=[];
  let clock,nextScan,active,corner,previous,armed,lastPass,quiet,spending;
  let enabled=true;
  const inDistrict=()=>world.region==='midnight';
  const flow={best:0,capacity,linkTime};
  function reset(){
    clock=nextScan=quiet=0;
    lastPass=-Infinity;
    active=corner=previous=null;
    armed=true;
    spending=false;
    recent.clear();
    nearby.length=0;
    state.boostFlash=state.boostThrust=0;
    Object.assign(flow,{reserve:0,chain:0,left:0,passes:0,active:false,feedback:'',show:0,
      target:null,elapsed:0,enabled,inside:inDistrict()});
    state.flow=flow;
  }
  function setEnabled(on){
    if(enabled===on)return;
    enabled=on;
    reset();
  }
  function available(id){return (recent.get(id)??-Infinity)<clock-30;}
  function changed(side){
    if(!previous)return true;
    return side!==previous.side ||
      Math.abs(previous.height-position.y)>40 ||
      Math.abs((position.x-previous.x)*Math.cos(previous.heading)-
               (position.z-previous.z)*Math.sin(previous.heading))>36 ||
      Math.cos(state.heading-previous.heading)<.82;
  }
  function earn(id,side,gap,speed){
    if(!enabled || !inDistrict() || quiet || !available(id) || clock-lastPass<.6 || !changed(side))return;
    for(const [key,t] of recent)if(clock-t>=30)recent.delete(key);
    recent.set(id,clock);
    lastPass=clock;
    previous={side,x:position.x,z:position.z,height:position.y,heading:state.heading};
    flow.chain++;
    flow.passes++;
    flow.left=linkTime;
    flow.best=Math.max(flow.best,flow.chain);
    const turn=side===null;
    const reward=(turn?1.9:side?1.5:2.2)+.3*Math.min(3,flow.chain-1)+
      (!turn && gap<4?.45:0)+(speed>=85?.35:0);
    flow.reserve=Math.min(capacity,flow.reserve+reward);
    const label=turn?'Banked turn':side>0?'Overpass':side<0?'Underpass':'Close pass';
    flow.feedback=label+'  ·  '+(turn?Math.round(speed*3.6)+' km/h':gap.toFixed(1)+' m');
    flow.show=1.35;
    emit({type:'flow',label,clearance:gap,speed,chain:flow.chain,best:flow.best});
  }
  function contact(event){
    if(!enabled)return;
    if(event.type==='near-miss'){
      // A bridge exit is adjudicated by the full-span sensor below.
      if(!active)earn(event.obstacle,0,event.clearance,event.speed);
    }else if(event.type==='impact'){
      flow.reserve=event.severity==='scrape'?flow.reserve*.65:0;
      state.boostFlash=state.boostThrust=0;
      armed=false;
    }
  }
  function thrust(h,gas,brake){
    if(!enabled)return 0;
    const shift=held.has('shift');
    if(!shift)armed=true;
    const use=shift && inDistrict() && armed && gas && flow.reserve>0 && !quiet && !brake;
    if(use){
      if(!spending)emit({type:'surge'});
      flow.reserve=Math.max(0,flow.reserve-h);
    }
    if(!flow.reserve && shift)armed=false;
    flow.active=spending=use;
    const target=use?1:0;
    state.boostFlash+=(target-state.boostFlash)*(1-Math.exp(-h*(use?10:5)));
    state.boostThrust=use?state.boostFlash:0;
    return state.boostThrust;
  }

  // Enter along a surveyed street (or legacy half-cell lattice),
  // bank inside its junction, then clear a perpendicular exit in motion.
  function senseCorner(prior){
    const step=world.junctionSpacing;
    if(!step || position.y>80 || Math.hypot(velocity.x,velocity.z)<23*scale){
      corner=null;
      return;
    }
    const junction=corner?.junction || world.plan?.junctions.find(j=>
      Math.abs(position.x-j.x)<=88 && Math.abs(position.z-j.z)<=88);
    if(world.plan && !junction)return;
    const x=junction?.x??Math.round(position.x/step)*step,z=junction?.z??Math.round(position.z/step)*step;
    const dx=Math.abs(position.x-x),dz=Math.abs(position.z-z);
    if(!corner){
      if(dx>88 || dz>88)return;
      const fromX=Math.abs(prior.x-x)>88;
      if(!fromX && Math.abs(prior.z-z)<=88)return;
      if((fromX?dz:dx)>30 || Math.abs(velocity[fromX?'z':'x'])>.42*Math.abs(velocity[fromX?'x':'z']))return;
      corner={junction,fromX,start:clock,bank:0};
    }
    corner.bank=Math.max(corner.bank,Math.abs(state.bank));
    if(clock-corner.start>4){corner=null;return;}
    if(dx<=88 && dz<=88)return;
    const {fromX,bank}=corner;
    corner=null;
    if(bank<.25 || (fromX?dx:dz)>30)return;
    if(Math.abs(velocity[fromX?'x':'z'])>.42*Math.abs(velocity[fromX?'z':'x']))return;
    earn('corner:'+x+':'+z,null,null,state.speed);
  }

  // Track a passage from nose entry through tail exit in either direction.
  // Include both the deck and lower trim. Cutting across an end does not count.
  function sense(h,prior,touched){
    if(!enabled)return;
    clock+=h;
    flow.elapsed=clock;
    flow.show=Math.max(0,flow.show-h);
    flow.left=Math.max(0,flow.left-h);
    quiet=Math.max(0,quiet-h);
    if(touched){
      active=corner=previous=null;
      quiet=.5;
      flow.left=flow.show=0;
      flow.active=spending=false;
    }
    // A wait expires the link, but cannot qualify the same straight line again.
    if(!flow.left && flow.chain){
      if(flow.chain>1 && !touched){
        flow.feedback='Linked ×'+flow.chain+'  ·  Best ×'+flow.best;
        flow.show=2;
      }
      flow.chain=0;
    }
    flow.inside=inDistrict();
    if(!flow.inside){
      active=corner=null;
      return;
    }
    if(clock>=nextScan){
      nextScan=clock+.12;
      nearby.length=0;
      for(const slot of world.slots){
        const b=slot.data.span;
        if(b && Math.abs(position.x-b.x)<1280 && Math.abs(position.z-b.z)<1280)nearby.push(b);
      }
    }
    if(quiet || state.recovery)return;
    senseCorner(prior);
    if(!active){
      for(const b of nearby){
        const d=position[b.axis]-b[b.axis],v=velocity[b.axis];
        if(Math.abs(d)>20 || Math.abs(v)<23*scale || !available(b.id))continue;
        if(Math.abs(prior[b.axis]-b[b.axis])<=20 || Math.abs(position[b.across]-b[b.across])>90)continue;
        active={b,sign:Math.sign(v),side:position.y>b.y?1:-1,min:Infinity};
        break;
      }
    }
    if(!active)return;
    const {b,sign,side}=active;
    const dy=side*(position.y-b.y);
    const hull=1.45+Math.abs(Math.sin(state.pitch))*5+Math.abs(Math.sin(state.bank))*2.9;
    const gap=(dy-(side===1?9:12)-hull)/scale;
    if(Math.abs(position[b.across]-b[b.across])>90 || sign*velocity[b.axis]<23*scale ||
       gap<0 || gap>20){active=null;return;}
    active.min=Math.min(active.min,gap);
    if(sign*(position[b.axis]-b[b.axis])>=20){
      if(active.min<=15)earn(b.id,side,active.min,state.speed);
      active=null;
    }
  }
  // Predict using the actual course. Hints describe a vertical band,
  // never automatic steering or a promise of an unobstructed path.
  function guide(){
    flow.target=null;
    if(!enabled || !inDistrict() || quiet || active || state.recovery || state.speed<2)return;
    let nearest=Infinity;
    const horizontal=Math.hypot(velocity.x,velocity.z);
    for(const b of nearby){
      const v=velocity[b.axis],ahead=b[b.axis]-position[b.axis];
      if(Math.abs(v)<Math.max(.8*horizontal,4) || ahead*v<=0 || Math.abs(ahead)>1200 || !available(b.id))continue;
      const t=ahead/v;
      if(t>=nearest || Math.abs(position[b.across]+t*velocity[b.across]-b[b.across])>85)continue;

      nearest=t;
      flow.target=null;
      const height=position.y-b.y;
      let side=height>0?1:-1;
      if(!changed(side))side=-side;
      const centre=b.y+side*(side>0?26:29);
      const delta=centre-position.y;
      const distance=Math.abs(ahead)/scale;
      // Lead the release cue by the climb motor's stopping distance.
      const vy=velocity.y;
      const coast=vy*.20+Math.sign(vy)*Math.max(0,Math.abs(vy)-config.liftAccel*.27)**2/(2*config.liftAccel*1.35);
      const aligned=Math.abs(delta-coast)<11;
      const into=vy*Math.sign(delta);
      const time=Math.max(0,(Math.abs(ahead)-20)/Math.abs(v)-(flow.active?.38:.28));
      const ramp=Math.min(time,Math.max(0,(config.climbRate-into)/config.liftAccel));
      const reach=into*ramp+.5*config.liftAccel*ramp*ramp+config.climbRate*(time-ramp);
      if(Math.abs(ahead)>730 && Math.abs(delta)<80)continue;
      const setup=!aligned && (time<.22 || Math.abs(delta)>reach+10);
      // An unreachable height change calls for early setup, never a
      // last-second instruction to cross through an intervening deck.
      if(setup && (Math.abs(height)<90 || time<.65))continue;
      flow.target={side,aligned,setup,delta:Math.round(delta/scale),distance:Math.round(distance)};
    }
  }
  return {reset,contact,sense,thrust,guide,setEnabled};
}

// One small optical readout for approach, exit and energy. No world overlays.
function mountFlightFlow(flight){
  const f=flight.state.flow;
  const control=document.getElementById('flow-enabled');
  const bestKey='afterlight-midnight-best';
  try{f.best=Math.max(0,parseInt(localStorage.getItem(bestKey),10)||0);}catch{}
  let saved=f.best;
  flight.flow.setEnabled(control.checked);
  control.addEventListener('change',()=>flight.flow.setEnabled(control.checked));
  const hud=document.createElement('div');
  hud.id='flight-flow';
  hud.innerHTML='<div><b></b><span></span></div><i></i><small></small><em></em>';
  document.body.append(hud);
  const [name,readout,bar,detail,receipt]=hud.querySelectorAll('b,span,i,small,em');
  function write(el,value){if(el.textContent!==value)el.textContent=value;}
  return function update(){
    if(f.best>saved){
      saved=f.best;
      try{localStorage.setItem(bestKey,saved);}catch{}
    }
    const t=f.target,charged=f.reserve>0;
    const intro=!f.passes && f.elapsed<10 && flight.state.speed<2 && !t;
    const visible=f.enabled && f.inside && Boolean(intro || t || f.show || charged || f.chain);
    if(hud.hidden===visible)hud.hidden=!visible;
    if(!visible)return;
    const action=t?.aligned?'Hold level':t?.delta>0?'Space ↑':'Ctrl ↓';
    const follow=!t?'':t.setup?(t.delta>0?'Higher line':'Lower line')+'  ·  '+action:
      (t.side>0?'Over':'Under')+' bridge  ·  '+t.distance+' m  /  '+action;
    const chain=f.chain?' ×'+f.chain:'';
    write(name,(f.active?'Surge':'Flow')+chain);
    write(readout,charged?(f.active?'':'W+Shift surge · ')+f.reserve.toFixed(1)+' s':
      !f.chain && f.best?'Best ×'+f.best:'');
    write(detail,follow || (intro?'Skim a bridge or bank into a side street':f.chain?'Change line  ·  '+Math.ceil(f.left)+' s to link':''));
    write(receipt,f.show?f.feedback:'');
    receipt.style.opacity=Math.min(1,f.show*4);
    if(bar.hidden===charged)bar.hidden=!charged;
    if(charged)bar.style.transform='scaleX('+f.reserve/f.capacity+')';
    hud.classList.toggle('surge',f.active);
    hud.classList.toggle('aligned',!!t?.aligned);
  };
}
