'use strict';

// The survey is fixed for a seed. Streaming is a cache over that survey,
// never a source of random numbers, roads, climate or landmark positions.
function createSignalPlan(seed,site,shapes){
  const L=AfterlightWorld.length,origin=12000,radius=4800;
  const cells=new Map(),capacities={box:1},marks=[],footprints=[];
  const starts=new Map([['midnight',[0,-2566]],['holographic',[0,1300]],
    ['salvage',[0,3040]],['reclaimed',[3400,-800]],['whiteout',[-3400,-800]],['amber',[0,-4250]]]);
  const [startX,startNorth]=starts.get(site)||starts.get('midnight');
  const cell=(col,row)=>cells.get(col*256+row);
  function owner(x,n){
    const col=Math.round(x/L),row=Math.floor((origin+n)/L);
    let target=cell(col,row);
    if(!target){
      target={base:row*L-origin,blocks:[],effects:[],displays:[],counts:{box:1},extent:L/2};
      cells.set(col*256+row,target);
    }
    return target;
  }
  function block(kind,x,y,n,w,h,d,color,yaw=0,tilt=0){
    const c=owner(x,n);
    c.blocks.push([kind,x,y,n-c.base,w,h,d,color,yaw,tilt]);
    c.counts[kind]=(c.counts[kind]||0)+1;
    capacities[kind]=Math.max(capacities[kind]||0,c.counts[kind]);
    const width=w*Math.abs(Math.cos(tilt))+h*Math.abs(Math.sin(tilt));
    const height=h*Math.abs(Math.cos(tilt))+w*Math.abs(Math.sin(tilt));
    c.extent=Math.max(c.extent,Math.max(Math.abs(x-L*Math.round(x/L)),Math.abs(n-c.base-L/2))+Math.hypot(width,d)/2);
    if(width<9 || d<9 || ['light','cascade','ring','tree','scrub','vine','elder','flood'].includes(kind))return;
    // The chart can slice sloping shoulders at the current flight level.
    // Only references to the shared profiles are retained.
    const loft=!tilt && shapes?.[kind].userData.loft;
    footprints.push([x,n,width,d,yaw,y-height/2,y+height/2,kind,loft]);
  }
  let serial=0;
  function tower(side,x,top,n,w,d,family,yaw=0){
    const cos=Math.cos(yaw),sin=Math.sin(yaw);
    function emit(kind,u,y,v,width,h,depth,color,turn=0,tilt=0){
      block(kind,x+u*cos-v*sin,y,n+u*sin+v*cos,width,h,depth,color,yaw+turn,tilt);
    }
    function vent(type,u,y,v,size){
      const east=x+u*cos-v*sin,north=n+u*sin+v*cos,c=owner(east,north);
      c.effects.push({type,x:east,y,d:north-c.base,size});
    }
    buildAfterlightCity(null,AfterlightWorld.randomStream(seed,serial++),emit,()=>{},0,
      vent,undefined,null,null,null,null,build=>build(side,0,top,0,w,d,family));
  }
  function bridge(x,y,n,axis='z'){
    const c=owner(x,n),cross=axis==='z',yaw=cross?0:Math.PI/2;
    c.span={id:'bridge:'+x+':'+n,x,y,z:-origin-n,axis,across:cross?'x':'z'};
    const piece=(kind,u,h,w,height,d,color)=>block(kind,x+(cross?u:0),h,n+(cross?0:u),w,height,d,color,yaw);
    for(const s of [-124,124])piece('box',s,(y-460)/2,32,y+460,32,0x374650);
    piece('box',0,y,276,18,28,0x35454f);
    piece('box',0,y-10,272,4,30,0x18232c);
    for(let i=-5;i<=5;i++){
      piece('light',i*18,y+2,6,.95,28.6,0xffbd77);
      piece('fitting',i*18,y-2,2,18,30,0x202e36);
    }
  }
  function display(name,x,y,n,...dimensions){
    const c=owner(x,n);
    c.displays.push([name,x,y,n-c.base,...dimensions]);
  }
  function speaker(region,x,y,n){
    const c=owner(x,n);
    c.broadcast={region,x,y,d:n-c.base,maxLead:1620};
  }

  // Signed distance to the nearer of the throat and flared side walls.
  const throat=2800,width=950,slope=.29;
  function inset(x,n){
    const along=Math.max(Math.abs(x),Math.abs(n)),across=Math.min(Math.abs(x),Math.abs(n));
    return Math.min(along-throat,(width+slope*(along-throat)-across)/Math.hypot(1,slope));
  }
  const urban=(x,n,r=0)=>Math.hypot(x,n)+r<=radius+350 && inset(x,n)<-r;
  const rim=(x,n)=>Math.abs(x)>Math.abs(n)?(x>0?'reclaimed':'whiteout'):(n>0?'salvage':'amber');
  const region=(x,n)=>inset(x,n)>=0?rim(x,n):n>=0?'holographic':'midnight';
  function climate(x,n,air){
    const mix=AfterlightRoute.ramp((225+inset(x,n))/640);
    const edge=rim(x,n),h=holographicClimate(Math.max(0,n));
    air.winter.value=edge==='whiteout'?mix:0;
    air.reclaimed.value=edge==='reclaimed'?mix:air.winter.value;
    air.dust.value=edge==='amber'?mix:0;
    air.salvage.value=edge==='salvage'?mix:0;
    air.district.value=h.strength*AfterlightRoute.ramp(.5+n/1000)*(1-mix);
    air.districtHue.value=h.hue;
  }
  const mark=(name,x,n)=>marks.push([name,x,n]);
  const survey={seed,block,tower,display,speaker,mark,bridge,urban};
  buildMetropolis(survey);
  buildPerimeter(survey);
  return {origin,radius,region,climate,cell,marks,footprints,capacities,startX,startNorth,
    throat,width,slope,junctions:[[0,-2400],[0,-350],[0,0],[-900,0],[1200,0],
      [3400,0],[-3400,0],[0,-3400],[0,3400]].map(([x,n])=>({x,z:-origin-n}))};
}
