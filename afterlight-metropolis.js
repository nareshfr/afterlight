'use strict';

// Survey coordinates are east, altitude, north. Reserve the streets first:
// their direction is independent of the cells used for rendering.
function buildMetropolis(plan){
  const {seed,block,tower,display,speaker,mark,bridge,urban}=plan;
  const {PI,cos,sin,hypot,abs}=Math;
  const steel=0x293943,iron=0x374651,ash=0x51606a,black=0x121e28;
  const lamp=0xffbc78,ice=0xbdeafa;
  const roads=[],lots=[],bucket=new Map();
  function street(width,...points){
    for(let i=1;i<points.length;i++){
      const [x,n]=points[i-1],dx=points[i][0]-x,dn=points[i][1]-n;
      roads.push({x,n,dx,dn,width,length2:dx*dx+dn*dn});
    }
  }
  street(76,[0,-3550],[0,3550]);
  street(110,[-3720,0],[3720,0]);
  street(94,[0,-2150],[-760,-1760],[-1060,-740],[-900,200],[-720,1340],[0,2100]);
  street(115,[0,-2150],[880,-1530],[1310,-520],[1100,760],[560,1580],[0,2100]);
  // The factory viaduct, oblique cuts and arcades provide interception lines.
  street(61,[-3580,-1750],[-1060,-740],[0,-350],[1100,760],[3520,1900]);
  street(66,[3520,-1640],[880,-1530],[380,-1060],[-380,-1060],[-610,-1290],[-2260,-1530],[-3330,-2550]);
  street(58,[-3500,1650],[-1800,920],[-180,1250],[1180,2080],[2560,2200],[3390,1650]);
  street(88,[-2190,-2400],[2250,-2400]);
  for(const s of [-1,1]){
    street(105,[3400*s,-2270],[3400*s,2270]);
    street(105,[-2270,3400*s],[2270,3400*s]);
    street(74,[3400*s,1750],[2540*s,1610],[1730*s,2200],[1260*s,3350]);
    street(78,[3350*s,-1700],[2650*s,-2480],[1920*s,-2400],[1450*s,-3400]);
    street(64,[-1850,2500*s],[-300,2810*s],[1270,2710*s],[2240,1910*s]);
  }
  // The rim expressways join at four diagonal saddles. They leave the
  // old centre intact and give the outer crossings a second approach.
  for(const s of [-1,1]){
    street(95,[5520*s,-3000],[5520*s,3000]);
    street(95,[-3000,5520*s],[3000,5520*s]);
    for(const t of [-1,1]){
      street(86,[5520*s,2550*t],[4130*s,4130*t],[2550*s,5520*t]);
      street(70,[3400*s,1970*t],[3650*s,2770*t],[4130*s,4130*t]);
      street(64,[1980*s,3400*t],[2980*s,3630*t],[4130*s,4130*t]);
    }
  }
  function reserve(x,n,r){
    const a={x,n,r};
    for(let i=Math.floor((x-r)/400);i<=Math.floor((x+r)/400);i++)
      for(let j=Math.floor((n-r)/400);j<=Math.floor((n+r)/400);j++){
        const k=i*100+j;
        if(!bucket.has(k))bucket.set(k,[]);
        bucket.get(k).push(a);
      }
  }
  function clear(x,n,r){
    if(!urban(x,n,r))return false;
    for(const a of roads){
      const u=Math.max(0,Math.min(1,((x-a.x)*a.dx+(n-a.n)*a.dn)/a.length2));
      if((x-a.x-u*a.dx)**2+(n-a.n-u*a.dn)**2<(r+a.width)**2)return false;
    }
    for(let i=Math.floor((x-r)/400);i<=Math.floor((x+r)/400);i++)
      for(let j=Math.floor((n-r)/400);j<=Math.floor((n+r)/400);j++){
        const nearby=bucket.get(i*100+j);
        if(nearby)for(const a of nearby)if((a.x-x)**2+(a.n-n)**2<(r+a.r)**2)return false;
      }
    return true;
  }
  function mass(kind,x,n,w,d,top,c=steel,yaw=0,base=-346){
    block(kind,x,(top+base)/2,n,w,top-base,d,c,yaw);
  }
  function deck(x,y,n,w,d,yaw=0,tint=lamp){
    block('box',x,y,n,w,14,d,iron,yaw);
    block('box',x,y-9,n,w-5,5,d+3,black,yaw);
    for(const side of [-1,1]){
      const z=side*d/2;
      block('box',x-z*sin(yaw),y+7,n+z*cos(yaw),w,4,4,steel,yaw);
      const count=Math.floor(w/52);
      for(let i=0;i<count;i++){
        const u=(i-(count-1)/2)*52;
        block('light',x+u*cos(yaw)-z*sin(yaw),y+5,n+u*sin(yaw)+z*cos(yaw),8,1.1,4,tint,yaw);
      }
    }
  }

  // Twin Gate. A raised beam, two steep hollow shoulders and a lower rail slot.
  mark('Twin Gate',0,-2284);
  for(const s of [-1,1]){
    reserve(s*179,-2284,129);
    tower(s,s*179,422,-2284,134,124,'gate');
    mass('fin',s*251,-2284,56,92,302,iron,s===1?0:PI);
    for(const k of [-1,1])mass('box',s*179+34*k,-2224,14,18,255,steel);
  }
  bridge(0,146,-2284);
  deck(0,380,-2284,296,42);
  // Elevated train hall with a double-height bypass under the tracks.
  mark('Interchange',0,-1324);
  bridge(0,146,-1804);
  bridge(0,146,-1324);
  speaker('midnight',76,146,-1324);
  for(const s of [-1,1]){
    reserve(142*s,-1804,100);
    reserve(190*s,-1324,196);
    tower(s,s*181,253,-1804,146,102,'blade');
    mass('shaft',s*199,-1324,164,276,225,iron);
    for(let i=-2;i<=2;i++){
      mass('taper',s*222,-1324+i*46,149,38,292-18*abs(i),steel,0,216);
      mass('box',s*113,-1324+i*46,18,26,208,ash);
      block('light',s*103,101,-1324+i*46,2,29,3,lamp);
    }
    deck(0,-40,-1324+s*88,372,42,.12);
  }
  deck(0,215,-1324,344,103);
  // Offset line over the shared border, open to a low north-south crossing.
  for(const s of [-1,1]){
    reserve(228*s,290,142);
    tower(s,228*s,310,290,168,135,'spire');
  }
  deck(0,162,290,432,40,0,ice);
  // East and west approaches to the divide use different vertical lines.
  // The lower tramway is recessed among the west-side utility stacks.
  for(const s of [-1,1]){
    const x=2200*s;
    bridge(x,s===1?146:-78,0,'x');
    for(const k of [-1,1]){
      reserve(x,k*159,100);
      tower(k,x,s===1?302:74,k*159,112,110,k===1?'spire':'terrace',PI/2);
    }
  }

  // Stepped retaining wall and wet docks around an excavated western reservoir.
  const bx=-1060,bn=-740;
  mark('Flood basin',bx,bn);
  reserve(bx,bn,564);
  mass('box',bx,bn,886,822,-81,black);
  block('flood',bx,-80,bn,886,1,822,0x486571);
  for(let i=0;i<24;i++){
    const a=i*PI/12,x=bx+477*cos(a),n=bn+447*sin(a);
    if(i%6===0 || i===10 || i===19 || i===22)continue;
    const yaw=a+PI/2;
    mass('box',x,n,125,120,-32,steel,yaw);
    if(i%3===1){
      tower(1,x,4,n,94,102,'works',yaw);
    }else{
      mass('drum',x,n,64,64,-15,iron,yaw,-32);
      block('light',x,-14,n,3,2,3,lamp);
    }
  }
  // Civic stage: an open square enclosed on three sides by stair-stepped galleries.
  mark('Civic terrace',660,-745);
  reserve(660,-745,365);
  mass('box',660,-745,475,460,-113,iron);
  for(const s of [-1,1])for(let k=0;k<3;k++){
    const x=660+s*(140+k*38),n=-745+k*24;
    mass('box',x,n,45,392-k*48,40+k*61,steel);
    deck(x,42+k*61,n,410-k*48,55,PI/2);
  }
  tower(1,660,284,-505,240,134,'terrace',PI/2);
  deck(660,127,-930,346,39);
  // Western works, steam banks, overhead ducts and a long, recessed dry dock.
  mark('Western works',-2320,-2160);
  reserve(-2320,-2130,430);
  for(let i=-1;i<=1;i++){
    for(const s of [-1,1]){
      const x=-2320+i*222,n=-2130+s*119;
      tower(s,x,27+i*23,n,152,124,'works',.1);
      mass('box',x,n,211,160,-98,steel,.1);
    }
    block('pipe',-2320+i*222,20,-2130,174,14,14,ash,PI/2);
  }
  mass('box',-2320,-2130,722,150,-142,black);


  // Holographic is a chain of plazas with concentric commercial galleries
  // and narrow radial streets. Each projector has a single physical home.
  const slate=0x313a51,glass=0x192539,nickel=0x657289;
  function dais(name,x,n,y,w,h,side){
    const floor=y-h*.51;
    reserve(x,n,w*.8+35);
    mass('shaft',x,n,w,136,floor-12,glass);
    mass('flare',x,n,w*1.24,159,floor-6,slate,0,floor-44);
    mass('drum',x,n,w*1.24,151,floor,nickel,0,floor-6);
    mass('drum',x,n,w,120,floor+3,glass,0,floor);
    for(let k=0;k<16;k++){
      const a=k*PI/8;
      block('box',x+w*.53*cos(a),floor+1,n+65*sin(a),11,2,6,slate,a);
      block('light',x+w*.53*cos(a),floor+2,n+65*sin(a),2,1,2,ice);
    }
    display(name,x,y,n,w,h,-side*.5);
    const wall=x+side*(w*.6+125);
    reserve(wall,n,149);
    mass('shaft',wall,n,151,203,406,glass);
    for(let j=-4;j<=4;j++){
      const edge=wall-side*(91-2*j*j);
      mass('fin',edge,n+j*21,54,17,410+21*j,slate,side>0?PI:0);
      block('light',edge-side*26,31,n+j*21,2,75,2,j%2?lamp:ice);
    }
  }
  mark('MIRA',184,2250);
  dais('mira',184,2250,96,155,224,1);
  speaker('holographic',184,96,2250);
  mark('Pelagia',-942,1220);
  dais('pelagia',-942,1220,116,148,206,-1);
  reserve(0,2100,431);
  reserve(-720,1220,305);
  reserve(1080,880,389);
  dais('nacre',1380,1300,143,138,201,1);
  // The west gallery faces the avenue. Tiers taper towards its open square.
  for(let i=0;i<5;i++){
    const a=(.77+.115*i)*PI,x=508*cos(a),n=2190+508*sin(a);
    reserve(x,n,131);
    tower(-1,x,315+103*cos(i*1.8),n,146,186,'blade',a);
  }
  // A shared sky concourse rests on the flanking pair.
  for(const s of [-1,1]){
    reserve(s*190,740,144);
    tower(s,s*190,319,740,162,151,'gate');
  }
  deck(0,275,740,440,50,0,ice);
  deck(0,-34,740,440,64,0,ice);

  // Plan neighbourhoods in descending order of parcel size. A conservative
  // exclusion radius keeps service details and crowns out of reserved lanes.
  const rand=AfterlightWorld.randomStream(seed^0x36a72b,81);
  function parcel(x,n,w,d,h,yaw,family){
    const radius=hypot(w,d)*.5+15;
    if(!clear(x,n,radius))return;
    reserve(x,n,radius+8);
    lots.push({x,n,w,d,h,yaw,family});
  }
  // Blades follow the business crescents. Split them at the radial avenues.
  for(const [cx,cn,r,bays] of [[0,2100,811,24],[0,2100,1070,32],[-720,1210,540,17],
                              [1080,880,610,18],[2200,2360,634,20],[-2460,2570,671,22]]){
    for(let i=0;i<bays;i++){
      const a=2*PI*i/bays;
      parcel(cx+r*cos(a),cn+r*sin(a),99,135,270+151*sin(a*3)+rand()*40,a,i%3?'blade':'spire');
    }
  }
  // Freight sheds border the diagonal viaduct. Parallel pipe alleys
  // contrast with the tall civic blocks and the round projection courts.
  for(let band=-3;band<=3;band++)for(let j=0;j<10;j++){
    const yaw=.39,x=-3300+236*j-78*band,n=-1630+97*j+197*band;
    parcel(x,n,161,82,rand()*100-39,yaw,rand()<.45?'works':'shed');
  }
  for(let band=0;band<4;band++)for(let j=0;j<10;j++){
    const x=474+259*j,n=-470-248*band-36*j;
    parcel(x,n,162,124,316-72*band+rand()*57,-.138,'terrace');
  }

  // The remaining land is packed with local typologies. Tall clusters sit
  // at the ends of avenues. Low shoulders open long views across the rim.
  for(let i=0;i<13400;i++){
    const x=(rand()-.5)*10300,n=(rand()-.5)*10300;
    const north=n>0,works=x<-1400 && n<0;
    const a=i<3000?1.35:i<7800?1:.68;
    const w=(84+rand()*58)*a,d=(106+rand()*71)*a;
    const peak=.5+.24*cos(x/403+n/340)+.26*sin(n/271-x/498);
    const h=(works?25:76)+(north?312:248)*peak+(a-1)*110+rand()*39;
    const yaw=north?Math.atan2(n-1930,x)+(x>0?.12:0):works?.39:n<-2440?.18:x<0?-.34:-.138;
    const kinds=works?['shed','works','terrace','blade']:north?
      ['spire','gate','blade','arcade','spire','arcade']:['plant','terrace','spire','blade','gate','terrace'];
    const family=kinds[Math.floor(rand()*kinds.length)];
    if(hypot(x,n)<=5150)parcel(x,n,w,d,h,yaw,family);
  }
  // Lower terraced freight halls on the south side, fan-shaped galleries
  // on the north. Place in polar bands with generous gaps at the saddles.
  for(let belt=0;belt<8;belt++){
    const radius=5090+226*belt;
    for(let i=0;i<154;i++){
      const a=(i+.46*(belt%2))*PI/77;
      const x=radius*cos(a),n=radius*sin(a);
      if(Math.abs(Math.abs(x)-Math.abs(n))<320)continue;
      const tall=n>0&&belt%3===1;
      parcel(x,n,112+rand()*84,100+rand()*66,
        (tall?212:38)+rand()*110+48*cos(a*21),a+PI/2,
        n<0?(belt%3?'shed':'plant'):tall?'blade':'arcade');
    }
  }
  for(const {x,n,w,d,h,yaw,family} of lots){
    if(family==='shed'){
      mass('box',x,n,w,d,h,steel,yaw);
      for(let j=-1;j<=1;j++){
        const u=j*w*.28;
        mass('taper',x+u*cos(yaw),n+u*sin(yaw),w*.24,d*.94,h+12,iron,yaw,h);
      }
      block('light',x-d*.5*sin(yaw),h-6,n+d*.5*cos(yaw),w*.4,1,2,lamp,yaw);
    }else if(family==='arcade'){
      mass('shaft',x,n,w*.83,d*.83,h,slate,yaw);
      for(let j=0;j<4;j++){
        const y=h-j*48;
        mass('flare',x,n,w,d,y,glass,yaw,y-19);
        block('box',x,y,n,w,3,d,iron,yaw);
        block('light',x-d*.5*sin(yaw),y-1,n+d*.5*cos(yaw),w*.53,1.2,2,j===2?ice:lamp,yaw);
      }
    }else tower(x<0?-1:1,x,h,n,w,d,family,yaw);
  }
}
