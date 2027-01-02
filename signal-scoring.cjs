'use strict';
const {dist}=require('./signal-distribution.cjs');

// Tuning in metres, km/h and milliseconds. Scene coordinates and velocities
// use half metres. Match time is the monotonic server clock.
const tuning={
  duration:180000,countdown:3500,extraTime:45000,lock:1650,range:110,grace:320,shield:2500,charge:50000,
  step:75,pursuitRange:180,pursuitTime:1250,pursuitPoints:2,conversion:100,stealPoints:4,
  minDelivery:2,fullDelivery:10,deliveryDistance:300,
  moveSpeed:90,altitude:140,radius:3000,idle:5000,relay:25000,travelWindow:3000,travel:40,fix:4000
};
function rules(c){
  if(c.mode==='free')return ['Explore with friends. No signal, scoring or match timer.'];
  const text=c.mode==='run'?['Fly through the signal, then its receiver. Most deliveries wins.']:
    c.mode==='rush'?[
      'Most points wins. Earn +1 per '+c.step+' m closer than anyone has carried this signal.',
      'Pursuit +'+c.pursuitPoints+' once per leg. Face the carrier in sight within '+c.pursuitRange+' m for '+c.pursuitTime/1000+' s. Both pilots must fly at '+c.moveSpeed+'+ km/h.',
      'Steal and advance another '+c.conversion+' m past the best approach for +'+c.stealPoints+' once per leg.',
      'Delivery pays +'+c.minDelivery+' to +'+c.fullDelivery+' based on your progress. Full bonus at '+c.deliveryDistance+' m.'
    ]:[
      'Take the signal. Earn +1 per moving second at '+c.moveSpeed+'+ km/h below '+c.altitude+' m and inside '+c.radius/1000+' km of center.',
      'Cover '+c.travel+' m every '+c.travelWindow/1000+' s. Inactive for '+c.idle/1000+' s drops it. After '+c.relay/1000+' s with one pilot it relocates. Most points wins.'
    ];
  if(c.mode!=='dead')text.push('Reach the receiver in '+c.charge/1000+' s. Interception refreshes the charge.');
  text.push('Face the carrier within '+c.range+' m. Hold right mouse or F in sight for '+c.lock/1000+' s. Protection lasts '+c.shield/1000+' s after a steal.',
    'Tied leaders get '+c.extraTime/1000+' s. Next '+(c.mode==='run'?'delivery':'point')+' wins. Still tied means a draw.');
  return text;
}

const horizontal=p=>Math.hypot(p.current.vx,p.current.vz)*1.8;
const distanceLeft=(p,s)=>Math.max(0,(dist(p.current,s)-s.radius)/2);
function createScoring(c){
  const dead=c.mode==='dead',rush=c.mode==='rush';
  let best,previous,converted,idle,trail,travelStart,bank;
  function reset(p){
    p.score=0;
    p.tally={delivered:0,deliveryPoints:0,progressPoints:0,meters:0,steals:0,pursuits:0,conversions:0,active:0};
  }
  function leg(roster){
    best=Infinity;
    for(const p of roster){
      p.leg={meters:0,chase:0,pursued:false,converted:false};
      p.status='';
    }
  }
  function take(roster,p,receiver,steal,now){
    for(const a of roster){a.status='';a.leg.chase=0;}
    if(steal)p.tally.steals++;
    if(dead){
      idle=bank=0;trail=[];travelStart=now;
      p.status='Keep moving';
    }else{
      previous=distanceLeft(p,receiver);
      best=Math.min(best,previous);
      converted=steal?0:null;
    }
  }
  function chase(p,carrier,visible,dt){
    if(!rush||p.leg.pursued)return;
    const l=p.leg;
    l.chase=visible&&horizontal(p)>=c.moveSpeed&&horizontal(carrier)>=c.moveSpeed?
      l.chase+dt:Math.max(0,l.chase-2*dt);
    p.status=l.chase?'Pursuit '+Math.floor(l.chase/c.pursuitTime*100)+'%':'';
    if(l.chase>=c.pursuitTime){
      l.pursued=true;p.tally.pursuits++;p.score+=c.pursuitPoints;
      p.status='Pursuit +'+c.pursuitPoints;
    }
  }
  function advance(p,receiver,entered,now){
    if(!rush)return;
    const l=p.leg,t=p.tally,remaining=entered?0:distanceLeft(p,receiver);
    // A change of carrier or restored beacon is never paid as movement.
    const gain=Math.max(0,Math.min(best,previous)-remaining);
    previous=remaining;
    best=Math.min(best,remaining);
    const points=Math.floor((l.meters+gain)/c.step)-Math.floor(l.meters/c.step);
    p.score+=points;t.progressPoints+=points;
    t.meters+=gain;l.meters+=gain;
    p.status='Next +1 in '+Math.ceil(c.step-l.meters%c.step+remaining-best)+' m';
    if(now<l.feedbackUntil)p.status='Steal +'+c.stealPoints;
    if(converted===null||l.converted)return;
    converted+=gain;
    if(converted>=c.conversion){
      l.converted=true;l.feedbackUntil=now+1400;t.conversions++;p.score+=c.stealPoints;
      p.status='Steal +'+c.stealPoints;
    }else p.status='Steal bonus +'+c.stealPoints+' in '+Math.ceil(c.conversion-converted+remaining-best)+' m';
  }
  function deliver(p){
    p.tally.delivered++;
    const points=rush?c.minDelivery+Math.floor((c.fullDelivery-c.minDelivery)*Math.min(1,p.leg.meters/c.deliveryDistance)):1;
    p.score+=points;p.tally.deliveryPoints+=points;
    return points;
  }
  function onAir(p,now,dt,fresh){
    const a=p.current;
    // Credit real displacement. Short input bursts may fund the following
    // few ticks, but a stale moving pose cannot continuously earn points.
    const step=p.before?Math.hypot(a.x-p.before.x,a.depth-p.before.depth):0;
    const required=c.moveSpeed/1800;
    bank=Math.min(300,bank+step/required);
    trail.push({x:a.x,z:a.depth,now});
    while(trail.length>1&&trail[1].now<=now-c.travelWindow)trail.shift();
    const reason=!fresh?'Link weak':a.altitude>2*c.altitude?'Descend to '+c.altitude+' m':
      Math.hypot(a.x,a.depth-12000)>2*c.radius?'Turn inward':
      horizontal(p)<c.moveSpeed||bank<dt?'Fly '+c.moveSpeed+'+ km/h':
      now-travelStart>=c.travelWindow&&Math.hypot(a.x-trail[0].x,a.depth-trail[0].z)<2*c.travel?'Cover ground':'';
    bank=Math.max(0,bank-dt);
    if(reason){
      idle+=dt;
      p.status=reason+' · Drop '+Math.ceil((c.idle-idle)/1000)+'s';
    }else{
      idle=Math.max(0,idle-dt*2);
      p.tally.active+=dt;p.score=Math.floor(p.tally.active/1000);
      p.status='On air · +1/s';
    }
    return idle>=c.idle;
  }
  function detail(p){
    const t=p.tally;
    const steals=t.steals+(t.steals===1?' steal':' steals');
    if(dead)return (Math.floor(t.active/100)/10).toFixed(1)+' s active · '+steals;
    if(rush)return 'Progress '+t.progressPoints+' · Pursuit '+t.pursuits*c.pursuitPoints+
      ' · Steals '+t.conversions*c.stealPoints+' · Delivery '+t.deliveryPoints;
    return t.delivered+' delivered · '+steals;
  }
  return {reset,leg,take,chase,advance,deliver,onAir,detail};
}
module.exports={createScoring,tuning,rules};
