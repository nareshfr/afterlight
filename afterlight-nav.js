'use strict';

// Chart coordinates are X and -depth, in absolute scene units. Positive
// canvas Y points south. One indicated metre spans two scene units.
function midnightNavigation(world,seed,lab,blocked,hold){
  const $=id=>document.getElementById(id);
  document.body.insertAdjacentHTML('beforeend',`
    <button id="flight-radar" aria-label="District map (M)"><canvas></canvas><span>M · Map</span></button>
    <dialog id="flight-map" aria-label="District map">
      <canvas></canvas>
      <header><small>District map</small><h2>Midnight</h2><p></p></header>
      <button id="map-close">Resume · M</button>
      <footer><div id="map-readout"></div>
        <div><button id="map-fit">Overview</button><button id="map-out" aria-label="Zoom out">−</button><button id="map-in" aria-label="Zoom in">+</button></div>
      </footer>
    </dialog>`);
  const radar=$('flight-radar'),chart=$('flight-map'),enabled=$('radar-enabled');
  const mini=radar.querySelector('canvas'),full=chart.querySelector('canvas');
  const limits=world.limits, L=AfterlightWorld.length, units=AfterlightWorld.manualTravelScale;
  const [,west,east]=limits[0], [,north,south]=limits[2];
  const exit=-MidnightGrid.exit;
  const aqua='#93f3ed',gold='#ffc684',white='#edfaff';
  const marks=[
    [0,exit,'Holographic',gold],
    [76,-(22*L+116),'Relay bridge',white],
    [-4*L,-19.5*L,'Western works',white],
    [3*L,-(19*L+364),'Twin gate',white],
  ];
  let radarScale=1,angle=0,range=490,last=-1,zoom=1,overview,focus;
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
  function edges(c,s){
    c.lineWidth=1.4/s;c.strokeStyle='#9fc9e2ab';c.setLineDash([5/s,4/s]);
    c.strokeRect(west,north,east-west,south-north);c.setLineDash([]);
    line(c,west,exit,east,exit,gold,1.4/s);
  }
  function localBlocks(c,s,p,r){
    // Reuse the same world-space collision bounds as the vehicle.
    for(const {data} of world.slots){
      if(Math.abs(data.column*L-p.x)>r+L || Math.abs(data.position.z-world.distance+world.offset-L/2+p.depth)>r+L)continue;
      for(const {min,max} of data.footprints){
        if(max.x<p.x-r || min.x>p.x+r || max.z<-p.depth-r || min.z>-p.depth+r)continue;
        c.fillStyle=min.y<=p.altitude+5&&max.y>=p.altitude-5?'#6997ac':'#294453';
        c.fillRect(min.x,min.z,max.x-min.x,max.z-min.z);
      }
    }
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
    c.save();c.translate(w/2,w/2);
    circle(c,0,0,r,'#071823cc',true);c.clip();
    c.save();c.rotate(angle);c.scale(s,s);c.translate(-p.x,p.depth);
    localBlocks(c,s,p,range);edges(c,s);c.restore();
    circle(c,0,0,r*.52,'#cbf6ff45');circle(c,0,0,r-1,'#abe3ee85');
    c.rotate(angle);
    for(const [x,y,,color] of marks){
      const dx=(x-p.x)*s,dy=(y+p.depth)*s,d=Math.hypot(dx,dy);
      if(color===gold){
        c.save();c.rotate(Math.atan2(dx,-dy));
        line(c,-5,-r+8,0,-r+3,gold,2);line(c,0,-r+3,5,-r+8,gold,2);c.restore();
      }
      if(d<r-5)circle(c,dx,dy,3,color,true);
    }
    c.fillStyle=white;c.font='bold 11px Geist, sans-serif';c.textAlign='center';c.fillText('N',0,-r+20);
    c.restore();
    vehicle(c,w/2,w/2,angle-p.heading);
    c.font='12px Geist, sans-serif';c.fillStyle=white;c.textAlign='center';
    c.fillText('ALT  '+Math.round(p.altitude/units)+' m',w/2,h-5);
  }
  // Build the district overview once from the generator's plan. Unloaded
  // blocks use their principal footprints without constructing Three meshes.
  function plan(){
    const shapes=[];
    for(let i=west/L;i<=east/L;i++)for(let j=Math.floor(-south/L);j<-north/L;j++){
      MidnightGrid.layout(seed,i,j,(_,x,h,d,w,b)=>shapes.push([x,-j*L-d,w,b,h]),
        (kind,x,y,d,w,h,b,_,yaw)=>{
          if(kind==='shaft'||(kind==='box'&&w>200&&h>10&&b<L))
            shapes.push([x,-j*L-d,yaw?b:w,yaw?w:b,y+h/2]);
        },()=>{},()=>{});
    }
    return shapes;
  }
  function drawMap(){
    if(!chart.open)return;
    const p=lab.stats(),{c,w,h}=surface(full),compact=w<760;
    const middle=(north+south)/2;
    const s=Math.min((w-42)/(east-west),(h-(compact?206:106))/(south-north))*zoom;
    if(s<=0)return;
    const cx=w/2,cy=h/2+(compact?14:0);
    const follow=zoom>1?1:0;
    const ox=cx-p.x*s*follow,oy=cy-(middle*(1-follow)-p.depth*follow)*s;
    const px=ox+p.x*s,py=oy-p.depth*s;
    c.save();c.translate(ox,oy);c.scale(s,s);
    c.beginPath();c.rect(west,north,east-west,south-north);c.clip();
    c.fillStyle='#0c2230';c.fillRect(west,north,east-west,south-north);
    c.fillStyle='#78558344';c.fillRect(west,north,east-west,exit-north);
    overview??=plan();
    for(const [x,y,a,b,top] of overview){
      c.fillStyle=top>295?'#53768a':top>175?'#3c6074':'#28485c';
      c.fillRect(x-a/2,y-b/2,a,b);
    }
    if(zoom>=4)localBlocks(c,s,p,1700);
    c.restore();
    if(zoom>1){
      const wash=c.createLinearGradient(0,0,0,h);
      for(const [at,color] of [[0,'#06101cf5'],[.21,'#06101c00'],[.79,'#06101c00'],[1,'#06101ce8']])wash.addColorStop(at,color);
      c.fillStyle=wash;c.fillRect(0,0,w,h);
    }
    c.save();c.translate(ox,oy);c.scale(s,s);edges(c,s);c.restore();
    c.font='500 13px Geist, sans-serif';c.textBaseline='middle';
    for(const [x,y,name,color] of marks){
      const u=ox+x*s,v=oy+y*s;
      if(u<0||u>w||v<0||v>h)continue;
      if(Math.hypot(px-u,py-v)<17)continue;
      const side=x<0||name==='Relay bridge'?-1:1;
      const end=compact||zoom>1?u+side*18:cx+side*((east-west)*s/2+28);
      if(end<8 || end>w-8 || compact && v<96 || v>h-62)continue;
      circle(c,u,v,4,color,true);

      line(c,u,v,end,v,color);
      const width=c.measureText(name).width+10;
      const align=end<width?1:end>w-width?-1:side;
      c.textAlign=align<0?'right':'left';
      c.strokeStyle='#081725';c.lineWidth=4;c.strokeText(name,end+align*6,v);
      c.fillStyle=color;c.fillText(name,end+align*6,v);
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
    const dist=Math.hypot(p.x,p.depth+exit);
    const bearing=degrees(Math.atan2(-p.x,-(p.depth+exit)));
    chart.querySelector('h2').textContent=world.region==='midnight'?'Midnight':'Holographic';
    chart.querySelector('header p').textContent='North crossing  ·  '+(dist/units/1000).toFixed(2)+' km  ·  '+bearing;
    $('map-readout').textContent=degrees(-p.heading)+'   /   ALT '+Math.round(p.altitude/units)+' m';
    $('map-in').disabled=zoom>=8;$('map-out').disabled=zoom<=1;
  }
  function degrees(r){return String((Math.round(r*180/Math.PI)+360)%360).padStart(3,'0')+'°';}
  function toggle(){
    if(chart.open){chart.close();return;}
    if(blocked()||document.querySelector('dialog[open]'))return;
    focus=document.activeElement;zoom=1;hold(true);chart.showModal();drawMap();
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
  return {update,stats:()=>({angle,range,zoom,open:chart.open,enabled:enabled.checked})};
}
