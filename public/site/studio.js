// The Web Audio graph observes playback or local mic samples, never both.
// SpeechSynthesis has no sample output. Its orb pulses on word boundaries.
(() => {
  const byId = id => document.getElementById(id);
  const feed = byId('feed'), footer = document.querySelector('footer');
  const header = document.querySelector('header');
  header.querySelector('small').remove();
  header.querySelector('a').innerHTML = '<svg viewBox="0 0 44 32" aria-hidden="true"><path d="M2 26 15 7l6 9L29 3l13 23M10 26l6-8 5 8 8-13 5 8M1 30q10-5 19-1t23-1"/><circle cx="6" cy="7" r="3"/></svg>Humsafar';
  header.insertAdjacentHTML('afterend',`
    <main>
      <section class="sound" aria-label="Night operator">
        <div id="orb"><canvas width="560" height="560" aria-hidden="true"></canvas></div>
        <div class="signal"><div id="phase" role="status">Ready when you are</div>
        <canvas width="640" height="100" id="wave" aria-hidden="true"></canvas></div>
      </section>
      <section class="desk" aria-label="Browser demo">
        <div class="bar"><small>Night operator</small><button id="restart" hidden>Start over ↻</button></div>
        <div class="intro">
          <h2>What’s on your<br>mind <i>tonight?</i></h2>
          <p>Speak or type in Hindi or English. I’ll find a story for your journey.</p>
        </div>
      </section>
    </main>
    <div class="scenes" aria-label="Change scenery"><button data-bg="platform" aria-pressed="true">Midnight</button><button data-bg="summit">Sunset</button><button data-bg="falls">Falls</button></div>`);
  const desk = document.querySelector('.desk'), intro = document.querySelector('.intro');
  const choice = byId('cloudChoice'), modeLabel = byId('mode');
  intro.append(choice);
  choice.querySelector('p').textContent = '18+ outside the EEA, UK and Switzerland. Use fictional examples only. Google may use messages to improve its products. ElevenLabs receives replies and stories.';
  const providerLink = choice.querySelector('a');
  const note = feed.querySelector('p.note');
  note.textContent = 'No phone call. Your browser may use online speech services.';
  intro.append(note);
  feed.setAttribute('role','log');
  desk.append(feed,footer);
  document.querySelector('.signal').append(modeLabel);
  byId('status').setAttribute('role','status');
  byId('mic').innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3"/></svg>';
  byId('text').placeholder='Type your message…';
  byId('restart').onclick=()=>location.reload();
  byId('cloud').onchange=()=>{modeLabel.textContent=byId('cloud').checked ? byId('providers').textContent+' selected':'Local matching · Browser voice'};
  byId('start').addEventListener('click',()=>{
    if (desk.classList.contains('active')) return;
    desk.classList.add('active');
    byId('restart').hidden=false;
    if (byId('cloud').checked) footer.append(providerLink);
    intro.hidden=true;
    unlock();
  },true);
  const scenes = document.querySelectorAll('[data-bg]');
  scenes.forEach(b=>b.onclick=()=>{
    scenes.forEach(c=>c.setAttribute('aria-pressed',String(c===b)));
    document.body.style.setProperty('--scene','url(/'+b.dataset.bg+'.webp)');
  });

  let ac, analyser, source, stream, epoch=0, pulse=0, state='idle';
  const phase = byId('phase');
  const labels={idle:'Ready when you are',listening:'Listening',speaking:'Speaking',waiting:'Finding your story',reading:'Telling a story'};
  function set(next) {state=next;phase.textContent=labels[next];}
  function unlock(){
    try {
      ac ||= new AudioContext();
      if(ac.state==='suspended') ac.resume().catch(()=>{});
    } catch {}
  }
  function clear(){
    epoch++;
    stream?.getTracks().forEach(t=>t.stop());
    source?.disconnect();
    analyser?.disconnect();
    source=stream=analyser=null;
    set('idle');
  }
  function tap(node){
    source=node;
    analyser=ac.createAnalyser();
    analyser.fftSize=1024;
    source.connect(analyser);
  }
  async function mic(){
    clear();unlock();set('listening');
    const token=epoch;
    if(!ac || !navigator.mediaDevices) return;
    try{
      const input=await navigator.mediaDevices.getUserMedia({audio:true});
      if(token!==epoch){input.getTracks().forEach(t=>t.stop());return;}
      stream=input;
      tap(ac.createMediaStreamSource(input));
    }catch{if(token===epoch) clear();}
  }
  function play(player,story){
    clear();
    set(story?'reading':'speaking');
    if(ac?.state!=='running') return;
    try {
      const node=ac.createMediaElementSource(player);
      node.connect(ac.destination);
      tap(node);
    }catch{}
  }
  window.studio={clear,play,mic,set,unlock,beat(){pulse=1}};
  window.addEventListener('pagehide',clear);
  const orb=byId('orb'),ctx=orb.querySelector('canvas').getContext('2d'),wave=byId('wave').getContext('2d');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const samples=new Float32Array(1024), bars=new Float32Array(80);
  let strength=0,last=0;
  document.addEventListener('pointermove',e=>{
    if(!reduced.matches && e.pointerType==='mouse') orb.style.translate=((e.clientX/innerWidth-.5)*19)+'px '+((e.clientY/innerHeight-.5)*14)+'px';
  });
  function draw(now){
    requestAnimationFrame(draw);
    if(now-last<(reduced.matches?110:32))return;
    last=now;
    const time=reduced.matches?0:now/1000;
    let peak=0;
    if(analyser)analyser.getFloatTimeDomainData(samples);
    else samples.fill(0);
    wave.clearRect(0,0,640,100);
    for(let i=0;i<80;i++){
      let level=0;
      for(let j=0;j<12;j++)level=Math.max(level,Math.abs(samples[i*12+j]));
      peak=Math.max(peak,level);
      bars[i]=Math.max(bars[i]*.76,Math.min(1,level*3.6));
      const h=4+bars[i]*90;
      wave.fillStyle='rgba(255,218,181,'+(.25+.75*Math.sin(i*Math.PI/80))+')';
      wave.beginPath();wave.roundRect(i*8,50-h/2,4,h,2);wave.fill();
    }
    pulse*=.88;
    strength=.75*strength+.25*Math.min(1,peak*3+pulse*.65);
    const power=reduced.matches?0:strength;
    const t=time*(state==='waiting'?1.9:.68);
    ctx.clearRect(0,0,560,560);
    ctx.save();ctx.translate(280,280);
    const r=207+power*24+5*Math.sin(t*2);
    const glow=ctx.createRadialGradient(-64,-88,8,0,0,r);
    ['#ffd6ab','#fb827c','#a44dab','#4840ae','#151942','#a1ceff'].forEach((color,i)=>glow.addColorStop([0,.25,.55,.8,.96,1][i],color));
    ctx.fillStyle=glow;ctx.beginPath();ctx.arc(0,0,r,0,2*Math.PI);ctx.fill();ctx.clip();
    ctx.globalCompositeOperation='screen';
    ctx.rotate(.35*Math.sin(t)-.34);
    for(let i=0;i<76;i++){
      const k=i/75;
      ctx.strokeStyle=i<34?'#ffbc87':'#8edfff';
      ctx.globalAlpha=.16+.55*Math.pow(Math.sin(k*7+t),8);
      ctx.lineWidth=1.25;
      ctx.beginPath();
      for(let x=-r;x<=r+4;x+=4){
        const u=x/r;
        const y=r*((k-.5)*1.48+(.29+power*.18)*Math.sin(3*u+t+k*4)+.19*Math.cos(5*u-t*1.2-k*3)+.09*Math.sin(7*u+8*k+t));
        ctx.lineTo(x,y);
      }
      ctx.stroke();
    }
    ctx.restore();
    orb.style.setProperty('--glow',String(.45+.5*power));
  }
  requestAnimationFrame(draw);
})();
