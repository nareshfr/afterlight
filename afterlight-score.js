'use strict';

// Original sustained score for the six districts. Notes, harmonic layers and
// room response evolve together on the audio clock. There is no loop asset.
function createAfterlightScore(context, output) {
  const profiles = {
    midnight:    {root:38, intervals:[0,7,12,19,31], tone:640,  air:.27, tension:.16},
    holographic: {root:38, intervals:[0,7,14,24,33], tone:1650, air:.58, tension:.14},
    salvage:     {root:36, intervals:[0,7,13,19,31], tone:410,  air:.18, tension:.30},
    reclaimed:   {root:38, intervals:[0,7,12,21,28], tone:1170, air:.76, tension:.05},
    whiteout:    {root:40, intervals:[0,7,14,24,31], tone:1950, air:.65, tension:.09},
    amber:       {root:36, intervals:[0,7,12,15,26], tone:820,  air:.31, tension:.21}
  };
  const freq = midi => 440*2**((midi-69)/12);
  const makeGain = value => {
    const node = context.createGain();
    node.gain.value = value;
    return node;
  };
  const gate = makeGain(0);
  const tone = context.createBiquadFilter();
  tone.type = 'lowpass';
  tone.Q.value = .19;
  tone.frequency.value = profiles.midnight.tone;
  tone.connect(gate).connect(output);

  const echo = context.createDelay(.8);
  echo.delayTime.value = .47;
  const tailTone = context.createBiquadFilter();
  tailTone.type = 'lowpass';
  tailTone.frequency.value = 1300;
  const tail = makeGain(.25);
  const feedback = makeGain(.31);
  echo.connect(tailTone);
  tailTone.connect(feedback).connect(echo);
  tailTone.connect(tail).connect(gate);
  tone.connect(echo);

  const colors = [
    [0,1,.10,.075,.026],
    [0,1,.29,.085,.041,.012],
    [0,1,.085,.18,.025],
    [0,1,.03,.075,.19],
    [0,1,.035,.18,0,.115]
  ];
  const voices = colors.map((partials,i) => {
    const wave = context.createPeriodicWave(new Float32Array(partials.length),new Float32Array(partials));
    const level = makeGain(0);
    const frequencies = [-1,1].map(direction => {
      const synth = context.createOscillator();
      synth.setPeriodicWave(wave);
      synth.frequency.value = freq(profiles.midnight.root+profiles.midnight.intervals[i]);
      synth.detune.value = direction*(i ? 2+i*.7 : .55);
      const pan = context.createStereoPanner?.();
      if (pan) {
        pan.pan.value = direction*(i ? .35+i*.11 : .13);
        synth.connect(pan).connect(level);
      } else synth.connect(level);
      synth.start();
      return synth.frequency;
    });
    level.connect(tone);
    return {level,frequencies};
  });

  let last = -Infinity, oldDistrict = '', lastGain = -1;
  return function shape({district, gain, intensity, climate}) {
    const time = context.currentTime;
    if (gain !== lastGain) {
      gate.gain.setTargetAtTime(gain,time,gain ? .36 : .25);
      lastGain = gain;
    }
    if (time-last < .38 || !gain) return;
    last = time;
    const profile = profiles[district];
    const sway = .54+.25*Math.sin(time*.114)+.21*Math.sin(time*.169+.9);
    const lull = .51+.49*(.5+.5*Math.sin(time*.068+1.2))**2;
    const breath = .32+.68*(.5+.5*Math.sin(time*.233+2))**3;
    const halo = (.5+.5*Math.sin(time*.128-1.4))**7;
    const gains = [
      .035*lull,
      .031*(.48+sway*.52),
      .030*(.45+intensity*.36+profile.tension)*breath,
      .037*profile.air*sway*breath,
      .033*profile.air*halo
    ];
    const targetTone = profile.tone*(.9+.17*intensity+.22*sway+.16*climate);
    tone.frequency.setTargetAtTime(targetTone,time,2.1);
    tail.gain.setTargetAtTime(.16+.26*profile.air,time,1.8);
    for (const [index, voice] of voices.entries()) {
      if (oldDistrict !== district) {
        const note = freq(profile.root+profile.intervals[index]);
        for (const [side, frequency] of voice.frequencies.entries()) {
          frequency.setTargetAtTime(note,time,2.2+index*.3+side*.3);
        }
      }
      voice.level.gain.setTargetAtTime(gains[index],time,1.5);
    }
    oldDistrict = district;
  };
}
