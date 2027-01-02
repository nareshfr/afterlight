'use strict';

// One transparent atlas. The eye below continues to drive the windshield pass.
function createAfterlightCockpit(T, weather) {
  const scene = new T.Scene();
  const eye = new T.PerspectiveCamera(70, 1, .04, 6);
  const display = document.createElement('canvas');
  display.width = 1000;
  display.height = 360;
  const ctx = display.getContext('2d', {willReadFrequently:true});
  const ink = new T.DataTexture(null, display.width, display.height, T.RGBAFormat);
  ink.minFilter = ink.magFilter = T.LinearFilter;

  const positions = [], uvs = [], indices = [];
  function projection(side, left, top, width, height) {
    const first = positions.length/3;
    for (const y of [0,1]) for (const x of [0,1]) {
      positions.push((x-.5)*width,(.5-y)*height,side);
      uvs.push((left+x*width)/display.width,(top+y*height)/display.height);
    }
    indices.push(first,first+2,first+1,first+1,first+2,first+3);
  }
  projection(-1,0,0,500,280);
  projection(1,500,0,500,280);
  projection(0,280,280,440,80);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);
  const uniforms = {
    ink:{value:ink}, screen:{value:new T.Vector3()}, drift:{value:new T.Vector3()}
  };
  const shader = new T.ShaderMaterial({
    uniforms, transparent:true, depthTest:false, depthWrite:false,
    vertexShader:`
      uniform vec3 screen, drift;
      varying vec2 st;
      void main(){
        st=uv;
        float side=position.z;
        float inset=max(screen.x*.18,242.*screen.z);
        vec2 centre=vec2(side*(screen.x*.5-inset),-screen.y*.21);
        float depth=1.;
        float scale=screen.z;
        if(side==0.){
          centre=vec2(0.,-screen.y*.365);
          scale=max(scale,min(screen.x/590.,screen.y/950.));
          depth=.58;
        }
        vec2 p=centre+position.xy*scale;
        p+=(drift.xy*screen.z+vec2(-p.y,p.x)*drift.z)*depth;
        gl_Position=vec4(p*2./screen.xy,0.,1.);
      }`,
    fragmentShader:`
      uniform sampler2D ink;
      varying vec2 st;
      void main(){gl_FragColor=texture2D(ink,st);}
    `
  });
  const hud = new T.Mesh(geometry,shader);
  hud.frustumCulled=false;
  scene.add(hud);

  // Wide, open counters and level terminals. Each figure occupies the same
  // advance so the hundreds and tens stay still as the speed changes.
  const figures=[
    'M21 0H41Q62 0 62 21V35Q62 56 41 56H21Q0 56 0 35V21Q0 0 21 0Z',
    'M10 15L36 0H39V56',
    'M1 15Q1 0 19 0H43Q61 0 61 14Q61 25 47 28L15 35Q1 38 1 52V56H62',
    'M1 0H44Q60 0 60 14Q60 27 43 27H21M43 27Q62 27 62 41Q62 56 44 56H0',
    'M48 56V0H44L0 37V40H63',
    'M60 0H4L2 26H43Q62 26 62 41Q62 56 43 56H1',
    'M58 0H23Q1 0 1 22V36Q1 56 21 56H44Q61 56 61 40Q61 25 44 25H2',
    'M0 0H61V3L23 56',
    'M20 27Q2 27 2 14Q2 0 20 0H42Q60 0 60 14Q60 27 42 27ZM20 27Q0 27 0 41Q0 56 20 56H42Q62 56 62 41Q62 27 42 27',
    'M4 56H39Q61 56 61 34V20Q61 0 41 0H18Q1 0 1 16Q1 31 18 31H60'
  ].map(d=>new Path2D(d));
  const white='#f1fffc', ice='#c2f6ee', gold='#ffd49c';
  function digits(value,x,y){
    const str=String(value);
    ctx.save();
    ctx.translate(x-31-(str.length-1)*38,y-28);
    ctx.lineJoin='round';
    ctx.lineWidth=6;
    ctx.strokeStyle=white;
    for(const ch of str){
      ctx.stroke(figures[ch]);
      ctx.translate(76,0);
    }
    ctx.restore();
  }
  function label(text,x,y,size,color){
    ctx.font='500 '+size+'px Space, sans-serif';
    ctx.textAlign='center';
    ctx.fillStyle=color;
    ctx.fillText(text,x,y);
  }

  // Sweep a folded ribbon from the outer shoulder towards the nose. Its
  // luminous spine measures the actual reading, even when motion is disabled.
  function point(t,lane){
    const a=1.62+t*3.72;
    const fold=Math.sin(t*Math.PI);
    const twist=lane*fold;
    const x=252+192*Math.cos(a)+t*85;
    const y=121-94*Math.sin(a)+t*t*38;
    return [x+twist*46*Math.sin(a+.72), y+twist*27*Math.cos(a-.12)];
  }
  const sheet=document.createElement('canvas');
  sheet.width=500; sheet.height=280;
  const mesh=sheet.getContext('2d');
  const ruled=new Path2D(), facets=new Path2D();
  for(let row=-1;row<=1;row++){
    let prev=point(0,row);
    ruled.moveTo(...prev);
    for(let i=1;i<=20;i++){
      const p=point(i/20,row);
      ruled.lineTo(...p);
      if(row<1){
        const q=point(i/20,row+1);
        facets.moveTo(...prev);
        facets.lineTo(...q);
        facets.lineTo(...p);
      }
      prev=p;
    }
  }
  const tint=mesh.createLinearGradient(0,10,0,258);
  tint.addColorStop(0,'rgba(188,243,255,0)');
  tint.addColorStop(.34,'rgba(158,226,245,.57)');
  tint.addColorStop(.68,'rgba(103,255,223,.87)');
  tint.addColorStop(1,'rgba(181,247,242,.12)');
  mesh.strokeStyle=tint;
  mesh.lineWidth=1.7;
  mesh.stroke(ruled);
  mesh.globalAlpha=.72;
  mesh.lineWidth=1.35;
  mesh.stroke(facets);

  const shade=ctx.createRadialGradient(0,0,0,0,0,202);
  shade.addColorStop(0,'rgba(3,18,30,.32)');
  shade.addColorStop(.48,'rgba(3,18,30,.23)');
  shade.addColorStop(1,'rgba(3,18,30,0)');
  const spine=Array.from({length:21},(_,i)=>point(i/20,0));
  function instrument(side,value,unit,full,dx,dy,compact){
    ctx.save();
    ctx.translate(side<0?0:1000,0);
    ctx.scale(-side,1);
    ctx.translate(dx*-side,dy);
    ctx.drawImage(sheet,0,0);
    const amount=Math.min(1,Math.max(0,value/full));
    ctx.beginPath();
    ctx.moveTo(...spine[0]);
    for(let i=1;i<amount*20;i++)ctx.lineTo(...spine[i]);
    const tip=point(amount,0);
    ctx.lineTo(...tip);
    ctx.lineWidth=2.15;
    ctx.shadowColor='#54fcdc';
    ctx.shadowBlur=6;
    ctx.strokeStyle='#88ffe7';
    ctx.stroke();
    ctx.fillStyle=white;
    ctx.beginPath();
    ctx.arc(...tip,3.4,0,2*Math.PI);
    ctx.fill();
    ctx.restore();

    const x=500+side*220;
    ctx.save();
    // Soft optical falloff keeps bright ground from breaking up thin strokes.
    ctx.translate(x,134);
    ctx.scale(1,.65);
    ctx.fillStyle=shade;
    ctx.fillRect(-203,-203,406,406);
    ctx.restore();
    ctx.save();
    ctx.shadowColor='#01141e';
    ctx.shadowBlur=5;
    digits(value,x,126);
    label(unit,x,192,compact?30:24,ice);
    ctx.restore();
  }
  const pointer=new Path2D('M0 -13L10 10L0 6L-10 10Z');
  function course(heading,status){
    ctx.save();
    ctx.shadowColor='#00141b';
    ctx.shadowBlur=5;
    const centreOffset=status?0:62;
    ctx.translate(377+centreOffset,320);
    ctx.rotate(heading*Math.PI/180);
    ctx.fillStyle=ice;
    ctx.fill(pointer);
    ctx.restore();
    ctx.shadowColor='#00141b';
    ctx.shadowBlur=4;
    label(String(heading).padStart(3,'0')+'°',446+centreOffset,329,27,white);
    if(status){
      ctx.fillStyle='#bce9dfaa';
      ctx.fillRect(500,309,1.6,21);
      label(status,595,328,22,gold);
    }
    ctx.shadowBlur=0;
  }
  let last='', nextUpdate=0, lastTime;
  function instruments(state,degrees,now,automatic){
    const speed=Math.round((state.travelSpeed??state.speed)*3.6);
    const throttle=Math.round(Math.max(state.throttle,state.boostThrust??0)*100);
    const heading=(Math.round(degrees)+360)%360;
    const status=automatic?'AUTOPILOT':state.braking>.15?'BRAKING':
      state.flightWarning ?? (state.reverse?'REVERSE':'');
    const dx=Math.round(T.MathUtils.clamp(uniforms.drift.value.x*.48,-20,20));
    const dy=Math.round(T.MathUtils.clamp(uniforms.drift.value.y*.6,-14,14));
    const compact=window.innerWidth<550;
    const id=[speed,throttle,status,heading,dx,dy,compact].join('/');
    if(last===id || (now<nextUpdate && nextUpdate-now<.05))return;
    last=id;
    nextUpdate=now+1/24;
    ctx.clearRect(0,0,display.width,display.height);
    instrument(-1,speed,'km/h',flightSafetySpeed*3.6,dx,dy,compact);
    instrument(1,throttle,'thrust %',100,dx,dy,compact);
    course(heading,status);
    ink.image.data=new Uint8Array(ctx.getImageData(0,0,display.width,display.height).data.buffer);
    ink.needsUpdate=true;
  }

  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const offset=new T.Vector3();
  function pose(camera,craft,tuning,state,head,speed,automatic=false,load=0){
    const nod=state.pitch*.34;
    offset.set(.024*state.bank,tuning.eyeHeight+nod,tuning.eyeZ-1.3*nod);
    camera.position.copy(offset.applyQuaternion(craft.quaternion)).add(craft.position);
    const roll=state.bank*(1-tuning.stabilize);
    camera.rotation.set(T.MathUtils.clamp(craft.rotation.x+head.y-nod,-1.5,1.5),
      craft.rotation.y+head.x,roll,'YXZ');
    const manual=state.travelSpeed!==undefined;
    const gain=manual?tuning.canopyFovGain*(speed+.13*load):tuning.speedFov*speed*.5;
    camera.fov=Math.min(94,tuning.cockpitFov+(tuning.cinematic?gain:0));
    camera.updateProjectionMatrix();
    eye.aspect=camera.aspect;
    eye.fov=camera.fov;
    eye.updateProjectionMatrix();
    eye.position.set(.024*state.bank,tuning.eyeHeight-.56+nod,tuning.eyeZ+1.35-1.3*nod);
    eye.rotation.set(head.y-nod,head.x,(roll-state.bank)*.36,'YXZ');
    eye.updateMatrixWorld();

    const now=weather.uniforms.clock.value;
    const dt=now-lastTime;
    lastTime=now;
    const weight=dt>=0&&dt<.2?1-Math.exp(-8*dt):1;
    const motion=tuning.cinematic && !reduced.matches && !document.body.classList.contains('still-ui') ? (state.motion??1) : 0;
    offset.set(head.x*74+motion*(state.bank*14-(state.yaw??0)*25),
      -head.y*70+motion*state.pitch*86,motion*state.bank*.024);
    uniforms.drift.value.lerp(offset,weight);
    instruments(state,-craft.rotation.y*180/Math.PI,now,automatic);
  }
  function render(renderer){
    const {width,height,clientWidth}=renderer.domElement;
    // Fit the paired instruments inside narrow viewports. On ultrawide
    // screens limit their size by height and leave the horizon open.
    const scale=Math.min(width/1030,Math.max(.52*width/clientWidth,height/1110));
    uniforms.screen.value.set(width,height,scale);
    const clear=renderer.autoClear, reset=renderer.info.autoReset;
    renderer.info.autoReset=renderer.autoClear=false;
    try { renderer.render(scene,eye); }
    finally { renderer.autoClear=clear; renderer.info.autoReset=reset; }
  }
  function prepare(renderer){renderer.compile(scene,eye);}
  return {pose,render,eye,prepare};
}
