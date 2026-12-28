import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tryPage} from '../src/try.js';

// Render the actual inline demo script with simulated DOM, audio and cloud responses.
function playback() {
  const elements={}, played=[];
  const document={
    getElementById:id=>elements[id] ||= {style:{},textContent:'',hidden:true,classList:{remove(){}},insertAdjacentHTML(){},querySelector(){return null}},
    querySelectorAll:()=>[],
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
  return {...run(window,document,fetch,Audio),elements,played};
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
