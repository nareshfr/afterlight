'use strict';

// Set src to a path relative to afterlight.html after adding your own file.
// gain is an optional 0–1 trim for balancing recordings with different masters.
const AfterlightRadioLibrary = {
  stations: {
    'after-hours': {name:'After Hours', tracks:[
      {title:'Resonance', version:'Version 1', src:null},
      {title:'Resonance', version:'Version 2', src:null},
      {title:'Midnight City', artist:'M83', src:null},
      {title:'Memory Reboot', src:null},
      {title:'Addiction', optional:true, src:null}
    ]},
    'ghost-frequencies': {name:'Ghost Frequencies', tracks:[
      {title:'Embrace', artist:'Pastel Ghost', src:null},
      {title:'Dark Beach', artist:'Pastel Ghost', src:null},
      {title:'Clouds', artist:'Pastel Ghost', src:null},
      {title:"U Weren’t Here I Really Missed You", src:null}
    ]},
    'blue-hour': {name:'Blue Hour', tracks:[
      {title:'In Another Life This May Have Been Different', src:null},
      {title:'Still Love You', src:null},
      {title:'Blade Runner 2049', src:null},
      {title:'Outro', artist:'M83', src:null},
      {title:'Solitude', artist:'M83', src:null},
      {title:'Stray.wav', src:null},
      {title:'This Is What Winter Feels Like', src:null}
    ]}
  },
  byDistrict: {
    midnight:'after-hours', holographic:'ghost-frequencies', salvage:'after-hours',
    reclaimed:'blue-hour', whiteout:'blue-hour', amber:'ghost-frequencies'
  }
};
