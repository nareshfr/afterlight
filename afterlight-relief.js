'use strict';

// Fixed world lattice. Each render slot reuses its grid, and the small
// contact neighbourhood reads exactly the same samples, even after rebasing.
function createSurveyGround(T,material,plan,seed){
  const L=AfterlightWorld.length,step=40,N=L/step,stride=N+1;
  const ramp=AfterlightRoute.ramp,phase=(seed%317)*.1;
  const {width,slope,throat,origin}=plan;
  function elevation(x,n){
    const ice=x<n,u=ice?-x:-n,v=ice?n:x;
    const edge=Math.min(u-throat,width+slope*(u-throat)-Math.abs(v));
    if(edge<=-220)return -336;
    const blend=ramp((edge+220)/430);
    // Long windward slopes with a short lee. In the west break up the
    // dunes into cross-cut glacial folds and a lower meltwater channel.
    const bend=Math.sin(u*.005+phase)+.45*Math.sin(v*.011+u*.009);
    const a=v*.017+u*.008+1.53*bend;
    const bed=ice?-92+Math.min(42,Math.abs(v+70*bend)*.11)+
      17*Math.sin(.024*v+.016*u+bend)+8*Math.sin(.042*u-.028*v):
      -76+19*bend+24*(Math.sin(a)+.28*Math.sin(2*a-.73))+7*Math.sin(.034*v+.017*u);
    return Math.fround(-336+blend*(336+Math.min(-12,bed)));
  }
  const indices=[];
  for(let j=0;j<N;j++)for(let i=0;i<N;i++){
    const k=i+stride*j;
    indices.push(k,k+1,k+stride,k+stride+1,k+stride,k+1);
  }
  const transform=new T.Matrix4(),tint=new T.Color();
  function build(group,row){
    const x=group.column*L,n=row*L-origin+L/2;
    const u=Math.max(-x,-n),v=x<n?n:x;
    group.relief=null;
    if(group.bank)group.bank.visible=false;
    if(u<throat-480||Math.abs(v)>width+slope*(u-throat)+580)return;
    if(!group.bank){
      const geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(stride*stride*3),3));
      geometry.setIndex(indices);
      const mesh=group.bank=new T.InstancedMesh(geometry,material,1);
      mesh.setMatrixAt(0,transform);
      mesh.castShadow=true;
      group.add(mesh);
    }
    const mesh=group.bank,geo=mesh.geometry,p=geo.attributes.position;
    mesh.visible=true;
    mesh.setColorAt(0,tint.setHex(x<n?0x75808e:0xa07350));
    mesh.instanceColor.needsUpdate=true;
    for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
      const east=x-L/2+i*step;
      p.setXYZ(i+stride*j,east,elevation(east,n-L/2+j*step),-j*step);
    }
    p.needsUpdate=true;
    // Skip coplanar faces where the old relief was z-fighting the
    // city deck. Preserve the regular lattice for collision sampling.
    let count=0;
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2];
      if(Math.max(p.getY(a),p.getY(b),p.getY(c))<=-336)continue;
      geo.index.setX(count++,a);geo.index.setX(count++,b);geo.index.setX(count++,c);
    }
    geo.setDrawRange(0,count);
    geo.index.needsUpdate=true;
    if(!count){mesh.visible=false;return;}
    // Central differences include samples outside the cell so shared
    // edges have identical lighting even when neighbours are recycled.
    const normals=geo.attributes.normal??new T.Float32BufferAttribute(new Float32Array(stride*stride*3),3);
    for(let j=0;j<=N;j++)for(let i=0;i<=N;i++){
      const k=i+stride*j,X=p.getX(k),Z=n-L/2+j*step;
      const dx=(i?p.getY(k-1):elevation(X-step,Z))-(i<N?p.getY(k+1):elevation(X+step,Z));
      const dz=(j<N?p.getY(k+stride):elevation(X,Z+step))-(j?p.getY(k-stride):elevation(X,Z-step));
      const size=Math.hypot(dx,step*2,dz);
      normals.setXYZ(k,dx/size,step*2/size,dz/size);
    }
    geo.setAttribute('normal',normals);
    normals.needsUpdate=true;
    geo.computeBoundingSphere();
    mesh.computeBoundingSphere();
    group.relief={x:x-L/2,z:-row*L,p};
  }

  const axes=[new T.Vector3(1,0,0),new T.Vector3(0,1,0),new T.Vector3(0,0,1)];
  const half=[step/2,168,step/2];
  // Triangular prisms use the existing convex sweep and camera clipper.
  // Limit allocation to the current low-altitude neighbourhood.
  function collect(tile,pos,nearby){
    if(!tile||pos.y>96)return;
    const {x,z,p}=tile;
    const col=Math.floor((pos.x-x)/step),row=Math.floor((z-pos.z)/step);
    for(let j=Math.max(0,row-2);j<=Math.min(N-1,row+2);j++)
      for(let i=Math.max(0,col-2);i<=Math.min(N-1,col+2);i++){
        const k=i+stride*j;
        const a=p.getY(k),b=p.getY(k+1),c=p.getY(k+stride),d=p.getY(k+stride+1);
        const high=Math.max(a,b,c,d);
        if(high<=-336 || pos.y>high+90)continue;
        const X=x+i*step,Z=z-j*step;
        const center=new T.Vector3(X+step/2,-168,Z-step/2);
        function prism(sign,dx,dn){
          const up=new T.Vector3(-dx,step,dn).normalize();
          return [{n:up,limit:((b+c)/2+168)*up.y},
            {n:new T.Vector3(-sign,0,0),limit:step/2},
            {n:new T.Vector3(0,0,sign),limit:step/2},
            {n:new T.Vector3(sign,0,-sign).normalize(),limit:0}];
        }
        nearby.push({id:'ground:'+X+':'+Z,center,axes,half,profile:true,
          bounds:{min:{x:X,y:-336,z:Z-step},max:{x:X+step,y:high,z:Z}},
          parts:[prism(1,b-a,c-a),prism(-1,d-c,d-b)]});
      }
  }
  return {build,collect,elevation};
}
