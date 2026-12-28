import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createOperator} from '../src/operator.js';
import {mockDecide} from '../src/rules.js';
import {outreach} from '../src/outreach.js';
import {tryPage} from '../src/try.js';
import {loadConfig} from '../src/config.js';
const stories=JSON.parse(readFileSync(new URL('../data/stories.json',import.meta.url)));
const op=(opts={})=>createOperator({stories,brain:{decide:mockDecide},...opts});

test('opening keypad and post-story keypad remain distinct',()=>{
  const a=op();
  assert.equal(a.handleDtmf('1')[0].type,'say');
  assert.equal(a.state.stage,'talking');
  assert.ok(a.handleDtmf('2')[1].storyId);
  assert.equal(a.handleDtmf('3')[1].scene,'otherSide');
  assert.equal(a.handleDtmf('2').at(-1).handoff.action,'record');
  const b=op();
  assert.equal(b.handleDtmf('3').length,4);
  b.handleDtmf('8');
  assert.equal(b.handleDtmf('3').length,3);
});
test('language overrides, activities, gratitude and mood are per session',async()=>{
  const a=op();
  assert.equal(a.handleDtmf('7')[0].lang,'hi');
  assert.equal((await a.handleUtterance('Raat ki lori')).at(-1).slow,true);
  assert.equal((await a.handleUtterance('Aaj ki shayari'))[0].text.split('।').length,5);
  await a.handleUtterance('Hinglish');
  assert.equal(a.state.language,'mix');
  await a.handleUtterance('English');
  await a.handleUtterance('Teen shukriya');
  await a.handleUtterance('tea');await a.handleUtterance('books');
  assert.match((await a.handleUtterance('friends'))[0].text,/Three small/);
  await a.handleUtterance('Exam mode');
  assert.match((await a.handleUtterance('time'))[0].text,/ten minutes/);
  await a.handleUtterance('Placement mode');
  assert.match((await a.handleUtterance('resume'))[0].text,/project/);
  await a.handleUtterance('senior mode'); assert.ok(a.state.slow);
  for(const digit of ['1','5']){await a.handleUtterance('mood');a.handleDtmf(digit);}
  assert.deepEqual(a.state.mood,[1,5]);
  assert.deepEqual(op().state.mood,[]);
  assert.ok((await a.handleUtterance('Bhool jao'))[0].clear);
  assert.deepEqual(a.state.mood,[]);assert.deepEqual(a.state.history,[]);
});
test('ghost purges session, bypasses brain and prevents recording or delivery',async()=>{
  const events=[];
  const a=op({brain:{decide(){throw Error('provider called');}},onEvent:e=>events.push(e),deliver:()=>assert.fail()});
  a.handleDtmf('8');a.handleDtmf('9');
  await a.handleUtterance('I miss my friends');
  await a.handleUtterance('SMS');
  a.handleDtmf('2');
  assert.ok(!a.handleDtmf('2').some(x=>x.type==='end'));
  assert.deepEqual(events.map(x=>x.kind),['forget']);
  assert.ok(a.state.ghost);
});
test('safety interrupts all activities and survives forgetting',async()=>{
  for(const name of ['mood','promise','three thanks','exam mode','placement mode','menu','ghost mode']){
    const a=op();await a.handleUtterance(name);await a.handleUtterance('I cannot keep myself safe');
    await a.handleUtterance('forget me');await a.handleUtterance('lori');
    assert.equal(a.state.stage,'safety');assert.deepEqual(a.handleDtmf('2'),[]);
  }
});
test('only keypad consent requests follow-up',async()=>{
  const submitted=[];
  const a=op({deliver:(...args)=>submitted.push(args)});
  await a.handleUtterance('promise');await a.handleUtterance('Try a new project');
  await a.handleUtterance('sms');await a.handleUtterance('yes');
  assert.equal(submitted.length,0);
  await a.handleUtterance('sms');a.handleDtmf('1');
  await a.handleUtterance('check in');a.handleDtmf('1');
  await a.handleUtterance('reminder');a.handleDtmf('9');
  assert.deepEqual(submitted.map(x=>x[0]),['sms','check']);
  assert.equal(submitted[0][1],'Try a new project');
});
const to='+12025550123',from='+12025550124';
function fixture(){
  const cfg=loadConfig({TWILIO_ACCOUNT_SID:'fake',TWILIO_AUTH_TOKEN:'fake',TWILIO_NUMBER:from,
    PUBLIC_BASE_URL:'https://example.test',ENABLE_OUTREACH:'true',WS_SIGNATURE:'enforce',ALLOWED_OUTBOUND_NUMBERS:to,
    ...Object.fromEntries(['CHECK','MEDICINE','SMS','GIFT','MISSED'].map(x=>['OPT_IN_'+x,to]))});
  let clock=0; const sent=[];
  const out=outreach(cfg,{now:()=>clock,send:async(url,{body})=>{sent.push({url,...Object.fromEntries(body)});return {ok:true};}});
  out.bind('CA1',to);
  return {out,sent,advance:ms=>clock+=ms};
}
test('disabled by default, allowlist, duplicate limits and post-call SMS',async()=>{
  assert.equal(outreach(loadConfig({})).enabled,false);
  const {out,sent}=fixture();
  assert.equal(out.queue('gift','+12025550125',100,'Hello'),false);
  assert.equal(out.request('CA1','sms','Read a book','en'),true);
  assert.equal(out.request('CA1','sms','Retry','en'),false);
  await out.tick();assert.equal(sent.length,0);
  out.finish('CA1');await out.tick();assert.equal(sent.length,1);
  assert.match(sent[0].url,/Messages.json/);assert.equal(sent[0].Body,'Humsafar: Read a book');
});
test('gift and callback use time gates and the message is protected by a keypad step',async()=>{
  const {out,sent,advance}=fixture();
  assert.ok(out.queue('gift',to,60000,'Hello & <friend>'));
  assert.ok(out.queue('missed',to,12000));
  advance(12000);await out.tick();assert.equal(sent[0].Url,'https://example.test/voice');
  advance(48000);await out.tick();assert.equal(sent.length,2);
  const id=sent[1].Twiml.match(/open\/([a-f0-9-]+)/)[1];
  assert.doesNotMatch(sent[1].Twiml,/friend/);
  const p={To:to,From:from,CallSid:'CA2',Digits:'1'};
  assert.doesNotMatch(out.answer(id,'open',{...p,Digits:'2'}),/friend/);
  assert.match(out.answer(id,'open',p),/&amp; &lt;friend&gt;/);
  assert.doesNotMatch(out.answer(id,'open',p),/friend/);
});
test('check-in completion counted once, pending requests cancellable',async()=>{
  const {out,sent,advance}=fixture();
  assert.ok(out.request('CA1','check','Read','en'));out.finish('CA1');
  advance(86400000);await out.tick();
  const id=sent[0].Twiml.match(/open\/([a-f0-9-]+)/)[1];
  const p={To:to,From:from,CallSid:'CA2',Digits:'1'};
  out.answer(id,'open',p);out.answer(id,'result',p);out.answer(id,'result',p);
  assert.equal(out.metrics.completed,1);
  out.bind('CA3',to);assert.ok(out.request('CA3','medicine','','hi'));out.finish('CA3',true);
  advance(86400000);await out.tick();assert.equal(sent.length,1);
});

test('a mood digit after a story is a rating, never a recording or practice choice',async()=>{
  const a=op();
  a.handleDtmf('2');
  assert.equal((await a.handleUtterance('Mood'))[0].moodPrompt,true);
  assert.equal(a.handleDtmf('2')[0].moodScore,2);
  await a.handleUtterance('Mood');
  assert.equal(a.handleDtmf('5')[0].moodScore,5);
  assert.deepEqual(a.state.mood,[2,5]);
  assert.equal(a.state.stage,'talking');
});

test('spoken bedtime requests skip breathing and have space between lines',async()=>{
  const a=op();
  for(const text of ['Haan mujhe raat ki lori sunao.','मुझे लोरी सुना दो','Can you tell me a bedtime story?']){
    const lines=await a.handleUtterance(text,'en-IN');
    assert.deepEqual(lines.map(l=>l.pauseMs),[1100,1450,0]);
    assert.match(lines[0].text,text.startsWith('Can')?/carriage/:/डिब्बे/);
  }
});
test('web breathing uses short approved prompts and explicit durations',async()=>{
  const {scriptedVoice}=await import('../src/rules.js');
  for(const text of ['help me breathe','साँस']){
    const lines=await op().handleUtterance(text);
    assert.deepEqual(lines.map(l=>l.phaseMs),[0,4000,7000,8000]);
    assert.ok(lines.every(l=>Object.values(scriptedVoice).includes(l.webCue)));
  }
});

test('switching activities abandons stale answers and pending consent',async()=>{
  const submitted=[];
  const a=op({deliver:(...args)=>submitted.push(args)});
  await a.handleUtterance('Mood');
  assert.equal((await a.handleUtterance('Raat ki lori')).length,3);
  assert.deepEqual(a.state.mood,[]);
  await a.handleUtterance('Promise');
  assert.match((await a.handleUtterance('Teen shukriya'))[0].text,/one small good/);
  assert.match((await a.handleUtterance('Placement mode'))[0].text,/résumé/);
  assert.match((await a.handleUtterance('exam mode'))[0].text,/boards/);
  assert.equal((await a.handleUtterance('Breathing')).length,4);
  await a.handleUtterance('Promise');
  await a.handleUtterance('Read a page');
  await a.handleUtterance('SMS');
  await a.handleUtterance('Mood');
  assert.equal(a.handleDtmf('1')[0].moodScore,1);
  assert.deepEqual(submitted,[]);
});

test('mood understands Roman Hindi and Hindi digits and can be cancelled',async()=>{
  const a=op();
  for(const [i,answer] of ['ek','२','teen','चार','paanch'].entries()){
    await a.handleUtterance('Mood');
    assert.equal((await a.handleUtterance(answer))[0].moodScore,i+1);
  }
  await a.handleUtterance('Mood');
  a.handleDtmf('9');
  assert.deepEqual(a.state.mood,[1,2,3,4,5]);
  await a.handleUtterance('Mood');
  assert.ok((await a.handleUtterance('Tell me a story.'))[1].storyId);
});

test('speech punctuation and spelling variants still stop a rehearsal before the brain',async()=>{
  for(const phrase of ['I do not want to live','I don’t want to exist','I cant keep myself safe','mujhe jeena nhi hai','अपनी जान लेना']){
    const a=op({brain:{decide(){assert.fail('unexpected AI request');}}});
    a.handleDtmf('2');a.handleDtmf('5');
    await a.handleUtterance(phrase);
    assert.equal(a.state.stage,'safety',phrase);
    assert.deepEqual(a.handleDtmf('2'),[]);
    assert.ok(!(await a.handleUtterance('lori')).some(x=>x.storyId||x.pauseMs));
  }
});

test('every library story supports chapters, practice, replay and clean exhaustion',async()=>{
  const {scriptedVoice}=await import('../src/rules.js');
  for(const lang of ['hi','en']){
    const a=op();
    await a.handleUtterance(lang==='hi'?'हिंदी':'English');
    const seen=new Set();
    for(const story of stories.filter(x=>x.lang===lang)){
      const next=a.handleDtmf(seen.size?'1':'2').find(x=>x.storyId);
      assert.equal(next.lang,lang);
      assert.ok(!seen.has(next.storyId));
      seen.add(next.storyId);
      for(const d of ['3','4'])assert.equal(a.handleDtmf(d)[1].storyId,next.storyId);
      assert.equal(a.handleDtmf('6')[0].reflectionId,next.storyId);
      assert.ok(Object.values(scriptedVoice).includes(a.handleDtmf('5')[0].text));
      a.handleDtmf('9');
    }
    assert.equal(a.handleDtmf('1').at(-1).exhausted,true);
    assert.deepEqual([...seen].sort(),stories.filter(x=>x.lang===lang).map(x=>x.id).sort());
  }
});

test('public demo keeps recording off even on keypad and scene menus',async()=>{
  const a=op({allowRecording:false});
  const story=await a.handleUtterance('Just a story');
  assert.doesNotMatch(story.at(-1).text,/two to record/i);
  assert.doesNotMatch(a.handleDtmf('3').at(-1).text,/two to record/i);
  assert.match(a.handleDtmf('2')[0].text,/Recording is off/);
  assert.equal(a.state.stage,'after_story');
});

test('all browser activities can replace an unfinished activity',async()=>{
  const commands=Array.from(tryPage(null).matchAll(/<option>([^<]+)<\/option>/g),m=>m[1]);
  assert.ok(commands.length>=14);
  for(const before of ['Mood','Teen shukriya','Promise','Exam mode','Placement mode']){
    for(const command of commands){
      const a=op();
      await a.handleUtterance(before,'en-IN');
      const result=await a.handleUtterance(command,'en-IN');
      const fresh=await op().handleUtterance(command,'en-IN');
      assert.deepEqual(result,fresh,before+' → '+command);
    }
  }
});
