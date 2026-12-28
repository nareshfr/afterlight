'use strict';

// The cabin uses a short depth range of its own so the alpine horizon
// retains the outdoor camera's depth precision. Coordinates are eye-relative.
function createLabCockpit(T,district){
  const scene=new T.Scene(), eye=new T.PerspectiveCamera(70,1,.04,6);
  const cabin=new T.Group();
  scene.add(cabin);
  const tint={midnight:0x7195b2,holographic:0x8ab3ec,amber:0xeeb581,
    reclaimed:0xacccce,whiteout:0xc0d8f2}[district]??0x8ab3ec;
  scene.add(new T.HemisphereLight(tint,0x374759,1.55));
  const key=new T.DirectionalLight(tint,1.9);
  key.position.set(-3,4,-2);
  scene.add(key);
  const rim=new T.DirectionalLight(district==='holographic'?0xff77ad:tint,.95);
  rim.position.set(2,1,1);
  scene.add(rim);
  const matte=(color,roughness=.78,metalness=.21)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const rubber=matte(0x10141a), graphite=matte(0x303944), lip=matte(0x586572,.45,.5);
  const glow=new T.MeshBasicMaterial({color:0x8ac7cd}),amber=new T.MeshBasicMaterial({color:0xe7a572});
  const surfaces=new Map();
  // Extrude chamfered fascia profiles. The rear cap faces the driver.
  function panel(profile,z,depth,material){
    const vertices=[],indices=[],n=profile.length;
    for(const layer of [z,z-depth])for(const [x,y] of profile)vertices.push(x,y,layer);
    for(let i=1;i<n-1;i++)indices.push(0,i,i+1,n,n+i+1,n+i);
    for(let i=0;i<n;i++){
      const j=(i+1)%n;
      indices.push(i,n+i,j,j,n+i,n+j);
    }
    if(!surfaces.has(material))surfaces.set(material,[]);
    const points=surfaces.get(material);
    for(const i of indices)points.push(vertices[3*i],vertices[3*i+1],vertices[3*i+2]);
  }
  function strip(x,y,w,h,z,material){
    panel([[x-w/2,y-h/2],[x+w/2,y-h/2],[x+w/2,y+h/2],[x-w/2,y+h/2]],z,.015,material);
  }
  // Only a low sill and a thin recessed display interrupt the canopy.
  strip(0,-1.55,9,1.9,-.95,rubber);
  for(const s of [-1,1]){
    const side=(pts,z,d,m)=>panel(pts.map(([x,y])=>[s*x,y]),z,d,m);
    side([[.16,-.615],[.97,-.55],[1.32,-.48],[4,-.48],[4,-2],[.16,-2]],-.94,.075,graphite);
    side([[.3,-.609],[.97,-.55],[1.33,-.48],[1.33,-.49],[.97,-.56],[.3,-.62]],-.936,.018,lip);
    side([[.35,-.625],[1.05,-.564],[1.08,-.59],[.35,-.65]],-.93,.01,rubber);
    strip(s*.752,-.6,.045,.004,-.924,amber);
    strip(s*.293,-.541,.004,.034,-.88,glow);
  }
  const consoleFace=(w,top,z,m)=>panel([[-w,-.85],[-w,top-.048],[-w+.055,top],
    [w-.055,top],[w,top-.048],[w,-.85]],z,.038,m);
  consoleFace(.337,-.466,-.914,lip);
  consoleFace(.333,-.47,-.909,graphite);
  consoleFace(.312,-.481,-.899,rubber);

  for(const [material,points] of surfaces){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(points,3));
    g.computeVertexNormals();
    material.side=T.DoubleSide;
    cabin.add(new T.Mesh(g,material));
  }

  const canvas=document.createElement('canvas');
  canvas.width=768;canvas.height=144;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  const pixels=new Uint8Array(canvas.width*canvas.height*4);
  const texture=new T.DataTexture(pixels,canvas.width,canvas.height,T.RGBAFormat);
  texture.colorSpace=T.SRGBColorSpace;
  texture.flipY=true;
  texture.minFilter=texture.magFilter=T.LinearFilter;
  const screen=new T.Mesh(new T.PlaneGeometry(.51,.096),new T.MeshBasicMaterial({map:texture}));
  screen.position.set(0,-.54,-.89);
  cabin.add(screen);
  // A faint inverted reflection in the lower glass follows the actual
  // instrument readout. Keep the centre of the windscreen clear.
  const ghost=new T.Mesh(new T.PlaneGeometry(.60,.092),new T.MeshBasicMaterial({
    map:texture,transparent:true,opacity:.033,blending:2,depthWrite:false,side:T.DoubleSide
  }));
  ghost.scale.y=-1;
  ghost.position.set(0,-.46,-1.09);
  cabin.add(ghost);
  let last='';
  function instruments(state){
    const speed=Math.round(state.speed*3.6), throttle=Math.round(state.throttle*100);
    const status=state.braking>.15?'BRAKING':speed===0 && Math.abs(state.sideSpeed)<.1?'HOVER':'ALT HOLD';
    const id=[speed,throttle,status].join('/');
    if(id===last)return;
    last=id;
    ctx.fillStyle='#08111a';ctx.fillRect(0,0,768,144);
    ctx.fillStyle='#e3f6ff';ctx.font='600 92px monospace';
    ctx.fillText(String(speed).padStart(3,'0'),18,106);
    ctx.font='600 28px sans-serif';ctx.fillStyle='#94b4c7';
    ctx.fillText('KM/H',196,101);ctx.fillText('THR',307,61);
    ctx.fillStyle='#bfece3';ctx.fillText(throttle+'%',405,61);
    for(let i=0;i<20;i++){
      ctx.fillStyle=i<throttle/5?'#91e1d3':'#293c4b';
      ctx.fillRect(308+10*i,82,7,19);
    }
    ctx.fillStyle=state.braking>.15?'#ffbf86':'#acdcca';
    ctx.fillText(status,564,85);
    pixels.set(ctx.getImageData(0,0,768,144).data);
    texture.needsUpdate=true;
  }
  const offset=new T.Vector3();
  function pose(camera,craft,t,state,head,speed){
    const nod=state.pitch*.34;
    offset.set(.024*state.bank,t.eyeHeight+nod,t.eyeZ-1.3*nod);
    camera.position.copy(offset.applyQuaternion(craft.quaternion)).add(craft.position);
    const roll=state.bank*(1-t.stabilize);
    camera.rotation.set(craft.rotation.x+head.y-nod,craft.rotation.y+head.x,roll,'YXZ');
    camera.fov=t.cockpitFov+(t.cinematic?t.speedFov*speed*.5:0);
    camera.updateProjectionMatrix();
    eye.aspect=camera.aspect;
    eye.fov=camera.fov;
    eye.updateProjectionMatrix();
    eye.position.set(.024*state.bank,t.eyeHeight-.56+nod,t.eyeZ+1.35-1.3*nod);
    eye.rotation.set(head.y-nod,head.x,(roll-state.bank)*.36,'YXZ');
    // Keep instruments in the lower windshield across field-of-view changes.
    const aperture=Math.tan(camera.fov*Math.PI/360);
    cabin.scale.y=aperture/Math.tan(35*Math.PI/180);
    cabin.scale.x=Math.min(1,aperture*eye.aspect/.55);
    screen.scale.y=Math.min(1,cabin.scale.x/cabin.scale.y);
    ghost.scale.y=-screen.scale.y;
    const clearance=(.89+eye.position.z)*aperture*.94;
    cabin.position.y=Math.max(0,eye.position.y+.603*cabin.scale.y-clearance);
    eye.updateMatrixWorld();
    instruments(state);
  }
  const base=new T.Color(tint), sand=new T.Color(0xeeb581), green=new T.Color(0xacccce), ice=new T.Color(0xc0d8f2);
  function render(renderer,air){
    // Sample the same nearby advertisement sources as the exterior.
    if(district==='route'){
      base.setHex(0x7195b2).lerp(sand,air.dust.value)
        .lerp(green,air.reclaimed.value).lerp(ice,air.winter.value);
      key.color.copy(base);
    }
    rim.color.copy(base);
    for(let i=0;i<air.signCount.value;i++){
      const distance=air.shipPosition.value.distanceTo(air.signLocations.value[i]);
      const influence=1/(1+(distance/Math.max(1,air.signRadii.value[i]))**2);
      const sign=air.signColors.value[i];
      rim.color.r+=sign.x*influence;
      rim.color.g+=sign.y*influence;
      rim.color.b+=sign.z*influence;
    }
    key.intensity=1.7+air.highCloud.value*.6+air.reclaimed.value*.36;
    key.position.x=-3+air.keyDirection.value.x*2;
    const clear=renderer.autoClear,reset=renderer.info.autoReset;
    renderer.info.autoReset=false;
    renderer.autoClear=false;
    renderer.clearDepth();
    renderer.render(scene,eye);
    renderer.autoClear=clear;
    renderer.info.autoReset=reset;
  }
  // Link the cabin programs while loading the district, not on the first
  // high-speed switch. Allocate the instrument texture only on first use.
  function prepare(renderer){renderer.compile(scene,eye);}
  return {pose,render,eye,prepare};
}
