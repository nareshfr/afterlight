'use strict';

// Local v runs left to right as seen from the city, u towards the rim.
// The four districts share the radial approach and an inner orbital crossing
// at u=3400. All masses, spans and underpasses live in the same world plan
// as the cities, including anything that crosses a streaming-cell boundary.
function buildPerimeter(plan) {
  const axes = [
    ['salvage', 1, 0], ['reclaimed', 0, -1],
    ['whiteout', 0, 1], ['amber', -1, 0]
  ];
  for (const [region,c,s] of axes) {
    const yaw = Math.atan2(s,c);
    const random = AfterlightWorld.randomStream(plan.seed ^ 0x697afa, 8 + 3*c + s);
    const range = (a,b) => a + random()*(b-a);
    const pick = a => a[Math.floor(random()*a.length)];
    const add = (kind,v,y,u,w,h,d,color,turn=0,lean=0) =>
      plan.block(kind,v*c-u*s,y,v*s+u*c,w,h,d,color,yaw+turn,lean);
    const box = (...args) => add('box',...args);
    const mass = (kind,v,top,u,w,d,color,turn=0,base=-336) =>
      add(kind,v,(top+base)/2,u,w,top-base,d,color,turn);
    const mark = (name,v,u) => plan.mark(name,v*c-u*s,v*s+u*c);
    const speaker = (v,y,u) => plan.speaker(region,v*c-u*s,y,v*s+u*c);
    const steel=0x303943, iron=0x19242b, warm=0xffba7b;
    const sides=[-1,1];

    // Overlapping folded banks taper the ground back to the urban datum.
    // Each channel has a broad basin before the more constricted outer pass.
    const wet=region==='reclaimed'||region==='salvage';
    const dry=region==='amber';
    const bed=wet?0x46504c:dry?0x936344:0x9aafbc;
    if(wet) {
      for(let row=0;row<5;row++){
        const u=3060+row*465;
        const width=440+row*68;
        for(let i=-2;i<=2;i++){
          mass('box',i*width,-59.35,u,width,465,bed);
          add('flood',i*width,-59,u,width,1,465,region==='salvage'?0x384442:0x485f61);
        }
        // Retaining walls follow the steps in the reservoir's outline.
        for(const side of sides){
          const edge=side*width*2.5;
          mass('box',edge,-42,u,31,465,steel);
          for(let i=-2;i<=2;i++){
            mass('taper',edge,-36,u+i*92,88,23,bed);
          }
          if(row)mass('box',edge-side*86,-42,u-232,172,35,steel);
        }
      }
      // The front dam is also a flight path just above the waterline.
      for(let i=-5;i<=5;i++){
        const lip=i*200;
        mass('box',lip,-46,2828,200,48,steel);
        box(lip,-157,2801,180,188,9,iron);
        for(const sign of sides){
          mass('taper',lip+sign*97,-34,2806,29,139,bed);
          box(lip,-157+sign*89,2797,182,12,17,steel);
        }
      }
    } else {
      for(let i=0;i<9;i++){
        const u=2810+i*307;
        for(let j=-3;j<=3;j++) {
          const v=(310+22*i)*j+range(-42,42);
          // A bedrock shelf visible only in the crevasses between ridges.
          mass('box',v,range(-153,-122),u,560,420,bed);
          mass('dune',v,range(-82,3),u+95*Math.sin(i+1.27*j),range(731,1070),range(482,762),
            dry?pick([0xb07b51,0xa77449,0x986645]):pick([0xd1e1ec,0xb6cbdc,0xe4edf2]),
            range(-.86,.23),-204);
        }
      }
    }

    if(region==='salvage'){
      const rust=0x804930, ore=0x403c37, oxide=0x5a4739;
      // Broken windrows, with lengthwise breaks for skimming the runoff.
      for(const side of sides)for(let i=0;i<8;i++){
        const u=2950+i*273;
        for(let j=0;j<3;j++){
          if(i===2 && j===1 || random()<.17)continue;
          const v=side*(202+j*(310+i*24)+range(-98,98));
          const y=range(-27,8);
          mass('dune',v,y,u,range(270,441),range(300,526),pick([ore,oxide,steel]),range(-.5,.5),-107);
          for(let k=0;k<13;k++) {
            const dx=range(-91,91),du=range(-109,109);
            const dy=y-.42*Math.hypot(dx,du);
            add(k%4?'box':'pipe',v+dx,dy,u+du,range(29,98),range(7,23),range(11,36),
              pick([steel,iron,rust,oxide]),range(-2,2),range(-.5,.5));
          }
        }
      }
      // Staggered furnace batteries and feed conveyors. Alternating the
      // cantilevers creates open pockets at the ends of each transfer line.
      for (const [v,u,h,side] of [[-534,3040,155,1],[521,3680,241,-1],[-847,4260,191,1],[977,4340,124,-1]]) {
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
      mark('Breaker dock',0,3990);
      speaker(121,152,3900);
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
    }

    if(region==='reclaimed'){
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
      // Alternating terraces contain a canal with two lateral outlets.
      for(const side of sides)for(let i=0;i<7;i++){
        const u=2955+310*i;
        if((i===1&&side<0)||(i===4&&side>0))continue;
        const v=side*(i===1?653:range(388,542));
        const high=i===1?4:range(64,193);
        mass('box',v,high,u,320,225,shadow);
        box(v,high,u,332,8,231,stone);
        garden(v,high+4,u-116,301,4);
        for(let j=-3;j<=3;j++)mass('box',v+j*43,high-6,u-112,7,12,stone);
        const x=v-side*151;
        mass('box',x,-16,u,176,249,stone);
        garden(x,-16,u-125,146,3);
        if(i===1)continue;
        const rear=side*(825+47*i);
        const roof=range(80,266);
        mass('taper',rear,roof,u,371,272,stone);
        for(let j=0;j<4;j++)box(rear,roof-j*19,u,266+j*10,8,208+j*8,shadow);
        garden(rear,roof+4,u-104,240,3);
      }
      // Braced aqueduct, two broken spillways and a clear dry passage
      // between the curtains. Their lips are on the city-facing facade.
      mark('Twin falls',0,3710);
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

    if(region==='whiteout'){
      const rock=0x495662, snow=0xe2ecf3, ice=0x96c2d3;
      // Two broken mountain chains. Their saddle opens at the orbital pass.
      for(const side of sides)for(let i=0;i<8;i++){
        const u=2870+i*316;
        const x=side*range(493,659);
        const h=i===0?206:i===1||i===2?-19:range(266,526);
        mass('peak',x,h,u,719,380,rock);
        mass('peak',x,h+27,u,553,320,snow,0,-130);
        const outer=side*(879+i*70);
        const top=i===1||i===2?-14:range(369,582);
        mass('peak',outer,top,u,641,395,rock);
        mass('peak',outer+side*19,top+28,u,535,363,0xc3d9e6,0,-85);
        if(i===1||i===2)continue;
        for(let j=0;j<8;j++){
          const v=x-side*range(183,307),z=u+range(-155,155);
          const height=range(87,281);
          add('fin',v,height/2-108,z,range(54,106),height,97,
            j%3?ice:rock,range(-.4,.4),side*range(.05,.29));
        }
      }
      // The research station straddles the pass with ice below its galleries.
      mark('Ice relay',0,3930);
      speaker(-173,165,3890);
      for(const side of sides){
        mass('taper',side*185,180,3930,72,96,steel);
        box(side*185,181,3930,113,55,114,rock);
        box(side*185,209,3930,126,6,122,snow);
        for(let j=-4;j<=4;j++)
          add('light',side*185+j*11,186,3872,8,6,3,warm);
        for(let j=-2;j<=2;j++)
          add('frozen',side*185+j*16,136,3879,17,range(46,74),20,ice);
      }
      box(0,157,3930,357,18,52,steel);
      box(0,167,3930,351,4,55,snow);
      for(let j=-6;j<=6;j++)box(j*20,156,3930,5,21,57,rock);
      add('taper',-185,263,3930,12,105,12,steel);
      for(let j=0;j<4;j++)box(-185,265+11*j,3930,57-8*j,4,6,steel);
      add('light',-185,317,3930,4,4,4,warm);
    }

    if(region==='amber'){
      const stone=0x996745, clay=0x785038, copper=0x49332b;
      // A processional cut flanked by buried faces. Fragments step down
      // towards an open sand plain, leaving gaps between the buttresses.
      for(const side of sides){
        const u=side===1?4190:3880;
        const x=side*385;
        mass('pyramid',x,21,u,476,431,clay);
        add('mask',x,84,u,318,424,312,0xbb9069,-side*.76,side*.15);
        for(let i=0;i<7;i++){
          mass('box',x-side*(99+i*26),1-i*10,u,31,245,stone);
          mass('breach',x+side*(207+i*39),range(39,189),u+range(-23,26),31,83,clay);
        }
        for(let i=0;i<9;i++){
          const z=2840+i*273;
          const height=i===2?4:range(96,272);
          const v=side*(796+i*56+range(-123,122));
          mass('pyramid',v,height,z,423,237,clay,.12);
          for(let j=0;j<5;j++){
            mass('breach',v-side*range(127,266),height-range(14,126),z+range(-97,97),
              range(47,114),range(61,141),stone,.12);
          }
        }
      }
      mark('Sun vault',0,3060);
      for(const [u,r,gap] of [[3060,206,8],[4600,174,19]]){
        // Collapse leaves one asymmetric escape slit in each solar ring.
        for (const side of sides)mass('box',side*r,-13,u,81,117,clay);
        const step=Math.PI/28;
        for(let i=-1;i<=29;i++){
          if(i>=gap&&i<gap+4)continue;
          const a=step*i;
          for(const [radius,w,d,color] of [[r,54,93,stone],[r-35,16,63,copper]]){
            box(Math.cos(a)*radius,Math.sin(a)*radius-15,u,w,
              step*(radius+.5*w),d,color,0,a);
          }
          box(Math.cos(a)*r,Math.sin(a)*r-15,u-47,49,3,8,clay,0,a);
        }
      }
    }
  }
}
