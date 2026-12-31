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
  return {center,axes,half:half.toArray(),bounds};
}

function explorationFlight(T,world,config){
  const held=new Set(),state={};
  const scale=AfterlightWorld.manualTravelScale;
  const position=new T.Vector3(), velocity=new T.Vector3(), prior=new T.Vector3();
  const offset=new T.Vector3(), ray=new T.Vector3(), cacheCenter=new T.Vector3();
  const nearby=[];
  const rad=Math.PI/180;
  const start=world.distance;
  const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
  const damp=(a,b,rate,h)=>a+(b-a)*(1-Math.exp(-rate*h));
  let arm=1, accumulator=0;
  function refresh(){
    if(cacheCenter.distanceToSquared(position)<16*16)return;
    nearby.length=0;
    cacheCenter.copy(position);
    for(const {data} of world.slots){
      if(world.stream && (Math.abs(data.column*480-position.x)>400 ||
        Math.abs(data.position.z-240-(position.z+world.distance-world.offset))>400))continue;
      for(const box of data.solids){
        if(box.bounds.distanceToPoint(position)<108)nearby.push(box);
      }
    }
  }
  function reset(){
    held.clear();
    world.seek(start);
    const p=world.point(14);
    position.set(p.x,p.y-2.35,-start-14);
    velocity.set(0,0,0);
    world.stream?.(position,velocity,true);
    accumulator=0;
    arm=1;
    cacheCenter.set(Infinity,0,0);
    refresh();
    Object.assign(state,{speed:0,travelSpeed:0,trip:0,throttle:0,braking:0,acceleration:0,
      heading:Math.atan2(p.x-world.point(784).x,770),turn:0,bank:0,pitch:0,yaw:0,hover:0,
      x:position.x,depth:-position.z,haze:0,motion:0,sideSpeed:0,boostFlash:0,boostThrust:0,boundary:0,altitude:position.y,verticalSpeed:0});
  }
  reset();

  // Keep tangential momentum. Limit only the inward component as a surface
  // approaches, then project any residual penetration out of the padded hull.
  function contacts(){
    for(const box of nearby){
      offset.subVectors(position,box.center);
      let gap=-Infinity, face=0, sign=1;
      for(let i=0;i<3;i++){
        const distance=offset.dot(box.axes[i]);
        const clearance=Math.abs(distance)-box.half[i]-5;
        if(clearance>gap){
          gap=clearance;
          face=i;
          sign=distance<0?-1:1;
        }
      }
      if(gap>36)continue;
      const normal=box.axes[face];
      const inward=-sign*velocity.dot(normal);
      if(inward>0){
        const allowed=Math.max(0,gap)*6;
        if(inward>allowed)velocity.addScaledVector(normal,sign*(inward-allowed));
      }
      if(gap<0)position.addScaledVector(normal,-sign*gap);
    }
    // Keep the entire camera arm within loaded city blocks, even in reverse.
    for(const [axis,low,high] of limits){
      position[axis]=clamp(position[axis],low,high);
      const rate=world.stream ? (axis==='y'?1.4:.84) : 3;
      velocity[axis]=clamp(velocity[axis],-rate*(position[axis]-low),rate*(high-position[axis]));
    }
  }
  const limits=world.limits ?? [['x',-360,360],['y',-145,350],['z',-Infinity,-1000]];
  function integrate(h){
    const brake=held.has('s');
    const steer=Number(held.has('d'))-Number(held.has('a'));
    const lift=Number(held.has(' '))-Number(held.has('control'));
    const gas=held.has('w')&&!brake;
    const speed=Math.hypot(velocity.x,velocity.z)/scale;
    const ratio=speed/config.maxSpeed;
    state.throttle=damp(state.throttle,Number(gas),gas?config.rise:brake?12:config.fall,h);
    state.braking=damp(state.braking,Number(brake),9,h);
    const rate=config.turnRate*rad/(1+ratio*.95);
    state.turn=damp(state.turn,-steer*rate,steer?7:9,h);
    state.heading+=state.turn*h;
    const sin=Math.sin(state.heading),cos=Math.cos(state.heading);
    state.heading=Math.atan2(sin,cos);
    const grip=config.grip+config.assist*4;
    // Rotate the velocity towards the nose without losing speed on each tick.
    const course=Math.atan2(-velocity.x,-velocity.z);
    const error=state.heading-course;
    const bearing=course+Math.atan2(Math.sin(error),Math.cos(error))*(1-Math.exp(-grip*h));
    const rolling=Math.max(0,speed-h*(config.coast*speed*(1-config.assist)+state.braking*config.brake));
    const drive=brake?0:config.power*state.throttle*(1-ratio*ratio)*(1+.36*ratio);
    velocity.x=-scale*(rolling*Math.sin(bearing)+drive*h*sin);
    velocity.z=-scale*(rolling*Math.cos(bearing)+drive*h*cos);
    const climb=lift*config.climbRate;
    const response=lift?config.liftAccel:config.liftAccel*1.35;
    const previousY=velocity.y;
    velocity.y+=clamp((climb-velocity.y)*5,-response,response)*h;
    prior.copy(position);
    refresh();
    contacts();
    position.addScaledVector(velocity,h);
    contacts();
    world.seek(-position.z-14);
    state.trip+=position.distanceTo(prior)/scale;
    const horizontal=Math.hypot(velocity.x,velocity.z);
    state.speed=velocity.length()/scale;
    state.travelSpeed=state.speed;
    state.acceleration=damp(state.acceleration,clamp((horizontal/scale-speed)/h,-config.brake,config.power),10,h);
    state.sideSpeed=velocity.x*cos-velocity.z*sin;
    state.verticalSpeed=velocity.y;
    state.altitude=position.y;
    const lean=state.turn/rate*Math.min(1,.15+speed/65);
    state.bank=damp(state.bank,lean*config.banking*rad,config.recovery,h);
    const pitch=Math.atan2(velocity.y,Math.max(35,horizontal));
    state.pitch=damp(state.pitch,clamp(pitch,-.45,.45)-.055*state.acceleration/config.power,6,h);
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
      state.x=position.x;
      state.depth=-position.z;
      let edge=0;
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
      if(enter<=exit)safe=enter;
    }
    arm=Math.min(safe,damp(arm,1,5,dt));
    camera.position.copy(craft.position).addScaledVector(ray,arm);
    // Keep a compressed camera out of the visible hull when reversing against a wall.
    if(ray.length()*arm<6)craft.visible=false;
  }
  return {state,held,reset,advance,position,cameraArm};
}
