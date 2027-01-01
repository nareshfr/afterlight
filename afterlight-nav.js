'use strict';

// The chart uses absolute X and local south (origin − depth). Positive
// canvas Y points south. One indicated metre spans two scene units.
function midnightNavigation(world,seed,lab,blocked,hold){
  const $=id=>document.getElementById(id);
  document.body.insertAdjacentHTML('beforeend',`
    <button id="flight-radar" aria-label="District map (M)"><canvas></canvas><span>M · Map</span></button>
    <dialog id="flight-map" aria-label="District map">
      <canvas></canvas>
      <header><small>District map</small><h2>Midnight</h2><p></p></header>
      <button id="map-close">Resume · M</button>
      <div id="map-key"><span>Above</span><span>At altitude</span><span>Below</span></div>
      <footer><div id="map-readout"></div>
        <div><button id="map-fit">Overview</button><button id="map-out" aria-label="Zoom out">−</button><button id="map-in" aria-label="Zoom in">+</button></div>
      </footer>
    </dialog>`);
  const radar=$('flight-radar'),chart=$('flight-map'),enabled=$('radar-enabled');
  const mini=radar.querySelector('canvas'),full=chart.querySelector('canvas');
  const units=AfterlightWorld.manualTravelScale;
  const {radius,origin,marks,footprints,throat,width,slope}=world.plan;
  const aqua='#93f3ed',gold='#ffc684',white='#edfaff';
  const districts=[
    ['salvage',0,-4570,'#19363a','#b3decd'],
    ['reclaimed',4600,-525,'#10373a','#a9edce'],
    ['amber',0,4130,'#412e27','#ffcc9b'],
    ['whiteout',-4600,-525,'#293e54','#d3e7ff'],
    ['holographic',0,-740,'#211e39','#e0d4ff'],
    ['midnight',0,1770,'#0b2132','#b4e8ff']
  ];
  // Store oriented footprint half-axes once. Radar queries only nearby bins.
  const bins=new Map(),cell=AfterlightWorld.length;
  let padding=0;
  let indexed=0;
  function sync(){
    while(indexed<footprints.length){
      const [x,n,w,d,yaw=0,low,high,kind,loft]=footprints[indexed++];
      const key=Math.floor(x/cell)*256+Math.floor(-n/cell);
      if(!bins.has(key))bins.set(key,[]);
      const a=Math.cos(yaw)*.5,b=Math.sin(yaw)*.5;
      const reach=Math.hypot(w,d)*.5;
      padding=Math.max(padding,reach);
      bins.get(key).push({x,y:-n,ax:a*w,ay:-b*w,bx:b*d,by:a*d,low,high,reach,loft,
        ground:kind==='dune' || high<=-59 && Math.max(w,d)>350});
    }
  }
  let radarScale=1,angle=0,range=490,last=-1,zoom=1,focus;
  function surface(canvas){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const ratio=Math.min(devicePixelRatio,canvas===mini?2:1.5);
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
    }
    const c=canvas.getContext('2d');
    c.setTransform(ratio,0,0,ratio,0,0);
    c.clearRect(0,0,w,h);
    return {c,w,h};
  }
  function line(c,x,y,u,v,color,width=1){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
  }
  function circle(c,x,y,r,color,fill=false){
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);
    if(fill){c.fillStyle=color;c.fill();}else{c.strokeStyle=color;c.lineWidth=1;c.stroke();}
  }
  function vehicle(c,x,y,rotation){
    c.save();c.translate(x,y);c.rotate(rotation);
    circle(c,0,0,14,'#75f7ef34',true);
    c.beginPath();c.moveTo(0,-10);c.lineTo(7,8);c.lineTo(0,5);c.lineTo(-7,8);c.closePath();
    c.strokeStyle='#09212b';c.lineWidth=3;c.stroke();c.fillStyle=aqua;c.fill();c.restore();
  }
  function rim(c){
    c.beginPath();c.arc(0,0,radius,0,2*Math.PI);
  }
  function geography(c,s,miniature){
    c.save();rim(c);c.clip();
    if(!miniature){
      c.fillStyle=districts[4][3];c.fillRect(-radius,-radius,2*radius,radius);
      c.fillStyle=districts[5][3];c.fillRect(-radius,0,2*radius,radius);
    }
    c.setLineDash([4/s,4/s]);
    line(c,-throat,0,throat,0,'#efcf998c',1/s);
    const outer=width+(radius-throat)*slope;
    for(let i=0;i<4;i++){
      c.beginPath();c.moveTo(-outer,-radius);c.lineTo(-width,-throat);
      c.lineTo(width,-throat);c.lineTo(outer,-radius);
      if(!miniature){c.fillStyle=districts[i][3];c.fill();}
      c.lineWidth=1/s;c.strokeStyle=districts[i][4]+'99';c.stroke();
      c.rotate(Math.PI/2);
    }
    c.restore();rim(c);c.strokeStyle='#b9eaffad';c.lineWidth=1.2/s;c.stroke();
  }
  function blocks(c,cx,cy,r,altitude,s){
    sync();
    const extent=r+padding;
    const minX=Math.floor((cx-extent)/cell),maxX=Math.floor((cx+extent)/cell);
    const minY=Math.floor((cy-extent)/cell),maxY=Math.floor((cy+extent)/cell);
    // Draw the active height slice last so an overpass never masks its supports.
    for(let layer=0;layer<3;layer++){
      c.beginPath();
      for(let i=minX;i<=maxX;i++)for(let j=minY;j<=maxY;j++){
        const list=bins.get(i*256+j);
        if(!list)continue;
        for(const item of list){
          const {low,high,reach,loft,ground}=item;
          // A hull resting on the canal is inside the three-unit airframe
          // margin. Don't let the submerged bed paint over the entire radar.
          if(ground && high<=altitude)continue;
          if((high<altitude-3?0:low>altitude+3?1:2)!==layer || reach*s<.68 ||
              Math.abs(cx-item.x)>r+reach || Math.abs(cy-item.y)>r+reach)continue;
          let {x,y,ax,ay,bx,by}=item;
          if(layer===2 && loft){
            const t=Math.max(0,Math.min(1,(altitude-low)/(high-low)));
            const levels=loft.levels;
            let k=1;
            while(k<levels.length-1 && t>levels[k][0])k++;
            const [l,w,d=w,shift=0]=levels[k-1],[u,v,e=v,offset=0]=levels[k];
            const f=(t-l)/(u-l),width=w+(v-w)*f,depth=d+(e-d)*f;
            const move=2*(shift+(offset-shift)*f);
            x+=ax*move;y+=ay*move;
            ax*=width;ay*=width;bx*=depth;by*=depth;
          }
          if(loft?.round){
            c.moveTo(x+ax,y+ay);
            c.ellipse(x,y,Math.hypot(ax,ay),Math.hypot(bx,by),Math.atan2(ay,ax),0,Math.PI*2);
          }else{
            c.moveTo(x-ax-bx,y-ay-by);c.lineTo(x+ax-bx,y+ay-by);
            c.lineTo(x+ax+bx,y+ay+by);c.lineTo(x-ax+bx,y-ay+by);
          }
          c.closePath();
        }
      }
      if(layer===1){
        c.strokeStyle='#e7b17fa6';c.lineWidth=1/s;c.stroke();
      }else{
        c.fillStyle=layer?'#96cee4a6':'#7195b14a';c.fill();
      }
    }
  }
  let pilots,lastChart=0;
  function pilotMark(c,x,y,heading){
    c.save();c.translate(x,y);c.rotate(-heading);
    c.beginPath();c.moveTo(0,-6);c.lineTo(4,5);c.lineTo(0,3);c.lineTo(-4,5);c.closePath();
    c.strokeStyle='#0a1b26';c.lineWidth=2;c.stroke();c.fillStyle=gold;c.fill();c.restore();
  }
  function update(time){
    radar.hidden=!enabled.checked;
    if(radar.hidden||chart.open||time-last<.048&&time>=last)return;
    const p=lab.stats(),dt=time>last?time-last:1;
    last=time;
    const delta=p.heading-angle;
    angle+=Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*14));
    range+=((415+Math.min(p.speed,120)*2.9)*radarScale-range)*(1-Math.exp(-dt*3));
    const {c,w,h}=surface(mini),r=w/2-5,s=r/range;
    if(r<=0)return;
    c.save();c.translate(w/2,w/2);
    circle(c,0,0,r,'#071823cc',true);c.clip();
    c.save();c.rotate(angle);c.scale(s,s);c.translate(-p.x,p.depth-origin);
    geography(c,s,true);rim(c);c.clip();
    blocks(c,p.x,origin-p.depth,range,p.altitude,s);c.restore();
    circle(c,0,0,r*.52,'#cbf6ff45');circle(c,0,0,r-1,'#abe3ee85');
    c.rotate(angle);
    const south=origin-p.depth;
    if(Math.hypot(p.x,south)>range){
      c.save();c.rotate(Math.atan2(-p.x,south));
      line(c,-5,-r+8,0,-r+3,gold,2);line(c,0,-r+3,5,-r+8,gold,2);c.restore();
    }
    for(const [,x,n] of marks){
      const dx=(x-p.x)*s,dy=(-n-south)*s;
      if(Math.hypot(dx,dy)<r-5)circle(c,dx,dy,2.5,white,true);
    }
    if(pilots){
      // Let a tight formation resolve around the ownship arrow. Anchor
      // displaced markers with a thin leader, and pin distant ones to the rim.
      const used=[];
      for(const other of pilots()){
        const dx=(other.x-p.x)*s,dy=(p.depth-other.depth)*s;
        const a=Math.atan2(dy,dx),length=Math.hypot(dx,dy);
        const reach=Math.max(17,Math.min(length,r-10));
        let x,y;
        for(const step of [0,1,-1,2,-2]){
          const theta=a+step*13/reach;
          x=reach*Math.cos(theta);y=reach*Math.sin(theta);
          if(!used.some(([u,v])=>Math.hypot(x-u,y-v)<11))break;
        }
        used.push([x,y]);
        if(length<r && Math.hypot(x-dx,y-dy)>3)line(c,dx,dy,x,y,'#ffce8577');
        pilotMark(c,x,y,other.heading);
      }
    }
    c.fillStyle=white;c.font='bold 11px Geist, sans-serif';c.textAlign='center';c.fillText('N',0,-r+20);
    c.restore();
    vehicle(c,w/2,w/2,angle-p.heading);
    c.font='12px Geist, sans-serif';c.fillStyle=white;c.textAlign='center';
    c.fillText('ALT  '+Math.round(p.altitude/units)+' m',w/2,h-5);
  }

  function drawMap(){
    if(!chart.open)return;
    const p=lab.stats(),{c,w,h}=surface(full);
    const compact=w<760||h<=520;
    const cx=w/2,cy=h/2+(compact?14:0),south=origin-p.depth;
    const fit=Math.min(w-(compact?44:380),h-(compact?178:100))/2;
    if(fit<=0)return;
    const s=fit*zoom/radius;
    const ox=cx-(zoom>1?p.x*s:0),oy=cy-(zoom>1?south*s:0);
    const px=ox+p.x*s,py=oy+south*s;
    c.save();c.translate(ox,oy);c.scale(s,s);
    geography(c,s,false);rim(c);c.clip();
    blocks(c,(cx-ox)/s,(cy-oy)/s,zoom===1?radius:Math.hypot(w,h)/s/2,p.altitude,s);
    c.restore();
    if(zoom>1){
      const wash=c.createLinearGradient(0,0,0,h);
      for(const [at,color] of [[0,'#06101cf5'],[.21,'#06101c00'],[.79,'#06101c00'],[1,'#06101ce8']])wash.addColorStop(at,color);
      c.fillStyle=wash;c.fillRect(0,0,w,h);
    }
    c.textBaseline='middle';c.textAlign='center';c.lineJoin='round';
    const labels=[],titles=[];
    const gutter=!compact && zoom===1;
    function caption(text,u,v,color){
      c.strokeStyle='#071421e0';c.lineWidth=4;c.strokeText(text,u,v);
      c.fillStyle=color;c.fillText(text,u,v);
    }
    if(zoom===1){
      c.font='500 12px Geist,sans-serif';
      caption('N',cx,cy-fit-18,white);
      for(const [id,x,y,,color] of districts){
        const u=ox+x*s,v=oy+y*s;
        const title=id==='salvage'?'Salvage Wastes':afterlightDistricts[id].label;
        c.font=(compact?'600 11px Geist':'11px Michroma')+',sans-serif';
        const font=c.font;
        const len=c.measureText(title).width;
        const dy=Math.abs(px-u)<len/2+12&&Math.abs(py-v)<23?29:0;
        titles.push([title,u,v+dy,color,font]);
        labels.push([u-len/2-4,u+len/2+4,v+dy]);
      }
    }
    c.font='500 13px Geist,sans-serif';
    labels.push([px-18,px+18,py]);
    for(const sign of [-1,1]){
      const points=marks.filter(([,x])=>(x<0?-1:1)===sign).sort((a,b)=>b[2]-a[2]);
      let prev=Math.max(135,cy-fit)-24;
      const cap=h-(sign===-1?188:105);
      const gap=Math.min(24,(cap-prev)/points.length);
      for(let i=0;i<points.length;i++){
        const [name,x,n]=points[i],u=ox+x*s,v=oy-n*s;
        if(u<5||u>w-5||v<15||v>h-40)continue;
        const conflict=labels.some(([a,b,y])=>u>a&&u<b&&Math.abs(y-v)<12);
        if(!conflict)circle(c,u,v,3,white,true);
        if(gutter){
          const end=cx+sign*(fit+19);
          const y=Math.max(prev+gap,Math.min(v,cap-(points.length-i-1)*gap));
          prev=y;
          c.textAlign=sign<0?'right':'left';
          line(c,u,v,end-sign*14,y,'#cbe6f354');
          line(c,end-sign*14,y,end,y,'#cbe6f3c7');
          caption(name,end+sign*6,y,white);
        }else if(zoom>1 && v>114 && v<h-86){
          const len=c.measureText(name).width;
          const start=u+12+len>w-8?u-len-12:u+12;
          if(start<6 || labels.some(([a,b,y])=>start<b&&start+len>a&&Math.abs(y-v)<20))continue;
          c.textAlign='left';caption(name,start,v,white);labels.push([start,start+len,v]);
        }
      }
    }
    c.textAlign='center';
    for(const [title,u,v,color,font] of titles){
      c.font=font;
      caption(title,u,v,color);
    }
    c.font='500 13px Geist,sans-serif';
    if(pilots){
      const used=[];
      for(const other of pilots()){
        const x=ox+other.x*s,y=oy+(origin-other.depth)*s;
        if(y<72||y>h-66||x<0||x>w)continue;
        const d=Math.round((other.altitude-p.altitude)/units);
        const name=other.name+(Math.abs(d)>5?'  '+(d>0?'↑':'↓')+Math.abs(d)+' m':'');
        const width=c.measureText(name).width/2+6;
        const tx=Math.max(width,Math.min(w-width,x));
        let ty=y-20;
        for(const k of [-22,22,-43,43,-64,64,-85,85]){
          if(y+k>68 && y+k<h-60 &&
            !labels.some(([a,b,v])=>tx+width>a && tx-width<b && Math.abs(y+k-v)<17) &&
            !used.some(([u,v,b])=>Math.abs(tx-u)<width+b && Math.abs(y+k-v)<18)){
            ty=y+k;break;
          }
        }
        used.push([tx,ty,width]);
        line(c,x,y,tx,ty,'#ffce8588');
        pilotMark(c,x,y,other.heading);
        caption(name,tx,ty,gold);
      }
    }
    vehicle(c,px,py,-p.heading);
    // North-up overview. The bar follows the zoom in indicated metres.
    const metres=[1000,500,200,100,50,20].find(m=>m*units*s<Math.min(125,w*.3))||10;
    const bar=metres*units*s,bx=w*.04,by=h*.95-60;
    if(!compact && h>470){
      line(c,bx,by,bx+bar,by,white);
      for(const x of [bx,bx+bar])line(c,x,by-4,x,by+1,white);
      c.textAlign='left';c.fillStyle=white;c.fillText(metres+' m',bx,by-17);
    }
    const dist=Math.hypot(p.x,south);
    const bearing=degrees(Math.atan2(-p.x,south));
    chart.querySelector('h2').textContent=world.region==='salvage'?'Salvage Wastes':afterlightDistricts[world.region].label;
    chart.querySelector('header p').textContent=dist<10?'City crossing':'City crossing  ·  '+(dist/units/1000).toFixed(2)+' km  ·  '+bearing;
    $('map-readout').textContent=degrees(-p.heading)+'   /   ALT '+Math.round(p.altitude/units)+' m';
    $('map-in').disabled=zoom>=8;$('map-out').disabled=zoom<=1;
  }
  function degrees(r){return String((Math.round(r*180/Math.PI)+360)%360).padStart(3,'0')+'°';}
  function toggle(){
    if(chart.open){chart.close();return;}
    if(blocked()||document.querySelector('dialog[open]'))return;
    focus=document.activeElement;zoom=1;hold(true);world.plan.finish();chart.showModal();drawMap();
  }
  function scale(by){zoom=Math.max(1,Math.min(8,zoom*by));drawMap();}
  radar.onwheel=e=>{
    e.preventDefault();
    radarScale=Math.max(.55,Math.min(1.9,radarScale*(e.deltaY>0?1.18:1/1.18)));
  };
  chart.onclose=()=>{hold(false);if(focus!==radar)focus?.focus();else radar.blur();};
  radar.onclick=$('map-close').onclick=toggle;
  $('map-in').onclick=()=>scale(2);$('map-out').onclick=()=>scale(.5);$('map-fit').onclick=()=>scale(0);
  chart.onwheel=e=>{e.preventDefault();scale(e.deltaY<0?2:.5);};
  window.addEventListener('resize',drawMap);
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing){
      if(chart.open)e.stopImmediatePropagation();
      return;
    }
    const k=e.key.toLowerCase();
    if(!chart.open && (blocked()||e.target.closest?.('input,textarea,select,[contenteditable],#music-panel,dialog')))return;
    if(k==='m'||chart.open&&k==='escape'){
      e.preventDefault();if(!e.repeat)toggle();
    }else if(chart.open){
      if(['+','=','-'].includes(k)){e.preventDefault();scale(k==='-'?.5:2);}
    }else if(k==='n'){
      if(!e.repeat){enabled.click();radar.hidden=!enabled.checked;FlightInterface.notice(enabled.checked?'Radar on':'Radar off · N');}
    }else return;
    e.stopImmediatePropagation();
  },true);
  return {update,get open(){return chart.open;},track(fn){pilots=fn;},refresh(){
    if(chart.open && performance.now()-lastChart>180){lastChart=performance.now();drawMap();}
  },stats:()=>({angle,range,zoom,open:chart.open,enabled:enabled.checked})};
}
