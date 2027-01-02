'use strict';

// Run the same classic scripts as the game, with no DOM, GPU or per-room
// copy of the city. A slot only materializes contacts on approach.
const fs=require('node:fs'),vm=require('node:vm');
const files=['assets/three','afterlight-world','afterlight-water','afterlight-grove',
  'afterlight-alpine','assets/afterlight-relief','afterlight-architecture','afterlight-lab',
  'afterlight-flow','afterlight-contacts','afterlight-exploration','afterlight-city','afterlight-grid',
  'afterlight-metropolis','afterlight-whiteout','afterlight-amber','afterlight-reclaimed',
  'afterlight-route','afterlight-salvage','afterlight-estuaries','afterlight-relief','afterlight-perimeter','afterlight-atlas','afterlight-shared'];
const code=files.map(file=>fs.readFileSync(__dirname+'/'+file+'.js','utf8')).join('\n');
const {T,Grid,shape,defaults,atlas,relief,collider,controller,controls,pilotSight}=vm.runInNewContext(code+
  '\n;({T:THREE,Grid:MidnightGrid,shape:afterlightShapes(THREE,"medium",true),defaults:labDefaults,atlas:createSignalPlan,relief:createSurveyGround,collider:explorationCollider,controller:explorationFlight,controls:flightControls,pilotSight})',
  {console,performance});
const seed=658, plan=atlas(seed,null,shape),ground=relief(T,null,plan,seed);
const matrix=new T.Matrix4(),tilt=new T.Matrix4(),size=new T.Vector3(),rounded=new Float32Array(16);

function resolve(){
  if(this.solids)return this.solids;
  const {column,row}=this,solids=this.solids=[];
  function place([kind,x,y,d,w,h,depth,color,yaw=0,angle=0,role]){
    if(role || ['light','cascade','ring','flood'].includes(kind)||shape[kind].attributes.growth)return;
    matrix.makeRotationY(yaw);
    if(angle)matrix.multiply(tilt.makeRotationZ(angle));
    matrix.scale(size.set(w,h,depth)).setPosition(x,y,-d);
    // Match the Float32 instance buffer used by client broadphase.
    matrix.toArray(rounded);
    const solid=collider(T,shape[kind],matrix.fromArray(rounded),row);
    solid.id=[column,row,solids.length].join(':');
    solids.push(solid);
  }
  place(['box',column*480,-342,240,480,12,480]);
  for(const block of plan.cell(column,row)?.blocks||[])place(block);
  return solids;
}

function rebuild(data,path,random,row){
  data.row=row;
  data.solids=null;
  data.resolveSolids=resolve;
  data.tile??=new T.Group();
  data.tile.column=data.column;
  ground.build(data.tile,row);
  data.relief=data.tile.relief;
  data.collectTerrain=ground.collect;
}

function createPilot(slot){
  const start={...plan,startX:[-6,6,-19,19][slot]};
  const world=Grid.create(seed,()=>({position:{}}),rebuild,plan.origin+plan.startNorth-14+[0,55,86,112][slot],start);
  const flight=controller(T,world,defaults(true));
  const sight=pilotSight(T,world),eye={position:new T.Vector3()};
  return {
    launch(index){
      flight.reset();
      const pose=flight.snapshot();
      pose.x=[-12,12,-34,34][index];
      pose.depth=9434;
      flight.restore(pose);
    },
    park(){
      // Freeze in place at results. Returning to practice must never
      // resume a pre-buzzer dive or a pending boost behind the dialog.
      flight.held.clear();
      flight.restore({...flight.snapshot(),vx:0,vz:0,verticalSpeed:0,speed:0,sideSpeed:0,
        throttle:0,braking:0,turn:0,reverse:false,acceleration:0,stopped:0,
        boostFlash:0,boostThrust:0,kick:0,tumble:0,impact:0,recovery:0,contact:null});
    },
    sees(other){
      eye.position.copy(flight.position);
      eye.position.z+=world.distance-world.offset;
      return sight(eye,other);
    },
    reset:flight.reset,
    step(dt,mask){
      controls.apply(flight,mask);
      flight.advance(dt);
    },
    pose(){
      const pose=flight.snapshot();
      // Reduce text payload. Keep the substep remainder exact for replay.
      for(const key in pose)if(typeof pose[key]==='number' && key!=='accumulator')
        pose[key]=Math.round(pose[key]*1e5)/1e5;
      return pose;
    }
  };
}
// Offline site verification only. Stream the same conservative broadphase
// bounds as flight contacts, one cell at a time, without creating a pilot.
const survey={
  origin:plan.origin,radius:plan.radius,region:plan.region,elevation:ground.elevation,
  *bounds(){
    for(let column=-16;column<=16;column++)for(let row=9;row<=41;row++){
      for(const solid of resolve.call({column,row}))yield solid.bounds;
    }
  }
};
module.exports={createPilot,survey};
