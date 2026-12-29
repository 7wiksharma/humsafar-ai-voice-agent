import { scriptedVoice } from './rules.js';
// /try: talk to the Humsafar operator from a phone browser, no Twilio needed.
// Uses the browser's own speech recognition and voices (works best in Chrome on Android).
// The real phone line uses Twilio's voices; this page is for testing the conversation.


export function tryPage(key) {
  const demo = key === null;
  const k = JSON.stringify(String(key || ''));

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Humsafar · test the line</title>
<style>
  :root { --bg:#14110f; --panel:#1f1a16; --ink:#f3e9dc; --dim:#a8998a; --brass:#d4a64a; --caller:#2b3a35; --op:#3a2c22; --alert:#b4452f; }
  * { box-sizing:border-box; -webkit-tap-highlight-color:transparent; }
  body { margin:0; background:var(--bg); color:var(--ink); font:17px/1.5 Georgia, serif; height:100dvh; display:flex; flex-direction:column; overflow:hidden; }
  header { padding:16px 18px 10px; display:flex; align-items:baseline; gap:10px; border-bottom:1px solid #3a322b; }
  h1 { margin:0; font-size:24px; color:var(--brass); letter-spacing:.03em; }
  header small { color:var(--dim); font-style:italic; }
  .lang { margin-left:auto; display:flex; border:1px solid #4a4038; border-radius:20px; overflow:hidden; font:14px system-ui, sans-serif; }
  .lang button { background:none; color:var(--dim); border:0; padding:6px 12px; }
  .lang button.on { background:var(--brass); color:#1a1510; font-weight:600; }
  #feed { flex:1; min-height:0; overflow-y:auto; padding:14px; display:flex; flex-direction:column; gap:10px; }
  .msg { max-width:85%; padding:10px 14px; border-radius:14px; }
  .caller { align-self:flex-end; background:var(--caller); border-bottom-right-radius:4px; }
  .operator { align-self:flex-start; background:var(--op); border-bottom-left-radius:4px; }
  .who { font:11px system-ui, sans-serif; letter-spacing:.08em; text-transform:uppercase; color:var(--dim); margin-bottom:4px; }
  .story { align-self:center; text-align:center; border:1px solid var(--brass); border-radius:10px; padding:12px 18px; background:var(--panel); }
  .story b { color:var(--brass); }
  .note { align-self:center; color:var(--dim); font:13px system-ui, sans-serif; text-align:center; }
  .safety { background:var(--alert); border-radius:10px; padding:10px 14px; font:15px system-ui, sans-serif; }
  footer { padding:12px 14px calc(14px + env(safe-area-inset-bottom)); border-top:1px solid #3a322b; background:var(--panel); }
  #keys { display:none; gap:8px; margin-bottom:10px; }
  #keys button { min-width:0; overflow-wrap:anywhere; flex:1; background:#2a231d; color:var(--ink); border:1px solid #4a4038; border-radius:10px; padding:10px 4px; font:14px system-ui, sans-serif; }
  .row { display:flex; gap:10px; align-items:center; }
  #mic { width:64px; height:64px; border-radius:50%; border:0; background:var(--brass); color:#1a1510; font-size:26px; flex:none; }
  #mic.listening { background:var(--alert); color:#fff; animation:pulse 1.2s infinite; }
  @keyframes pulse { 0%,100% { box-shadow:0 0 0 0 rgba(180,69,47,.6);} 50% { box-shadow:0 0 0 12px rgba(180,69,47,0);} }
  #text { flex:1; background:#2a231d; color:var(--ink); border:1px solid #4a4038; border-radius:22px; padding:12px 16px; font:16px system-ui, sans-serif; }
  #start { width:100%; padding:16px; border:0; border-radius:14px; background:var(--brass); color:#1a1510; font:600 18px system-ui, sans-serif; }
  #status { color:var(--dim); font:13px system-ui, sans-serif; margin-top:8px; text-align:center; min-height:18px; }
  :root{--brass:#ffda9e;--panel:#191935ee;--op:#282440ec;--caller:#364d68;--dim:#e1dbef}
  body{background:linear-gradient(#080b23a3,#080b2399),url(/platform.webp) center/cover}
  header,footer,#feed{width:min(100%,790px);margin:auto}
  header,footer{border:none;background:#0f1126cc}
  header a{color:inherit;text-decoration:none}
  #feed{background:#0c102240}
  .note{padding:12px 16px;background:#0c1026cc;border-radius:16px;font:15px/1.6 system-ui}
  .story{text-align:left}
  #text{min-width:0;background:#242441}
  button{cursor:pointer}
  #mic{width:48px;height:48px}
  #send,#mute{background:none;border:0;color:var(--brass);font-size:15px}
  #keys button{background:#232442}
  .msg{overflow-wrap:anywhere}
  @media(max-width:480px){header small{display:none}#keys{flex-wrap:wrap}#keys button{flex-basis:28%}}
</style>
${demo ? '<link rel="stylesheet" href="/studio.css"><script type="module" src="/studio.js"></script>' : ''}
</head>
<body>
<header>
  <h1><a href="/">‹ Humsafar</a></h1><small>${demo ? 'free browser demo' : 'test line'}</small><button id="mute">Mute</button>
  <div class="lang"><button data-l="hi">हिंदी</button><button data-l="en" class="on">English</button></div>
</header>
<div id="feed"><p class="note">${demo ? 'Try Humsafar without a phone call. Type or tap the mic. Local mode matches stories in this tab. Your browser may use online speech services. No story recording here.' : 'Private browser test. Your messages are visible to the Humsafar team. The browser uses its own voice for scripted stories.'}</p>
${demo ? `<div class="note" id="cloudChoice" hidden>
<label><input id="cloud" type="checkbox"> Enable <strong id="providers"></strong> for this demo</label>
<label><input type="checkbox" id="voiceOnly"> ElevenLabs only (text fallback, except safety and private mode)</label>
<p>18+ only, outside the EEA, UK and Switzerland. Use fictional examples only. Gemini may use messages to improve Google products. ElevenLabs receives narration and operator replies. Free quota only, with browser fallback.</p>
<a style="color:inherit" href="https://elevenlabs.io" target="_blank" rel="noreferrer">Voice by ElevenLabs</a></div>
<div id="mode" class="note" role="status">Local matching · Browser voice</div>` : ''}
</div>
<footer>
  <div id="call"><button id="start">${demo ? 'Start free demo' : 'Call Humsafar'}</button></div>
  <div id="talk" style="display:none">
    ${demo ? '<div id="playback"><select id="extras" aria-label="Raahi activities" style="border:1px solid #ffda9c66;background:#181e35;color:#ffda9c;border-radius:20px;padding:7px;max-width:36%"><option value="">More · और</option><option>Breathing</option><option>Raat ki lori</option><option>Teen shukriya</option><option>Aaj ki shayari</option><option>Exam mode</option><option>Placement mode</option><option>Senior mode</option><option>Normal speed</option><option>Hinglish</option><option>Auto</option><option>Promise</option><option>Mood</option><option>Ghost mode</option><option>Bhool jao</option></select> <button id="talkOnly">Just talk</button> <button id="listenOnly">Just a story</button><button id="cut" hidden>Stop speaking</button><button id="repeat" hidden>Replay narration</button></div>' : ''}
    <div id="keys"><button data-d="1">1 · another story</button><button data-d="2">2 · my story</button><button data-d="3">3 · other side</button><button data-d="4">4 · later</button><button data-d="5">5 · Practice</button><button data-d="6">6 · Last thought</button><button data-d="9" hidden>9 · Back</button><button data-d="0">0 · goodbye</button></div>
    <div class="row"><button id="mic" aria-label="Speak">🎙</button><input id="text" placeholder="…or type here" aria-label="Message" maxlength="1000" enterkeyhint="send"><button id="send">Send</button></div>
  </div>
  <div id="status"></div>
</footer>
<script>
const fixed = ${JSON.stringify(scriptedVoice)};
${demo ? `let operator, stories;
const cloud = document.getElementById('cloud');
const mode = document.getElementById('mode');
let available = {}, pendingVoice;
fetch('/web-ai/availability').then(r => r.json()).then(flags => {
  available = flags;
  if (flags.gemini || flags.voice) {
    document.getElementById('providers').textContent = [flags.gemini && 'Gemini',flags.voice && 'ElevenLabs'].filter(Boolean).join(' + ');
    document.getElementById('cloudChoice').hidden = false;
  }
}).catch(()=>{});
async function requestAI(route,body) {
  if (!cloud.checked) return {};
  try {
    const result = await fetch('/web-ai/'+route,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:AbortSignal.timeout(16500)});
    if (result.ok) return await result.json();
  } catch {}
  return {reason:"network or request limit"};
}
async function localTurn(body) {
  pendingVoice = null;
  if(typeof mode!=='undefined')mode.textContent='Local matching';
  cloud.disabled = true;
  if (!operator) {
    const [{createOperator}, {mockDecide}, library] = await Promise.all([
      import('/demo-lib/operator.js'), import('/demo-lib/rules.js'),
      fetch('/demo-library.json').then(r => r.json())
    ]);
    stories = library;
    operator = createOperator({stories,allowRecording:false,brain:{async decide(ctx) {
      const local = mockDecide(ctx);
      if (!['listening','talking'].includes(ctx.stage) || !cloud.checked || !available.gemini) return local;
      const messages = ctx.history.filter(h=>h.role==='caller').slice(-2).map(h=>h.text);
      const talking = ctx.stage==='talking';
      const prior=ctx.history.slice(0,-1).findLast(h=>h.role==='operator' && !h.invitation);
      const previousReply = talking && ctx.turn > 0 && messages.length===2 && prior?.text?.length<=300 ? prior.text : undefined;
      pendingVoice = await requestAI('reply',{messages,lang:ctx.lang,talking,previousReply,hinglish:operator.state.language==='mix',read:!muted,consent:true});
      mode.textContent = pendingVoice.decision ? 'Gemini' : 'Local matching';
      return pendingVoice.decision || local;
    }}});
    operator.state.lang = lang;
  }
  const actions = body.digit ? operator.handleDtmf(body.digit) : await operator.handleUtterance(body.text,lang);
  for (const a of actions) if (a.storyId) a.title = stories.find(s => s.id === a.storyId)?.title;
  if (pendingVoice?.decision && pendingVoice.reply !== actions[0]?.text) mode.textContent='Local matching';
  if (pendingVoice?.reply && pendingVoice.reply === actions[0]?.text) {
    actions[0].audio = pendingVoice.audio;
    actions[0].reason = pendingVoice.reason;
  }
  return { actions:actions.filter(a=>!a.phoneMenu), stage:operator.state.stage, lang:operator.state.lang,
    locked:operator.state.language, mood:operator.state.mood, ghost:operator.state.ghost,slow:operator.state.slow };
}` : 'const KEY = ' + k + ';'}
let muted = false, finishVoice;
// A cancelled turn must not speak its pending audio or the next menu.
let generation=0, lastStory=null;
const cut=document.getElementById('cut'), repeat=document.getElementById('repeat');
function controls(playing){
  if(!cut)return;
  cut.hidden=!playing;
  repeat.hidden=playing || !lastStory || muted || ended;
}
function takeTurn(){
  if(busy && (!cut || cut.hidden)) return false;
  generation++;
  interrupt();
  busy=false;
  controls(false);
  status('');
  return true;
}
// Fetch short prompts before the exercise so network delays never extend a hold.
async function prepareBreath(actions,token){
  if(muted || privateSession || typeof cloud==='undefined' || !cloud.checked || !available.voice)return;
  status('Preparing voice…');
  for(const a of actions){
    if(!a.webCue || token!==generation || muted)return;
    const key=Object.keys(fixed).find(k=>fixed[k]===a.webCue);
    const result=key ? await requestAI('fixed',{key,consent:true}) : {};
    if(!result.audio){
      for(const cue of actions)cue.reason=result.reason || 'local line';
      break;
    }
    a.audio=result.audio;
  }
  if(token===generation)status('');
}
function quiet(ms,token){
  return new Promise(resolve=>{
    if(muted || token!==generation || ms<=0)return resolve();
    const timer=setTimeout(done,ms);
    function done(){
      clearTimeout(timer);
      if(finishVoice===done)finishVoice=null;
      resolve();
    }
    finishVoice=done;
  });
}
async function narrate(a,l,token=generation) {
  if (muted) return;
  let audio = a.audio, reason=a.reason;
  const enabled = !privateSession && typeof cloud !== 'undefined' && cloud.checked && available.voice;
  const key = Object.keys(fixed).find(k=>fixed[k]===a.text);
  if (enabled && !audio && !reason && (a.storyId || key || a.reflectionId || a.sceneIntroId)) {
    status('Preparing voice…');
    const result = a.storyId
      ? await requestAI('story',{id:a.storyId,scene:a.scene})
      : await requestAI('fixed',{key,reflection:a.reflectionId,intro:a.sceneIntroId,scene:a.sceneName,consent:true});
    if(token!==generation)return;
    audio=result.audio;reason=result.reason;
    if(audio) a.audio=audio;
    status('');
  }
  if (muted || token!==generation) return;
  const label = source=>{
    if(typeof mode !== 'undefined') mode.textContent=mode.textContent.split(' · ')[0]+' · '+source;
  };
  const strict=typeof cloud!=='undefined' && cloud.checked && !privateSession &&
    document.getElementById('voiceOnly')?.checked && operator?.state.stage!=='safety';
  if(!audio){
    const why=privateSession?'private mode':typeof cloud==='undefined'?'':!cloud.checked?'cloud off':
      !available.voice?'ElevenLabs unavailable':reason || 'local line';
    if(strict){label('Text only ('+why+')');return;}
    label('Browser voice'+(why?' ('+why+')':''));
  }
  if (audio) {
    const played = await new Promise(resolve=>{
      const player = new Audio('data:audio/mpeg;base64,'+audio);
      window.studio?.play(player,!!a.storyId);
      const timeout = setTimeout(()=>done(false),180000);
      const stop = ()=>done(true);
      let finished=false;
      function done(ok) {
        if(finished)return;
        finished=true;
        clearTimeout(timeout);
        if (finishVoice===stop) finishVoice=null;
        player.pause();
        window.studio?.clear();
        resolve(ok);
      }
      finishVoice=stop;
      if(a.slow || slowMode)player.playbackRate=0.92;
      player.onplaying=()=>{ if(token===generation)label('ElevenLabs'); };
      player.onended=stop;
      player.onerror=()=>done(false);
      player.play().catch(()=>done(false));
    });
    if (played || muted || token!==generation) return;
    if(strict){label('Text only · playback blocked');return;}
    label('Browser voice (playback blocked)');
  }
  try { await speak(a.text,l,!!a.storyId,a.slow || slowMode); }
  catch { label('Text only (voice unavailable)'); }
  finally { if(token===generation)window.studio?.clear(); }
}
function interrupt() {
  window.speechSynthesis?.cancel();
  finishVoice?.();
}
document.getElementById('mute').onclick = e => {
  muted = !muted;
  window.studio?.mute(muted);
  e.target.textContent = muted ? 'Unmute' : 'Mute';
  if (muted) { interrupt(); if(typeof mode!=='undefined')mode.textContent=mode.textContent.split(' · ')[0]+' · Muted'; }
  if(!busy) controls(false);
};
window.addEventListener('pagehide', () => { muted=true; interrupt(); rec?.abort(); });

const session = Math.random().toString(36).slice(2);
let privateSession=false, slowMode=false;
let lang = 'en', busy = false, ended = false;
const feed = document.getElementById('feed'), statusEl = document.getElementById('status');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const add = (html) => { feed.insertAdjacentHTML('beforeend', html); feed.scrollTop = feed.scrollHeight; };
const status = (t) => { statusEl.textContent = t || ''; };

document.querySelectorAll('.lang button').forEach((b) => b.onclick = () => {
  if(rec) stopListening();
  lang = b.dataset.l;
  ${demo ? 'if (operator) {operator.state.lang = lang;operator.state.language="";}' : ''}
  if(cut)document.getElementById('talkOnly').textContent=lang==='hi'?'बस बात करें':'Just talk';
  if(cut)document.getElementById('listenOnly').textContent=lang==='hi'?'बस कहानी सुनाओ':'Just a story';
  document.querySelectorAll('.lang button').forEach((x) => x.classList.toggle('on', x === b));
});

// ---- speaking ----
// Pick the most natural voice the phone or browser has. Edge's "Online (Natural)" voices
// and Google's network voices sound far less robotic than the default offline ones.
function voiceScore(v) {
  const n = v.name.toLowerCase();
  let s = 0;
  if (n.includes('natural')) s += 4;
  if (n.includes('neural') || n.includes('wavenet')) s += 3;
  if (n.includes('online')) s += 2;
  if (n.includes('google')) s += 2;
  if (!v.localService) s += 1;
  return s;
}
function pickVoice(l) {
  const candidates=speechSynthesis.getVoices().filter(v=>
    v.lang.toLowerCase().split(/[-_]/)[0]===l && (!privateSession || v.localService));
  const rank=v=>voiceScore(v)+(/[-_]in$/i.test(v.lang)?2:0);
  return candidates.sort((a,b)=>rank(b)-rank(a))[0] || null;
}
function speak(text, l, story=false,slow=false) {
  return new Promise((resolve) => {
    if (muted || !('speechSynthesis' in window)) return resolve();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice(l); if (v) u.voice = v;
    u.lang = v?.lang || (l === 'hi' ? 'hi-IN' : 'en-IN');
    u.rate = slow ? 0.86 : story ? 0.92 : 0.96;
    u.onstart = () => { if(finishVoice===done) window.studio?.set(story?'reading':'speaking'); };
    u.onboundary = () => window.studio?.beat();
    const timer = setTimeout(() => { if (finishVoice === done) interrupt(); }, Math.max(8000,text.length*180));
    function done() { clearTimeout(timer); if (finishVoice === done) finishVoice=null; resolve(); }
    finishVoice = done;
    u.onend = u.onerror = done;
    try { speechSynthesis.speak(u); }
    catch (err) { clearTimeout(timer); finishVoice=null; throw err; }
  });
}
function playAudio(url) {
  return new Promise((resolve) => { const a = new Audio(url); a.onended = a.onerror = () => resolve(); a.play().catch(() => resolve()); });
}
const isHindiText = (t) => /[\\u0900-\\u097F]/.test(t);

// ---- listening ----
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null;
function listen() {
  if (!SR || ended) { status(SR ? '' : 'Voice input is not supported in this browser. Type instead, or use Chrome.'); return; }
  const active = rec = new SR();
  rec.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
  active.continuous = true;
  active.interimResults = true;
  active.maxAlternatives = 1;
  const mic = document.getElementById('mic'), input=document.getElementById('text');
  const prefix=(input.value || '').trim();
  mic.classList.add('listening');
  mic.textContent='■';
  mic.setAttribute('aria-label','Stop listening');
  status('Starting microphone…');
  active.onstart=()=>{
    if(rec!==active)return;
    status('Listening… Pause anytime. Tap ■ to edit or Send to reply.');
    window.studio?.mic();
  };
  active.onresult = e => {
    if(rec!==active)return;
    // The browser replaces interim hypotheses in this cumulative list.
    const words=Array.from(e.results,r=>r[0]?.transcript?.trim()).filter(Boolean);
    const draft=[prefix,...words].filter(Boolean).join(' ');
    input.value=draft.slice(0,1000);
    input.scrollLeft=input.scrollWidth;
    if(draft.length>=1000){stopListening();status('Message limit reached. Review before sending.');}
  };
  active.onerror=e=>{
    if(rec!==active)return;
    stopListening();
    status(e.error==='not-allowed'?'Allow microphone access or type instead.':
      e.error==='no-speech'?'No speech detected. Tap the mic to retry.':'Microphone stopped. Check your text or try again.');
  };
  active.onend=()=>{
    if(rec!==active)return;
    stopListening(false);
    status(input.value?.trim()?'Check your words, then tap Send.':'No speech detected. Tap the mic to retry.');
  };
  try { active.start(); } catch { stopListening();status('Mic could not start. Try again or type.'); }
}
function stopListening(abort=true){
  const active=rec;
  rec=null;
  if(abort)active?.abort();
  const mic=document.getElementById('mic');
  mic.classList.remove('listening');
  mic.textContent='🎙';
  mic.setAttribute('aria-label','Speak');
  window.studio?.clear();
}
document.getElementById('text').oninput=()=>{
  if(rec){stopListening();status('Mic off. Review and tap Send.');}
};
window.addEventListener('pagehide',()=>{if(rec)stopListening();});

// ---- talking to the operator ----
async function send(body) {
  if (busy || ended) return;
  const token=++generation;
  busy = true; window.studio?.clear(); window.studio?.set('waiting'); status('…');
  if (!privateSession && body.text) add('<div class="msg caller"><div class="who">You</div>' + esc(body.text) + '</div>');
  if (!privateSession && body.digit) add('<div class="note">pressed ' + esc(body.digit) + '</div>');
  let data;
  try {
${demo ? '    data = await localTurn(body);' : `    const r = await fetch('/api/try?key=' + encodeURIComponent(KEY), { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({ session, lang, ...body }) });
    if (r.status === 429) { status('Too many turns this hour. Please try again later.'); busy = false; return; }
    if (!r.ok) throw new Error('HTTP ' + r.status);
    data = await r.json();
`}
  } catch (e) { window.studio?.clear(); status('Could not reach the line (' + e.message + '). The server may be waking up, try again in a minute.'); busy = false; return; }
  window.studio?.clear(); status('');
  if(data.actions.some(a=>a.clear)){
    feed.replaceChildren();lastStory=null;document.getElementById('text').value='';
  }
  if(data.locked){
    lang=data.lang;
    document.querySelectorAll('.lang button').forEach(b=>b.classList.toggle('on',b.dataset.l===lang));
    if(cut){
      document.getElementById('talkOnly').textContent=lang==='hi'?'बस बात करें':'Just talk';
      document.getElementById('listenOnly').textContent=lang==='hi'?'बस कहानी सुनाओ':'Just a story';
    }
  }
  privateSession=!!data.ghost;
  slowMode=!!data.slow;
  if(cut && privateSession){
    cloud.checked=false;
    mode.textContent='Ghost · Browser voice';
  }
  if(cut && muted)mode.textContent=mode.textContent.split(' · ')[0]+' · Muted';
  if(cut)document.getElementById('extras').hidden=['ended','practice'].includes(data.stage);
  const rating=data.actions.some(a=>a.moodPrompt);
  if(data.mood?.length && !privateSession && data.actions.some(a=>a.moodScore)){
    const scores=data.mood;
    const points=scores.map((v,i)=>[12+i*236/Math.max(1,scores.length-1),94-v*16]);
    add('<figure style="margin:12px 0;padding:12px;background:#17223e;border-radius:16px"><figcaption>My mood · self-rated 1–5 · '+scores.join(' → ')+'</figcaption><svg aria-label="Self-rated mood timeline" role="img" viewBox="0 0 260 94" style="width:100%;max-width:340px"><polyline fill="none" stroke="#f7c985" stroke-width="2" points="'+points.map(p=>p.join(',')).join(' ')+'"/>'+points.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="4" fill="#f7c985"/>').join('')+'</svg></figure>');
  }
  window.studio?.journey(data.stage,data.actions);
  if(cut){
    document.getElementById('listenOnly').hidden=rating || !['listening','talking'].includes(data.stage);
    document.getElementById('talkOnly').hidden=!['listening','after_story'].includes(data.stage);
  }
  const practicing = data.stage === 'practice';
  const canPlay = data.stage === 'after_story' && !data.actions.some(a=>a.exhausted);
  const keys = document.getElementById('keys');
  for (const button of document.querySelectorAll('#keys button')) {
    const d = button.dataset.d;
    if(rating){
      button.hidden=!['1','2','3','4','5','9'].includes(d);
      button.textContent=d==='9'?(data.lang==='hi'?'वापस':'Cancel'):d;
      continue;
    }
    button.hidden = practicing ? !['0','9'].includes(d) : d==='9' || ((privateSession || cut) && d==='2');
    const defaults={'0':'goodbye','1':'another story','2':'my story','3':'other side','4':'later'};
    if(defaults[d])button.textContent=d+' · '+defaults[d];
    const labels = data.lang==='hi' ? {'5':'पहली लाइन','6':'आख़िरी बात','9':'वापस'} : {'5':'Practice','6':'Last thought','9':'Back'};
    if(labels[d]) button.textContent=d+' · '+labels[d];
  }
  keys.style.display = canPlay || practicing || rating ? 'flex' : 'none';
  if(!canPlay && !practicing) lastStory=null;
  // Keep terminal and safety messages out of the replay queue.
  if(canPlay){
    const scene=data.actions.find(a=>a.storyId && a.type==='say');
    if(scene)lastStory=null;
    document.getElementById('keys').style.display='flex';
  }
  // Permit interruption even on ordinary spoken answers. An interrupted
  // goodbye must still end the session, so it isn't a new-turn window.
  controls(!ended && data.stage!=='ended' && !muted);
  if(data.actions[0]?.webCue)await prepareBreath(data.actions,token);
  let previous;
  for (const a of data.actions) {
    if(token!==generation)return;
    // Leave space between a bridge, a story and its reflection. The breathing
    // clock and bedtime script already provide their own pauses.
    if(previous?.type==='say' && a.type==='say' && !previous.webCue &&
       previous.pauseMs===undefined && !muted && window.studio){
      await quiet(previous.storyId?650:320,token);
      if(token!==generation)return;
    }
    previous=a;
    if (a.type === 'say' && a.storyId) {
      if(canPlay)lastStory=a;
      add('<div class="story"><div class="who">Connecting a voice</div><b>' + esc(a.title) + '</b><div class="who" style="margin-top:4px">' + (a.scene === 'otherSide' ? 'The other side' : a.scene === 'later' ? 'A little later' : 'Story') + '</div><p>' + esc(a.text) + '</p></div>');
      await narrate(a, a.lang);
    } else if (a.type === 'say') {
      // Browser controls are already visible. Let Raahi's closing thought land.
      const spoken = a.webCue ? {...a,text:a.webCue} : a.reflection && cut ? {...a,text:a.reflection} : a;
      add('<div class="msg operator"><div class="who">Raahi</div>' + esc(spoken.text) + '</div>');
      const until=Date.now()+(a.phaseMs || 0);
      const showTime=()=>status(spoken.text+' · '+Math.ceil(Math.max(0,until-Date.now())/1000));
      let ticker;
      if(a.phaseMs && !muted){
        showTime();
        ticker=setInterval(()=>{if(token===generation && !muted)showTime();},250);
      }
      try{
        await narrate(spoken, isHindiText(spoken.text) ? 'hi' : (a.lang || data.lang),token);
        if(a.phaseMs)await quiet(until-Date.now(),token);
        if(a.pauseMs)await quiet(a.pauseMs,token);
      }finally{
        if(ticker)clearInterval(ticker);
        if(a.phaseMs && token===generation)status('');
      }
    } else if (a.type === 'play') {
      add('<div class="story"><div class="who">Connecting a voice</div><b>' + esc(a.title) + '</b><div class="who" style="margin-top:4px">recording</div></div>');
      await playAudio(a.url);
    } else if (a.type === 'end') {
      ended = true;
      add('<div class="note">' + (a.handoff.action === 'record' ? '— on a real call, recording would start here —' : '— session ended —') + '</div>');
    }
  }
  if(token!==generation)return;
  controls(false);
  if (data.stage === 'safety') add('<div class="safety">Safety mode: stories paused, helpline given.</div>');
  keys.style.display = (canPlay || practicing || rating) && !ended ? 'flex' : 'none';
  const current=feed.querySelector('.story');
  if(current && data.stage==='after_story' && !data.actions.some(a=>a.reflection) && data.actions.some(a=>a.storyId)) {
    const storiesShown=feed.querySelectorAll('.story');
    storiesShown[storiesShown.length-1].scrollIntoView({block:'start'});
  } else feed.scrollTop = feed.scrollHeight;
  busy = false;
  if (ended) { document.getElementById('talk').style.display = 'none'; document.getElementById('call').style.display = ''; document.getElementById('start').textContent = 'Start again'; }
  else if(rating) status(data.lang==='hi'?'एक से पाँच चुनें या बोलें।':'Choose or say a number from 1 to 5.');
  else if(practicing) status(data.lang==='hi'?'अपनी पहली लाइन बोलें या लिखें।':'Say or type your opening line.');
  else status('Type a reply or tap the mic.');
}

document.getElementById('start').onclick = async () => {
  if (ended) return location.reload();
  if (muted && typeof mode!=='undefined') mode.textContent='Local matching · Muted';
  if (typeof cloud !== 'undefined') cloud.disabled=true;
  document.getElementById('call').style.display = 'none';
  document.getElementById('talk').style.display = '';
  const hello = lang === 'hi' ? fixed.greetingHi : fixed.greetingEn;
  add('<div class="msg operator"><div class="who">Raahi</div>' + esc(hello) + '</div>');
  const token=++generation;
  busy=true;
  controls(true);
  try { await narrate({text:hello},lang,token); }
  finally { if(token===generation){busy=false;controls(false);} }
};
document.getElementById('mic').onclick = () => {
  if (!takeTurn()) { status('Waiting for the operator…'); return; }
  if (rec) {stopListening();status('Mic off. Review and tap Send.');return;}
  listen();
};
document.getElementById('send').onclick = () => {
  const input = document.getElementById('text');
  if (!input.value.trim()){if(rec)status('Waiting for speech…');return;}
  if (!takeTurn()) return;
  stopListening();
  window.studio?.unlock();
  send({text:input.value.trim()});
  input.value='';
};
document.getElementById('keys').onclick = (e) => { const d = e.target.dataset?.d; if (d) { if(!takeTurn())return; stopListening(); send({ digit: d }); } };
if(cut){
  document.getElementById('extras').onchange=e=>{
    const text=e.target.value;e.target.value='';
    if(!text||!takeTurn())return;
    stopListening();send({text});
  };
  document.getElementById('talkOnly').onclick=()=>{
    if(!takeTurn())return;
    stopListening();
    send({text:(operator?.state.lang || lang)==='hi'?'बस बात करनी है':'Just talk'});
  };
  document.getElementById('listenOnly').onclick=()=>{
    if(!takeTurn())return;
    stopListening();
    send({text:(operator?.state.lang || lang)==='hi'?'बस कहानी सुनाओ':'Just a story'});
  };
  cut.onclick=()=>{ if(takeTurn()) status('Stopped. Speak, type or choose a chapter.'); };
  repeat.onclick=async()=>{
    if(!lastStory || muted || busy || ended)return;
    stopListening();
    window.studio?.unlock();
    const token=++generation;
    busy=true;
    controls(true);
    await narrate(lastStory,lastStory.lang,token);
    if(token!==generation)return;
    busy=false;
    controls(false);
    status('Type a reply or tap the mic.');
  };
}
document.getElementById('text').onkeydown = (e) => {
  if (e.key === 'Enter') document.getElementById('send').click();

};
</script>
</body>
</html>`;
}
