'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');

const nodes=new Map();
function element(){
  return {
    children:[],
    setAttribute(){},removeAttribute(){},add(){},focus(){},blur(){},select(){},querySelector:lookup,
    append(child){this.children.push(child);},
    replaceChildren(){this.children=[];}
  };
}
function lookup(key){
  if(!nodes.has(key))nodes.set(key,element());
  return nodes.get(key);
}
const document={createElement:element,body:element(),querySelector:lookup};
class Mesh {position={set(){}};}
const three={Mesh,TorusGeometry:class{},MeshBasicMaterial:class{}};
const world={distance:0,offset:0,point:()=>({x:0,y:0})};
const cues=[];
const session={three,scene:element(),world,document,paused:false,cue:name=>cues.push(name),
  FlightInterface:{returnToFlight(){}}};
vm.createContext(session);
for(const file of ['afterlight-world.js','afterlight-checkpoint-bank.js','afterlight-relay.js']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),session);
}
const evaluate=source=>vm.runInContext(source,session);
const relay=evaluate('createCategoryRelay(three,scene,world,true,()=>paused,cue)');
const baseSpeed=relay.terminal;
assert.equal(baseSpeed,120);
const node=key=>lookup('[data-'+key+']');
const text=key=>node(key).textContent;
const act=key=>node(key).onclick();
const trigger=lookup('#dev-page').children[0];
const current=kind=>evaluate('checkpointGames.flatMap(game=>game.questions).find(q=>'+
  'q.kind==='+JSON.stringify(kind)+'&&q.prompt==='+JSON.stringify(text('question'))+
  '&&(q.clues||"")==='+JSON.stringify(text('clues'))+')');
const submit=value=>{
  lookup('input').value=value;
  lookup('form').onsubmit({preventDefault(){}});
};
function run(seconds,speed=60){
  for(let frame=0;frame<Math.round(seconds*60);frame++)relay.tick(1/60,speed);
}
function waitOffer(min,max){
  run(min-1);
  assert.equal(node('offer').hidden,true,'checkpoint offered before cooldown');
  for(let second=min-1;second<=max;second++){
    if(!node('offer').hidden)return;
    if(second<max)run(1);
  }
  assert.fail('no checkpoint offered by '+max+' seconds of active flight');
}
function offer(name){
  trigger.onclick();
  assert.equal(text('title'),name);
  act('accept');
}
function checkHandoff(percent,seconds){
  assert.equal(relay.locked,true);
  run(.8);
  assert.equal(relay.locked,true);
  run(.75);
  assert.equal(relay.locked,false);
  const expected=baseSpeed*(1+percent/100);
  assert.ok(relay.terminal>baseSpeed&&relay.terminal<expected);
  assert.equal(relay.boostLabel,'');
  run(4);
  assert.match(relay.boostLabel,new RegExp('^\\+'+percent+'% boost'));
  assert.ok(Math.abs(relay.terminal-expected)<.005);
  run(seconds-4);
  assert.ok(relay.terminal>baseSpeed,'reward should ease off');
  run(3);
  assert.ok(relay.terminal<baseSpeed+.01);
  assert.equal(relay.boostLabel,'');
}

relay.start();
run(150,0);
waitOffer(35,51);
assert.equal(text('title'),'Category Relay');
// At 60 indicated m/s, crossing 120 scene metres takes one second.
assert.equal(text('clock'),'820 m');
world.distance=120;
run(1);
assert.equal(text('clock'),'760 m');
world.distance=0;
act('skip');
waitOffer(55,81);
assert.equal(text('title'),'Signal Sequence');
act('accept');
const sequence=current('sequence');
assert.equal(lookup('input').hidden,true);
assert.equal(node('choices').children.length,4);
node('choices').children.find(button=>button.textContent===sequence.answers[0][0]).onclick();
assert.equal(lookup('input').hidden,false);
submit(sequence.extra.split('/')[0]);
checkHandoff(30,25);

offer('Precision Estimate');
let number=current('estimate');
session.paused=true;relay.pause(true);
const time=text('clock');
run(8);
submit(String(number.target));
assert.equal(text('clock'),time);
assert.equal(relay.locked,true);
session.paused=false;relay.pause(false);
submit('six dozen');
assert.match(text('message'),/Enter a number/);
submit(String(number.target+(number.full+number.partial)/2));
checkHandoff(5,10);

offer('Odd Signal');
const odd=current('odd');
act('hint');
assert.match(text('options'),/Assisted credit/);
node('choices').children.find(button=>button.textContent===odd.answers[0][0]).onclick();
act('leave');
checkHandoff(8,12);

offer('Connection');
const link=current('connection');
act('hint');
assert.match(text('options'),/Extra clue/);
act('hint');
assert.equal(node('choices').children.length,3);
node('choices').children.find(button=>button.textContent===link.answers[0][0]).onclick();
assert.match(text('message'),/8% for 12 s secured/);
submit(link.extra.split('/')[0]);
checkHandoff(18,20);

offer('Route Order');
const order=current('order');
const pick=item=>node('choices').children.find(button=>button.textContent===item).onclick();
assert.equal(node('transmit').disabled,true);
pick(order.items[1]);
assert.match(text('order'),/^1\./);
act('undo');
assert.equal(text('order'),'');
pick(order.items[0]);
pick(order.items[2]);
pick(order.items[1]);
pick(order.items[3]);
assert.equal(node('transmit').disabled,false);
submit('');
checkHandoff(5,10);

offer('Category Relay');
const category=current('category');
submit('definitely incorrect');
assert.equal(relay.locked,true);
assert.match(text('message'),/One more try/);
submit('  '+category.answers[0].at(-1).toUpperCase()+'!  ');
assert.match(text('message'),/10% for 15 s secured/);
act('leave');
checkHandoff(10,15);

trigger.onclick();
assert.equal(text('title'),'Signal Sequence');
act('skip');
offer('Precision Estimate');
number=current('estimate');
submit(number.target.toLocaleString('en-US')+' '+number.unit);
assert.match(text('message'),/10% for 15 s secured/);
submit(number.extra.split('/')[0]);
checkHandoff(30,25);

trigger.onclick();
assert.equal(text('title'),'Odd Signal');
act('skip');
offer('Connection');
run(28.2);
assert.equal(relay.locked,true);
run(1.1);
assert.equal(relay.locked,false);
assert.ok(relay.terminal<baseSpeed+.01);
trigger.onclick();
assert.equal(text('title'),'Route Order');
act('skip');
offer('Category Relay');
submit('definitely incorrect');
submit('still incorrect');
run(1.1);
assert.equal(relay.locked,false);
assert.ok(relay.terminal<baseSpeed+.01);
trigger.onclick();
assert.equal(text('title'),'Signal Sequence');
act('skip');
offer('Precision Estimate');
assert.equal(current('estimate').difficulty,0);
assert.equal(text('clock'),'34 s');
assert.match(text('options'),/Assisted credit/);
submit(String(current('estimate').target));
run(11.2);
assert.equal(relay.locked,false);
assert.match(text('title'),/\+8% for 12 s/);
assert.ok(cues.includes('lock')&&cues.includes('boost')&&cues.includes('release'));

// Every authored bonus has a valid answer regardless of the initial category match.
evaluate(`
  for(const question of categoryQuestions){
    for(const base of question.answers){
      const bonus=checkpointBonus(question,base);
      if(!bonus.answers.length||!checkpointMatch(bonus.answers,bonus.answers[0][0]))
        throw Error(question.prompt);
    }
  }
`);
assert.equal(evaluate("gradeEstimate({target:384400,full:20,partial:100,unit:'km'},'384,400 km')"),'full');
assert.equal(evaluate("gradeEstimate({target:42.195,full:2,partial:8,unit:'km'},'42,195.0 km')"),'miss');
assert.equal(evaluate("gradeEstimate({target:7.26,full:.75,partial:2.5,unit:'kg'},'7,26 kg')"),'full');
assert.equal(evaluate("gradeEstimate({target:50,full:4,partial:15,unit:'m'},'50 km')"),null);
assert.equal(evaluate("gradeEstimate({target:50,full:4,partial:15,unit:'m'},'65')"),'partial');
assert.equal(evaluate("gradeOrder(['A','B','C','D'],['A','B','C','D'])"),'full');
assert.equal(evaluate("gradeOrder(['A','B','C','D'],['B','A','C','D'])"),'partial');
assert.equal(evaluate("gradeOrder(['A','B','C','D'],['C','A','B','D'])"),'miss');
assert.equal(evaluate("gradeOrder(['A','B','C','D'],['A','B','B','D'])"),null);
const difficulty=evaluate(`(()=>{
  const rotation=createCheckpointRotation(()=>0);
  const first=rotation.draw(0).question;
  rotation.record('full');rotation.record('full');
  const harder=rotation.draw(0);
  rotation.record('miss');rotation.record('skip');rotation.record('miss');
  const supported=rotation.draw(0);
  return [first!==harder.question,harder.question.difficulty,supported.supported,supported.question.difficulty];
})()`);
assert.deepEqual(Array.from(difficulty),[true,1,true,0]);
console.log('Checkpoint rotation, cadence, assists, scoring, pause and speed allowances passed.');
