import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tryPage} from '../src/try.js';

// Render the actual inline demo script with simulated DOM, audio and cloud responses.
function playback() {
  const elements={}, played=[];
  const keys='12345690'.split('').map(d=>({dataset:{d}}));
  const document={
    getElementById:id=>elements[id] ||= {style:{},textContent:'',hidden:true,setAttribute(){},classList:{add(){},remove(){}},html:'',insertAdjacentHTML(_,markup){this.html+=markup;},replaceChildren(){this.html='';},querySelector(){return null}},
    querySelectorAll:q=>q==="#keys button"?keys:[],
  };
  const window={addEventListener(){},SpeechRecognition:class {start(){window.active=this;this.onstart();} abort(){this.aborted=true;}}};
  const fetch=async()=>({json:async()=>({voice:true})});
  class Audio {
    play(){played.push(this);return Promise.resolve();}
    pause(){this.paused=true;}
  }
  const script=tryPage(null).split('<script>')[1].split('</script>')[0];
  const run=new Function('window','document','fetch','Audio',script+
    ';return {send, attach(op){operator=op;stories=[];muted=true;}, setup(turn,request){localTurn=turn;requestAI=request;cloud.checked=true;available.voice=true}};');
  return {window,...run(window,document,fetch,Audio),elements,played,keys};
}
const story=async()=>({stage:'after_story',actions:[
  {type:'say',storyId:'en-11',text:'One plate',lang:'en'},
  {type:'say',text:'menu',audio:'bWVudQ=='},
]});
const tick=()=>new Promise(r=>setImmediate(r));

test('interrupt cancels the menu and replay uses the same audio without another request',async()=>{
  const {setup,send,elements,played}=playback();
  let requests=0;
  setup(story,async()=>{requests++;return {audio:'YXVkaW8='}});
  const first=send({text:'home'});
  await tick();
  assert.equal(elements.cut.hidden,false);
  elements.cut.onclick();
  await first;
  assert.equal(played.length,1);
  assert.equal(played[0].paused,true);
  assert.equal(elements.repeat.hidden,false);
  const replay=elements.repeat.onclick();
  assert.equal(played.length,2);
  played[1].onended();
  await replay;
  assert.equal(requests,1);
});

test('late narration cannot start after stop and a safety turn',async()=>{
  const {setup,send,elements,played}=playback();
  const pending=Promise.withResolvers();
  setup(story,()=>pending.promise);
  const first=send({text:'home'});
  await tick();
  elements.cut.onclick();
  setup(async()=>({stage:'safety',actions:[]}));
  await send({text:'safety fixture'});
  pending.resolve({audio:'YXVkaW8='});
  await first;
  assert.equal(played.length,0);
  assert.equal(elements.repeat.hidden,true);
  assert.equal(elements.keys.style.display,'none');
});

test('operator badge tracks playback then reports browser fallback on the next turn', async()=>{
  const {setup,send,elements,played}=playback();
  setup(async()=>({stage:'talking',actions:[{type:'say',text:'Hello',audio:'abc',lang:'en'}]}));
  const turn=send({text:'hello'});
  await tick();
  played[0].onplaying();
  assert.match(elements.mode.textContent,/ElevenLabs/);
  played[0].onended();await turn;
  setup(async()=>({stage:'talking',actions:[{type:'say',text:'Next',reason:'free quota guard',lang:'en'}]}));
  await send({text:'more'});
  assert.match(elements.mode.textContent,/Browser voice.*free quota guard/);
  assert.doesNotMatch(elements.mode.textContent,/ElevenLabs/);
});

test('mood keypad displays only rating and cancel, then restores the story controls',async()=>{
  const {setup,send,elements,keys}=playback();
  setup(async()=>({stage:'talking',actions:[{type:'say',text:'Rate',moodPrompt:true}]}));
  await send({text:'Mood'});
  assert.deepEqual(keys.filter(k=>!k.hidden).map(k=>k.textContent),['1','2','3','4','5','Cancel']);
  assert.equal(elements.keys.style.display,'flex');
  assert.ok(elements.listenOnly.hidden);
  setup(async()=>({stage:'talking',mood:[2],actions:[{type:'say',text:'Thanks',moodScore:2}]}));
  await send({digit:'2'});
  assert.equal(elements.keys.style.display,'none');
  setup(async()=>({stage:'after_story',actions:[]}));
  await send({text:'Just a story'});
  assert.match(keys[4].textContent,/Practice/);
});

test('stop during a quiet interval cancels the remaining bedtime lines',async()=>{
  const {setup,send,elements,played}=playback();
  setup(async()=>({stage:'talking',actions:['first','next'].map(text=>({
    type:'say',slow:true,text,audio:'YXVkaW8=',pauseMs:1200
  }))}));
  const turn=send({text:'lori'});
  await tick();
  assert.equal(played[0].playbackRate,0.92);
  played[0].onended();
  await tick();
  elements.cut.onclick();
  await turn;
  assert.equal(played.length,1);
});

test('real local turns survive Ghost mode and Bhool jao without leaking old text',async()=>{
  const {createOperator}=await import('../src/operator.js');
  const {mockDecide}=await import('../src/rules.js');
  const {send,attach,elements}=playback();
  const operator=createOperator({stories:[],brain:{decide:mockDecide}});
  attach(operator);
  await send({text:'Just talk'});
  await send({text:'Mood'});
  await send({digit:'4'});
  assert.match(elements.feed.html,/self-rated/);
  await send({text:'Bhool jao'});
  assert.doesNotMatch(elements.feed.html,/Just talk|self-rated/);
  assert.deepEqual(operator.state.mood,[]);
  await send({text:'Ghost mode'});
  assert.equal(elements.cloud.checked,false);
  await send({text:'an unusual private sentence'});
  assert.doesNotMatch(elements.feed.html,/unusual private sentence/);
  await send({text:'Mood'});
  assert.ok(elements.feed.html.includes('Press one'));
  assert.ok(operator.state.ghost);
});

test('ordinary answers can be interrupted and browser demo never offers recording',async()=>{
  const {setup,send,elements,played,keys}=playback();
  setup(async()=>({stage:'talking',actions:[{type:'say',text:'hello',audio:'aGVsbG8='}]}));
  const reply=send({text:'Just talk'});
  await tick();
  assert.equal(elements.cut.hidden,false);
  elements.cut.onclick();
  await reply;
  assert.ok(played[0].paused);
  setup(async()=>({stage:'after_story',actions:[]}));
  await send({text:'Just a story'});
  assert.ok(keys.find(k=>k.dataset.d==='2').hidden);
});

test('browser boot, story, rehearsal and Ghost mode use the correct services',async()=>{
  const {readFileSync}=await import('node:fs');
  const library=JSON.parse(readFileSync(new URL('../data/stories.json',import.meta.url)));
  const modules=[await import('../src/operator.js'),await import('../src/rules.js')];
  const script=tryPage(null).split('<script>')[1].split('</script>')[0]
    .replace("import('/demo-lib/operator.js')","modules[0]")
    .replace("import('/demo-lib/rules.js')","modules[1]");
  const calls=[];
  const fetch=async(url,options)=>{
    if(url==='/web-ai/availability')return {json:async()=>({gemini:true,voice:true})};
    if(url==='/demo-library.json')return {json:async()=>library};
    calls.push([url,JSON.parse(options.body)]);
    return {ok:true,json:async()=>({decision:null,audio:null})};
  };
  const elements={};
  const document={
    getElementById:id=>elements[id] ||= {style:{},textContent:'',hidden:true,checked:id==='cloud',
      insertAdjacentHTML(){},replaceChildren(){},querySelector(){return null}},
    querySelectorAll:()=>[]
  };
  const {send,state}=new Function('modules','window','document','fetch',script+
    ';return {send,state:()=>operator.state}')(modules,{addEventListener(){}},document,fetch);
  await tick();
  await elements.start.onclick();
  await send({text:'Just talk'});
  assert.equal(state().stage,'talking');
  assert.ok(calls.some(([url])=>url==='/web-ai/reply'));
  await send({text:'Just a story'});
  assert.equal(state().stage,'after_story');
  assert.ok(calls.some(([url])=>url==='/web-ai/story'));
  await send({digit:'5'});
  assert.match(calls.at(-1)[1].key,/^opening_/);
  const count=calls.length;
  await send({text:'A private practice sentence'});
  assert.ok(!JSON.stringify(calls).includes('private practice'));
  await send({text:'Ghost mode'});
  await send({text:'Just talk'});
  await send({text:'Just a story'});
  assert.equal(state().stage,'after_story');
  assert.equal(state().ghost,true);
  assert.equal(calls.length,count);
});

test('breath phases advance on the timer with no network calls during the hold',async t=>{
  t.mock.timers.enable({apis:['Date','setTimeout','setInterval'],now:10000});
  const {setup,send,elements}=playback();
  const {companion}=await import('../src/companion.js');
  const actions=companion({lang:'en'}).route('Breathing');
  const requested=[];
  setup(async()=>({stage:'talking',actions}),async(route,{key})=>{
    requested.push(key);
    return {reason:'free quota guard'};
  });
  const turn=send({text:'Breathing'});
  await tick();
  assert.match(elements.status.textContent,/Breathe in.*4$/);
  t.mock.timers.tick(4000);await tick();
  assert.match(elements.status.textContent,/Hold.*7$/);
  t.mock.timers.tick(7000);await tick();
  assert.match(elements.status.textContent,/out.*8$/);
  t.mock.timers.tick(8000);await turn;
  assert.equal(elements.cut.hidden,true);
  assert.deepEqual(requested,['evening_en0']);
});

test('browser fallback prefers natural voices in the requested language',()=>{
  const script=tryPage(null).split('<script>')[1].split('</script>')[0];
  const voices=[
    {lang:'en-IN',name:'Standard',localService:true},
    {lang:'en-US',name:'Natural Online',localService:false},
    {lang:'hi_IN',name:'Hindi',localService:true}
  ];
  const choose=new Function('speechSynthesis','privateSession',script.slice(script.indexOf('function voiceScore'),script.indexOf('function speak('))+';return pickVoice');
  const synth={getVoices:()=>voices};
  assert.equal(choose(synth,false)('en'),voices[1]);
  assert.equal(choose(synth,false)('hi'),voices[2]);
  assert.equal(choose(synth,true)('en'),voices[0]);
});

test('ElevenLabs-only mode labels text fallback instead of swapping voices',async()=>{
  const {setup,send,elements,played}=playback();
  elements.voiceOnly={checked:true};
  setup(async()=>({stage:'talking',actions:[{type:'say',text:'A line',reason:'free quota guard'}]}));
  await send({text:'test'});
  assert.match(elements.mode.textContent,/Text only.*free quota guard/);
  assert.equal(played.length,0);
  assert.match(elements.feed.html,/A line/);
});

test('mic combines phrases across pauses and only sends the reviewed draft once',async()=>{
  const {window,elements,setup}=playback();
  const turns=[];
  setup(async body=>{turns.push(body.text);return {stage:'talking',actions:[]};});
  elements.mic.onclick();
  const mic=window.active;
  assert.ok(mic.continuous && mic.interimResults);
  const results=(...words)=>mic.onresult({results:words.map(transcript=>[{transcript}])});
  results('my');
  results('my marks','are');
  results('my marks','are 58%');
  mic.onend();
  assert.equal(elements.text.value,'my marks are 58%');
  assert.deepEqual(turns,[]);
  elements.mic.onclick();
  window.active.onresult({results:[[{transcript:'and hers 94%'}]]});
  elements.mic.onclick();
  results('stale');
  elements.send.onclick();
  await tick();
  assert.deepEqual(turns,['my marks are 58% and hers 94%']);
});
test('manual edits survive late microphone results and silence sends nothing',()=>{
  const {window,elements}=playback();
  elements.mic.onclick();
  window.active.onerror({error:'no-speech'});
  assert.match(elements.status.textContent,/No speech/);
  elements.mic.onclick();
  elements.text.value='corrected';
  elements.text.oninput();
  assert.equal(window.active.aborted,true);
  window.active.onresult({results:[[{transcript:'noise'}]]});
  assert.equal(elements.text.value,'corrected');
});
