'use strict';

// Columns are centred on X = n*480. Rows start at D = n*480, D = -Z.
// Keep the absolute X bounded and use the existing render origin for Z.
const MidnightGrid=(()=>{
  const L=AfterlightWorld.length, radius=4, side=2*radius+1;
  const exit=28*L;
  const limits=[['x',-3360,3360],['y',-336,620],['z',-32.5*L,-6.5*L]];
  const capacities={box:320,fitting:12,shaft:10,taper:45,flare:12,citadel:6,
    pyramid:12,drum:48,pipe:16,fin:16,stack:10,light:144};

  // Both the renderer and passage detector use this same seeded span.
  function span(col,row,link){
    if(col===0 && row===29 || link>=.8 && !(row===22 && col===0))return null;
    const cross=link<.25 || link>.54 || col===0;
    return {id:'bridge:'+col+':'+row,axis:cross?'z':'x',across:cross?'x':'z',
      x:col*L+(cross?0:124),y:link<.45?146:-78,z:-row*L-(cross?116:240)};
  }
  function layout(seed,col,row,tower,block,display,speaker){
    const x=col*L;
    const rng=AfterlightWorld.randomStream(seed^Math.imul(col,0x27d4eb2d),row);
    const families=['blade','terrace','works','gate','spire','plant'];
    const plaza=row===29 && col===0;
    // Reserve both crossing streets, including the rising approach from spawn.
    const link=rng();
    const top=link<.45?146:-78;
    const shapes=[];
    for(const side of [-1,1])for(const end of [-1,1]){
      const u=x+side*(111+rng()*34), d=240+end*(109+rng()*32);
      const h=88+rng()*265;
      const w=100+rng()*61,depth=100+rng()*57;
      let family=families[Math.floor(rng()*families.length)];
      // The western works are a low basin. An elevated twin gate marks
      // the eastern crossing. Both can be circled at street level.
      const works=col<=-3 && row>=17 && row<=21;
      const twin=col===3 && row===19 && end===1;
      if(works)family=end===side?'works':'terrace';
      if(twin)family='gate';
      if(plaza && end<0){
        block('shaft',x+side*138,-237,125,124,446,119,0x263642);
        block('box',x+side*138,-12,125,130,7,124,0x48545c);
        display(side===1?'mira':'pelagia',x+side*138,96,125,146,196,-side*.48);
        if(side===1)speaker(x+138,96,125);
        continue;
      }
      const high=twin?443:Math.max(works?h*.46:h,top+64);
      shapes.push([side,u,high,d,w,depth,family]);
      // Staggered loading bases tighten the lower canyons, leaving a
      // continuous central gap even for the widest footprint.
      block('box',u,-334,d,Math.min(w+34,182),220,Math.min(depth+32,178),0x27353d);
    }
    for(const args of shapes)tower(...args);
    block('box',x,-342,240,L,12,L,0x19252b);
    if(plaza)return;
    if(col===3 && row===19){
      block('box',x,389,364,268,20,39,0x283946);
      block('box',x,401,364,258,4,41,0x172430);
      for(let i=-4;i<=4;i++)block('light',x+22*i,388,364,12,2,40,0xffbd77);
    }
    // Enclosed transfer spans alternate between the two street axes.
    // Supporting piers terminate inside each building footprint.
    const bridge=span(col,row,link);
    if(bridge){
      const cross=bridge.axis==='z';
      const yaw=cross?0:Math.PI/2;
      const u=bridge.x,d=-bridge.z-row*L;
      for(const side of [-1,1]){
        const px=cross?x+side*124:u, pd=cross?d:d+side*124;
        block('box',px,(top-460)/2,pd,32,top+460,32,0x374650);
      }
      block('box',u,top,d,276,18,28,0x35454f,yaw);
      block('box',u,top-10,d,272,4,30,0x18232c,yaw);
      for(let i=-5;i<=5;i++){
        const px=cross?u+i*18:u,pd=cross?d:d+i*18;
        block('light',px,top+2,pd,6,.95,28.6,0xffbd77,yaw);
        block('fitting',px,top-2,pd,2,18,30,0x202e36,yaw);
      }
      if(col===0 && row===22)speaker(76,top,d);
    }
  }

  function create(seed,allocate,rebuild,start,plan=null){
    let east=plan?.startX||0;
    const slots=Array.from({length:side*side},()=>({data:allocate()}));
    const mod=i=>(i%side+side)%side;
    const at=(x,z)=>slots[mod(z)*side+mod(x)];
    let distance,base,builds=0,cx,cz,pending=[],peak=0,last=0;
    function seek(d){
      distance=d;
      const origin=Math.floor(d/L)*L;
      if(origin===base)return;
      base=origin;
      for(const slot of slots)if(slot.id!==undefined)slot.data.position.z=base-slot.id*L;
    }
    let revision;
    const stamp=(x,z)=>{
      const c=plan?.cell(x,z);
      return c?c.blocks.length+c.displays.length+c.effects.length+(c.freight?.length||0)+(c.broadcast?1:0):0;
    };
    function fill(slot,x,z){
      const then=performance.now();
      slot.id=z;
      slot.col=x;
      slot.stamp=stamp(x,z);
      slot.data.column=x;
      slot.data.extent=plan?.cell(x,z)?.extent??270;
      slot.data.span=plan?plan.cell(x,z)?.span:z*L>=exit?null:span(x,z,AfterlightWorld.randomStream(seed^Math.imul(x,0x27d4eb2d),z)());
      slot.data.position.z=base-z*L;
      rebuild(slot.data,null,AfterlightWorld.randomStream(seed^Math.imul(x,0x85ebca6b),z),z);
      builds++;
      last=performance.now()-then;
      peak=Math.max(peak,last);
    }
    function stream(position,velocity,reset=false){
      east=position.x;
      const x=Math.round((position.x+velocity.x*.4)/L);
      const z=Math.floor((-position.z-velocity.z*.4)/L);
      const version=plan?.ensure(position.x,-position.z-plan.origin);
      if(x!==cx || z!==cz || reset || revision!==version){
        revision=version;
        cx=x;cz=z;
        pending=[];
        for(let i=x-radius;i<=x+radius;i++)for(let j=z-radius;j<=z+radius;j++){
          const slot=at(i,j);
          if(slot.col!==i || slot.id!==j || slot.stamp!==stamp(i,j)){
            const dx=i*L-position.x,dz=(j+.5)*L+position.z;
            pending.push({slot,i,j,priority:dx*dx+dz*dz});
          }
        }
        pending.sort((a,b)=>b.priority-a.priority);
      }
      // Fill the incoming edge over several frames, nearest first. A reset
      // or an unusually slow frame must never leave a hole inside the fog.
      let budget=2;
      while(pending.length){
        const next=pending[pending.length-1];
        if(!reset && budget<=0 && next.priority>2100**2)break;
        pending.pop();
        fill(next.slot,next.i,next.j);
        budget--;
      }
    }
    seek(start);
    stream({x:east,z:-start-14},{x:0,z:0},true);
    const bounds=plan?[['x',-plan.radius,plan.radius],limits[1],
      ['z',-plan.origin-plan.radius,-plan.origin+plan.radius]]:limits;
    return {slots,seek,stream,limits:bounds,plan,junctionSpacing:L/2,point:()=>({x:plan?.startX||0,y:54.83}),
      get distance(){return distance;},get offset(){return distance-base;},
      get builds(){return builds;},get region(){return plan?plan.region(east,distance+14-plan.origin):distance+14>=exit?'holographic':'midnight';},
      stats:()=>({pending:pending.length,builds,last,peak,cx,cz})};
  }
  return {create,layout,capacities,limits,exit};
})();
