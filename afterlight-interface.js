'use strict';

const FlightInterface=(()=>{
  const $=id=>document.getElementById(id);
  const body=document.body, params=new URLSearchParams(location.search);
  body.dataset.mode=params.get('mode')||'ambient';
  const dialog=$('system-menu'),panel=$('pilot-panel'),pause=$('preview-pause');
  const pages=['pause','settings','dev'];
  let page='',back='',restore=null,noticeTimer,lastCamera,lastRegion;
  const read=key=>{try{return localStorage.getItem('afterlight-ui-'+key);}catch{return null;}};
  const write=(key,value)=>{try{localStorage.setItem('afterlight-ui-'+key,value);}catch{}};
  const quality=params.get('quality')||read('quality')||'high';
  const motion=$('ui-motion');
  const qualities=document.querySelectorAll('input[name="quality"]');
  for(const option of qualities){
    option.checked=option.value===quality;
    option.onchange=()=>{
      write('quality',option.value);
      $('quality-note').textContent=params.has('quality') ? 'Saved. The current URL overrides this setting.' : 'Saved for the next scene.';
    };
  }
  motion.checked=read('still')==='true';
  function applyMotion(){body.classList.toggle('still-ui',motion.checked);}
  applyMotion();
  motion.onchange=()=>{write('still',motion.checked);applyMotion();};
  function open(name){
    if(!dialog.open){
      restore=document.activeElement;
      dialog.showModal();
    }
    page=name;
    for(const key of pages)$(key+'-page').hidden=key!==name;
    const root=$(name+'-page');
    const first=root.querySelector('input:checked') || root.querySelector('button:not([hidden]),a');
    first?.focus();
  }
  function close(){
    dialog.close();page=back='';
    if(restore?.isConnected)restore.focus();
  }
  function resume(){close();pause.click();}
  function goBack(){
    if(page==='pause'){resume();return;}
    if(back==='pause'){back='';open('pause');}else close();
  }
  $('resume-flight').onclick=resume;
  $('restart-flight').onclick=()=>location.reload();
  for(const btn of document.querySelectorAll('[data-settings]'))btn.onclick=()=>{
    back=page;open('settings');
  };
  for(const btn of document.querySelectorAll('[data-back]'))btn.onclick=goBack;
  window.addEventListener('keydown',e=>{
    if(e.target.closest?.('#music-panel,#music-button'))return;
    if(e.key==='F2'){
      e.preventDefault();e.stopImmediatePropagation();
      if(page==='dev'){goBack();return;}
      if(!dialog.open && panel.hidden && !pause.hidden && pause.textContent!=='Resume')pause.click();
      back=page;open('dev');return;
    }
    if(dialog.open && e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();goBack();return;}
    if(dialog.open && e.key!=='ArrowDown'&&e.key!=='ArrowUp'){
      e.stopImmediatePropagation();return;
    }
    if(dialog.open && e.target.matches('input[type=radio],input[type=range]'))return;
    if(e.key==='Escape' && e.repeat){e.preventDefault();e.stopImmediatePropagation();return;}
    if(e.key==='Escape' && !dialog.open && body.dataset.mode==='ambient'){
      e.preventDefault();if(!e.repeat)pause.click();return;
    }
    const root=dialog.open?$(page+'-page'):!panel.hidden?panel:null;
    if(!root||!['ArrowDown','ArrowUp'].includes(e.key)||e.target.tagName==='SELECT')return;
    const items=[...root.querySelectorAll('button,a,select,input')].filter(el=>el.getClientRects().length);
    e.preventDefault();
    const current=items.indexOf(document.activeElement);
    const next=e.key==='ArrowDown'?current+1:Math.max(0,current)-1;
    items[(next+items.length)%items.length]?.focus();
  },true);
  function notice(text){
    const el=$('view-notice');
    clearTimeout(noticeTimer);el.textContent=text;el.classList.remove('visible');
    void el.offsetWidth;el.classList.add('visible');
    noticeTimer=setTimeout(()=>el.classList.remove('visible'),2050);
  }
  function instruments(region,distance,speed,throttle,cockpit,boostLabel){
    const boost=$('boost-time');
    if(boost.textContent!==boostLabel){
      boost.hidden=!boostLabel;
      boost.textContent=boostLabel;
    }
    if(region!==lastRegion){
      lastRegion=region;$('district-name').textContent=afterlightDistricts[region].label;
      const el=$('flight-location');el.classList.remove('district-intro');void el.offsetWidth;el.classList.add('district-intro');
    }
    if(lastCamera!==undefined&&lastCamera!==cockpit)notice(cockpit?'Cockpit':'Distant Chase');
    lastCamera=cockpit;body.classList.toggle("manual-cockpit",cockpit);
    $('flight-location').hidden=false;$('flight-speed').hidden=cockpit;
    $('flight-distance').textContent=(distance/1000).toFixed(2)+' KM';
    $('speed-value').textContent=Math.round(speed*3.6);
    const power=Math.round(throttle*100);
    $('flight-speed').style.setProperty('--power',power+'%');
    $('drive-value').textContent='Thrust  '+power+'%';
  }
  return {quality,notice,instruments,paused(){open('pause');},
    returnToFlight(){if(dialog.open && back==='pause')resume();else if(dialog.open)close();}};
})();
