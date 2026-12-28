import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tryPage} from '../src/try.js';

// Render the actual inline demo script with simulated DOM, audio and cloud responses.
function playback() {
  const elements={}, played=[];
  const keys='12345690'.split('').map(d=>({dataset:{d}}));
  const document={
    getElementById:id=>elements[id] ||= {style:{},textContent:'',hidden:true,classList:{remove(){}},insertAdjacentHTML(){},querySelector(){return null}},
    querySelectorAll:q=>q==="#keys button"?keys:[],
  };
  const window={addEventListener(){}};
  const fetch=async()=>({json:async()=>({voice:true})});
  class Audio {
    play(){played.push(this);return Promise.resolve();}
    pause(){this.paused=true;}
  }
  const script=tryPage(null).split('<script>')[1].split('</script>')[0];
  const run=new Function('window','document','fetch','Audio',script+
    ';return {send, setup(turn,request){localTurn=turn;requestAI=request;cloud.checked=true;available.voice=true}};');
  return {...run(window,document,fetch,Audio),elements,played,keys};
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
