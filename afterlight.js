'use strict';

(() => {
  const T = THREE;
  const canvas = document.querySelector('#city');
  const pause = document.querySelector('#preview-pause');
  const params = new URLSearchParams(location.search);
  function setting(name, fallback, min, max) {
    const value = Number(params.get(name));
    return params.get(name) && Number.isFinite(value) ? T.MathUtils.clamp(value, min, max) : fallback;
  }
  const checkpoints = params.get('mode') === 'play';
  const playing = params.get('mode') === 'typing';
  const exploring = flightLabEnabled && params.get('mode')==='explore';
  const online=exploring && params.get("shared")==="1";
  const manual = exploring || checkpoints || flightLabEnabled && params.get('mode') === 'lab';
  const startId = params.get('start-district');
  const routeStart = Object.hasOwn(AfterlightRoute.starts, startId) ? AfterlightRoute.starts[startId] : 0;
  const entry = playing ? null : params.get('district');
  const requested = params.get('test-district') ?? entry;
  const previewKey = exploring ? 'midnight' : checkpoints ? 'route' : manual && requested!=='route' && !Object.hasOwn(afterlightDistricts, requested) ? 'holographic' : requested;
  const locked = !playing && Object.hasOwn(afterlightDistricts, previewKey)
    ? afterlightDistricts[previewKey] : null;
  const holographic = exploring || !locked || locked.holographic;
  const polar = !locked || locked.whiteout;
  const seed = online?658:Math.trunc(setting('seed', 658, 0, 0xffffffff));
  const speed = setting('speed', 24, 1, 120);
  let renderer;
  try {
    renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  } catch {
    document.querySelector('#renderer-error').hidden = false;
    return;
  }

  const scene = new T.Scene();
  const horizon = AfterlightWorld.horizon;
  const camera = new T.PerspectiveCamera(46, 1, 2, horizon + 50);
  const viewport = new T.Vector3();
  const quality = Object.hasOwn(Midnight.presets, FlightInterface.quality) ? FlightInterface.quality : 'high';
  document.body.dataset.quality=quality;
  const shapes = afterlightShapes(T,quality,exploring);
  const weather = Midnight.create(T, renderer, scene, viewport, quality, seed, exploring);
  weather.uniforms.chaseView.value=playing||manual?1:0;
  weather.uniforms.strengths.value.set(
    setting('rain', 1, 0, 2), setting('mist', 1, .5, 1.5), setting('glow', 1, 0, 1.5)
  );
  const { terrainRock, concrete, lights, sand, carving, foliage, flood } = afterlightMaterials(T, weather);

  const wastes = (!locked || locked.salvage) && createSalvageWastes(T,weather,quality,shapes,seed);
  const terrain=polar?alpineTerrain(T,scene,weather,quality,seed):null;
  const cascade=reclaimedCascadeMaterial(T,weather);
  const mirror=reclaimedMirror(T,renderer,scene,weather,quality);
  let mirrorCalls=0, mirrorTriangles=0;
  const displaysEnabled = params.get('displays') !== '0';
  let waitingForPreview = Boolean(locked||manual);
  const installations = afterlightInstallations(T, weather, () => { if(paused && !document.hidden)draw(); }, holographic);

  // Beyond the main valley, reveal distant silhouettes over the mountain
  // surface. Keep the normal opaque pass for nearby walls and other districts.
  const distant = new Map();
  if (polar) for (const mat of [concrete, lights]) {
    const fade = new T.ShaderMaterial({
      uniforms: mat.uniforms, vertexShader: mat.vertexShader, fragmentShader: mat.fragmentShader,
      defines: { DISTANT_STATION: 1 }, transparent: true
    });
    fade.onBeforeRender = mat.onBeforeRender;
    distant.set(mat, fade);
  }

  const plan=exploring?createSignalPlan(seed,online?null:params.get('site'),shapes,true):null;
  // Ask the driver for programs as the first relevant cell enters the
  // prediction ring. Keep this out of initial layout and off the draw path.
  const prepared=new Set();
  const parallel=exploring && renderer.extensions.has('KHR_parallel_shader_compile');
  function warm(mesh){
    if(!parallel || !mesh || prepared.has(mesh.material))return;
    prepared.add(mesh.material);
    const prepare=()=>{
      if(!document.hidden && !renderer.getContext().isContextLost())renderer.compileAsync(mesh,camera,scene);
    };
    if(window.requestIdleCallback)requestIdleCallback(prepare,{timeout:500});
    else setTimeout(prepare,0);
  }
  const freight=exploring?createEstuaryFreight(T,weather,quality,shapes):null;
  const ground=exploring?createSurveyGround(T,terrainRock,plan,seed):null;
  function allocate() {
    const group = new T.Group();
    group.batches = {};
    if(!exploring)for(const [kind,capacity] of Object.entries(cityCapacity))batch(group,kind,capacity);
    group.lamps = [];
    group.effects = [];
    group.falls = [];
    installations.allocate(group);
    scene.add(group);
    return group;
  }
  function batch(group,kind,capacity){
    const material = shapes[kind].attributes.growth ? foliage :
      kind === 'peak' || kind === 'dune' ? terrainRock : kind === 'cascade' ? cascade : kind === 'flood' ? flood : kind === 'mask' ? carving :
      kind === 'sand' ? sand : kind === 'light' || kind === 'ring' ? lights : concrete;
    const mesh = new T.InstancedMesh(shapes[kind], material, capacity);
    mesh.userData.solid = material;
    mesh.castShadow = material === terrainRock || material === carving || (material === concrete && kind !== 'fitting');
    if (material === foliage && quality !== 'low') {
      mesh.castShadow = true;
      mesh.customDepthMaterial = foliage.depth;
    }
    // Only the large structural masses contribute to the canal reflection.
    if (['box','taper','shaft','flare','fin'].includes(kind)) mesh.layers.enable(1);
    group.batches[kind] = mesh;
    mesh.setColorAt(0, tint);
    if(!exploring)group.add(mesh);
  }
  const matrix = new T.Matrix4(), pitch = new T.Matrix4(), size = new T.Vector3(), tint = new T.Color();
  // Far cells only need batch bounds. Create the more expensive oriented
  // collision frames on first entry to the broad phase, before any sweep.
  function resolveSolids(){
    if(this.solids)return this.solids;
    const solids=this.solids=[];
    for(let i=0;i<this.proxies.length;i+=2){
      const mesh=this.proxies[i];
      mesh.getMatrixAt(this.proxies[i+1],matrix);
      const solid=explorationCollider(T,mesh.geometry,matrix,this.row);
      solid.id=this.column+':'+this.row+':'+solids.length;
      solids.push(solid);
    }
    return solids;
  }
  function rebuild(group, path, random, section) {
    const cell=plan?.cell(group.column,section);
    if(exploring){
      // Each pool slot grows only the types it encounters. Never dispose
      // shared geometry/materials when replacing an instance buffer.
      for(const [kind,count] of Object.entries(cell?.counts??{box:1})){
        const old=group.batches[kind];
        if(old && old.instanceMatrix.count>=count)continue;
        if(old){group.remove(old);old.dispose();}
        batch(group,kind,2**Math.ceil(Math.log2(count)));
        group.batchList=null;
      }
      group.solids=null;
      group.row=section;
      group.resolveSolids=resolveSolids;
      (group.proxies??=[]).length=0;
      group.occupied=[];
      for(const batch of Object.values(group.batches)){
        batch.userData.extent=null;
        batch.userData.structural=false;
      }
    }
    const batches = group.batchList ??= Object.values(group.batches);
    for (const mesh of batches) mesh.count = 0;
    group.lamps.length = group.effects.length = 0;
    installations.reset(group);
    group.falls.length=0;
    let driftAnchor=false;
    function effect(type, x, y, d, size) {
      group.effects.push({ type, x, y, d, size });
    }
    const place=(kind, x, y, d, w, h, depth, color, yaw = 0, tilt = 0, role) => {
      const mesh = group.batches[kind];
      if (mesh.count >= mesh.instanceMatrix.count) throw Error('Afterlight instance capacity exceeded');
      matrix.makeRotationY(yaw);
      if (tilt) matrix.multiply(pitch.makeRotationZ(tilt));
      matrix.scale(size.set(w, h, depth)).setPosition(x, y, -d);
      mesh.setMatrixAt(mesh.count, matrix);
      if(exploring && kind!=='light' && kind!=='ring' && kind!=='flood' && kind!=='cascade' && !mesh.geometry.attributes.growth){
        if(!role){
          group.proxies.push(mesh,mesh.count);
          if(Math.max(w,h,depth)>45 && Math.min(w,h,depth)>5)mesh.userData.structural=true;
        }
        if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();
        const box=mesh.geometry.boundingBox;
        const bounds=(mesh.userData.scratch??=box.clone()).copy(box).applyMatrix4(matrix);
        bounds.min.z-=section*AfterlightWorld.length;
        bounds.max.z-=section*AfterlightWorld.length;
        if(mesh.userData.extent)mesh.userData.extent.union(bounds);
        else mesh.userData.extent=bounds.clone();
      }
      if(kind==='sand')mesh.setColorAt(0,tint.setRGB(0,0,0));
      else mesh.setColorAt(mesh.count,tint.setHex(color));
      // The Amber generator emits terrain first. First major collapse
      // anchors a drift, with priority given to the carved landmark.
      if(!exploring && (kind==='mask' || (kind==='breach' && !driftAnchor))){
        group.batches.sand.setColorAt(0,tint.setRGB(x,d,kind==='mask'?1:.75));
        driftAnchor=true;
      }
      if (kind==='cascade')group.falls.push({x:x+Math.sin(yaw)*depth*.24,y:y-h/2,z:-d+Math.cos(yaw)*depth*.24,w,h});
      if (kind === 'ring') group.apron = { x, y, d };
      if (kind === 'light') {
        const beacon = color === 0xe65d3a || color === 0xe55839;
        const radius = h < .5 && w > 2 ? 26 : Math.min(16, 6+Math.max(h,w,depth)*1.4);
        effect(beacon ? 'beacon' : tint.b > tint.r ? 'cold' : 'halo', x, y, d, radius);
      }
      mesh.count++;
    };
    group.foundation=null;
    if (group.yard) group.yard.visible=false;
    const site=locked ? { name:previewKey, section:locked.section(section) } : AfterlightRoute.site(section);
    group.broadcast=null;
    function speaker(x,y,d) {
      // The first polar gallery sits just 712 m beyond the snow line.
      const firstStation=site.name==='whiteout' && site.section===Whiteout.first+1;
      group.broadcast={region:site.name,x,y,d,maxLead:firstStation ? 540 : 1620};
    }
    if(exploring){
      freight.build(group,cell);
      ground.build(group,section);
      warm(group.bank);
      if(group.freight)for(const mesh of group.freight)warm(mesh);
      group.collectTerrain=ground.collect;
      place('box',group.column*480,-342,240,480,12,480,0x19252b);
      if(cell){
        for(const args of cell.blocks)place(...args);
        for(const args of cell.displays)installations.place(group,...args);
        group.effects.push(...cell.effects);
        group.broadcast=cell.broadcast && {...cell.broadcast};
      }
    }else if(site.name==='whiteout'){
      group.foundation=Whiteout.build(site.section,seed,path,place,speaker);
    } else if(site.name==='salvage'){
      wastes.build(group,path,section,site.section,!!locked,place,effect,speaker);
    } else {
      const neon=site.name==='holographic';
      buildAfterlightCity(path, random, place, (x, y, d) => group.lamps.push({ x, y, d }), site.section, effect,
        (name, ...placement) => installations.place(group, name, ...placement),
        neon ? buildHolographicDistrict : null, neon ? buildHolographicExpansion : null,
        site.name==='amber' ? buildAmberExpanse : null,
        site.name==='reclaimed' ? buildReclaimedDistrict : null);
      if(neon && displaysEnabled){
        const mira=group.displays.find(display=>display.name==='mira');
        if(mira)speaker(mira.x,mira.y,mira.d);
      }
      if(site.name==='midnight' && site.section===26){
        const lamp=group.lamps[0] ?? group.effects.find(effect=>effect.type==='halo');
        if(lamp)speaker(lamp.x,lamp.y,lamp.d);
      }
    }
    if(!exploring)group.batches.flood.visible = group.batches.flood.count > 0;
    if (group.batches.scrub?.count || group.batches.elder?.count || (!exploring && site.name==='reclaimed')) foliage.ensureLeaves();
    for (const mesh of batches) {
      if(exploring){
        // A pooled cell pays scene traversal only for the kits it uses.
        if(!mesh.count && mesh.parent)group.remove(mesh);
        if(mesh.count){
          if(!mesh.parent)group.add(mesh);
          group.occupied.push(mesh);
          if(mesh.material!==concrete && mesh.material!==lights)warm(mesh);
        }else mesh.visible=false;
      }
      if (!mesh.count) continue;
      // A culled batch can be recycled again before it reaches the GPU.
      // Discard any pending range and upload only the populated prefix.
      for (const attribute of [mesh.instanceMatrix,mesh.instanceColor]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0,mesh.count*attribute.itemSize);
        attribute.needsUpdate = true;
      }
      mesh.computeBoundingSphere();
    }
  }
  const initialDistance = plan?plan.origin+plan.startNorth-14:locked?.distance ?? (checkpoints ? 8750 : routeStart);
  const world = (exploring ? MidnightGrid : AfterlightWorld).create(seed, allocate, rebuild, initialDistance,plan);
  let elapsed = 0;
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = (checkpoints && preference.matches) || playing || (!manual && preference.matches);
  const pilotCockpit = playing ? createAfterlightCockpit(T,weather) : null;
  const pilotEffects = playing ? createLabEffects(T,quality) : null;
  const pilotTune = playing ? {...labDefaults(),pullback:3.5,speedFov:4} : null;
  const pilotHead = {x:0,y:0};
  const pilotView = playing ? {...pilotTune.views[6],far:1,lag:0,lead:0,roll:0} : null;
  const pilotInstruments = {speed:0,throttle:0,bank:0,pitch:0,boundary:0,flightWarning:''};
  const fade = document.querySelector('#pilot-camera-fade');
  const cameraKey = 'afterlight-camera';
  let cockpitSelected = false;
  try { cockpitSelected = playing && localStorage.getItem(cameraKey)==='cockpit'; }
  catch { /* Camera switching also works when storage is unavailable. */ }
  let cockpitActive = cockpitSelected;
  let cameraFade = 1;
  function applyPilotCamera() {
    cockpitActive=cockpitSelected;
    document.body.classList.toggle('pilot-cockpit',cockpitActive);
    pilotTune.preset=cockpitActive?6:7;
  }
  function switchPilotCamera() {
    cockpitSelected=!cockpitSelected;
    FlightInterface.notice(cockpitSelected?"Cockpit":"Distant Chase");
    try { localStorage.setItem(cameraKey,cockpitSelected?'cockpit':'chase'); }
    catch { /* The active page retains the selection. */ }
    if(preference.matches){
      cameraFade=1;
      fade.style.opacity=0;
      applyPilotCamera();
    }else{
      // Reversing mid-transition keeps the fade at its current opacity.
      cameraFade=Math.min(cameraFade,1-cameraFade);
    }
  }
  const pilot = playing ? createAfterlightPlay(createAfterlightVehicle(T,weather),()=>{
    elapsed=0;
    bank=followSpeed=drift=priorLift=climb=0;
    cameraFade=1;
    fade.style.opacity=0;
    applyPilotCamera();
    pilot.craft.resetThrust();
    world.seek(routeStart);
  }, hold=>{paused=hold;pause.hidden=hold;updatePlayback();},draw,switchPilotCamera) : null;
  if(pilot) {
    scene.add(pilot.craft);
    pilotCockpit.prepare(renderer);
    applyPilotCamera();
  }
  const relay = checkpoints ? createCategoryRelay(T,scene,world,params.has('debug'),()=>paused,AfterlightAudio.cue) : null;
  const lab = manual ? createFlightLab(createAfterlightVehicle(T,weather),camera,world,canvas,pause,previewKey,()=>paused,weather,relay,exploring) : null;
  if(lab){
    lab.craft.visible=true;
    scene.add(lab.craft);
    lab.prepare(renderer);
    if(exploring){
      FlightInterface.setRestart(()=>{lab.reset();paused=false;updatePlayback();});
      FlightInterface.notice('W / S speed · A / D turn · Space / Ctrl altitude '+(online?'· M map':'· H tune'));
    }
  }
  let bank=0, followSpeed=0, drift=0, priorLift=0, climb=0, baseFov=46;
  let chartOpen=false, nextFrame=0;
  const navigation=exploring?midnightNavigation(world,seed,lab,()=>paused||waitingForPreview,open=>{
    chartOpen=open;
    if(open)lab.release();
    updatePlayback();
  }):null;
  const shared=online?sharedFlight(T,scene,camera,weather,world,lab,navigation):null;
  const frameLimit=document.querySelector('#fps-limit');
  const scaleControl=document.querySelector('#render-scale');
  let autoScale=1, samples=0, misses=0, windowStart=0;
  if(exploring)scaleControl.addEventListener('change',()=>{autoScale=1;resize();});
  function adapt(now,dt,cap){
    if(!cap || scaleControl.value!=='auto')return;
    if(!windowStart)windowStart=now;
    samples++;
    if(dt>1.4/cap)misses++;
    if(now-windowStart<4000)return;
    // Only shed resolution under sustained pressure. Recover on the next
    // launch to avoid repeatedly reallocating the post-process framebuffer.
    if(misses>samples*.22 && autoScale>.75){
      autoScale-=.125;
      resolution();
    }
    samples=misses=0;
    windowStart=now;
  }
  let frame = 0;
  let previous;
  // The shared ground and high towers give the instance batches very
  // large bounding spheres. Cull whole 480 m slabs in route space first.
  const projection=new T.Matrix4();
  // Clip-space plane test of the whole cell before Three culls individual batches.
  function intersectsCell(x,z,y=25,rx=264,ry=485,rz=268){
    const m=projection.elements;
    for(let i=0;i<3;i++)for(let sign=-1;sign<=1;sign+=2){
      const a=m[3]+sign*m[i],b=m[7]+sign*m[i+4],c=m[11]+sign*m[i+8];
      if(a*x+b*y+c*z+m[15]+sign*m[i+12]+rx*Math.abs(a)+ry*Math.abs(b)+rz*Math.abs(c)<0)return false;
    }
    return true;
  }
  function visibleSections() {
    if(exploring){
      camera.updateMatrixWorld();
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
      for(const {data} of world.slots){
        const x=data.column*480,z=data.position.z,r=data.extent;
        const distance=Math.hypot(Math.max(0,Math.abs(x-camera.position.x)-r),
          Math.max(0,Math.abs(z-240-camera.position.z)-r));
        data.visible=distance<horizon && (distance<540 || intersectsCell(x,z-240,355,r,740,r));
        if(!data.visible)continue;
        data.renderOrder=1+distance/480;
        for(const mesh of data.occupied){
          const fine=mesh===data.batches.fitting || mesh===data.batches.pipe;
          const limit=mesh.userData.structural ? horizon : mesh===data.batches.vine ? (quality==='low'?340:quality==='medium'?520:750) :
            mesh.material===foliage ? (quality==='low'?570:quality==='medium'?980:1400) :
            fine && data.extent<420 ? (quality==='low'?490:890) :
            data.extent<420 && mesh===data.batches.drum && quality!=='high' ? (quality==='low'?650:950) : horizon;
          mesh.visible=mesh.count>0 && distance<limit;
          const extent=mesh.userData.extent;
          if(mesh.visible && distance>540 && extent){
            const {min,max}=extent;
            mesh.visible=intersectsCell((min.x+max.x)/2,(min.z+max.z)/2+world.distance-world.offset,
              (min.y+max.y)/2,(max.x-min.x)/2,(max.y-min.y)/2,(max.z-min.z)/2);
          }
        }
      }
      return;
    }
    camera.updateMatrix();
    const m = camera.matrix.elements;
    const halfHeight = Math.tan(camera.fov * Math.PI / 360);
    // Largest +Z component across all four perspective corner rays.
    const rear = -m[10] + halfHeight * (Math.abs(m[2]) * camera.aspect + Math.abs(m[6]));
    for (const { data } of world.slots) {
      const start = camera.position.z - data.position.z;
      const end = start + AfterlightWorld.length;
      // The alpine key shines slightly forward. A tower just behind the
      // chase camera can still shadow the vehicle and the glacier ahead.
      const shadowMargin=190*weather.uniforms.winter.value;
      data.visible = start < horizon && end > (rear > 0 ? -horizon : -shadowMargin);
      const fading = Boolean(data.foundation) && start > 810;
      if (data.fading !== fading) {
        data.fading = fading;
        for (const mesh of Object.values(data.batches)) {
          const solid = mesh.userData.solid;
          mesh.material = fading ? distant.get(solid) ?? solid : solid;
        }
      }
      // Handrails, ties and louvres share a small near-detail batch.
      const green = data.batches.flood.visible;
      data.batches.cascade.visible = green && start<1130 && data.batches.cascade.count>0;
      data.batches.elder.visible = data.batches.banyan.visible = green && start < 1450;
      data.batches.wallRoot.visible = data.batches.vine.visible = green && start < (quality === 'low' ? 550 : 950);
      data.batches.tree.visible = data.batches.sapling.visible = data.batches.snag.visible =
        green && start < (quality === 'low' ? 880 : 1370);
      data.batches.scrub.visible = green && start < (quality === 'low' ? 560 : 970);
      data.batches.fitting.visible = start < (quality === 'low' ? 560 : 940);
      // Draw near architecture first so opaque walls can hide distant detail.
      data.renderOrder = 1 + Math.abs(start + AfterlightWorld.length / 2) / AfterlightWorld.length;
    }
  }
  let lastRegion='midnight';
  let nextAudioFrame = 0;
  function updateSound(air) {
    const now = performance.now();
    if (now < nextAudioFrame) return;
    nextAudioFrame = now + 48;
    const region = exploring ? world.region : locked ? previewKey : AfterlightRoute.region(world.distance);
    if(exploring && region!==lastRegion){
      lastRegion=region;
      FlightInterface.notice(afterlightDistricts[region].label);
    }
    AfterlightMusic.observeRegion(region);
    if (!AfterlightAudio.ready) return;

    const driver = lab && (!relay || relay.started) ? lab.stats() : null;
    const typist = pilot?.stats();
    const drive = !!(driver && !driver.frozen || typist?.status === 'running');
    const listener = camera.position;
    const axes = camera.matrixWorld.elements;
    function emitter(dx, dy, dz, reach) {
      const distance = Math.hypot(dx, dy, dz);
      return {
        level: (1-T.MathUtils.smoothstep(distance,0,reach))**2,
        pan: T.MathUtils.clamp((dx*axes[0]+dy*axes[1]+dz*axes[2])/Math.max(16,distance),-.9,.9)
      };
    }

    let falls = {level:0,pan:0};
    for (let i=0; i<air.fallCount.value; i++) {
      const j = 4*i, sites = air.falls.value;
      const dy = T.MathUtils.clamp(listener.y,sites[j+1],sites[j+1]+air.heights.value[i])-listener.y;
      const fall = emitter(sites[j]-listener.x,dy,sites[j+2]-listener.z,310+sites[j+3]*2);
      if (fall.level > falls.level) falls = fall;
    }
    const beam = air.beam.value;
    const carrier = air.salvage.value > .15 && air.beamPower.value > .01 ?
      emitter(beam.x-listener.x,beam.y+35-listener.y,beam.z-listener.z,720) : {level:0,pan:0};
    AfterlightAudio.update({
      world,camera,region,
      travelSpeed:driver || typist ? (driver ?? typist).speed*AfterlightWorld.manualTravelScale : speed,
      suppressed:(relay && !relay.started) || driver?.frozen || (typist && typist.status!=='running'),
      drive, cockpit: driver?.preset === 6 || !!(pilot && cockpitActive),
      speed: driver?.speed ?? typist?.speed ?? (relay ? 0 : speed),
      throttle: driver?.throttle ?? typist?.throttle ?? 0,
      acceleration: driver?.acceleration ?? (typist ? (typist.speed-followSpeed)*2.1 : 0),
      bank: driver?.bank ?? bank, braking: driver?.braking ?? 0,
      winter: air.winter.value, dust: air.dust.value, reclaimed: air.reclaimed.value,
      salvage: air.salvage.value, projection: air.district.value,
      rain: air.wind.value[3]*Math.min(1.4,air.strengths.value.x),
      autopilot: !!relay?.locked,
      snowfall: air.snowfallWeight.value, gust: air.wind.value[2], squall: air.squall.value, falls, carrier, distance:world.distance
    });
  }
  const initialMist=weather.uniforms.strengths.value.y;
  function draw() {
    if (waitingForPreview || document.hidden || chartOpen) return;
    const air=weather.uniforms;
    const front=AfterlightRoute.climate(world,air,locked);
    if(exploring){
      const {x,haze}=lab.stats();
      plan.climate(x,world.distance+14-plan.origin,air);
      air.strengths.value.y=initialMist*(1+.14*haze);
    }
    const cold=air.winter.value;
    const reservoir=terrain?.(world,cold>0,!!locked);
    const far=cold>0 && !exploring?9100:horizon+50;
    if(camera.far!==far){camera.far=far;camera.updateProjectionMatrix();}
    const here = world.point(0), gaze = world.point(100);
    camera.position.set(here.x, here.y, -world.offset);
    camera.lookAt(gaze.x, gaze.y - 6, -world.offset - 100);
    const glassLight = air.winter.value>.3 || air.dust.value>.3 ? 'bright' : air.district.value>.3 ? 'projection' : 'normal';
    if(document.body.dataset.glass!==glassLight)document.body.dataset.glass=glassLight;
    if(relay && !relay.started){
      const deck=world.point(23);
      lab.craft.position.set(deck.x,deck.y-5.15+.12*Math.sin(elapsed),-world.offset-23);
      lab.craft.rotation.y=-Math.atan2(gaze.x-here.x,100);
    }
    if(pilot){
      const speed=pilot.speed(), drive=followSpeed/typingFlightMaxSpeed;
      const lead=14+drive*.8, nose=world.point(lead), ahead=world.point(lead+10);
      const surge=(speed-followSpeed)/typingFlightMaxSpeed;
      weather.uniforms.velocity.value=speed;
      weather.uniforms.streak.value=drive*FlightInterface.motion*(quality==='low'?.65:1);
      pilot.craft.position.set(nose.x,nose.y+pilot.lift()-2.35-drive*.38+.105*Math.sin(elapsed*2),-world.offset-lead);
      weather.uniforms.shipPosition.value.copy(pilot.craft.position);
      pilot.craft.rotation.set(Math.atan2(ahead.y-nose.y,10)*.82+.029*Math.sin(elapsed*.83)-surge*.24+climb*.049,
        -Math.atan2(ahead.x-nose.x,10),bank,'YXZ');
      const flight=pilot.stats();
      const speedBlend=Math.min(1,drive);
      pilotInstruments.speed=speed;
      pilotInstruments.throttle=flight.throttle;
      pilotInstruments.bank=bank;
      pilotInstruments.pitch=-surge*.24+climb*.049;
      pilotInstruments.flightWarning=flight.energy<25?'LIFT LOW':'';
      pilot.craft.visible=!cockpitActive;
      if(cockpitActive){
        pilotCockpit.pose(camera,pilot.craft,pilotTune,pilotInstruments,pilotHead,speedBlend);
      }else{
        pilotView.lag=-drift;
        pilotView.roll=bank;
        poseAfterlightChase(T,camera,pilot.craft,world,lead,pilotView,pilotTune,
          pilot.craft.rotation.y,Math.atan2(ahead.y-nose.y,10),speedBlend,flight.throttle);
      }
    }
    if(lab && (!relay || relay.started)){
      lab.pose(elapsed);
      weather.uniforms.shipPosition.value.copy(lab.craft.position);
      weather.uniforms.velocity.value=lab.speed;
      weather.uniforms.streak.value=lab.streak;
    }
    visibleSections();
    const skyTime=shared?.seconds()??elapsed;
    weather.update(world, camera, skyTime, front);
    shared?.draw();
    freight?.update(world,camera);
    if(wastes)wastes.update(world,camera,elapsed);
    installations.update(world, camera, skyTime, displaysEnabled);
    const canal=(!exploring || quality==='high' && camera.position.y<160) && cold<1 && (air.reclaimed.value>0 || air.salvage.value>0) && world.slots.some(({data})=>
      data.visible && data.batches.flood?.visible && camera.position.z-data.position.z<920);
    if(canal || (cold===1 && reservoir))mirror(camera,cold===1 ? -111 : -59);
    else air.mirrorStrength.value=0;
    mirrorCalls=air.mirrorStrength.value?renderer.info.render.calls:0;
    mirrorTriangles=air.mirrorStrength.value?renderer.info.render.triangles:0;
    renderer.render(scene, camera);
    updateSound(air);
    navigation?.update(elapsed);
    if(lab && (!relay || relay.started))lab.interior(renderer,air);
    if(pilot){
      pilotEffects(renderer,air,camera,world,pilot.craft,pilotTune,pilotInstruments,cockpitActive?pilotCockpit.eye:null);
      if(cockpitActive && !paused)pilotCockpit.render(renderer);
    }
  }
  function resolution() {
    const density=exploring ? Math.min(devicePixelRatio,Number(scaleControl.value)||autoScale) : Math.min(devicePixelRatio,weather.ratio);
    if(renderer.getPixelRatio()!==density)renderer.setPixelRatio(density);
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    viewport.set(canvas.width, canvas.height, 1);
  }
  function resize(){
    resolution();
    camera.aspect = canvas.clientWidth / Math.max(1, canvas.clientHeight);
    baseFov = setting('fov', camera.aspect < 1 ? 70 : 46, 32, 85);
    camera.fov=baseFov;
    camera.updateProjectionMatrix();
    draw();
  }
  function tick(now) {
    if(document.hidden || paused || chartOpen)return;
    const cap=exploring?Number(frameLimit.value):0;
    if(cap){
      // Keep a deadline independent of refresh rate. Simulate all elapsed
      // time at the controller's fixed step on the next presented frame.
      if(now+.5<nextFrame){frame=requestAnimationFrame(tick);return;}
      const interval=1000/cap;
      nextFrame=nextFrame && now-nextFrame<interval ? nextFrame+interval : now+interval;
    }
    if (previous !== undefined) {
      const dt = Math.min((now - previous) / 1000, .1);
      if(exploring)adapt(now,dt,cap);
      if(!lab?.frozen)elapsed += dt;
      if(relay && !relay.started)world.advance(dt,1.25*Math.exp(-elapsed/85));
      else if(lab){
        lab.step(dt,elapsed);
        if(relay && Math.floor(elapsed*8)!==Math.floor((elapsed-dt)*8)){
          const state=lab.stats();
          FlightInterface.instruments(AfterlightRoute.region(world.distance),state.trip,state.travelSpeed,Math.max(state.throttle,state.boostThrust),state.preset===6,relay.boostLabel);
        }
      }
      const velocity=pilot ? pilot.update(dt) : speed;
      if(!paused&&!lab){
        const travel=pilot ? velocity*AfterlightWorld.manualTravelScale : velocity;
        world.advance(dt,travel,!pilot);
      }
      if(pilot){
        // Follow only relative offsets so rebasing at a slab boundary is instantaneous.
        followSpeed+=(velocity-followSpeed)*(1-Math.exp(-dt*2.1));
        const rise=pilot.lift();
        const instability=1-pilot.stats().energy/100;
        climb+=((rise-priorLift)/Math.max(.001,dt)*.29-climb)*(1-Math.exp(-dt*4));
        priorLift=rise;
        pilot.craft.setThrust(velocity,(velocity-followSpeed)/typingFlightMaxSpeed,climb,instability,dt,null,typingFlightMaxSpeed);
        if(cameraFade<1){
          cameraFade=Math.min(1,cameraFade+dt/.27);
          if(cameraFade>=.5 && cockpitActive!==cockpitSelected)applyPilotCamera();
          fade.style.opacity=.99*Math.sin(Math.PI*cameraFade)**2;
        }
        const curvature=world.point(32).x-2*world.point(16).x+world.point(0).x;
        const target=T.MathUtils.clamp(-curvature*(.16+followSpeed*.006),-.27,.27)+instability*.041*Math.sin(elapsed*3.3);
        drift+=(bank*6.3-drift)*(1-Math.exp(-dt*1.75));
        bank+=(target-bank)*(1-Math.exp(-dt*3.7));
      }
    }
    previous = now;
    draw();
    if(!paused)frame = requestAnimationFrame(tick);
  }
  function updatePlayback() {
    cancelAnimationFrame(frame);
    samples=misses=windowStart=0;
    nextFrame=0;
    previous = undefined;
    pause.textContent = paused ? 'Resume' : 'Pause';
    pause.setAttribute('aria-label',pause.textContent);
    AfterlightAudio.playback(!paused && !waitingForPreview && !document.hidden && !chartOpen);
    if (!chartOpen && !waitingForPreview && !paused && !document.hidden) frame = requestAnimationFrame(tick);
  }

  if (params.has('debug')) {
    window.afterlight = {
      seek(distance, seconds = 0) {
        if (!Number.isFinite(seconds) || seconds < 0) throw RangeError('Invalid weather time');
        if (!Number.isFinite(distance) || distance < 0 || distance > Number.MAX_SAFE_INTEGER) throw RangeError('Invalid preview distance');
        if(online)return;
        elapsed = seconds;
        world.seek(distance);
        draw();
      },
      stats() {
        const { memory, render, programs } = renderer.info;
        return { network:shared?.stats(), navigation:navigation?.stats(), grid:world.stats?.(), broadcast:AfterlightAudio.broadcast(),
          speakers:world.slots.filter(slot=>slot.data.broadcast).map(({id,data})=>({
            region:data.broadcast.region, distance:id*AfterlightWorld.length+data.broadcast.d
          })), region:exploring?world.region:locked?previewKey:AfterlightRoute.region(world.distance), salvage:weather.uniforms.salvage.value, camera:pilot?(cockpitActive?'cockpit':'chase'):undefined, lab:lab?.stats(),
          rainWeight:weather.uniforms.wind.value[3],
          snowWeight:weather.uniforms.snowfallWeight.value*weather.uniforms.winter.value,
          particles:weather.particleCounts(), pilot: pilot?.stats(), whiteout:weather.uniforms.winter.value, reclaimed: weather.uniforms.reclaimed.value, dust: weather.uniforms.dust.value, district: weather.uniforms.district.value, seed, speed, quality, elapsed, fov: camera.fov, distance: world.distance, sections: world.slots.length,
          visibleSections: world.slots.filter(({data})=>data.visible).length, builds: world.builds, sources: weather.uniforms.signCount.value, ...memory, programs: programs.length, calls: render.calls+mirrorCalls, triangles: render.triangles+mirrorTriangles, mirrorCalls };
      }
    };
  }
  pause.hidden = playing || checkpoints;
  pause.addEventListener('click', () => {
    if(pilot){pilot.toggle();return;}
    paused = !paused;
    AfterlightAudio.cue('select');
    relay?.pause(paused);
    if(paused){
      FlightInterface.paused();
      if(!exploring)draw();
    }
    updatePlayback();
  });
  preference.addEventListener('change', event => {
    if(pilot||lab)return;
    paused = event.matches;
    updatePlayback();
  });
  document.addEventListener('visibilitychange', updatePlayback);
  window.addEventListener('resize', resize);
  addAfterlightDistrictLinks();
  if(checkpoints){
    const panel=document.querySelector('#pilot-panel');
    panel.hidden=false;

    const action=document.querySelector('#pilot-action');
    let flightStart=routeStart;
    action.focus();
    document.querySelector('#pilot-restart').hidden=true;
    function startFlight(){
      panel.hidden=true;
      document.activeElement?.blur();
      pause.hidden=false;
      world.seek(flightStart);
      lab.reset();
      elapsed=0;
      lab.craft.visible=true;
      relay.start();
      const region=AfterlightRoute.region(flightStart);
      FlightInterface.instruments(region,0,0,0,lab.stats().preset===6,'');
      FlightInterface.notice('W / S   Speed     A / D   Steer     C   View');
      paused=false;
      updatePlayback();
    }
    action.onclick=()=>FlightInterface.browse('play',district=>{
      flightStart=AfterlightRoute.starts[district];
      startFlight();
    });
    FlightInterface.setRestart(startFlight);
  }
  if (locked||manual) {
    window.addEventListener('pagehide', event => {
      if (event.persisted) return;
      cancelAnimationFrame(frame);
      renderer.dispose();
      renderer.forceContextLoss();
    });
  }
  waitingForPreview=false;
  resize();
  updatePlayback();
  // One CPU-only survey per idle turn. A first map open or flight into a
  // bank synchronously completes any missing descriptors, never GPU cells.
  if(plan && window.requestIdleCallback){
    const surveyNext=deadline=>{
      if(document.hidden || !plan.pending.size)return;
      if(deadline.timeRemaining()>6 && !paused && !chartOpen)plan.prepare(plan.pending.keys().next().value);
      if(plan.pending.size && !paused && !chartOpen)requestIdleCallback(surveyNext);
    };
    requestIdleCallback(surveyNext);
  }
})();
