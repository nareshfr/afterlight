'use strict';

// Set src to a path relative to afterlight.html after adding your own file.
// gain is an optional 0–1 trim for balancing recordings with different masters.
const AfterlightRadioLibrary = {
  stations: {
    'after-hours': {name:'After Hours', tracks:[
      {title:'Resonance', version:'Version 1', src:null},
      {title:'Resonance', version:'Version 2', src:null},
      {title:'Midnight City', artist:'M83', src:"assets/radio-local/M83 'Midnight City' Official video.mp3"},
      {title:'Memory Reboot', src:null},
      {title:'Addiction', version:'Slowed', optional:true, src:'assets/radio-local/addiction (Slowed).mp3'}
    ]},
    'ghost-frequencies': {name:'Ghost Frequencies', tracks:[
      {title:'Embrace', artist:'Pastel Ghost', src:'assets/radio-local/PASTEL GHOST ~ EMBRACE.mp3'},
      {title:'Dark Beach', artist:'Pastel Ghost', src:'assets/radio-local/PASTEL GHOST ~ DARK BEACH.mp3'},
      {title:'Clouds', artist:'Pastel Ghost', src:'assets/radio-local/PASTEL GHOST ___ CLOUDS「official video」.mp3'},
      {title:'Shadows', artist:'Pastel Ghost', src:'assets/radio-local/PASTEL GHOST ~ SHADOWS.mp3'},
      {title:'Iris', artist:'Pastel Ghost', src:'assets/radio-local/PASTEL GHOST ~ IRIS.mp3'},
      {title:"U Weren’t Here I Really Missed You", src:null}
    ]},
    'blue-hour': {name:'Blue Hour', tracks:[
      {title:'In Another Life This May Have Been Different', src:'assets/radio-local/In another life, this may have been different (Wraith x Magic).mp3'},
      {title:'Still Love You', version:'Slowed', src:'assets/radio-local/still love you (Slowed).mp3'},
      {title:'Blade Runner 2049', artist:'Synthwave goose', src:'assets/radio-local/Synthwave goose - Blade Runner 2049.mp3'},
      {title:'Outro', artist:'M83', src:'assets/radio-local/M83 - Outro.mp3'},
      {title:'Solitude', artist:'M83', version:'Felsmann + Tiley Reinterpretation', src:'assets/radio-local/M83 - Solitude (Felsmann + Tiley Reinterpretation) (Official Audio).mp3'},
      {title:'Stray.wav', artist:'$undown', version:'Slowed', src:'assets/radio-local/$undown - Stray.wav (Slowed).mp3'},
      {title:'This Is What Winter Feels Like', src:null}
    ]}
  },
  byDistrict: {
    midnight:'after-hours', holographic:'ghost-frequencies', salvage:'after-hours',
    reclaimed:'blue-hour', whiteout:'blue-hour', amber:'ghost-frequencies'
  }
};
