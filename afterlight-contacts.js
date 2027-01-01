'use strict';

// Continuous casts in absolute scene units. The grid owns the static proxies.
// Keep the outer rings of each loft, ignoring decorative recesses. Generate
// planes only for structures encountered by the car or its camera.
function flightPlanes(T,box){
  if(box.parts)return box.parts;
  const {axes,half,profile}=box;
  const parts=[];
  for(let j=1;j<profile.length;j++){
    const [y0,w0,d0=w0,x0=0]=profile[j-1], [y1,w1,d1=w1,x1=0]=profile[j];
    const bottom=(y0-.5)*2*half[1],top=(y1-.5)*2*half[1];
    const planes=[{n:axes[1],limit:top},{n:axes[1].clone().negate(),limit:-bottom}];
    const count=box.round||8;
    for(let k=0;k<count;k++){
      const a=2*Math.PI*(k+(box.round ? .5 : 0))/count;
      const x=Math.cos(a),z=Math.sin(a);
      function support(width,depth,shift){
        const u=Math.abs(x)*width*half[0],v=Math.abs(z)*depth*half[2];
        const radius=box.round?Math.hypot(u,v):u+v-.22*Math.min(u,v);
        return radius+2*x*shift*half[0];
      }
      const lo=support(w0,d0,x0),hi=support(w1,d1,x1);
      const slope=(lo-hi)/(top-bottom);
      const n=axes[0].clone().multiplyScalar(x).addScaledVector(axes[1],slope).addScaledVector(axes[2],z);
      const length=n.length();
      planes.push({n:n.divideScalar(length),limit:(lo+slope*bottom)/length});
    }
    parts.push(planes);
  }
  return box.parts=parts;
}

function flightContacts(T,position,velocity,nearby,state,config,emit){
  const units=AfterlightWorld.manualTravelScale;
  const skin=.055;
  const basis=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
  const rotation=new T.Matrix4(),angles=new T.Group().rotation;
  const offset=new T.Vector3(),cross=new T.Vector3(),move=new T.Vector3(),center=new T.Vector3();
  const normal=new T.Vector3(),closest=new T.Vector3(),hitNormal=new T.Vector3(),away=new T.Vector3();
  let width,enter,leave,gap,halfHeight,halfLength;
  let time,quiet,repulse,pass,clearFor,blocked;
  const recent=new Map();
  function reset(){
    time=quiet=repulse=clearFor=0;
    pass=null;
    blocked=false;
    recent.clear();
    Object.assign(state,{tumble:0,impact:0,kick:0,recovery:0,impacts:0,nearMisses:0,lastImpact:null,lastPass:null});
  }

  // Intersect the time intervals on each separating axis. Expanding by
  // the projected half extents accounts for roll, pitch and yaw.
  function plane(n,limit,both){
    const radius=width*Math.abs(n.dot(basis[0]))+halfHeight*Math.abs(n.dot(basis[1]))+
      halfLength*Math.abs(n.dot(basis[2]))+skin+limit;
    const x=n.dot(offset),v=n.dot(move);
    const sign=both && x<0?-1:1;
    const separation=x*sign-radius;
    if(separation>gap){
      gap=separation;
      closest.copy(n).multiplyScalar(sign);
    }
    if(Math.abs(v)<1e-10)return separation<=0;
    if(v<0||both){
      const side=v<0?1:-1;
      const t=(side*radius-x)/v;
      if(t>enter){enter=t;normal.copy(n).multiplyScalar(side);}
    }
    if(v>0||both)leave=Math.min(leave,((v>0?radius:-radius)-x)/v);
    return enter<=leave;
  }
  function cast(box,planes,probe){
    const {axes,half}=box;
    enter=-Infinity;leave=1;gap=-Infinity;
    // During a pass compute the full static separation even on a miss.
    let ok=true;
    if(planes){
      for(const p of planes)if(!plane(p.n,p.limit,false)){
        if(!probe||gap>6)return false;
        ok=false;
      }
    }else{
      for(let i=0;i<3;i++){
        if(!plane(axes[i],half[i],true)){
          if(!probe||gap>6)return false;
          ok=false;
        }
      }
      for(let i=0;i<3;i++)for(let j=-1;j<3;j++){
        const n=j<0?basis[i]:cross.crossVectors(basis[i],axes[j]);
        if(j>=0){
          if(n.lengthSq()<1e-12)continue;
          n.normalize();
        }
        const span=half[0]*Math.abs(n.dot(axes[0]))+half[1]*Math.abs(n.dot(axes[1]))+
          half[2]*Math.abs(n.dot(axes[2]));
        if(!plane(n,span,true)){
          if(!probe||gap>6)return false;
          ok=false;
        }
      }
    }
    if(!ok||leave<0)return false;
    if(gap<=0){normal.copy(closest);enter=0;}
    return enter>=0 && enter<=1;
  }

  function impact(box,inward){
    const speed=velocity.length()/units;
    const strike=inward/units;
    if(strike<1.2 || (quiet>0 && strike<12))return;
    const severe=strike>=42,hard=strike>=12 && strike/speed>.23;
    const strength=Math.min(1,.14+strike/65);
    const side=hitNormal.dot(basis[0]);
    state.kick=(Math.abs(side)>.1?Math.sign(side):1)*strength;
    state.impact=strength;
    state.turn-=side*strength*.19;
    state.tumble=-side*strength;
    if(!severe)velocity.multiplyScalar(hard ? .56 : .94);
    quiet=.65;
    if(severe){
      state.recovery=.85;
      // Retrace the incoming path instead of kicking sideways into a neighbour.
      away.copy(velocity).normalize().negate();
      velocity.set(0,0,0);
      repulse=.46;
      state.throttle=0;
    }
    state.impacts++;
    state.lastImpact={type:'impact',obstacle:box.id,speed,normalSpeed:strike,strength,side,
      severity:severe?'severe':hard?'direct':'scrape'};
    emit(state.lastImpact);
  }

  function advance(h){
    time+=h;
    quiet=Math.max(0,quiet-h);
    state.recovery=Math.max(0,state.recovery-h);
    state.impact*=Math.exp(-7*h);
    state.kick*=Math.exp(-9*h);
    state.tumble*=Math.exp(-5*h);
    rotation.makeRotationFromEuler(angles.set(state.pitch,state.heading,state.bank,'YXZ'));
    for(let i=0;i<3;i++)basis[i].setFromMatrixColumn(rotation,i);
    width=2.12*(1+config.width/100);
    halfHeight=1.34;
    halfLength=4.43;
    let remaining=h,near=false,touched=false;
    const backing=repulse>0;
    // Consume the unused part of the step along the surface, including
    // second faces at corners. Never advance unchecked after the last cast.
    for(let iter=0;iter<5;iter++){
      center.copy(position).addScaledVector(basis[2],-.59).addScaledVector(basis[1],-.10);
      move.copy(velocity);
      if(backing && repulse>0)move.addScaledVector(away,92*repulse);
      move.multiplyScalar(remaining);
      const radius=13+move.length();
      let first=Infinity,hit=null,depth=0;
      for(const box of nearby){
        const {min,max}=box.bounds;
        if(center.x<min.x-radius||center.x>max.x+radius||
           center.y<min.y-radius||center.y>max.y+radius||
           center.z<min.z-radius||center.z>max.z+radius)continue;
        offset.subVectors(center,box.center);
        const parts=box.profile?flightPlanes(T,box):null;
        const probe=!iter && (blocked || velocity.lengthSq()>=(30*units)**2);
        for(let i=0;i<(parts?parts.length:1);i++){
          const contact=cast(box,parts?.[i],probe);
          if(contact && (enter<first || (enter===0 && -gap>depth))){
            first=enter;depth=Math.max(0,-gap);hit=box;hitNormal.copy(normal);
          }
          if(probe && gap<=6 && gap>0){
            near=true;
            if(!blocked && gap+skin<3 && Math.abs(closest.dot(velocity))<velocity.length()*.48){
              if(!pass)pass={gap:Infinity};
              if(gap+skin<pass.gap){
                pass.id=box.id;
                pass.gap=gap+skin;
                pass.speed=velocity.length()/units;
                pass.trip=state.trip;
              }
            }
          }
        }
      }
      if(!hit){position.add(move);break;}
      touched=true;
      position.addScaledVector(move,first).addScaledVector(hitNormal,depth+.0001);
      remaining*=1-first;
      const inward=-velocity.dot(hitNormal);
      if(inward>0){
        impact(hit,inward);
        velocity.addScaledVector(hitNormal,-velocity.dot(hitNormal));
      }
      if(repulse && away.dot(hitNormal)<-.05)repulse=0;
    }
    if(backing)repulse=Math.max(0,repulse-h);
    // Require a clean exit. A long facade or cluster is one encounter.
    if(touched)blocked=true;
    if(blocked || quiet || state.speed<30)pass=null;
    clearFor=near||touched?0:clearFor+h;
    if(clearFor>.085)blocked=false;
    if(pass && clearFor>.085){
      if(state.trip-pass.trip>2 && (recent.get(pass.id)??-Infinity)<time-30){
        for(const [id,t] of recent)if(time-t>=30)recent.delete(id);
        recent.set(pass.id,time);
        state.nearMisses++;
        state.lastPass={type:'near-miss',obstacle:pass.id,clearance:pass.gap/units,speed:pass.speed};
        emit(state.lastPass);
      }
      pass=null;
    }
    return touched;
  }
  // Preserve the retrace vector if a correction arrives during recovery.
  function checkpoint(){
    return quiet||repulse?[quiet,repulse,away.x,away.y,away.z]:null;
  }
  function restore(data){
    reset();
    if(!data)return;
    [quiet,repulse]=data;
    away.fromArray(data,2);
  }
  return {advance,reset,checkpoint,restore};
}
