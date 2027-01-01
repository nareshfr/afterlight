'use strict';

// One colour copy for motion blur and windshield weather. The main renderer draws into
// the canvas, so use the corridor as a depth proxy rather than redrawing
// the city to obtain a depth attachment. All samples are in display space.
function createLabEffects(T,quality){
  const scene=new T.Scene();
  const previous=new T.Matrix4(), shift=new T.Matrix4();
  const uniforms={
    image:{value:null}, grain:{value:null}, previousClip:{value:new T.Matrix4()},
    glassRay:{value:new T.Matrix4()}, size:{value:new Float32Array(2)},
    weather:{value:new Float32Array(3)}, time:{value:0}, flow:{value:0},
    run:{value:0}, rush:{value:0}, boostLight:{value:0}, exposure:{value:0}, edge:{value:0}, pane:{value:0},
    car:{value:new T.Vector3()}, glassOrigin:{value:new T.Vector3()}
  };
  const shader=new T.ShaderMaterial({
    depthTest:false,depthWrite:false,uniforms,
    vertexShader:`
      varying vec2 screenUV;
      void main(){screenUV=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader:`
      varying vec2 screenUV;
      uniform sampler2D image, grain;
      uniform mat4 previousClip, glassRay, projectionMatrix;
      uniform vec2 size;
      uniform vec3 weather, car, glassOrigin;
      uniform float exposure, edge, time, flow, run, pane, rush, boostLight;

      // One bead in a sparse subset of cells. Vary size and runoff
      // independently so the remaining drops never form parallel rows.
      vec3 drops(vec2 p,float t,float density){
        vec2 id=floor(p);
        vec3 seed=texture2D(grain,(id+.5)/256.).rgb;
        float coverage=fract(dot(seed,vec3(17.7,81.3,29.1)));
        float wet=1.-smoothstep(.20*density,.30*density,coverage);
        if(wet<.001)return vec3(0.);
        float age=fract(t*(.085+.09*seed.x)+seed.z);
        float life=smoothstep(0.,.18,age)*(1.-smoothstep(.7,1.,age));
        float radius=.038+.112*seed.z*seed.z;
        vec2 centre=(seed.xy-.5)*.49;
        centre.y+=(.5-age)*.15;
        centre.x+=.022*sin(11.*age+seed.y*6.);
        vec2 q=(fract(p)-.5-centre)/vec2(radius,radius*(.72+.56*run));
        float lens=life*wet*(1.-smoothstep(.55,1.,dot(q,q)));
        return vec3(q*lens,lens);
      }
      void main(){
        vec2 uv=screenUV, ndc=uv*2.-1.;
        float side=smoothstep(.22,1.,length(ndc*vec2(1.,.83)));
        vec3 tint=vec3(0.);
        float veil=0.;
        if(pane>0.){
          // Intersect the driver ray with the vehicle-local canopy. The
          // same glass features stay put during head motion and mouse look.
          vec3 ray=(glassRay*vec4(ndc,1.,1.)).xyz;
          vec2 p=glassOrigin.xy+ray.xy*(1.03+glassOrigin.z)/max(.12,-ray.z);
          p.y+=.095*dot(p,p);
          float rim=smoothstep(.2,1.04,length(p*vec2(.85,1.36)));
          float strength=pane*rim;
          // A faint reflection of passing light in the curved outer glass.
          // Reuse the scene copy, with no extra world render.
          #ifndef LOW
          vec2 mirrored=vec2(1.-uv.x,.83-.62*uv.y)+.03*sin(p.yx*2.7);
          vec3 reflected=texture2D(image,mirrored*.92+.04).rgb;
          float incidence=smoothstep(.53,1.28,length(p*vec2(.86,1.12)));
          tint+=reflected*reflected*incidence*pane*.095;
          veil+=incidence*pane*.045;
          #endif
          float wet=weather.x;
          if(wet>.01){
            vec2 stream=vec2(p.x-.09*p.y-.09*p.x*p.y,p.y+flow);
            vec3 drop=drops(stream*vec2(15.,8.),time,wet);
            #ifndef LOW
            drop+=drops(p*vec2(33.,27.)+vec2(.2,flow*4.),time*.69,wet)*.8;
            #endif
            float lens=strength*smoothstep(.04,.85,drop.z);
            uv+=drop.xy*vec2(.007,.009)*lens;
            tint+=vec3(.75,.9,1.)*lens*max(0.,-drop.y+.46*drop.x)*.21;
            veil+=lens*max(0.,drop.y)*.17;
          }
          if(weather.y+weather.z>.01){
            vec3 grit=texture2D(grain,p*vec2(.56,.16)).rgb;
            float film=texture2D(grain,p*.11).r;
            float frost=weather.z*smoothstep(.73,1.35,rim*.8+.48*film+.27*grit.g);
            float sand=weather.y*rim*(.12+.28*grit.b)*(.7+.3*sin(time*.62+film*6.));
            veil+=strength*(frost*.48+sand*.55);
            tint+=strength*(frost*vec3(.4,.45,.49)+sand*vec3(.52,.32,.15));
          }
        }
        vec3 rgb=texture2D(image,uv).rgb;
        #ifndef LOW
        float focus=car.z>0.?smoothstep(.93,1.4,length((screenUV-car.xy)*size)/car.z):1.;
        if(exposure*side*focus>.001){
          // Preserve distant peaks and the horizon. In open country the
          // lower field moves fastest, in the city the walls pass close by.
          float basin=max(weather.y,weather.z);
          float ground=max(0.,-ndc.y);
          float flank=abs(ndc.x)*mix(1.,.49,basin);
          float proximity=max(flank,max(ground*mix(.68,1.14,basin),ndc.y*.52*(1.-basin)));
          float distanceToSurface=22./max(.1,proximity);
          vec3 viewPoint=vec3(ndc.x/projectionMatrix[0][0],ndc.y/projectionMatrix[1][1],-1.)*distanceToSurface;
          vec4 history=previousClip*vec4(viewPoint,1.);
          vec2 v=(history.xy/max(.1,history.w)-ndc)*.5*exposure*side*focus;
          v*=1.+rush*(.45*ground+.26*pane);
          v*=min(1.,size.y*(.014+.012*rush)/max(.001,length(v*size)));
          // Short trailing exposure, including nearby bright windows.
          rgb=rgb*.30+texture2D(image,uv+.18*v).rgb*.24+
              texture2D(image,uv+.39*v).rgb*.18+texture2D(image,uv+.60*v).rgb*.13+
              texture2D(image,uv+.81*v).rgb*.09+texture2D(image,uv+v).rgb*.06;
        }
        #endif
        rgb=rgb*(1.-min(.65,veil))+tint;
        float fog=abs(edge)*smoothstep(.28,1.,sign(edge)*ndc.x);
        vec3 haze=mix(vec3(.48,.59,.66),vec3(.86,.59,.33),weather.y);
        float flank=smoothstep(.44,1.,abs(ndc.x));
        vec3 thrustLight=vec3(.15,.44,.64)*flank*boostLight*.22;
        gl_FragColor=vec4(mix(rgb,haze,.32*fog)+thrustLight*(1.-rgb),1.);
      }
    `,defines:quality==='low'?{LOW:1}:{}
  });
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),shader);
  quad.frustumCulled=false;
  scene.add(quad);
  let origin, lastTime, lastView;
  function apply(renderer,air,camera,world,craft,config,state,eye){
    const u=uniforms, now=air.clock.value, base=world.distance-world.offset;
    const dt=now-lastTime, run=Math.min(1,state.speed/120);
    const continuous=dt>0 && dt<=.105 && lastView===config.preset && Math.abs(origin-base)<=480;
    const motion=state.motion??1;
    u.boostLight.value=quality==='low'?0:motion*(state.boostFlash??0);
    u.rush.value=motion*Math.max(T.MathUtils.smoothstep(state.speed,48,150),.85*(state.boostFlash??0));
    u.exposure.value=config.cinematic && continuous && quality!=='low'
      ? config.blur*motion*Math.min(1.45,(.012+.009*u.rush.value)/dt)
        * (state.travelSpeed===undefined?1:.72)
        *Math.max(T.MathUtils.smoothstep(state.speed,32,111),.6*(state.boostFlash??0)):0;
    if(u.exposure.value){
      shift.makeTranslation(0,0,origin-base);
      u.previousClip.value.copy(previous).multiply(shift).multiply(camera.matrixWorld);
    }
    previous.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    if(dt>0 && dt<=.105)u.flow.value+=dt*(.010-.066*run*run);
    lastTime=now;origin=base;lastView=config.preset;
    const glass=eye && config.cinematic?config.glass:0;
    if(!glass && !u.exposure.value && !u.boostLight.value && !state.boundary)return;
    const {width:w,height:h}=renderer.domElement;
    const map=u.image;
    if(!map.value || map.value.image.width!==w || map.value.image.height!==h){
      map.value?.dispose();
      map.value=new T.DataTexture(null,w,h,T.RGBAFormat);
      map.value.minFilter=map.value.magFilter=T.LinearFilter;
      map.value.needsUpdate=true;
    }
    u.size.value[0]=w;u.size.value[1]=h;
    u.grain.value=air.grain.value;
    u.time.value=now;u.run.value=run;
    u.edge.value=state.boundary;
    u.pane.value=glass;
    const climate=u.weather.value;
    climate[1]=air.dust.value+.14*air.salvage.value;
    climate[2]=air.winter.value*(world.plan ? .23+.39*air.snowfallWeight.value : 1);
    u.car.value.z=0;
    if(eye){
      u.glassRay.value.multiplyMatrices(eye.matrixWorld,eye.projectionMatrixInverse);
      u.glassOrigin.value.copy(eye.position);
      let spray=0;
      const falls=air.falls.value, p=camera.position;
      for(let i=0;i<air.fallCount.value;i++){
        const j=i*4;
        const dy=Math.max(falls[j+1]-p.y,0,p.y-falls[j+1]-air.heights.value[i]);
        const d=Math.hypot(p.x-falls[j],dy,p.z-falls[j+2])-falls[j+3]*.5;
        spray=Math.max(spray,1-T.MathUtils.smoothstep(d,8,72));
      }
      // Dry glass away from falling water, even in the reservoir.
      climate[0]=world.plan?Math.min(1,air.wind.value[3]*air.strengths.value.x+
        .8*spray*Math.max(0,air.reclaimed.value-air.winter.value)):Math.min(1,air.wind.value[3]*air.strengths.value.x*(1-climate[2])+
        air.reclaimed.value*(1-climate[2])*(.35+.65*spray)+.24*climate[2]);
    }else{
      const car=u.car.value.copy(craft.position).project(camera);
      car.x=.5+.5*car.x;car.y=.5+.5*car.y;
      car.z=2.1*h*camera.projectionMatrix.elements[5]/Math.max(1,camera.position.distanceTo(craft.position)-3);
    }
    const clear=renderer.autoClear, reset=renderer.info.autoReset;
    renderer.copyFramebufferToTexture(map.value);
    renderer.autoClear=renderer.info.autoReset=false;
    try{renderer.render(scene,camera);}
    finally{renderer.autoClear=clear;renderer.info.autoReset=reset;}
  }
  apply.prepare=(renderer,camera)=>renderer.compile(scene,camera);
  return apply;
}
