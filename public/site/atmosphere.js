// Only story IDs and chapter names drive scenery. No text or microphone data.
const stops = {
  en: ['falls','summit','summit','summit','falls','platform','falls','platform','platform','falls','platform','summit'],
  hi: ['summit','platform','summit','platform','falls','platform','falls','platform','summit','falls','summit','summit','platform'],
};

export function sceneFor(id, chapter) {
  const [lang, number] = String(id).split('-');
  const home = stops[lang]?.[Number(number)-1] || 'platform';
  if (chapter === 'later') return 'summit';
  if (chapter === 'otherSide') return home === 'falls' ? 'platform' : 'falls';
  return home;
}

export function mixLevel({enabled, muted, blocked, hidden, phase}) {
  if (!enabled || muted || blocked || hidden || phase === 'listening') return 0;
  return phase === 'reading' || phase === 'speaking' ? 0.16 : 0.55;
}

// A looping noise source, shaped into wind, rushing water or distant train wheels.
// The gain modulators run below audible frequencies. No external sound requests.
export function soundscape(ac) {
  const buffer = ac.createBuffer(1, 8 * ac.sampleRate, ac.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i=0;i<samples.length;i++) samples[i] = Math.random()*2-1;
  const source = ac.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const master = ac.createGain();
  master.gain.value = 0;
  master.connect(ac.destination);
  const buses = {};
  const oscillators = [];
  for (const id of ['platform','summit','falls']) {
    const bus = ac.createGain();
    bus.gain.value=0;
    bus.connect(master);
    buses[id]=bus;
  }
  function layer(id,hz,width,level,rate,depth) {
    const filter = ac.createBiquadFilter();
    filter.type='bandpass';
    filter.frequency.value=hz;
    filter.Q.value=width;
    const gain=ac.createGain();
    gain.gain.value=level;
    source.connect(filter).connect(gain).connect(buses[id]);
    const gust=ac.createOscillator(), amount=ac.createGain();
    gust.frequency.value=rate;
    amount.gain.value=level*depth;
    gust.connect(amount).connect(gain.gain);
    gust.start();
    oscillators.push(gust);
  }
  layer('summit',370,1.3,.32,.13,.69);
  layer('summit',1120,2,.06,.21,.63);
  layer('falls',850,.5,.14,.09,.14);
  layer('falls',3900,.7,.06,.32,.18);
  layer('platform',135,1.1,.54,.17,.23);
  layer('platform',620,2,.1,1.7,.94);
  layer('platform',1320,3,.035,3.4,.85);
  source.start();
  const fade=(param,value,time)=>{
    param.cancelScheduledValues(ac.currentTime);
    param.setTargetAtTime(value,ac.currentTime,time);
  };
  return {
    scene(id){for(const [key,bus] of Object.entries(buses))fade(bus.gain,Number(id===key),.38);},
    volume(value){
      if(value===0) {
        master.gain.cancelScheduledValues(ac.currentTime);
        master.gain.setValueAtTime(0,ac.currentTime);
      } else fade(master.gain,value,value < .2 ? .025 : .28);
    },
    stop(){source.stop();oscillators.forEach(o=>o.stop());master.disconnect();}
  };
}
