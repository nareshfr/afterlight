'use strict';

// The bundled GLB uses a single static mesh, contiguous attribute views and
// local uint16 indices. Batch its finish ranges into one draw for the game.
// Reading a script also works on file:// without fetch or a module server.
function loadAfterlightAirframe(T, weather, thrust, lift) {
  const raw=atob(afterlightCarGLB);
  const bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  const header=new DataView(bytes.buffer);
  const jsonEnd=20+header.getUint32(12,true);
  if(header.getUint32(0,true)!==0x46546c67 || header.getUint32(4,true)!==2 ||
      header.getUint32(8,true)!==bytes.length || header.getUint32(jsonEnd+4,true)!==0x004e4942)
    throw Error('Invalid vehicle GLB');
  const doc=JSON.parse(new TextDecoder().decode(bytes.subarray(20,jsonEnd)));
  const parts=doc.meshes[0].primitives;
  const accessor=id=>doc.accessors[id];
  const lengthOf=id=>accessor(id).count;
  const vertexCount=parts.reduce((n,p)=>n+lengthOf(p.attributes.POSITION),0);
  const indices=new Uint16Array(parts.reduce((n,p)=>n+lengthOf(p.indices),0));
  const finishes=new Uint8Array(vertexCount);
  const geometry=new T.BufferGeometry();
  function view(id,ArrayType){
    const b=doc.bufferViews[id];
    return new ArrayType(bytes.buffer,jsonEnd+8+b.byteOffset,b.byteLength/ArrayType.BYTES_PER_ELEMENT);
  }
  let base=0, cursor=0;
  for(const p of parts){
    const count=lengthOf(p.attributes.POSITION);
    const src=view(accessor(p.indices).bufferView,Uint16Array);
    finishes.fill(doc.materials[p.material].extras.finish,base,base+count);
    for(const i of src)indices[cursor++]=base+i;
    base+=count;
  }
  for(const [key,name,size,Type] of [['POSITION','position',3,Float32Array],['NORMAL','normal',3,Float32Array],['_AO','shelter',1,Float32Array]]){
    const array=view(accessor(parts[0].attributes[key]).bufferView,Type);
    if(array.length!==vertexCount*size)throw Error('Vehicle layout mismatch');
    geometry.setAttribute(name,new T.Float32BufferAttribute(array,size));
  }
  geometry.setAttribute('finish',new T.Float32BufferAttribute(finishes,1));
  geometry.setIndex(Array.from(indices));
  geometry.setAttribute('rest',geometry.attributes.position.clone());
  const skin=new T.ShaderMaterial({
    uniforms:{...weather.uniforms,thrust,lift},
    vertexShader:`
      attribute vec3 rest;
      attribute float finish, shelter;
      varying vec3 point, surface, local;
      varying float cavity;
      flat varying float kind;
      void main(){
        kind=finish;
        cavity=shelter;
        local=rest;
        surface=mat3(modelMatrix)*normal;
        point=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:weather.atmosphere+`
      uniform float thrust,lift;
      varying vec3 point,surface,local;
      varying float cavity;
      flat varying float kind;
      float lineMask(float d,float width){
        float aa=max(.08,.55*fwidth(d));
        return 1.-smoothstep(width-aa,width+aa,abs(d));
      }
      void main(){
        // Source-space coordinates keep paint, seals and trim locked to the hull.
        vec3 p=vec3(abs(local.x),local.z,local.y)/.032+vec3(0.,19.,-29.);
        vec3 n=normalize(surface),v=normalize(cameraPosition-point);
        float top=smoothstep(.24,.9,n.y);
        float canopy=min(min(p.z+27.5,5.8-p.z),min(p.y+58.,39.-p.y+.58*p.z));
        float side=min(p.x-48.,p.y+43.-1.4*p.z);
        float glazing=min(canopy,max(side,min(46.-p.x,5.-p.y)));
        float glass=smoothstep(-.42,.42,glazing);
        float door=min(min(p.z+54.,-30.-p.z),min(p.y+48.,27.+.57*p.z-p.y));
        float sill=lineMask(door,.52)*smoothstep(52.,56.,p.x);
        float frame=lineMask(glazing,.84)*smoothstep(-29.,-26.,p.z);
        float hatch=min(22.-p.x,min(p.y-65.,111.-p.y));
        float shoulder=min(42.-p.x,p.y-51.);
        float cuts=top*max(lineMask(hatch,.43),lineMask(shoulder,.35));
        float seam=max(max(frame,sill),cuts);
        vec2 uv=vec2(local.x+.53*local.y,local.z+.83*local.y);
        vec4 g=texture2D(grain,uv*.13);
        float brush=texture2D(grain,uv*vec2(.37,.026)).a;
        float mottling=texture2D(grain,uv*.014).r;
        float spray=0.;
        if(reclaimed>0.){
          for(int i=0;i<fallCount;i++){
            vec3 d=point-falls[i].xyz;
            d.y=max(max(d.y,-d.y-heights[i]),0.);
            spray=max(spray,1.-smoothstep(10.,80.,length(d)));
          }
        }
        float wet=clamp(wind.w+reclaimed*(.29+.67*spray),0.,1.)*(.35+.65*top);
        float snow=winter*top*smoothstep(.24,.84,.7*mottling+.3*g.g);
        float sand=dust*top*(.18+.33*mottling);
        float mech=float(kind==1.),trim=float(kind==3.);
        float rough=clamp(.41+.26*mech-.11*trim-.21*wet+.26*dust+.34*snow+.23*(brush-.5),.13,.94);
        rough=mix(rough,.12,glass);
        float beads=wet*smoothstep(.67,.94,g.g);
        n=normalize(n+(g.rgb-.5)*(.024+.07*rough+.17*beads));
        vec3 r=reflect(-v,n);
        float grazing=pow(1.-clamp(dot(n,v),0.,1.),4.);
        float visible=surfaceVisibility(point+n*.7);
        float key=max(0.,dot(n,keyDirection))*visible;
        vec3 sky=mix(skyColor(r),amberSky(r,0.),dust);
        float city=texture2D(grain,vec2(r.x*.07+.031*r.z,stable(point).z/3840.)).r;
        float aperture=smoothstep(-.17,.48,r.y+city*.32);
        float strip=exp(-abs(r.y-.19)*(45.-36.*rough));
        vec3 env=sky*(.13+.71*aperture+.25*city)*(.58+.42*visible);
        env+=mix(vec3(.55,.72,.91),vec3(1.,.64,.29),dust)*strip*(.22+.65*city);
        vec3 spill=signLight(point,n,r,1.);
        for(int i=0;i<signCount;i++){
          vec3 l=signLocations[i]-point;
          spill+=signColors[i]*pow(max(0.,dot(normalize(l),r)),9.-rough*6.)*signFalloff(l,1.55*signRadii[i]);
        }
        vec3 paint=mix(vec3(.084,.102,.128),vec3(.042,.049,.056),mech);
        paint=mix(paint,vec3(.16,.183,.205),trim);
        paint*=.74+.35*mottling+.16*brush;
        paint=mix(paint,vec3(.012,.033,.049),glass);
        paint=mix(paint,vec3(.39,.26,.135),sand*.63);
        paint=mix(paint,vec3(.61,.72,.81),snow*.35);
        // Broad, grazing reflections follow the curved shoulders.
        float grazingBand=exp(-abs(r.y-.05)*4.)*(.35+.65*city);
        vec3 horizonTint=mix(vec3(.32,.44,.56),vec3(.86,.54,.29),dust);
        env+=horizonTint*(.15+.64*grazingBand);
        float wear=smoothstep(.74,.93,brush)*smoothstep(.45,.8,g.r)*(1.-glass);
        paint+=.09*wear+.055*lineMask(hatch-1.,.31)*top;
        vec3 spec=mix(.12*vec3(1.)+.67*paint,vec3(.25),glass);
        spec=mix(spec,vec3(.79),grazing);
        vec3 color=paint*(.53+.36*max(n.y,0.)+.94*key);
        color+=(env*spec+spill*.61+bayLight(point,0.))*(1.22-rough)*(.99-.58*mech);
        color+=beads*.093;
        color+=glass*(vec3(.018,.086,.124)+.11*sky);
        // Cool skylight into side panels, lower reflected fill from the ground.
        float sideLight=abs(n.x)*(.36+.64*max(0.,r.y+.26));
        color+=horizonTint*(.17*sideLight+.065*(1.-top))*(1.-.69*mech);
        color+=paint*(.18+.22*winter)*(1.-top);
        color+=spill*wet*.48;
        // Fine chevrons and grooves wrap around the exposed rear tyre.
        if(p.x<10.1 && p.z < -42. && p.y>59.){
          float tread=atan(p.z+55.,p.y-81.)*24.+p.x*.92;
          color+=vec3(.027,.031,.037);
          color*=.64+.49*smoothstep(-.72,.15,sin(tread))-.3*lineMask(p.x-5.,.27);
        }
        color+=vec3(.12,.32,.46)*lift*exp(-.20*length(vec3(p.x-38.,p.y-80.,p.z+62.)));

        color*=cavity*(.73+.27*smoothstep(-1.2,.5,local.y))*(1.-.79*seam);
        // Light spills only onto nearby trim and recessed metal.
        float slot=max(abs(p.z+8.5)-5.,max(5.-p.x,p.x-35.));
        float aft=smoothstep(119.,131.,p.y);
        color+=vec3(.52,.014,.004)*aft*exp(-abs(slot)*.76);
        color+=vec3(.06,.39,.68)*thrust*aft*exp(-abs(p.z+8.5)*.46)*mech;
        color+=vec3(.61,.019,.004)*smoothstep(108.,123.,p.y)*exp(-.55*abs(p.z+29.));
        if(kind==4.)color=vec3(1.78,.136,.074);
        if(kind==5.)color=vec3(.052,.078,.096)+vec3(.91,2.14,2.8)*lift;
        if(kind==6.)color=vec3(1.6,.55,.08);
        if(kind==7.)color=vec3(.73,.85,1.);
        if(kind==8.)color=vec3(.28,.74,1.)*(.045+.21*thrust);
        if(kind==10.)color=vec3(.054,.097,.14)+vec3(.33,.84,1.22)*thrust;
        if(kind==11.)color=vec3(.08,.13,.17)+vec3(1.24,1.67,1.84)*thrust;
        if(kind==9.)color=vec3(2.6,.53,.21);
        gl_FragColor=vec4(graded(color,gl_FragCoord.xy/viewport.xy),1.);
      }`
  });
  skin.onBeforeRender=weather.bindShadow;
  const body=new T.Mesh(geometry,skin);
  body.name='Airframe';
  // The print mesh has a fused rear tyre and suspension. Move the
  // exposed assembly into a recessed well, tapering only the buried join.
  // Always work from the original vertices, including duplicated UV seams.
  const {position,rest}=geometry.attributes;
  const pods=driveHardware(T,skin);
  body.add(pods);
  const smooth=(a,b,x)=>T.MathUtils.smoothstep(x,a,b);
  body.configure=(width,retract)=>{
    const spread=2.118*width;
    for(let i=0;i<rest.count;i++){
      const x=rest.getX(i), y=rest.getY(i), z=rest.getZ(i), r=Math.abs(x);
      // Translate outboard tyres and turbines rigidly. Distribute extra
      // beam through sheet metal, leaving the central gear at original width.
      const lower=smooth(.51,.90,r);
      const upper=Math.min(1,r/1.72);
      const weight=smooth(-.59,.04,y);
      const gear=(1-smooth(.5,.59,r))*smooth(1.05,1.37,z)*(1-smooth(2.73,2.87,z));
      const travel=Math.min(retract*.82, Math.max(0,(-.18-y)*.88));
      position.setXYZ(i,x+Math.sign(x)*spread*(lower+(upper-lower)*weight),y+gear*travel,z);
    }
    position.needsUpdate=true;
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    pods.place(spread);
    return spread;
  };
  return body;
}

// A single extra draw for both recessed drives and the split gear fairing.
// Each profile is a stack of elliptical cross sections along local +Z.
function driveHardware(T,skin){
  const points=[],finishes=[],offsets=[];
  function shell(cx,cy,profile,sides,shift){
    const vertex=([z,w,h,finish],i)=>{
      const t=i*2*Math.PI/sides;
      points.push(cx+w*Math.cos(t),cy+h*Math.sin(t),z);
      finishes.push(finish);
      offsets.push(shift);
    };
    for(let k=1;k<profile.length;k++){
      const a=profile[k-1], b=profile[k];
      for(let i=0;i<sides;i++){
        vertex(a,i);vertex(a,i+1);vertex(b,i);
        vertex(b,i);vertex(a,i+1);vertex(b,i+1);
        finishes.fill(b[3],finishes.length-6);
      }
    }
  }
  for(const sign of [-1,1]){
    shell(sign*.96,-.43,[
      [2.08,0,0,1],[2.08,.32,.24,1],[2.78,.39,.29,1],
      [2.85,.405,.30,3],[2.9,.405,.30,1],[2.93,.375,.27,3],
      [3.12,.35,.25,1],[3.17,.32,.225,3],[3.17,.275,.184,1],
      [3.09,.259,.17,1],[3.09,.229,.14,10],[3.04,.195,.12,1],
      [3.04,.12,.072,10],[3.04,0,0,11]
    ],16,sign);
    shell(sign*.51,-.45,[[1.06,0,0,1],[1.38,.17,.26,1],
      [2.63,.17,.26,1],[2.83,.15,.215,3],[2.89,0,0,1]],8,0);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(points,3));
  g.setAttribute('rest',new T.Float32BufferAttribute(points,3));
  g.setAttribute('finish',new T.Float32BufferAttribute(finishes,1));
  g.setAttribute('shelter',new T.Float32BufferAttribute(new Float32Array(finishes.length).fill(.86),1));
  g.computeVertexNormals();
  const mesh=new T.Mesh(g,skin);
  mesh.place=spread=>{
    for(let i=0;i<offsets.length;i++)g.attributes.position.setX(i,points[i*3]+spread*offsets[i]);
    g.attributes.position.needsUpdate=true;
    g.computeBoundingSphere();
  };
  return mesh;
}
