'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {sites}=require('../signal-sites.cjs');
const {survey}=require('../simulation.cjs');

const solids=Array.from(survey.bounds());
const margin=10, approach=200;
function gap({min,max},x,y,z){
  const dx=Math.max(0,min.x-x,x-max.x);
  const dy=Math.max(0,min.y-y,y-max.y);
  const dz=Math.max(0,min.z-z,z-max.z);
  return Math.sqrt(dx*dx+dy*dy+dz*dz);
}

// Upper bound on terrain in a disk, including every touched triangle's
// vertices even if the disk lies wholly inside one 40-unit grid square.
function terrain(x,north,r){
  const size=40,reach=r+Math.SQRT2*size;
  let top=-336;
  for(let a=Math.ceil((x-reach)/size)*size;a<=x+reach;a+=size)
    for(let b=Math.ceil((north-reach)/size)*size;b<=north+reach;b+=size)
      if(Math.hypot(a-x,b-north)<=reach)top=Math.max(top,survey.elevation(a,b));
  return top;
}

function clearance(site){
  const {x,depth,altitude:y,radius}=site;
  const n=depth-survey.origin,z=-depth;
  const nearby=solids.filter(b=>gap(b,x,y,z)<=approach+margin+10);
  const free=Math.min(y-terrain(x,n,radius+margin),...nearby.map(b=>gap(b,x,y,z)))-radius;
  let axes=0;
  // Sweep a straight, horizontal, two-way approach every 15°. Overlapping
  // spheres at 20-unit intervals leave ten units even between samples.
  directions:for(let k=0;k<12;k++){
    const dx=Math.cos(k*Math.PI/12),dn=Math.sin(k*Math.PI/12);
    for(let t=-approach;t<=approach;t+=20){
      const a=x+dx*t,b=n+dn*t;
      if(y-terrain(a,b,margin+10)<margin+10 ||
         nearby.some(box=>gap(box,a,y,-survey.origin-b)<margin+10))continue directions;
    }
    axes++;
  }
  return {free,axes};
}

test('stations span all districts and reserve an unobstructed pickup and through route',()=>{
  const districts=new Map();
  const errors=[];
  assert.equal(new Set(sites.map(s=>s.name)).size,sites.length);
  for(const s of sites){
    const n=s.depth-survey.origin;
    assert.equal(s.district,survey.region(s.x,n),s.name);
    assert.ok(Math.hypot(s.x,n)+approach+margin<survey.radius,s.name);
    districts.set(s.district,(districts.get(s.district)||0)+1);
    const {free,axes}=clearance(s);
    if(free<margin||!axes)errors.push([s.name,free,axes]);
  }
  assert.equal(districts.size,6);
  assert.ok([...districts.values()].every(n=>n>=6));
  assert.deepEqual(errors,[],'station, extra clearance and count of through axes');
});
