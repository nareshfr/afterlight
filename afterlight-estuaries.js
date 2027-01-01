'use strict';

// The original works use +X across a slab and +d forward. Place the same
// machines in the north yard and rotate the canal kit 90° into the east.
function buildEstuary(plan,region) {
  const north=region==='salvage';
  const yaw=north?0:-Math.PI/2;
  const random=AfterlightWorld.randomStream(plan.seed ^ 0x697afa,north?11:7);
  const range=(a,b)=>a+(b-a)*random();
  const pick=a=>a[Math.floor(random()*a.length)];
  const sides=[-1,1];
  const steel=0x303943, iron=0x19242b, warm=0xffba7b, bed=0x46504c;
  const add=(kind,v,y,u,w,h,d,color,turn=0,lean=0)=>{
    const detail=kind==='fitting'||Math.max(w,h,d)<7||Math.min(w,h,d)<1.55;
    plan.block(kind,north?v:u,y,north?u:-v,w,h,d,color,yaw+turn,lean,detail?'decor':undefined);
  };
  const box=(...args)=>add('box',...args);
  const mass=(kind,v,top,u,w,d,color,turn=0,base=-336)=>
    add(kind,v,(top+base)/2,u,w,top-base,d,color,turn);
  const width=u=>plan.width+plan.slope*(u-plan.throat);

  // Shared, watertight reservoir with a collision bed 35 cm below water.
  // Each ~460-unit step is divided into tiles for multi-directional culling.
  for(let row=0;row<9;row++){
    const u=3030+row*460, edge=width(u);
    const count=Math.ceil(2*edge/480), tile=2*edge/count;
    for(let i=0;i<count;i++){
      const v=(i+.5)*tile-edge;
      mass('box',v,-59.35,u,tile,460,bed);
      add('flood',v,-59,u,tile,1,460,north?0x384442:0x485f61);
    }
    for(const side of sides){
      mass('box',side*edge,-42,u,31,460,steel);
      for(let i=-2;i<=2;i++)mass('taper',side*edge,-36,u+i*92,88,23,bed);
      if(row)mass('box',side*(edge-79),-42,u-230,158,35,steel);
    }
  }
  // Continue only the visible water outside the navigable rim. The
  // original ninth row ended just 460 units past the flight boundary.
  for(let row=9;row<12;row++){
    const u=3030+row*460,edge=width(u),tiles=Math.ceil(edge/240);
    const tile=2*edge/tiles;
    for(let j=0;j<tiles;j++)add('flood',(j+.5)*tile-edge,-59,u,tile,1,460,bed);
  }
  for(let i=-6;i<=6;i++){
    const lip=i*200;
    mass('box',lip,-46,2800,200,48,steel);
    box(lip,-157,2774,180,188,9,iron);
    for(const sign of sides){
      mass('taper',lip+sign*97,-34,2778,29,139,bed);
      box(lip,-157+sign*89,2770,182,12,17,steel);
    }
  }
  if(north){
    const rust=0x804930, ore=0x403c37, oxide=0x5a4739;
    // Adapt the linear height function into collidable windrows. The flight
    // lane skims a tidal cut, with the higher slag banks out on either side.
    const height=SalvageWastes.field({sample:()=>({x:0,y:42})},0,0,true,plan.seed);
    for(const side of sides)for(let i=0;i<15;i++){
      const u=2970+i*247;
      for(let j=0;j<Math.floor(width(u)/307);j++){
        const v=side*(197+j*307+range(-78,78));
        const sample=height(v,u);
        if(sample < -56 && random()<.64)continue;
        const y=Math.min(16,Math.max(-46,sample+12));
        const w=range(303,464),d=range(301,519),turn=range(-.51,.51);
        mass('dune',v,y,u,w,d,pick([ore,oxide,steel]),turn,-92);
        // Interpolate the upper rings of the actual dune loft, including
        // its displaced crest. Sink the wreckage into the bank for contact.
        const m=Math.cos(turn), l=Math.sin(turn);
        const count=j<2?19:10;
        for(let k=0;k<count;k++){
          const a=range(0,2*Math.PI), f=random();
          const x=w*(.07+.03*f+(.61-.25*f)*.5*Math.cos(a));
          const z=d*(.69-.24*f)*.5*Math.sin(a);
          const high=-92+(.64+.23*f)*(y+92);
          if(high<-60)continue;
          const px=v+x*m-z*l, pz=u+x*l+z*m;
          if(k%5===0){
            add(k%2?'box':'pipe',px,high,pz,range(38,86),range(7,14),range(11,23),
              pick([steel,iron,rust,oxide]),range(-2,2),range(-.25,.25));
          }else{
            const size=range(1.2,2.3);
            plan.freight(px,high-size,pz,k%3===0?pick([1,2,3,4]):0,size,range(-3,3),range(-.32,.32));
          }
        }
      }
    }
    // Breaks between works reserve both transverse passages. Each plant
    // carries its original trusses, service lines, lights and steam sources.
    for(const [origin,plant,side,left,right,level] of [
      [2860,'digger', 1,-365,42,32],
      [3510,'crane',-1,-147,709,75],
      [4020,'silos',1,-370,1090,46],
      [4550,'crusher',-1,-101,103,58],
      [5000,'digger',1,-425,54,21],
      [5600,'crane',-1,-221,201,83],
      [6080,'silos',1,-55,74,49]
    ]){
      const rng=AfterlightWorld.randomStream(plan.seed^55289,origin);
      SalvageWastes.works({plant,side,ship:false},
        {envelope:()=>({left,right}),sample:()=>({y:level})},rng,
        (kind,x,y,d,...dims)=>add(kind,x,y,origin+d,...dims),
        (type,x,y,d,size)=>plan.effect(type,x,y,origin+d,size),false);
    }
    // Staggered furnace batteries and feed conveyors. Alternating the
    // cantilevers creates open pockets at the ends of each transfer line.
    for (const [v,u,h,side] of [[-534,3040,155,1],[521,3680,241,-1],[-1278,4350,191,1],[954,4320,124,-1]]) {
      mass('taper',v,24,u,357,225,ore);
      box(v,49,u,276,62,135,steel);
      for(let i=-1;i<=1;i++) {
        const x=v+i*83;
        add('stack',x,80+h*.5,u,73,h,73,oxide);
        for(let j=0;j<3;j++)add('drum',x,78+h-j*7,u,69,3,69,j===1?rust:steel);
        add('light',x,81+h,u,4,3,4,warm);
      }
      const arm=v+side*231;
      box(arm,99,u-81,470,11,38,rust);
      box(arm,82,u-81,467,4,32,iron);
      for(let j=-8;j<=8;j++)box(arm+j*26,91,u-81,4,27,31,steel,0,(j%2?.92:-.92));
      mass('box',v+side*433,81,u-81,29,31,steel);
      box(v+side*435,112,u-81,57,22,40,oxide);
      add('light',v+side*435,114,u-102,43,2,2,warm);
    }
    // Stationary hulk in a dismantling cradle. The shadowed keel leaves a
    // clear run underneath, with a second route above the forward gantry.
    plan.mark('Breaker dock',0,3990);
    plan.speaker('salvage',121,152,3900);
    box(0,177,4050,528,64,219,steel);
    add('flare',0,144,4050,495,72,201,iron);
    box(-154,227,4050,134,52,143,ore);
    box(-154,258,4050,159,19,159,steel);
    add('light',-154,256,3970,136,3,3,warm);
    for (const side of sides){
      const x=side*296;
      mass('taper',x,229,4050,67,284,ore);
      box(x,143,4050,127,29,230,oxide);
      for(let i=-5;i<=5;i++){
        box(i*44,183,4050+side*111,38,59,19,i%3?oxide:rust);
        box(i*44,159,4050+side*117,42,6,15,iron);
        add('light',i*44,154,4050+side*123,16,1.8,3,warm);
      }
      for(let i=-2;i<=2;i++)add('drum',side*260,150,4050+i*41,42,39,39,iron);
    }
    // The ore train is docked, not following a camera-space trajectory.
    // The visible cradle doubles as its static collision frame.
    plan.mark('Dry berth',0,5750);
    plan.freight(0,191,5750,5,1,0,0);
    box(0,190,5750,202,50,61,iron);
    box(-52,224,5750,54,29,41,steel);
    for(const sign of sides){
      const v=sign*155;
      mass('taper',v,221,5750,48,124,oxide);
      box(v,201,5750,65,24,137,steel);
      box(sign*81,144,5750,169,12,87,iron);
      box(sign*73,158,5750,35,28,53,steel);
      for(let j=-1;j<=1;j++){
        box(v+j*14,170,5688,4,99,7,steel);
        add('light',v+j*14,216,5682,5,3,3,warm);
      }
    }
    return;
  }

  // Four chapters of the linear flood district. The widened canal, side
  // galleries and outer flood regulator meet the two Phase 4A aqueducts.
  // No route-specific ground or end caps: the whole estuary shares a bed.
  for(const [origin,id,half,level] of [
    [2850,0,57,44],[3870,2,110,34],[4680,1,70,32],[5660,3,80,48]
  ]){
    const chance=AfterlightWorld.randomStream(plan.seed^32768,origin);
    function block(kind,x,y,d,...rest){
      if(kind==='flood'||(id===0&&d<35))return;
      add(kind,x,y,d+origin,...rest);
    }
    buildReclaimedDistrict({
      section:ReclaimedDistrict.firstSection+id,
      path:{sample:()=>({y:level}),envelope:()=>({left:-half,right:half,low:level,high:level})},
      block,box:(...args)=>block('box',...args),
      mass:(kind,x,lower,upper,d,w,depth,...rest)=>block(kind,x,(upper+lower)/2,d,w,upper-lower,depth,...rest),
      pick:a=>a[Math.floor(chance()*a.length)],range:(a,b)=>a+chance()*(b-a)
    });
  }
  plan.mark('Flood regulator',5926,0);
  const stone=0x858884, moss=0x475941, shadow=0x4f5e5c;
  function garden(v,y,u,w,count){
    for(let i=0;i<count;i++){
      const x=v+w*((i+.5)/count-.5),h=range(17,44);
      const leaf=pick([0x566936,0x485c39,0x415739,0x677440]);
      const offset=range(7,37),turn=range(-3,3);
      if(i%2===0)add(i===0&&h>39?'elder':'tree',x,y+h/2,u+offset,1.35*h,h,h,leaf,turn);
      add('scrub',x,y+3,u+10,55,9,24,moss);
      const hang=range(14,50);
      add('vine',x,y-hang*.5,u,20,hang+2,5,leaf);
    }
  }

  // Raised gardens around the inner and outer basins. Banks open onto
  // transverse water at each bypass and turn into islands near the rim.
  for(const side of sides)for(const u of [3030,3650,3980,4320,4650,5000,5300,5810,6120]){
    const v=side*range(882,1027), high=range(64,193);
    mass('box',v,high,u,320,225,shadow);
    box(v,high,u,332,8,231,stone);
    garden(v,high+4,u-116,301,4);
    for(let j=-3;j<=3;j++)mass('box',v+j*43,high-6,u-112,7,12,stone);
    const x=v-side*151;
    mass('box',x,-16,u,176,249,stone);
    garden(x,-16,u-125,146,3);
    if(u<3600 || (side<0&&u===4320) || (side>0&&u===5000))continue;
    const rear=side*(width(u)-186);
    const roof=range(80,266);
    mass('taper',rear,roof,u,371,272,stone);
    for(let j=0;j<4;j++)box(rear,roof-j*19,u,266+j*10,8,208+j*8,shadow);
    garden(rear,roof+4,u-104,240,3);
  }
  // Braced aqueduct, two broken spillways and a clear dry passage
  // between the curtains. Their lips are on the city-facing facade.
  plan.mark('Twin falls',3710,0);
  for(const [u,h] of [[3710,176],[4480,169]]){
    for(const side of sides){
      const x=side*203;
      mass('box',x,h,u,68,127,stone);
      box(side*109,h-49,u,191,21,86,shadow,0,-side*.46);
      box(side*236,h,u,478,29,151,stone);
      garden(side*262,h+14.5,u-76,349,4);
      for(let i=0;i<2;i++){
        const depth=47+i*11;
        add('cascade',side*(132+i*53),(h-59)/2,u-76-depth/2,
          i?31:70,h+59,depth,0x9a9d95);
      }
    }
  }
}

// Debris is decorative. Only the surrounding earth, large fragments and
// machinery are solid. Recycle GPU buffers as cells leave the live set.
function createEstuaryFreight(T,weather,quality,shapes){
  const free=Array.from({length:6},()=>[]);
  const ranges=quality==='low'?[410,235]:quality==='high'?[820,470]:[605,340];
  const transform=new T.Matrix4(), lean=new T.Matrix4(), size=new T.Vector3();
  let kit,metal;
  function build(group,cell){
    if(group.freight){
      for(const mesh of group.freight){
        if(!mesh)continue;
        group.remove(mesh);
        free[mesh.userData.type].push(mesh);
      }
      group.freight.length=0;
    }
    if(!cell?.freight?.length)return;
    kit??=salvageKit(T,shapes);
    metal??=salvageMetal(T,weather,weather.uniforms);
    const loads=group.freight??=[];
    for(const [x,y,d,type,s,yaw,angle] of cell.freight){
      let mesh=loads[type];
      if(!mesh){
        const capacity=type===5?1:type?32:128;
        mesh=loads[type]=free[type].pop()||new T.InstancedMesh(kit[type],metal,capacity);
        mesh.userData.type=type;
        mesh.count=0;
        group.add(mesh);
      }
      if(mesh.count>=mesh.instanceMatrix.count)continue;
      transform.makeRotationY(yaw).multiply(lean.makeRotationZ(angle));
      transform.scale(size.setScalar(s)).setPosition(x,y,-d);
      mesh.setMatrixAt(mesh.count++,transform);
    }
    for(const mesh of loads){
      if(!mesh)continue;
      mesh.instanceMatrix.needsUpdate=true;
      mesh.computeBoundingSphere();
    }
  }
  function update(world,camera){
    for(const {data} of world.slots){
      if(!data.visible || !data.freight?.length)continue;
      const d=Math.hypot(data.column*480-camera.position.x,data.position.z-240-camera.position.z);
      for(const mesh of data.freight)if(mesh){
        const type=mesh.userData.type;
        mesh.visible=type===5 || d<ranges[type===0?0:1]+240;
      }
    }
  }
  return {build,update};
}
