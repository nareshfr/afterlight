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
  const exploring=body.dataset.mode==='explore';
  const quality=params.get('quality')||read('quality')||(exploring?'medium':'high');
  if(exploring){
    $('flight-budget').hidden=false;
    const keys=$('flight-keys');
    keys.innerHTML=`<kbd>W S</kbd> Speed / reverse · <kbd>A D</kbd> Turn · or arrow keys<br>
      <kbd>E</kbd> Up · <kbd>Q</kbd> Down · <kbd>Space</kbd> Stop and hover<br>
      <kbd>Shift</kbd> Boost with Flow · <kbd>M</kbd> Map · <kbd>C</kbd> Camera<br>
      Left drag to look around · Scroll to zoom in chase`;
    if(params.get('shared')==='1')keys.insertAdjacentHTML('beforeend','<br>Hold right mouse or <kbd>F</kbd> to intercept');
    for(const [key,initial] of [['fps-limit','30'],['render-scale','auto'],['radar-enabled','true'],['radar-orientation','north'],['flow-enabled','true']]){
      const el=$(key);
      if(el.type==='checkbox')el.checked=read(key)!=='false';
      else{
        el.value=read(key)||initial;
        if(!el.value)el.value=initial;
      }
      el.onchange=()=>write(key,el.type==='checkbox'?el.checked:el.value);
    }
    $('quality-note').textContent='Quality applies next launch. Frame limit and scale apply on resume.';
  }
  const motion=$('ui-motion');
  const flightMotion=$('flight-motion');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  function readMotion(){
    flightMotion.value=read('flight-motion') ?? (reduce.matches?'0':'100');
    $('motion-level').value=flightMotion.value+'%';
  }
  readMotion();
  reduce.addEventListener('change',readMotion);
  flightMotion.oninput=()=>{
    write('flight-motion',flightMotion.value);
    $('motion-level').value=flightMotion.value+'%';
  };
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
  const gallery=$('district-browser');
  const districtChoices=$('district-choices');
  const districtDrafts=new Map();
  const districtDescriptions={
    midnight:'Rain and warm industrial lights between concrete towers.',
    holographic:'Illuminated advertisements above a rain-soaked city.',
    salvage:'Scrap fields and salvage carriers under a heavy sky.',
    reclaimed:'Flooded megastructures and overgrown terraces.',
    whiteout:'An alpine valley between frozen industrial outposts.',
    amber:'Windblown dunes and isolated stone monuments.'
  };
  const modeLabels={play:'Manual Flight',typing:'Typing Flight',ambient:'Ambient Flight'};
  let browseMode, launchDistrict;
  function showDistrict(id){
    districtDrafts.set(browseMode,id);
    const image=new Image();
    image.alt='';
    image.src='assets/districts/'+id+'.jpg';
    $('district-image').replaceChildren(image);
    $('district-title').textContent=afterlightDistricts[id].label;
    $('district-description').textContent=districtDescriptions[id];
  }
  function browse(mode,onLaunch){
    browseMode=mode;
    launchDistrict=onLaunch;
    $('district-mode').textContent=modeLabels[mode];
    if(!districtChoices.childElementCount){
      for(const id of Object.keys(AfterlightRoute.starts)){
        const label=document.createElement('label');
        label.className='district-tile';
        const input=document.createElement('input');
        input.type='radio';
        input.name='starting-district';
        input.value=id;
        const image=new Image();
        image.alt='';
        image.src='assets/districts/'+id+'.jpg';
        const caption=document.createElement('span');
        caption.textContent=afterlightDistricts[id].label;
        label.append(input,image,caption);
        districtChoices.append(label);
      }
    }
    const draft=districtDrafts.get(mode) ?? read('district-'+mode);
    const selected=[...districtChoices.querySelectorAll('input')].find(input=>input.value===draft)
      ?? districtChoices.querySelector('input');
    selected.checked=true;
    showDistrict(selected.value);
    gallery.showModal();
    selected.focus({preventScroll:true});
    selected.closest('label').scrollIntoView({block:'nearest',inline:'nearest'});
  }
  districtChoices.onchange=event=>{
    const input=event.target;
    if(!input.checked)return;
    showDistrict(input.value);
    input.closest('label').scrollIntoView({block:'nearest',inline:'nearest'});
  };
  $('district-back').onclick=()=>gallery.close();
  $('district-launch').onclick=()=>{
    const district=districtChoices.querySelector('input:checked').value;
    write('district-'+browseMode,district);
    gallery.close();
    launchDistrict(district);
  };
  function goToMode(mode,district){
    const url=new URL(location.href);
    url.searchParams.delete('district');
    url.searchParams.delete('test-district');
    url.searchParams.set('mode',mode);
    url.searchParams.set('start-district',district);
    location.assign(url);
  }
  for(const button of panel.querySelectorAll('[data-flight-mode]')){
    const mode=button.dataset.flightMode;
    button.onclick=()=>browse(mode,district=>goToMode(mode,district));
  }

  function open(name){
    if(!dialog.open){
      restore=document.activeElement;
      dialog.showModal();
    }
    page=name;
    dialog.dataset.page=name;
    for(const key of pages)$(key+'-page').hidden=key!==name;
    const root=$(name+'-page');
    const first=root.querySelector('input:checked') || root.querySelector('button:not([hidden]),a');
    first?.focus();
  }
  function close(){
    dialog.close();page=back='';
    delete dialog.dataset.page;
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
    if(gallery.open){e.stopImmediatePropagation();return;}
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
  return {quality,notice,instruments,browse,setRestart(handler){
    $('restart-flight').onclick=()=>{close();handler();};
  },get motion(){return flightMotion.valueAsNumber/100;},paused(){
    const location=$('paused-location');
    location.hidden=$('flight-location').hidden;
    if(!location.hidden)location.textContent=$('district-name').textContent+' · '+$('flight-distance').textContent.toLowerCase();
    open('pause');
  },
    returnToFlight(){if(dialog.open && back==='pause')resume();else if(dialog.open)close();}};
})();
