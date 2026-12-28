'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const nodes=new Map();
function element(){
  return {setAttribute(){},add(){},append(){},focus(){},blur(){},select(){},querySelector:lookup};
}
function lookup(key){
  if(!nodes.has(key))nodes.set(key,element());
  return nodes.get(key);
}
const document={createElement:element,body:element(),querySelector:lookup};
class Mesh {position={set(){}};}
const three={Mesh,TorusGeometry:class{},MeshBasicMaterial:class{}};
const world={distance:0,offset:0,point:()=>({x:0,y:0})};
const source=fs.readFileSync(path.join(__dirname,'../afterlight-relay.js'),'utf8');
const relay=vm.runInNewContext(source+';createCategoryRelay(three,scene,world,false,()=>false)',{three,scene:element(),world,document});
const text=k=>lookup('[data-'+k+']').textContent;
const act=k=>lookup('[data-'+k+']').onclick();
function run(seconds,speed=60){
  for(let i=0;i<Math.round(seconds*60);i++)relay.tick(1/60,speed);
}
function answer(){
  act('hint');
  lookup('input').value='  '+text('options').slice(4,-1).toUpperCase()+'  ';
  lookup('form').onsubmit({preventDefault(){}});
}
function waitOffer(min,max){
  run(min-1);
  assert.equal(lookup('[data-offer]').hidden,true);
  for(let i=min-1;i<=max;i++){
    if(!lookup('[data-offer]').hidden)return;
    run(1);
  }
  assert.fail('no offer');
}
relay.start();
run(150,0);
waitOffer(60,90);
act('skip');
waitOffer(90,150);
act('accept');answer();act('leave');
assert.equal(relay.locked,true);
run(2);assert.equal(relay.locked,false);assert.ok(relay.terminal>115);
assert.equal(relay.boostLabel,'');
run(4);assert.match(relay.boostLabel,/^\+10% boost/);
run(13);assert.ok(relay.terminal<105.01);assert.equal(relay.boostLabel,'');
waitOffer(70,132);
act('accept');answer();answer();run(2);
assert.ok(relay.terminal>135&&relay.terminal<140);
run(27);assert.ok(relay.terminal<105.01);
console.log('Checkpoint cadence, idle hover, skip, stabilization, base and bonus speed envelopes passed.');
