'use strict';

// The carrier lanes and machinery are stationed by slab. Runoff and slag
// ridges are continuous in absolute metres, including across origin shifts.
const SalvageWastes = (() => {
  const L=AfterlightWorld.length, ramp=AfterlightRoute.ramp;
  function noise(x,z,seed) {
    const i=Math.floor(x), j=Math.floor(z), u=ramp(x-i), v=ramp(z-j);
    function at(a,b) {
      let n=Math.imul(a,374761393)^Math.imul(b,668265263)^seed;
      n=Math.imul(n^(n>>>13),1274126177);
      return ((n^(n>>>16))>>>0)/4294967296;
    }
    return (1-v)*((1-u)*at(i,j)+u*at(i+1,j))+v*((1-u)*at(i,j+1)+u*at(i+1,j+1));
  }
  function field(path,id,index,locked,seed){
    return (x,d)=>{
      const z=id*L+d, route=path.sample(d);
      const coarse=noise(x/172,z/219,seed), fold=noise(x/48,z/65,seed);
      const grit=noise(x/12,z/15,seed), chip=noise(x/5,z/6,seed);
      const channel=Math.abs(x+130*Math.sin(.006*z)+58*Math.sin(.017*z+.6)+58*(fold-.5));
      // Long shallow tidal yards alternate with tall windrows.
      const basin=ramp((noise(z/880,1,seed^171)-.20)*1.85);
      const heaps=ramp((coarse+.29*fold-.28)*1.31);
      const elevation=-61+heaps*(13+basin*62+18*fold)+16*(fold-.5)+12*(grit-.5)+6*(chip-.5);
      const gorge=ramp((channel-8+18*(grit-.5))/89);
      const bank=ramp((Math.abs(route.x-x)-55)/110);
      let y=Math.min(-66+(elevation+66)*gorge,route.y-48+bank*98);
      if(!locked){
        const through=index*L+d;
        const remaining=(AfterlightRoute.green-AfterlightRoute.wastes)*L-through;
        // Solid apron hides the start of the settling pools. Sink the last
        // shoals below the canal datum before the first green district slab.
        y=Math.max(y,-51-38*ramp((through-480)/160));
        y=-460+(y+460)*ramp(through/395);
        y=-85+(y+85)*ramp(remaining/630);
      }
      return y;
    };
  }
  function plan(seed,id,index){
    const rng=AfterlightWorld.randomStream(seed^0x14827,id);
    const side=rng()>.5?1:-1;
    const slot=((index%8)+8)%8;
    const ship=slot===0 || (slot===4 && rng()<.52);
    // Transfer lanes need clear air at the end of their run. Never put
    // adjacent identical cranes in the same view.
    const plant=['digger','open','crusher','crane','open','silos','digger','open'][slot];
    if(slot===6 && rng()<.5)return {side,ship,plant:'open'};
    if(slot===7 && rng()<.6)return {side,ship,plant:'crusher'};
    return {side,ship,plant};
  }

  function works(plan,path,random,place,effect,transition,depot) {
    const iron=0x414647, steel=0x626462, soot=0x21282a, rust=0x784532, paint=0xad743c;
    const b=(...args)=>place('box',...args), fit=(...args)=>place('fitting',...args);
    const light=(x,y,d,w=2,color=0xffaa52)=>place('light',x,y,d,w,1.25,1.4,color);
    const drum=(...args)=>place('drum',...args);
    function girder(x,y,d,u,v,z,h,w,c,draw=b){
      const dx=u-x,dz=z-d;
      draw((x+u)/2,(y+v)/2,(d+z)/2,Math.hypot(dx,v-y,dz),h,w,c,
        Math.atan2(dz,dx),Math.atan2(v-y,Math.hypot(dx,dz)));
    }
    function truss(x,y,d,u,v,w,steps){
      for(const k of [-1,1]){
        girder(x,y+k*5,d,u,v+k*5,d,2.2,w,iron);
        girder(x,y+k*6,d-w/2,u,v+k*6,d,.85,1,paint,fit);
      }
      for(let j=0;j<steps;j++){
        const h=j%2?5:-5;
        girder(x+(u-x)*j/steps,y+(v-y)*j/steps+h,d,u-(u-x)*(steps-j-1)/steps,v-(v-y)*(steps-j-1)/steps-h,d,2,w*.83,rust);
      }
    }
    const s=plan.side, bounds=path.envelope(0,480), base=transition?-460:-105;
    const rim=side=>side<0?bounds.left:bounds.right;
    const x=rim(s)+s*(224+random()*47), d=172+random()*(plan.ship?6:100);
    const y=path.sample(d).y+23+random()*25;
    function pillar(X,D,w,h){
      place('taper',X,(h+base)/2,D,w,h-base,w,iron);
      b(X,h-7,D,w+2,4,w+2,rust);
    }
    function chimney(X,D,H,w){
      place('taper',X,(base+H)/2,D,w,H-base,w,steel);
      for(let j=1;j<=3;j++)b(X,H-j*9,D,w*.85,3,w*.85,rust);
      b(X,H,D,w,.85,w,soot);
      light(X,H+1,D-w/2);
      effect('steam',X,H,D,36);
    }
    if(plan.plant==='digger'||plan.plant==='crane'){
      if(plan.plant==='crane')depot?.(x,y,d);
      const mining=plan.plant==='digger';
      // Twin bogies, slewing ring, counterweight and stayed lattice boom.
      for(const k of [-1,1]){
        b(x+k*30,base/2,d,37,-base+34,111,soot);
        for(let j=-3;j<=3;j++)b(x+k*30,10,d+j*15,42,20,9,iron);
        pillar(x+k*23,d,31,y-9);
        for(let j=-4;j<=4;j++){
          fit(x+k*30+j*3.6,4,d-56,1.5,24,2,rust);
          fit(x+j*7,y+3,d+k*32,3,22,2,steel);
        }
        girder(x+k*28,12,d-18,x-k*25,y-16,d-18,5,6,rust);
        b(x+k*48,y+28,d-4,21,16,41,steel);
        for(let j=0;j<4;j++)fit(x+k*48,y+24+j*3,d-25,20,1,1,soot);
        b(x+k*40,y-5,d-33,57,3,6,rust);
        light(x+k*62,y-4,d-37);
      }
      drum(x,y-10,d,99,9,99,steel);
      b(x,y+4,d,145,23,63,iron);
      b(x+s*62,y+24,d,43,36,73,rust);
      for(let j=-4;j<=4;j++)fit(x+s*62+j*4,y+25,d-37,1,32,2,steel);
      for(const k of [-1,1]){
        girder(x+k*44,y+14,d,x+s*10,y+101,d,9,19,steel);
        girder(x+k*44,y+14,d-11,x+s*10,y+101,d-11,1.4,2,paint,fit);
      }
      const tip=x-s*138, top=y+(mining?-27:48);
      truss(x,y+7,d,tip,top,23,12);
      for(const k of [-1,1]){
        girder(x+s*10,y+100,d+k*8,tip,top+6,d+k*8,.95,.95,soot);
        girder(x+s*10,y+100,d+k*8,x+s*77,y+25,d+k*8,1.3,1.3,soot);
      }
      for(let i=0;i<4;i++){
        girder(x+s*(8+i*5),y+84-i*11,d-10,x+s*(14-i*7),y+76-i*14,d-10,2,3,rust);
      }
      b(x,y+23,d-30,38,14,22,steel);
      b(x,y+24,d-42,36,6,2,soot);
      light(x-13,y+24,d-43,5,0xc4ecff);
      light(x+s*10,y+102,d);
      if(mining){
        // Twin cheek rings, individual buckets and radial webbing.
        for(let j=0;j<16;j++){
          const a=j*Math.PI/8,u=Math.cos(a),v=Math.sin(a);
          for(const k of [-1,1]){
            b(tip+u*31,top+v*31,d+k*11,13.1,3.5,3,steel,0,a+Math.PI/2);
            if(j%2===0)b(tip+u*16,top+v*16,d+k*9,32,2,3,iron,0,a);
          }
          b(tip+u*34,top+v*34,d,10,9,22,rust,0,a+.25);
          fit(tip+u*39,top+v*39,d,1,9,25,paint,0,a+.25);
        }
        b(tip,top,d,15,15,32,soot);
      }else{
        for(const k of [-1,1])b(tip+k*5,top-41,d,1,76,1,soot);
        b(tip,top-80,d,18,6,11,rust,0,.28);
        for(const k of [-1,1])b(tip+k*8,top-88,d,3,16,6,steel,0,k*.45);
      }
    }
    if(plan.plant==='crusher'||plan.plant==='silos'){
      for(let i=0;i<4;i++){
        const z=90+i*91, roof=y+42+random()*55;
        if(plan.plant==='silos'){
          drum(x, (roof+base)/2,z,78,roof-base,78,steel);
          for(let j=0;j<5;j++)drum(x,roof-j*22,z,81,3,81,j%2?iron:rust);
          drum(x,roof+3,z,56,6,56,soot);
        }else{
          for(const k of [-1,1])pillar(x+k*45,z,25,roof);
          place('flare',x,y+6,z,99,79,79,rust);
          b(x,roof-20,z,137,52,87,steel);
          b(x-s*69,roof-15,z,4,21,72,soot);
          for(let j=-4;j<=4;j++)fit(x-s*72,roof-15,z+j*8,4,26,1.5,iron);
          b(x,roof+8,z,145,5,90,iron);
          b(x,roof-19,z-44,112,30,3,soot);
          for(let j=-6;j<=6;j++){
            fit(x+j*9,roof-19,z-46,6,29,3,j%3?iron:rust);
            fit(x+j*9,roof+12,z-44,.52,6,.52,steel);
          }
          fit(x,roof+15,z-44,111,.7,.7,steel);
          b(x,roof-38,z-44,135,3,10,rust);
          for(const k of [-1,1]){
            b(x+k*53,roof-16,z-48,6,54,8,iron);
            girder(x+k*46,y-18,z-27,x,roof-27,z-27,5,4,rust);
            light(x+k*53,roof-40,z-48);
          }
          drum(x,roof+15,z,42,14,42,iron);
          drum(x,roof+23,z,49,3,49,steel);
          light(x-s*73,roof-29,z,3);
        }
        if(i%2)chimney(x+s*102,z,roof+92,24);
      }
      const t=x-s*157;
      truss(x,y+32,128,t,y-18,17,11);
      pillar(t,128,18,y-18);
      for(let i=0;i<3;i++)place('pipe',x-s*83,y-4+i*6,154,161,4,4,i===1?rust:steel,0,s*.31);
      b(t,y-22,128,41,8,53,iron);
      light(t,y-17,102,4,0xc5efff);
    }
    // A distant works can be seen across open mudflats. Buckled transfer
    // lines and their piers mark the opposite bank in denser passages.
    if(plan.plant!=='open'||random()<.4){
      const u=rim(-s)-s*(470+random()*340);
      for(let i=0;i<3;i++){
        const h=80+random()*109;
        b(u-i*s*70,(base+h)/2,d,67,h-base,170,iron);
        chimney(u-i*s*70,d+55,h+60+random()*106,17);
      }
      if(plan.plant!=='open'){
        const v=rim(-s)-s*90;
        truss(v,24,360,u,99,16,18);
        for(let j=0;j<4;j++)pillar(v+(u-v)*j/4,360,17,24+75*j/4);
        girder(v,25,360,v-46*s,-48,410,9,9,rust);
        light(v,31,351);
      }
    }
  }
  return {field,plan,works};
})();

// One baked relief tile for the small fragments between piles. The dark
// offset and bright lip remain legible in the mip chain at grazing angles.
function salvageTile(T) {
  const canvas=document.createElement('canvas');
  const n=canvas.width=canvas.height=768, ctx=canvas.getContext('2d');
  const rng=AfterlightWorld.randomStream(312,89);
  ctx.fillStyle='#242623';ctx.fillRect(0,0,n,n);
  const metals=['#434544','#59534a','#915c41','#696b64','#333938','#262f30','#706654','#948d78','#494b46'];
  for(let i=0;i<12300;i++){
    const x=rng()*n,y=rng()*n,a=rng()*Math.PI;
    const size=1+rng()**3*26, w=size*(.09+.71*rng()), c=metals[Math.floor(rng()*metals.length)];
    for(const dx of [0,x<n/2?n:-n])for(const dy of [0,y<n/2?n:-n]){
      if(dx&&Math.min(x,n-x)>44||dy&&Math.min(y,n-y)>44)continue;
      ctx.setTransform(1,0,0,1,x+dx,y+dy);ctx.rotate(a);
      ctx.fillStyle='#0c1112';ctx.fillRect(-2,-1,size+4,w+4);
      ctx.fillStyle=c;ctx.fillRect(0,0,size,w);
      ctx.fillStyle='#d2c7ac';ctx.fillRect(0,0,size,.84);
      ctx.fillStyle='#181f1f';
      if(i%3===0)for(let j=2;j<size-1;j+=3)ctx.fillRect(j,1,1,w*.82);
      if(i%5===0)ctx.fillRect(1,w*.68,size,.8);
    }
  }
  const tex=new T.DataTexture(new Uint8Array(ctx.getImageData(0,0,n,n).data.buffer),n,n,T.RGBAFormat);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter; tex.minFilter=1008;
  tex.generateMipmaps=tex.needsUpdate=true;
  return tex;
}

// Bake a small library once. Each design, including a complete ship, can
// then be drawn in one call irrespective of its number of panels and ribs.
function salvageKit(T,shapes) {
  const hull=0x363f40, dark=0x161d1e, strip=0x696962, rust=0x804931, ochre=0xb57a38;
  const alloy=[0x64665e,0x464a49,0x49443d,0x928977,0x5f382b,0x394549,0x9d673c];
  const pipe=new T.CylinderGeometry(.5,.5,1,8,1,true).rotateZ(Math.PI/2);
  const cable=new T.TorusGeometry(.45,.045,3,9);
  const point=new T.Vector3(), mat=new T.Matrix4(), axis=new T.Matrix4();
  function kit(type) {
    const r=AfterlightWorld.randomStream(21,type);
    const pos=[], colors=[];
    function part(shape,x,y,z,w,h,l,c,yaw=0,tilt=0,roll=0){
      const {position}=shape.attributes, ids=shape.index;
      mat.makeRotationY(yaw).multiply(axis.makeRotationZ(tilt)).multiply(axis.makeRotationX(roll));
      mat.scale(point.set(w,h,l)).setPosition(x,y,z);
      for(let i=0;i<(ids?ids.count:position.count);i++){
        point.fromBufferAttribute(position,ids?ids.getX(i):i).applyMatrix4(mat);
        pos.push(point.x,point.y,point.z);
        colors.push(((c>>16)&255)/255,((c>>8)&255)/255,(c&255)/255);
      }
    }
    const b=(...a)=>part(shapes.box,...a);
    if(type===5){
      // Suspended ore train. A narrow upper spine, six independently
      // armoured bins and a hollow service trench between the lift rails.
      part(shapes.shaft,0,12,0,223,18,71,hull);
      part(shapes.flare,0,22,-7,186,11,50,strip);
      b(-22,28,-6,123,6,38,dark);
      for(let i=-3;i<=3;i++){
        const x=i*28;
        part(shapes.flare,x,-8,0,26,36,60,i%3===0?rust:hull);
        b(x,-17,0,24,4,47,dark);
        for(let j=-2;j<=2;j++)b(x+j*4,-28,0,2,6,21,strip);
        for(const s of [-1,1]){
          b(x,1,s*32,24,15,6,dark);
          b(x,4,s*36,24,9,2,i%3===0?ochre:strip);
          b(x,-6,s*27,20,17,4,hull,0,0,-s*.32);
          for(let j=-2;j<=2;j++)b(x+j*4,1,s*35,1,14,2,strip);
          b(x,14,s*36,26,4,5,dark);
          b(x,14,s*39,6,1.3,1,0xffad4c);
          b(x,-18,s*18,26,7,9,dark);
          b(x,-22,s*18,21,1,6,strip);
          b(x,20,s*35,1,8,5,rust);
        }
      }
      for(const s of [-1,1]){
        part(shapes.citadel,s*89,22,0,32,29,52,hull);
        b(s*87,30,26,29,5,2,dark);
        b(s*87,30,27.4,14,1,1,0xffad4c);
        for(let j=0;j<4;j++){
          b(s*(83+j*4),42+j%3*4,0,.62,19+j%3*8,.62,dark);
          b(s*(83+j*4),52+j%3*8,0,.9,1,.9,0xffad4c);
        }
        for(const k of [-1,1]){
          part(shapes.taper,s*94,0,k*32,24,24,22,hull);
          part(shapes.drum,s*94,-14,k*32,18,9,18,dark);
          part(shapes.drum,s*94,-19,k*32,12,1,12,0xcaffff);
        }
        part(pipe,0,22,s*29,179,3,3,dark);
        for(let j=0;j<23;j++)b(j*8-88,22,s*29,.94,5,6,strip);
      }
      for(let i=0;i<110;i++)b(r()*150-75,29+r()*4,r()*34-17,2+r()*13,2+r()*7,4+r()*4,r()<.5?strip:hull);
      // Unequal fore and aft service decks break up the cargo silhouette.
      part(shapes.flare,-54,39,0,42,15,44,hull);
      b(-60,46,3,58,3,48,strip);
      b(-56,44,25,41,3,1,dark);
      for(let i=0;i<6;i++)b(-73+i*5,44,26,2,1,1,0xffad4c);
      for(let i=0;i<3;i++)b(-57+i*4,55,0,1,24+8*i,1,hull);
      for(const k of [-1,1]){
        part(shapes.taper,k*73,-21,0,22,32,57,dark);
        part(shapes.drum,k*73,-38,0,16,6,16,strip);
        b(k*73,-42,0,9,2,8,0xcaffff);
        for(let i=0;i<5;i++)b(k*73,-32+i*3,26,21,.8,3,strip);
      }
      b(0,-32,0,17,4,16,dark);
      b(0,-34,0,13,1,12,0xcaffff);
    } else {
      const count=type===0?5:10;
      for(let j=0;j<count;j++){
        const span=r()*10+3;
        b((r()-.5)*12,r()*3,(r()-.5)*10,span,.23+r()*1.6,r()*4+.5,alloy[Math.floor(r()*7)],r()*6,r()-.5,r()*1.5);
      }
      if(type===1){
        for(let i=0;i<3;i++){
          part(pipe,0,2,i*2-3,15-i,2,2,i%2?rust:strip,0,.28);
          part(cable,6.6-i*.48,3.9-i*.14,i*2-3,2.3,2.3,2.3,dark,1.57);
        }
      }else if(type===2){
        // Scrapped tracked hauler, crushed cab and detached drive wheels.
        b(0,3,0,15,3,7,rust);
        part(shapes.taper,4,5.5,0,5,3,6,strip);
        b(4,5.8,0,5.1,1.7,6.3,dark);
        for(const s of [-1,1]){
          b(-2,5,s*3,10,2,.4,ochre,0,s*.1);
          for(let j=-1;j<=1;j++)part(pipe,j*5,2,s*3.4,2,3.9,3.9,dark,1.57);
        }
      }else if(type===3){
        part(shapes.drum,0,2,0,9,4,9,hull);
        for(let j=0;j<3;j++)part(cable,j-2,3,j,9,7,8,rust,.4+j*.48,.25);
        for(let j=0;j<9;j++)b(j-4,4,1,.4,3,6,strip,0,.4);
      }else if(type===4){
        for(let j=-4;j<=4;j++)b(2,3,j,13,.48,.54,strip,.2,.6);
        b(1,2,0,9,1,10,rust,.2,.6);
        part(shapes.breach,-4,2,2,5,7,4,0x8a8779,1,.9);
      }
    }
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
    geo.setAttribute('oxide',new T.Float32BufferAttribute(colors,3));
    geo.computeVertexNormals();
    return geo;
  }
  return [0,1,2,3,4,5].map(kit);
}

function salvageMetal(T,weather,uniforms){
  const metal=new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      attribute vec3 oxide;
      varying vec3 site,face,paint;
      void main(){
        mat4 m=modelMatrix;
        #ifdef USE_INSTANCING
          m*=instanceMatrix;
        #endif
        site=(m*vec4(position,1.)).xyz;
        face=normalize(mat3(m)*normal);
        paint=oxide;
        gl_Position=projectionMatrix*viewMatrix*vec4(site,1.);
      }`,
    fragmentShader:weather.atmosphere+`
      varying vec3 site,face,paint;
      void main(){
        vec3 v=site-cameraPosition;
        float d=length(v);
        vec3 ray=v/d,n=normalize(face);
        vec3 p=stable(site);
        vec2 uv=abs(n.y)>.65?p.xz:vec2(abs(n.x)>.72?p.z:p.x,p.y);
        vec3 erosion=texture2D(grain,uv/vec2(170.,960.)).rgb;
        float sky=clamp(n.y*.52+.48,0.,1.);
        float key=max(0.,dot(n,keyDirection));
        float shine=pow(max(0.,dot(reflect(ray,n),keyDirection)),17.);
        vec3 color=paint*(.24+.42*sky+.54*key)*(.54+.58*erosion.r+.19*erosion.b);
        color+=vec3(.46,.52,.50)*(.37*shine+.066*sky);
        if(paint.g>.66)color=paint*1.85;
        gl_FragColor=vec4(graded(aerial(color,ray,d)+shaft(ray,d),gl_FragCoord.xy/viewport.xy),1.);
      }`
  });
  metal.onBeforeRender=weather.bindShadow;
  return metal;
}

function createSalvageWastes(T,weather,quality,shapes,seed){
  const low=quality==='low', high=quality==='high';
  const columns=low?78:high?138:110, rows=low?32:high?72:52;
  const matrix=new T.Matrix4(), scale=new T.Vector3(), twist=new T.Matrix4();
  // Do the one-time relief bake with the other shared materials, outside
  // the flight loop. Per-slab buffers still allocate only on first use.
  const tile={value:salvageTile(T)};
  const kit=salvageKit(T,shapes);
  const uniforms={...weather.uniforms,shred:tile};
  const ground=new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      varying vec3 site,land;
      void main(){
        site=(modelMatrix*vec4(position,1.)).xyz;
        land=normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(site,1.);
      }`,
    fragmentShader:weather.atmosphere+`
      uniform sampler2D shred;
      varying vec3 site,land;
      void main(){
        vec3 v=site-cameraPosition;
        float d=length(v);
        vec3 ray=v/d;
        vec2 p=stable(site).xz;
        vec3 grit=texture2D(grain,p/480.).rgb;
        vec3 stain=texture2D(grain,p/3840.).rgb;
        vec2 q=p+.73*(grit.rg-.5);
        vec3 shard=texture2D(shred,q/96.).rgb;
        vec3 weights=pow(abs(normalize(land)),vec3(4.));
        weights/=max(.001,dot(weights,vec3(1.)));
        shard=shard*weights.y+texture2D(shred,vec2(q.x,site.y)/96.).rgb*weights.z
              +texture2D(shred,vec2(q.y,site.y)/96.).rgb*weights.x;
        vec3 steel=texture2D(shred,mat2(.8,.6,-.6,.8)*p/48.).rgb;
        vec3 ore=mix(shard,steel,weights.y*smoothstep(.23,.76,stain.r));
        vec3 n=normalize(land+vec3(ore.r-.28,0.,grit.g-.5)*.65);
        float wet=1.-smoothstep(-57.,-29.,site.y+grit.b*11.);
        float shade=visibleSky(site+vec3(0.,2.,0.));
        float sun=max(0.,dot(n,keyDirection));
        float glint=pow(max(0.,dot(reflect(ray,n),keyDirection)),14.);
        float pool=smoothstep(.63,.87,grit.g)*wet;
        vec3 albedo=mix(ore,vec3(.115,.113,.086),pool);
        vec3 color=albedo*(.29+.39*n.y+.42*sun*shade)*(.41+.78*stain.b+.3*grit.r);
        color*=mix(vec3(.85,1.,1.03),vec3(1.16,.81,.65),smoothstep(.38,.78,stain.g));
        color*=1.-.37*wet;
        color+=vec3(.51,.65,.66)*(glint*.22+pool*.39)*shade;
        color+=shaft(ray,d);
        gl_FragColor=vec4(graded(aerial(color,ray,d),gl_FragCoord.xy/viewport.xy),1.);
      }`
  });
  const metal=salvageMetal(T,weather,uniforms);
  ground.onBeforeRender=weather.bindShadow;
  // Each carrier carries a fixed batch of ground-hugging downwash billows
  // and a much smaller shower of tumbling fragments beneath the hopper.
  const spray=new T.BufferGeometry(), points=[];
  for(let i=0;i<53;i++)for(const [x,y] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]])
    points.push(x-.5,y-.5,i);
  spray.setAttribute('position',new T.Float32BufferAttribute(points,3));
  const plume=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    vertexShader:`
      uniform float clock;
      varying vec2 uvDrop;
      varying float density, kind;
      void main(){
        float k=position.z;
        float a=k*2.4+clock*.11;
        float t=fract(k*.381+clock*(k<17.?.21:.39));
        vec3 p=modelMatrix[3].xyz;
        vec2 span;
        uvDrop=position.xy;
        kind=step(17.,k);
        if(k<17.){
          p.xz+=vec2(sin(a),cos(a))*(12.+t*79.);
          p.y+=t*14.;
          span=vec2(72.,26.)*(.7+.75*t);
        }else{
          p.xz+=vec2(sin(k),cos(k))*(9.+t*20.);
          p.y+=modelMatrix[1].y*(1.-t*t);
          span=vec2(.87,1.+.6*sin(a))*(.85+sin(clock*3.+k)*.5);
        }
        vec4 view=viewMatrix*vec4(p,1.);
        density=sin(t*3.14159)*(1.-smoothstep(250.,720.,length(view.xyz)));
        view.xy+=span*position.xy;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:`
      uniform sampler2D grain;
      varying vec2 uvDrop;
      varying float density, kind;
      void main(){
        float v=texture2D(grain,uvDrop*.025).g;
        float a=(1.-smoothstep(.09,.5,length(uvDrop)))*density*.31*v;
        gl_FragColor=vec4(mix(vec3(.59,.57,.47),vec3(.14,.14,.12),kind),mix(a,density*.94,kind));
      }`
  });
  function allocate(group){
    const yard=new T.Group();
    group.add(yard);
    const geo=new T.PlaneGeometry(2,480,columns,rows);
    // Rows run into -Z, reversing the stock plane winding.
    geo.index.array.reverse();
    const floor=new T.Mesh(geo,ground);
    yard.add(floor);
    yard.floor=floor;
    yard.piles=kit.slice(0,5).map((g,i)=>{
      const mesh=new T.InstancedMesh(g,metal,i?110:390);
      yard.add(mesh);
      return mesh;
    });
    if(!low){
      yard.wash=new T.Mesh(spray,plume);
      yard.wash.frustumCulled=false;
      yard.add(yard.wash);
    }
    yard.carrier=new T.Mesh(kit[5],metal);
    yard.add(yard.carrier);
    return yard;
  }
  function build(group,path,id,index,locked,place,effect,depot){
    const yard=group.yard ??=allocate(group);
    yard.visible=true;
    const field=SalvageWastes.field(path,id,index,locked,seed);
    const geo=yard.floor.geometry,pos=geo.attributes.position;
    let i=0;
    for(let row=0;row<=rows;row++){
      const d=row*480/rows;
      for(let col=0;col<=columns;col++){
        const u=col*2/columns-1,x=u*315+u**5*1585;
        pos.setXYZ(i++,x,field(x,d),-d);
      }
    }
    pos.needsUpdate=true;
    geo.computeVertexNormals();
    // Stable shared rim normals at the two slab joins, independent of
    // generation order and of neighbouring slot reuse.
    for(const edge of [0,rows]){
      for(let j=0;j<=columns;j++){
        const v=edge*(columns+1)+j,x=pos.getX(v),d=edge?480:0;
        const dx=field(x-4,d)-field(x+4,d);
        const dz=field(x,d+4)-field(x,d-4);
        const norm=Math.hypot(dx,8,dz);
        geo.attributes.normal.setXYZ(v,dx/norm,8/norm,dz/norm);
      }
    }
    geo.computeBoundingSphere();
    if(locked||index>0)place('flood',0,-59,240,3800,1,480,0x485f61);
    const random=AfterlightWorld.randomStream(seed^55289,id);
    const plan=SalvageWastes.plan(seed,id,index);
    SalvageWastes.works(plan,path,random,place,effect,!locked&&index===0,depot);
    for(const mesh of yard.piles)mesh.count=0;
    // Jittered cells, with the tangled wrecks concentrated near the flight
    // path. Keep the leading and trailing edges of each group inside its slab.
    const rng=AfterlightWorld.randomStream(seed^5711,id);
    const n=low?18:high?30:24;
    for(let j=0;j<n;j++)for(let k=0;k<22;k++){
      const d=18+(j+rng())*444/n, u=(k+rng()-11)/11;
      const x=path.sample(d).x+u*225+u**3*220;
      // Interpolate the exact mesh triangle so piles contact even coarse LOD.
      let lo=0,hi=columns;
      while(hi-lo>1){
        const mid=(lo+hi)>>1;
        if(pos.getX(mid)>x)hi=mid;else lo=mid;
      }
      const row=d*rows/480, a=Math.floor(row)*(columns+1)+lo,c=a+columns+1;
      const tx=(x-pos.getX(lo))/(pos.getX(hi)-pos.getX(lo)),tz=row%1;
      const y=tx+tz<1 ? pos.getY(a)*(1-tx-tz)+pos.getY(a+1)*tx+pos.getY(c)*tz :
        pos.getY(c+1)*(tx+tz-1)+pos.getY(a+1)*(1-tz)+pos.getY(c)*(1-tx);
      const type= Math.abs(u)>.64 || rng()<.52 ? 0 : 1+Math.floor(rng()*4);
      const mesh=yard.piles[type];
      if(y< -62 || mesh.count>=mesh.instanceMatrix.count)continue;
      const size=.58+rng()*(type===0?1.38:.87);
      matrix.makeRotationY(rng()*6.28).multiply(twist.makeRotationZ((rng()-.5)*.86));
      matrix.scale(scale.setScalar(size)).setPosition(x,y-size*1.6,-d);
      mesh.setMatrixAt(mesh.count++,matrix);
    }
    for(const mesh of yard.piles){
      mesh.instanceMatrix.needsUpdate=true;
      mesh.computeBoundingSphere();
    }
    // Moss and pioneer growth only appear at the end of the automatic route.
    if(!locked && index>=AfterlightRoute.green-AfterlightRoute.wastes-2){
      for(let i=0;i<40;i++){
        const d=24+random()*432,x=path.sample(d).x+(random()<.5?-1:1)*(85+random()*246);
        const y=field(x,d);
        if(y> -60)place(i%7?'scrub':'sapling',x,y+2,d,12,8,13,0x596746);
      }
    }
    yard.hasShip=plan.ship;
    yard.anchor=path.sample(365);
    yard.anchor.y=path.envelope(214,480).high;
    yard.side=plan.side;
    yard.phase=random()*6;
    yard.field=field;
  }
  function update(world,camera,time){
    for(const {data} of world.slots){
      const yard=data.yard;
      if(!data.visible||!yard?.visible)continue;
      const start=camera.position.z-data.position.z;
      for(let i=0;i<yard.piles.length;i++){
        yard.piles[i].visible=start<(i?(low?155:365):(low?480:820));
      }
      const ship=yard.carrier;
      ship.visible=yard.hasShip;
      if(yard.wash)yard.wash.visible=ship.visible && start<480;
      if(!ship.visible)continue;
      const t=yard.phase+time*.047;
      ship.position.set(yard.anchor.x-yard.side*111+79*Math.sin(t),
        yard.anchor.y+93+6*Math.sin(t*.71),-362+27*Math.cos(t));
      ship.rotation.y=yard.side*.43+.17*Math.cos(t);
      if(yard.wash?.visible){
        const p=ship.position;
        const floor=Math.max(-59,yard.field(p.x,-p.z));
        yard.wash.position.set(p.x,floor+3,p.z);
        yard.wash.scale.y=p.y-38-floor;
      }
      const depth=start-ship.position.z;
      const power=1.37*(1-T.MathUtils.smoothstep(depth,395,1050))*T.MathUtils.smoothstep(depth,-120,56);
      if(power>uniforms.beamPower.value){
        uniforms.beamPower.value=power;
        uniforms.beam.value.copy(ship.position).add(data.position);
        uniforms.beam.value.y-=35;
      }
    }
  }
  return {build,update};
}
