'use strict';

// Absolute coordinates use Three's -Z forward. Only rendering uses a rebased Z.
function explorationCollider(T,geometry,matrix,section){
  if(!geometry.boundingBox)geometry.computeBoundingBox();
  const center=geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(matrix);
  center.z-=section*AfterlightWorld.length;
  const size=geometry.boundingBox.getSize(new T.Vector3());
  const rotation=new T.Matrix4().extractRotation(matrix);
  const axes=[0,1,2].map(i=>new T.Vector3().setFromMatrixColumn(rotation,i));
  const half=size.multiply(new T.Vector3().setFromMatrixScale(matrix)).multiplyScalar(.5);
  const bounds=geometry.boundingBox.clone().applyMatrix4(matrix);
  bounds.min.z-=section*AfterlightWorld.length;
  bounds.max.z-=section*AfterlightWorld.length;
  const loft=geometry.userData.loft;
  if(loft){
    center.setFromMatrixPosition(matrix);
    center.z-=section*AfterlightWorld.length;
    half.setFromMatrixScale(matrix).multiplyScalar(.5);
  }
  const drum=geometry.type==='CylinderGeometry' && geometry.parameters.radialSegments===24;
  return {center,axes,half:half.toArray(),bounds,
    profile:loft?.levels || (drum?[[0,1],[1,1]]:null),round:loft?.round?20:drum?24:0};
}

function explorationFlight(T,world,config,emit=()=>{}){
  const held=new Set(),state={};
  const scale=AfterlightWorld.manualTravelScale;
  const position=new T.Vector3(), velocity=new T.Vector3(), prior=new T.Vector3();
  const offset=new T.Vector3(), ray=new T.Vector3(), cacheCenter=new T.Vector3();
  const nearby=[];
  const flow=world.stream?createFlightFlow(world,config,state,position,velocity,held,emit):null;
  const collision=flightContacts(T,position,velocity,nearby,state,config,event=>{
    flow?.contact(event);
    emit(event);
  });
  let builds=-1;
  const rad=Math.PI/180;
  const start=world.distance;
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  const damp=(a,b,rate,h)=>a+(b-a)*(1-Math.exp(-rate*h));
  let arm=1, accumulator=0, stopped=0;
  function refresh(){
    if(builds===world.builds && cacheCenter.distanceToSquared(position)<16*16)return;
    builds=world.builds;
    nearby.length=0;
    cacheCenter.copy(position);
    for(const {data} of world.slots){
      const reach=(data.extent??270)+112;
      if(world.stream && (Math.abs(data.column*480-position.x)>reach ||
        Math.abs(data.position.z-240-(position.z+world.distance-world.offset))>reach))continue;
      data.collectTerrain?.(data.relief,position,nearby);
      for(const box of data.resolveSolids?.()??data.solids){
        if(box.bounds.distanceToPoint(position)<108)nearby.push(box);
      }
    }
  }
  function reset(){
    held.clear();
    collision.reset();
    flow?.reset();
    world.seek(start);
    const p=world.point(14);
    position.set(p.x,p.y-2.35,-start-14);
    velocity.set(0,0,0);
    world.stream?.(position,velocity,true);
    accumulator=0;
    arm=1;
    stopped=0;
    cacheCenter.set(Infinity,0,0);
    refresh();
    Object.assign(state,{reverse:false,speed:0,travelSpeed:0,trip:0,throttle:0,braking:0,acceleration:0,
      heading:world.plan?.startHeading??Math.atan2(p.x-world.point(784).x,770),turn:0,bank:0,pitch:0,yaw:0,hover:0,
      x:position.x,depth:-position.z,haze:0,motion:0,sideSpeed:0,boostFlash:0,boostThrust:0,boundary:0,altitude:position.y,verticalSpeed:0});
  }
  reset();

  function boundary(){
    if(world.plan){
      const {origin,radius}=world.plan;
      const r=Math.hypot(position.x,position.z+origin)||1;
      const x=position.x/r,z=(position.z+origin)/r;
      // Only soften outward motion. A tangential pass or inward turn stays free.
      const excess=Math.max(0,r-radius);
      position.x-=x*excess;
      position.z-=z*excess;
      const outward=Math.max(0,x*velocity.x+z*velocity.z-.84*Math.max(0,radius-r));
      velocity.x-=x*outward;
      velocity.z-=z*outward;
    }
    // Keep the entire camera arm within loaded city blocks, even in reverse.
    for(const [axis,low,high] of limits){
      position[axis]=clamp(position[axis],low,high);
      const rate=world.stream ? (axis==='y'?1.4:.84) : 3;
      // The grid has a solid deck. Let the hull reach it before the hard failsafe.
      const down=world.stream && axis==='y'?-Infinity:-rate*(position[axis]-low);
      velocity[axis]=clamp(velocity[axis],down,rate*(high-position[axis]));
    }
  }
  const limits=world.limits ?? [['x',-360,360],['y',-145,350],['z',-Infinity,-1000]];
  function integrate(h){
    const stop=held.has(' ');
    const back=!stop && held.has('s'),forward=!stop && held.has('w');
    const steer=Number(held.has('d'))-Number(held.has('a'));
    const lift=stop?0:Number(held.has('e'))-Number(held.has('q'));
    const speed=Math.hypot(velocity.x,velocity.z)/scale;
    // Grip aims at the tail only after the horizontal motion has stopped.
    // Vertical flight, wall sliding and collision impulses don't select gears.
    const request=world.plan && back && !forward && !state.recovery;
    stopped=request && speed<.001?stopped+h:0;
    if(speed<.001 && (state.reverse?!request:stopped>=.18)){
      state.reverse=!state.reverse;
      state.throttle=state.braking=0;
    }
    const reverse=state.reverse;
    const brake=stop || (reverse?forward:back);
    const gas=!state.recovery && (reverse?back&&!forward:forward&&!back);
    const ratio=speed/config.maxSpeed;
    state.throttle=stop?0:damp(state.throttle,Number(gas),gas?config.rise:brake?12:config.fall,h);
    state.braking=damp(state.braking,Number(brake),stop?18:11,h);
    const rate=config.turnRate*rad/(1+ratio*config.turnFalloff);
    state.turn=damp(state.turn,-steer*rate,config.turnResponse*(steer?1:1.3),h);
    state.heading+=state.turn*h;
    const sin=Math.sin(state.heading),cos=Math.cos(state.heading);
    state.heading=Math.atan2(sin,cos);
    const grip=config.grip+config.assist*4;
    // Rotate the velocity towards the nose without losing speed on each tick.
    const course=Math.atan2(-velocity.x,-velocity.z);
    const error=state.heading+(reverse?Math.PI:0)-course;
    const bearing=course+Math.atan2(Math.sin(error),Math.cos(error))*(1-Math.exp(-grip*h));
    const drag=reverse?(gas?0:9):config.coast*speed*(1-config.assist);
    const rolling=Math.max(0,speed-h*(drag+state.braking*(stop?config.airBrake:config.brake)));
    const surge=flow?.thrust(h,!state.recovery&&!reverse,brake||reverse) || 0;
    const limit=Math.min(150,config.maxSpeed*config.boostRatio);
    // Blend toward the burst ceiling, bleed excess even after W is released.
    const boost=surge*38*clamp((limit-speed)/18,0,1);
    const excess=Math.max(0,speed-config.maxSpeed);
    // The short reverse envelope stops on release, even at full cruise assist.
    const reverseLimit=Math.min(18,config.maxSpeed);
    const drive=brake?0:reverse?
      (gas?-Math.min(config.power,11)*state.throttle*(1-(speed/reverseLimit)**2):0):
      config.power*state.throttle*Math.max(0,1-ratio*ratio)*(1+.36*ratio)+boost
        -excess*1.35*(1-surge);
    velocity.x=-scale*(rolling*Math.sin(bearing)+drive*h*sin);
    velocity.z=-scale*(rolling*Math.cos(bearing)+drive*h*cos);
    const climb=lift*config.climbRate;
    const response=lift?config.liftAccel:config.liftAccel*1.35;
    const previousY=velocity.y;
    velocity.y+=stop?clamp(-velocity.y,-response*h,response*h):
      clamp((climb-velocity.y)*6,-response,response)*h;
    prior.copy(position);
    refresh();
    boundary();
    const touched=collision.advance(h);
    boundary();
    world.seek(-position.z-14);
    state.trip+=position.distanceTo(prior)/scale;
    const horizontal=Math.hypot(velocity.x,velocity.z);
    state.speed=velocity.length()/scale;
    state.travelSpeed=state.speed;
    state.acceleration=damp(state.acceleration,clamp((horizontal/scale-speed)/h,-config.brake,config.power),10,h);
    state.sideSpeed=velocity.x*cos-velocity.z*sin;
    state.verticalSpeed=velocity.y;
    state.altitude=position.y;
    flow?.sense(h,prior,touched);
    const lean=state.turn/rate*Math.min(1,.08+speed/58);
    state.bank=damp(state.bank,lean*(reverse?-1:1)*config.banking*rad+state.tumble*.16,config.recovery,h);
    const pitch=Math.atan2(velocity.y,Math.max(35,horizontal));
    state.pitch=damp(state.pitch,(reverse?-1:1)*(clamp(pitch,-.45,.45)-.055*clamp(state.acceleration/config.power,-1,1)),6,h);
    state.hover=damp(state.hover,clamp((velocity.y-previousY)/(h*config.liftAccel)+.4*velocity.y/config.climbRate,-1,1),8,h);
  }
  function advance(dt){
    accumulator+=dt;
    const h=1/240;
    while(accumulator>=h-1e-10){
      integrate(h);
      accumulator-=h;
    }
    if(world.stream){
      world.stream(position,velocity);
      flow.guide();
      state.x=position.x;
      state.depth=-position.z;
      let edge=world.plan?Math.max(0,1-(world.plan.radius-Math.hypot(position.x,position.z+world.plan.origin))/360):0;
      for(const [axis,low,high] of limits){
        const gap=Math.min(position[axis]-low,high-position[axis]);
        edge=Math.max(edge,1-gap/(axis==='y'?82:360));
      }
      state.haze=edge*edge*(3-2*edge);
    }
  }
  // Slab ray test against the same oriented buildings as the hull.
  function cameraArm(camera,craft,dt){
    ray.subVectors(camera.position,craft.position);
    let safe=1;
    for(const box of nearby){
      offset.subVectors(position,box.center);
      let enter=0,exit=safe;
      for(let i=0;i<3;i++){
        const direction=ray.dot(box.axes[i]);
        const origin=offset.dot(box.axes[i]);
        const extent=box.half[i]+1;
        if(Math.abs(direction)<1e-7){
          if(Math.abs(origin)>extent){exit=-1;break;}
          continue;
        }
        const a=(-extent-origin)/direction,b=(extent-origin)/direction;
        enter=Math.max(enter,Math.min(a,b));
        exit=Math.min(exit,Math.max(a,b));
        if(enter>exit)break;
      }
      if(enter>exit)continue;
      if(!box.profile){safe=enter;continue;}
      for(const planes of flightPlanes(T,box)){
        let lo=enter,hi=exit;
        for(const {n,limit} of planes){
          const speed=n.dot(ray),gap=limit+1-n.dot(offset);
          if(Math.abs(speed)<1e-7){if(gap<0){hi=-1;break;}}
          else if(speed>0)hi=Math.min(hi,gap/speed);
          else lo=Math.max(lo,gap/speed);
        }
        if(lo<=hi)safe=Math.min(safe,lo);
      }
    }
    arm=Math.min(safe,damp(arm,1,5,dt));
    camera.position.copy(craft.position).addScaledVector(ray,arm);
    // Keep a compressed camera out of the visible hull when reversing against a wall.
    if(ray.length()*arm<6)craft.visible=false;
  }
  // Keep the fixed-step remainder and actual world velocity for reconnection.
  // Cameras, view preferences and render origins are local to each pilot.
  function snapshot(){
    const out={contact:collision.checkpoint(),vx:velocity.x,vz:velocity.z,accumulator,stopped,reserve:state.flow.reserve};
    for(const k of flightControls.fields)out[k]=state[k];
    return out;
  }
  function restore(p){
    collision.restore(p.contact);
    flow.reset();
    accumulator=p.accumulator;
    stopped=p.stopped;
    state.flow.reserve=p.reserve;
    for(const k of flightControls.fields)state[k]=p[k];
    state.travelSpeed=p.speed;
    position.set(p.x,p.altitude,-p.depth);
    velocity.set(p.vx,p.verticalSpeed,p.vz);
    world.seek(p.depth-14);
    world.stream(position,velocity);
    cacheCenter.set(Infinity,0,0);
    refresh();
    arm=1;
  }
  return {state,held,reset,advance,position,cameraArm,flow,snapshot,restore};
}

const flightControls={
  // Bit 7 remains the Flow preference. Interaction travels separately.
  keys:['w','s','a','d','e','q','shift',' '],
  bits:[1,2,4,8,16,32,64,256],
  fields:'x altitude depth heading pitch bank turn throttle braking reverse speed acceleration hover sideSpeed verticalSpeed boostFlash boostThrust impact tumble kick recovery trip'.split(' '),
  mask(flight){
    let bits=flight.state.flow.enabled?0:128;
    this.keys.forEach((k,i)=>{if(flight.held.has(k))bits|=this.bits[i];});
    return bits;
  },
  apply(flight,bits){
    flight.held.clear();
    this.keys.forEach((k,i)=>{if(bits&this.bits[i])flight.held.add(k);});
    flight.flow.setEnabled(!(bits&128));
  }
};
