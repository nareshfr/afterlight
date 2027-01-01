'use strict';

// v runs right as seen from the city, u runs out towards the rim. The
// section generators below are scenery factories only. They share the
// survey, cell ownership and collision pipeline with the two cities.
function buildHighland(plan,region) {
  const west=region==='whiteout', c=west?0:-1, s=west?1:0;
  const yaw=Math.atan2(s,c);
  const mark=(name,v,u)=>plan.mark(name,v*c-u*s,v*s+u*c);
  const source=(v,y,u)=>plan.speaker(region,v*c-u*s,y,v*s+u*c);
  const random=AfterlightWorld.randomStream(plan.seed^0x697afa,8+3*c+s);
  const range=(a,b)=>a+random()*(b-a);
  const sides=[-1,1];
  function add(kind,v,y,u,w,h,d,color,turn=0,lean=0){
    // Divide the original kilometre-wide decks between streaming cells.
    // Leave the cross section and slope of every loft intact.
    const pieces=!turn&&!lean&&kind==='box'?Math.ceil(w/450):1;
    const decor=kind==='fitting'||Math.min(w,h,d)<1.1;
    for(let i=0;i<pieces;i++){
      const x=v+w*((i+.5)/pieces-.5);
      plan.block(kind,x*c-u*s,y,x*s+u*c,w/pieces,h,d,color,yaw+turn,lean,decor?"decor":undefined);
    }
  }
  function mass(kind,v,top,u,w,d,color,turn=0,base=-336){
    add(kind,v,(top+base)/2,u,w,top-base,d,color,turn);
  }
  const box=(...args)=>add('box',...args);

  if(west){
    const rock=0x495662, snow=0xe2ecf3, blue=0x9bc8d9, steel=0x303943;
    // The original station sits on the north bank of Ice relay. Its
    // windows carry the broadcast. One signal source, even on a return.
    function installation(index,u,edge,level){
      const path={
        envelope:()=>({left:-edge,right:edge,high:level,low:level}),
        sample:()=>({y:level})
      };
      Whiteout.build(Whiteout.first+index,plan.seed,path,
        (kind,x,y,d,w,h,depth,color,turn,lean)=>{
          // The linear generator sinks piers to the old canal datum.
          if(Math.abs(y-h/2+255)<1e-6)return mass(kind,x,y+h/2,u+d-240,w,depth,color,turn);
          // Terminate the viaduct at its last pier inside the flared throat.
          if(index===4 && w>2540)w=2540;
          add(kind,x,y,u+d-240,w,h,depth,color,turn,lean);
        },
        (x,y,d)=>source(x,y,u+d-240));
    }
    installation(4,3030,56,96);      // suspension viaduct
    installation(1,3930,156,176);    // polar research galleries
    installation(8,4870,119,60);     // barrage below the low crossing
    installation(11,5920,83,46);     // intake tower beyond the second saddle
    mark('Ice relay',0,3930);
    mark('Barrage',0,4870);
    mass('taper',-185,180,3930,72,96,steel);
    box(-185,181,3930,113,55,114,rock);
    box(-185,209,3930,126,6,122,snow);
    for(let j=-4;j<=4;j++)add('light',-185+j*11,186,3872,8,6,3,0xffba7b);
    for(let j=-2;j<=2;j++)add('frozen',-185+j*16,136,3879,17,range(46,74),20,blue);
    box(37,157,3930,454,18,52,steel);
    box(37,167,3930,451,4,55,snow);
    for(let j=-6;j<=11;j++)box(j*20,156,3930,5,21,57,rock);
    add('taper',-185,263,3930,12,105,12,steel);
    for(let j=0;j<4;j++)box(-185,265+11*j,3930,57-8*j,4,6,steel);
    add('light',-185,317,3930,4,4,4,0xffba7b);

    // Asymmetric watersheds leave two open saddles at u=3400 and 5520.
    // A long spine with short, offset spurs produces broken ridgelines
    // and hollows between the ice shelves rather than a row of cones.
    for(const [v,u,h,w,d,angle] of [
      [-806,2980,382,763,459,-.19],[965,2970,491,649,514,.17],
      [-968,3960,701,952,654,.17],[1034,4100,836,937,924,-.11],
      [-577,4350,439,657,567,.42],[-1360,4520,1013,764,847,-.32],
      [579,4530,359,659,438,-.43],[1460,4930,641,758,705,.28],
      [-829,5025,484,768,564,.16],[830,5110,297,640,427,-.11],
      [-1490,6070,641,921,664,-.12],[1281,6160,921,967,823,.1],
      [-703,6300,728,761,818,.31],[438,6540,548,556,752,-.35]
    ]){
      const side=Math.sign(v),turn=angle+(side>0?Math.PI:0);
      mass('peak',v,h,u,w,d,rock,turn);
      mass('peak',v+side*20,h+32,u,w*.85,d*.91,snow,turn,-114);
      for(let i=0;i<8;i++){
        const offset=(i/7-.5)*d*.76;
        const x=v-side*w*range(.08,.37);
        const top=h*range(.52,.94)*(1-Math.abs(offset)/d);
        const a=turn+range(-.86,.57);
        const width=w*range(.22,.48),depth=d*range(.18,.34);
        const z=u+offset;
        mass('peak',x,top,z,width,depth,i%3?0x778996:rock,a);
        mass('peak',x,top+range(7,48),z,width*.93,depth*.96,i%2?snow:0xc0d5e4,a,-165);
      }
    }
    // Crevasses in the windward toe of each glacier. The ice blade
    // follows the local scarp rather than repeating along the highway.
    for(const [v,u,bearing] of [[-193,4300,-.45],[184,4530,.3],[-388,5110,.79],
      [525,4020,-.61],[-508,3740,.39],[357,6160,-.32]]){
      for(let j=-6;j<=6;j++){
        const x=v+j*19*Math.sin(bearing),z=u+j*19*Math.cos(bearing);
        const top=range(68,172)-Math.abs(j)*12;
        mass('fin',x,top,z,range(52,118),range(29,58),j%3?blue:0xb6d9e9,
          bearing+(v>0?Math.PI:0)+range(-.23,.23),-138);
      }
    }
    return;
  }

  const stone=0x996745, clay=0x785038, copper=0x49332b;
  // The Expanse uses the route's original authored sections. Rebase the
  // lower levels to the local dunes, and discard only the linear sand
  // sheet. Foundations still reach the common bed beneath the heightfield.
  function ruin(section,u,edge,lift=0,v=0,reverse=false){
    const rng=AfterlightWorld.randomStream(plan.seed,section);
    const sign=reverse?-1:1;
    function block(kind,x,y,d,w,h,depth,color,turn=0,lean=0){
      if(kind==='sand')return;
      add(kind,v+sign*x,y+lift,u+sign*(d-240),w,h,depth,color,
        turn+(reverse?Math.PI:0),lean);
    }
    buildAmberExpanse({
      section,path:{envelope:()=>({left:-edge,right:edge}),sample:()=>({openness:.64})},
      block, box:(...args)=>block('box',...args),
      mass:(kind,x,base,top,d,w,depth,color,turn)=>{
        if(base===-460)base=-336-lift;
        block(kind,x,(base+top)/2,d,w,top-base,depth,color,turn);
      },
      range:(a,b)=>a+rng()*(b-a),pick:list=>list[Math.floor(rng()*list.length)]
    });
  }

  mark('Sun vault',0,3060);
  mark('Archive',381,5000);
  ruin(27,3000,402,67);             // buttresses and fallen viaduct
  ruin(32,3890,137,85,0,true);      // paired processional heads
  ruin(32,4200,137,85);
  ruin(28,5000,190,55);             // fractured galleries and rampart
  ruin(30,5930,159,118);            // compression towers above a buried hall
  ruin(34,6050,177,26);             // staggered windbreaks
  ruin(40,4210,1294,42);            // split calendar on the outer plain
  ruin(53,5800,1120,62);            // fallen effigy on the return line
  for(const side of sides){
    const u=side>0?4200:3890, x=side*385;
    mass('pyramid',x,21,u,476,431,clay);
    for(let i=0;i<7;i++){
      mass('box',x-side*(99+i*26),1-i*10,u,31,245,stone);
      mass('breach',x+side*(207+i*39),range(39,189),u+range(-23,26),31,83,clay);
    }
    // Eroded precinct walls alternate with open dune fields. The largest
    // walls are offset so a pilot can slip behind them from either saddle.
    for(const [v,z,h,turn] of side>0?
      [[926,2950,176,.11],[1190,3770,205,-.13],[1590,4930,278,.34],[932,5880,126,-.2]]:
      [[1040,3080,246,-.1],[976,4300,137,-.17],[1298,4950,322,.36],[1883,5930,224,.19]]){
      mass('pyramid',side*v,h,z,396,222,clay,turn);
      for(let j=-3;j<=3;j++){
        const at=side*(v-range(183,281));
        mass('breach',at,h-range(21,148),z+j*46,range(47,114),range(38,70),
          j%3?stone:copper,turn);
      }
    }
  }
  for(const [u,r,gap] of [[3060,206,8],[4600,174,19]]){
    // Retain both Phase 4A solar rings and their asymmetric escape slits.
    for(const side of sides)mass('box',side*r,-13,u,81,117,clay);
    const step=Math.PI/28;
    for(let i=-1;i<=29;i++){
      if(i>=gap&&i<gap+4)continue;
      const a=step*i;
      for(const [radius,w,d,color] of [[r,54,93,stone],[r-35,16,63,copper]]){
        box(Math.cos(a)*radius,Math.sin(a)*radius-15,u,w,step*(radius+.5*w),d,color,0,a);
      }
      box(Math.cos(a)*r,Math.sin(a)*r-15,u-47,49,3,8,clay,0,a);
    }
  }
}
