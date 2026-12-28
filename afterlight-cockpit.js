'use strict';

// Render the cabin with its own near plane. The external camera can keep
// the depth range it needs for the mountains and streamed skyline.
function createAfterlightCockpit(T, weather) {
  const scene = new T.Scene();
  const eye = new T.PerspectiveCamera(70, 1, .04, 6);
  const cabin = new T.Group();
  scene.add(cabin);
  const display = document.createElement('canvas');
  display.width = 768;
  display.height = 160;
  const ctx = display.getContext('2d', {willReadFrequently: true});
  const pixels = new Uint8Array(display.width * display.height * 4);
  const instrumentsMap = new T.DataTexture(pixels, display.width, display.height, T.RGBAFormat);
  instrumentsMap.flipY = true;
  instrumentsMap.magFilter = T.LinearFilter;
  instrumentsMap.minFilter = 1008; // LinearMipmapLinearFilter in the bundled Three.js subset
  instrumentsMap.generateMipmaps = true;

  const uniforms = {
    ...weather.uniforms,
    instrumentsMap: {value: instrumentsMap},
    cabinBasis: {value: new T.Matrix4()},
    outsideEye: {value: new T.Vector3()},
    eyeLocal: {value: eye.position}
  };
  const shader = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      attribute vec2 finish;
      varying vec2 vFinish, surfaceUV;
      varying vec3 cabinPoint, cabinNormal;
      void main() {
        cabinPoint=(modelMatrix*vec4(position,1.)).xyz;
        cabinNormal=(vec4(normalMatrix*normal,0.)*viewMatrix).xyz;
        vFinish=finish;
        surfaceUV=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(cabinPoint,1.);
      }`,
    fragmentShader: `
      uniform vec3 outsideEye;
      #define cameraPosition outsideEye
      ${weather.atmosphere}
      #undef cameraPosition
      uniform sampler2D instrumentsMap;
      uniform mat4 cabinBasis;
      uniform vec3 eyeLocal;
      varying vec2 vFinish, surfaceUV;
      varying vec3 cabinPoint, cabinNormal;

      vec3 cabinSky(vec3 direction) {
        if(dust<=0.)return skyColor(direction);
        if(dust>=1.)return amberSky(direction,0.);
        return mix(skyColor(direction),amberSky(direction,0.),dust);
      }
      void main() {
        float finish=vFinish.x;
        bool metal=finish>.5 && finish<1.5;
        bool channel=finish>1.5 && finish<2.5;
        if(finish>2.5 && finish<3.5){
          vec3 ink=texture2D(instrumentsMap,surfaceUV).rgb;
          vec3 light=vec3(.018,.029,.031)+ink*(.74+.15*winter);
          gl_FragColor=vec4(graded(light,gl_FragCoord.xy/viewport.xy),1.);
          return;
        }
        bool marker=finish>3.5 && finish<4.5;
        bool glass=finish>4.5;
        vec3 surface=cabinPoint;
        vec3 point=shipPosition+mat3(cabinBasis)*(surface+vec3(0.,.56,-1.35));
        vec2 grainUV=vec2(surface.x,surface.z+surface.y*.67);
        grainUV*=metal?vec2(.26,.91):vec2(.85);
        vec3 micro=texture2D(grain,grainUV).rgb-.5;
        float mottling=texture2D(grain,grainUV*.029).r;
        vec3 localNormal=normalize(cabinNormal+micro*(glass?.017:metal?.08:.12));
        vec3 normal=mat3(cabinBasis)*localNormal;
        vec3 view=mat3(cabinBasis)*normalize(eyeLocal-surface);
        float roughness=glass?.17:metal?.34:channel?.88:.77;
        vec3 reflection=reflect(-view,normal);
        float fresnel=.04+.96*pow(1.-clamp(dot(normal,view),0.,1.),5.);
        vec3 reflectedSky=cabinSky(normalize(mix(reflection,normal,roughness*.62)));
        // Diffuse light is a broad sky average, so it needs no second
        // directional cloud evaluation. Reserve that detail for reflections.
        vec3 ambient=mix(vec3(.105,.159,.208),vec3(.205,.192,.302),district);
        ambient=mix(ambient,vec3(.44,.271,.157),dust);
        ambient=mix(ambient,vec3(.57,.635,.692),reclaimed);
        ambient=mix(ambient,vec3(.60,.68,.77),winter);
        ambient=mix(ambient,vec3(.38,.47,.43),salvage);
        ambient*=.55+.45*max(0.,normal.y);
        vec3 bounce=mix(vec3(.078,.092,.104),vec3(.28,.172,.084),dust);
        bounce=mix(bounce,vec3(.08,.135,.084),reclaimed);
        bounce=mix(bounce,vec3(.59,.67,.73),winter);
        bounce=mix(bounce,vec3(.116,.115,.092),salvage);
        float lightAmount=visibleSky(point);
        vec3 sunlight=mix(vec3(.40,.51,.61),vec3(1.,.59,.27),dust);
        sunlight=mix(sunlight,vec3(.88,.91,.94),max(reclaimed,winter));
        vec3 direct=sunlight*lightAmount*(.12+.8*max(0.,dot(normal,keyDirection)));
        float glint=pow(max(0.,dot(reflection,keyDirection)),mix(38.,5.,roughness));
        vec3 adverts=signLight(point,normal,reflection,1.,roughness);
        // The opening brightens the side facing each projection before
        // the light reaches the deeper instrument well.
        for(int i=0;i<signCount;i++){
          vec3 delta=signLocations[i]-point;
          vec3 direction=normalize(delta+vec3(.001));
          float wing=.48+.52*clamp(surface.x*direction.x*1.4,-1.,1.);
          float aperture=.35+.65*max(0.,dot(reflection,direction));
          adverts+=signColors[i]*signFalloff(delta,signRadii[i]*1.75)*wing*aperture;
        }
        vec3 industry=bayLight(point,.18);
        for(int i=0;i<3;i++){
          vec3 lamp=pools[i]-point;
          float reach=1./(1.+dot(lamp,lamp)*.002);
          industry+=vec3(.53,.22,.069)*reach*reach*max(.1,dot(normal,normalize(lamp+vec3(.001))));
        }
        float cavity=vFinish.y;
        vec3 base=metal?vec3(.125,.135,.147):channel?vec3(.02,.024,.025):vec3(.093,.103,.109);
        base*=.82+.29*mottling+micro.r*.23;
        vec3 diffuse=base*(.48+ambient*1.52+bounce*.46+direct*.8)*(1.-.72*cavity);
        vec3 specular=(reflectedSky*(metal?.44:.15)+sunlight*glint*.27)*(.31+fresnel);
        specular*=metal?1.:.67-.43*cavity;
        vec3 rgb=diffuse+specular+adverts*(metal?.66:.42)+industry*(metal?.37:.21);
        float alpha=1.;
        if(marker)rgb=vec3(.64,.37,.156)+rgb*.28;
        if(glass){
          vec2 edge=min(surfaceUV,1.-surfaceUV);
          float polished=1.-smoothstep(.003,.027,min(edge.x*2.8,edge.y));
          float skylight=smoothstep(-.27,.47,reflection.y);
          float reflectedLine=exp(-abs(reflection.y-.17)*14.);
          vec3 reflectedRim=reflectedSky*(.32+.52*skylight+.34*reflectedLine);
          rgb=reflectedRim+sunlight*glint*.46+adverts*.8+industry*.47;
          rgb+=polished*(vec3(.078,.12,.132)+reflectedSky*.35);
          // Smoked laminate transmits the instrument emitters. Fresnel
          // raises reflectivity at grazing angles within the glass only.
          alpha=.16+.26*fresnel+.44*polished;
        }
        gl_FragColor=vec4(max(vec3(0.),graded(rgb,gl_FragCoord.xy/viewport.xy)),alpha);
      }`,
    side: T.DoubleSide
  });
  const optical = shader.clone();
  optical.uniforms = uniforms;
  optical.transparent = true;
  optical.forceSinglePass = true;
  optical.depthWrite = false;

  function batch(material) {
    const positions = [], uvs = [], finishes = [], indices = [];
    // Rows are the corners of the section from firewall to driver. Their
    // varying depths give the leading lip, shelf and rolled face thickness.
    function loft(rows, columns, sample, finish) {
      const first = positions.length / 3;
      for (let row = 0; row < rows.length; row++) {
        for (let column = 0; column <= columns; column++) {
          const u = column / columns;
          const {x, y, z, shade = 0} = sample(rows[row], u);
          positions.push(x, y, z);
          uvs.push(u, 1 - row / (rows.length - 1));
          finishes.push(finish, shade);
        }
      }
      for (let row = 0; row < rows.length - 1; row++) {
        for (let col = 0; col < columns; col++) {
          const a = first + row * (columns + 1) + col;
          const b = a + columns + 1;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
      }
    }
    function finishMesh() {
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      geometry.setAttribute('finish', new T.Float32BufferAttribute(finishes, 2));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const mesh = new T.Mesh(geometry, material);
      cabin.add(mesh);
    }
    return {loft, finishMesh};
  }
  const shell = batch(shader);
  const glazing = batch(optical);
  function section([depth, height, shade = 0], x) {
    const shoulder = Math.min(Math.abs(x), 1.7);
    const sweep = (1 - Math.cos(shoulder * 1.85)) * .095;
    return {x, y:height - sweep*.46, z:depth + sweep, shade};
  }
  const skin = [
    [-1.43,-.557,.55], [-1.38,-.518,.2], [-1.31,-.506], [-1.22,-.510],
    [-1.10,-.532,.07], [-.94,-.578,.15], [-.79,-.633,.35],
    [-.75,-.687,.44], [-.76,-.83,.36], [-.80,-1.87,.72]
  ];
  shell.loft(skin, 56, (row, u) => section(row, (u*2-1)*3.6), 0);
  shell.loft([[-1.312,-.503,.15],[-1.297,-.503],[-1.278,-.506,.44]],
    56, (row, u) => section(row, (u*2-1)*3.6), 1);

  // The instrument well sits within the shelf. End caps pull in as the
  // outer trim rolls under, so the glass reads as a shaped insert.
  function cluster([depth,height,width,shade = 0], u) {
    const sectionX = (u*2-1)*width;
    const end = Math.abs(u*2-1)**6;
    const surface = section([depth+end*.032,height-end*.014,shade],sectionX);
    surface.y += .024*(1-(sectionX/.59)**2);
    return surface;
  }
  shell.loft([
    [-1.255,-.504,.46,.65],[-1.237,-.482,.52,.35],[-1.219,-.475,.538,.03],
    [-1.035,-.522,.57,.12],[-.983,-.555,.559,.39],[-.973,-.570,.538,.72]
  ], 30, cluster, 1);
  shell.loft([
    [-1.228,-.473,.5,.45],[-1.213,-.469,.518],[-1.067,-.500,.542],
    [-1.019,-.525,.55,.16],[-1.006,-.544,.537,.88]
  ], 30, cluster, 2);
  const glassRows = [
    [-1.227,-.458,.5],[-1.205,-.450,.523],[-1.155,-.459,.534],
    [-1.102,-.470,.545],[-1.054,-.485,.552],[-1.015,-.504,.553],[-.997,-.521,.539]
  ];
  // The display has the same sweep as the cover, inset underneath by
  // 4 mm. Extending the backing to the glass edge hides the cavity seams.
  shell.loft(glassRows, 30, ([z,y,w],u)=>cluster([z,y-.004,w],u), 3);
  glazing.loft(glassRows, 30, cluster, 5);

  for (const side of [-1, 1]) {
    const wing = (row, u) => section(row, side*(.62+.75*(side>0?u:1-u)));
    shell.loft([[-1.22,-.506,.57],[-1.214,-.501,.91],[-1.06,-.53,.89],[-1.049,-.543,.73]], 20, wing, 2);
    for (let i = 0; i < 15; i++) {
      const x = .655 + i*.043;
      shell.loft([[-1.205,-.498,.55],[-1.188,-.500],[-1.081,-.522],[-1.071,-.527,.45]], 1,
        (row,u) => section(row,side*(x+(side>0?u:1-u)*.017)), 1);
    }
    shell.loft([[-1.015,-.555,.45],[-1.008,-.552,.55],[-.994,-.558,.9]], 10, wing, 2);
    shell.loft([[-1.009,-.551],[-1.003,-.551],[-.998,-.552]], 6,
      (row,u) => section(row,side*(1.05+(side>0?u:1-u)*.10)), 4);
  }
  shell.finishMesh();
  glazing.finishMesh();

  let last = '';
  function instruments(state) {
    const speed = Math.round(state.speed*3.6);
    const throttle = Math.round(state.throttle*100);
    const status = state.braking>.15 ? 'BRAKING' : state.hoverStatus ?? (speed===0 ? 'HOVER' : 'ALT HOLD');
    const id = [speed, throttle, status].join('/');
    if (id === last) return;
    last = id;
    ctx.clearRect(0,0,768,160);
    ctx.fillStyle = '#92b9ba';
    ctx.font = '500 22px system-ui';
    ctx.fillText('AIRSPEED', 33, 55);
    ctx.fillText('THROTTLE', 308, 55);
    ctx.fillText('LIFT', 585, 55);
    ctx.fillStyle = '#e1f5ef';
    ctx.font = '500 65px ui-monospace, monospace';
    ctx.fillText(String(speed).padStart(3,'0'), 29, 130);
    ctx.font = '500 22px system-ui';
    ctx.fillText('KM/H', 166, 126);
    ctx.font = '500 37px ui-monospace, monospace';
    ctx.fillText(throttle+'%', 304, 102);
    ctx.fillStyle = '#274248';
    ctx.fillRect(308,116,202,5);
    ctx.fillStyle = '#8dd9ce';
    ctx.fillRect(308,116,202*throttle/100,5);
    for (let i = 0; i <= 10; i++) ctx.fillRect(308+i*20.2,126,1,8);
    ctx.fillStyle = status==='ALT HOLD' ? '#bfe8e0' : '#edbb83';
    ctx.font = '550 24px system-ui';
    ctx.fillText(status, 584, 102);
    ctx.fillRect(585,116,24,3);
    pixels.set(ctx.getImageData(0,0,768,160).data);
    instrumentsMap.needsUpdate = true;
  }

  const offset = new T.Vector3();
  function pose(camera, craft, tuning, state, head, speed) {
    const nod = state.pitch*.34;
    offset.set(.024*state.bank,tuning.eyeHeight+nod,tuning.eyeZ-1.3*nod);
    camera.position.copy(offset.applyQuaternion(craft.quaternion)).add(craft.position);
    const roll = state.bank*(1-tuning.stabilize);
    camera.rotation.set(craft.rotation.x+head.y-nod,craft.rotation.y+head.x,roll,'YXZ');
    camera.fov = tuning.cockpitFov+(tuning.cinematic?tuning.speedFov*speed*.5:0);
    camera.updateProjectionMatrix();
    eye.aspect = camera.aspect;
    eye.fov = camera.fov;
    eye.updateProjectionMatrix();
    eye.position.set(.024*state.bank,tuning.eyeHeight-.56+nod,tuning.eyeZ+1.35-1.3*nod);
    eye.rotation.set(head.y-nod,head.x,(roll-state.bank)*.36,'YXZ');
    const aperture = Math.tan(camera.fov*Math.PI/360);
    const verticalScale = aperture/Math.tan(35*Math.PI/180);
    const widthFit = Math.min(1,aperture*eye.aspect/.65);
    cabin.scale.set(widthFit,verticalScale,1);
    eye.updateMatrixWorld();
    uniforms.outsideEye.value.copy(camera.position);
    uniforms.cabinBasis.value.makeRotationFromQuaternion(craft.quaternion);
    instruments(state);
  }

  shader.onBeforeRender = optical.onBeforeRender = weather.bindShadow;
  function render(renderer) {
    const clear = renderer.autoClear;
    const reset = renderer.info.autoReset;
    renderer.info.autoReset = renderer.autoClear = false;
    try {
      renderer.clearDepth();
      renderer.render(scene,eye);
    } finally {
      renderer.autoClear = clear;
      renderer.info.autoReset = reset;
    }
  }
  function prepare(renderer) {
    renderer.compile(scene,eye);
  }
  return {pose,render,eye,prepare};
}
