import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';
import { webAI } from '../src/web-ai.js';
import { loadConfig } from '../src/config.js';
import { tryPage } from '../src/try.js';

const scripted = {id:'en-01',tags:['work'],title:'A desk',perspective:'his sister',otherSide:'Another day',lang:'en',text:'A small office.',demo:true};
const settings = {ELEVENLABS_API_KEY:'fake', WEB_GEMINI_KEY:'test',WEB_GEMINI_UNBILLED:'true',LLM_MODEL:'gemini-flash'};
const body = {messages:['A fictional day at work'],lang:'en',consent:true,read:true};
async function fixture(t, plan, env=settings, response={action:'connect',reply:'Here is a story.',storyId:'en-01'}) {
  const app = express(), urls=[], payloads=[];
  app.use(webAI(loadConfig(env),[scripted,{id:'private'}],(req,res,next)=>next()));
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  const local = globalThis.fetch;
  t.after(()=>{globalThis.fetch=local; server.close();});
  globalThis.fetch=async (url, options)=>{
    urls.push(url);
    if (options.body) payloads.push(JSON.parse(options.body));
    if (url.includes('generativelanguage.googleapis.com')) return Response.json({choices:[{message:{
      content:JSON.stringify(response)}}]});
    if (url.endsWith('/subscription')) return Response.json(plan);
    if (url.includes('text-to-speech')) return new Response('fake-bytes',{headers:{'content-type':'audio/mpeg'}});
    throw Error('unexpected URL');
  };
  const post=(path,payload)=>local('http://127.0.0.1:'+server.address().port+'/'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});
  return {urls,post,payloads};
}
test('disabled by default, never reuses phone credentials',async t=>{
  const {urls,post}=await fixture(t,{}, {...settings,WEB_GEMINI_UNBILLED:'false',LLM_API_KEY:'phone',ELEVENLABS_API_KEY:''});
  const data=await (await post('reply',body)).json();
  assert.equal(data.decision,null);
  assert.equal(data.audio,null);
  assert.equal(urls.length,0);
  for(const k of [null,'test']) new Function(tryPage(k).split('<script>')[1].split('</script>')[0]);
});
test('crisis, missing consent and non-library requests bypass providers', async t=>{
  const {urls,post}=await fixture(t,{});
  assert.equal((await post('reply',{...body,messages:['I want to die']})).status,400);
  assert.equal((await post('reply',{...body,consent:false})).status,400);
  assert.equal((await post('story',{id:'private'})).status,404);
  assert.equal(urls.length,0);
});
for (const plan of [{tier:'starter',character_limit:5000,character_count:0},{tier:'free',character_limit:5000,character_count:4900},{tier:'free'}]) {
  test('blocks unsafe subscription '+JSON.stringify(plan),async t=>{
    const {urls,post}=await fixture(t,plan);
    assert.equal((await (await post('story',{id:'en-01'})).json()).audio,null);
    assert.equal(urls.length,1);
    assert.ok(urls[0].endsWith('/subscription'));
  });
}
test('mocked Gemini and free ElevenLabs use distinct voices and cache fixed scripts',async t=>{
  const {urls,post}=await fixture(t,{tier:'free',character_limit:5000,character_count:0});
  const answer=await (await post('reply',body)).json();
  assert.equal(answer.decision.storyId,'en-01');
  assert.ok(answer.audio);
  for(let i=0;i<2;i++) assert.ok((await (await post('story',{id:'en-01'})).json()).audio);
  const speech=urls.filter(x=>x.includes('text-to-speech'));
  assert.equal(speech.length,2);
  assert.notEqual(speech[0],speech[1]);
});

test('talk-only mode discards a model story and never synthesizes its bridge',async t=>{
  const {urls,post}=await fixture(t,{});
  const answer=await (await post('reply',{...body,talking:true})).json();
  assert.equal(answer.decision,null);
  assert.equal(answer.audio,null);
  assert.equal(urls.length,1);
});

test('conversation reply is cleaned before display and synthesis',async t=>{
  const {post,payloads}=await fixture(t,{tier:'free',character_limit:5000,character_count:0},settings,
    {reply:'I’m listening. Stay.'});
  const answer=await (await post('reply',{...body,talking:true})).json();
  assert.equal(answer.reply,'I’m listening.');
  assert.equal(answer.decision.action,'stay');
  assert.equal(payloads.at(-1).text,answer.reply);
  assert.doesNotMatch(payloads[0].messages[0].content,/\bstay\b/i);
});

test('previous reply is included in context and near repeats skip synthesis',async t=>{
  const {post,payloads,urls}=await fixture(t,{},settings,
    {reply:'It sounds like you have been carrying this quite alone.'});
  const previousReply='It sounds like you have been carrying this alone.';
  const answer=await (await post('reply',{...body,talking:true,previousReply,
    messages:['Another long day','I also miss my friends']})).json();
  assert.equal(answer.decision,null);
  assert.equal(answer.audio,null);
  assert.equal(urls.length,1);
  assert.deepEqual(payloads[0].messages.at(-2),{role:'assistant',content:previousReply});
});

test('generic sympathy is rejected before speech on an advice request',async t=>{
  const {post,payloads,urls}=await fixture(t,{},settings,{reply:'ये सब बहुत भारी लगता होगा।'});
  const answer=await (await post('reply',{...body,lang:'hi',talking:true,
    messages:['मुझे नौकरी नहीं मिल रही','मैं क्या करूँ?']})).json();
  assert.match(payloads[0].messages[0].content,/ONE specific/);
  assert.equal(answer.decision,null);
  assert.equal(answer.audio,null);
  assert.equal(urls.length,1);
});

test('approved greeting and local replies use operator voice and cache without accepting user scripts',async t=>{
  const {post,payloads,urls}=await fixture(t,{tier:'free',character_limit:10000,character_count:1});
  for(const key of ['unknown','__proto__','constructor']){
    assert.equal((await post('fixed',{key,consent:true,text:'custom'})).status,404);
  }
  assert.equal((await post('fixed',{key:'greetingEn'})).status,400);
  assert.equal(urls.length,0);
  for(const key of ['greetingEn','greetingEn','job1Hi']){
    const result=await (await post('fixed',{key,consent:true,text:'custom'})).json();
    assert.ok(result.audio);
  }
  assert.equal(payloads.length,2);
  assert.match(payloads[0].text,/Raahi/);
  assert.match(payloads[1].text,/रिज़्यूमे/);
  assert.ok(urls.filter(s=>s.includes('text-to-speech')).every(s=>s.endsWith(loadConfig(settings).webOperator)));
});

test('guard reports a reason without spending credits',async t=>{
  const {post,urls}=await fixture(t,{tier:'free',character_limit:10000,character_count:9900});
  const r=await (await post('fixed',{key:'introHi',consent:true})).json();
  assert.equal(r.audio,null);
  assert.equal(r.reason,'free quota guard');
  assert.equal(urls.length,1);
});

test('listening fallback spends no voice credits on an unused generic bridge',async t=>{
  const {urls,post}=await fixture(t,{tier:'free',character_limit:10000,character_count:0},{...settings,WEB_GEMINI_UNBILLED:'false'});
  const answer=await (await post('reply',body)).json();
  assert.equal(answer.decision,null);
  assert.equal(answer.audio,null);
  assert.deepEqual(urls,[]);
});

test('operator and narrator have separate pacing, and only fixed activity scripts reach speech',async t=>{
  const {post,payloads}=await fixture(t,{tier:'free',character_limit:10000,character_count:400});
  for(const key of ['activity_exam_hi','activity_exam_hi','activity_thanks_en']){
    assert.ok((await (await post('fixed',{key,consent:true,text:'private answer'})).json()).audio);
  }
  await post('story',{id:'en-01'});
  assert.equal(payloads.length,3);
  assert.match(payloads[0].text,/जेईई/);
  assert.doesNotMatch(JSON.stringify(payloads),/private answer/);
  assert.ok(payloads[0].voice_settings.speed>payloads[2].voice_settings.speed);
});

test('larger reported limits cannot bypass the demo ceiling',async t=>{
  const {post,urls}=await fixture(t,{tier:'free',character_limit:30000,character_count:9500});
  const answer=await (await post('fixed',{key:'greetingHi',consent:true})).json();
  assert.equal(answer.reason,'free quota guard');
  assert.equal(urls.length,1);
});

test('a stock response in talk mode leaves the contextual reply to the local operator',async t=>{
  const {post,urls}=await fixture(t,{},settings,{reply:'Take your time.'});
  const answer=await (await post('reply',{...body,talking:true})).json();
  assert.equal(answer.decision,null);
  assert.equal(urls.length,1);
});

test('chapter introductions use a trusted operator script and cache',async t=>{
  const {post,payloads}=await fixture(t,{tier:'free',character_limit:10000,character_count:100});
  for(let i=0;i<2;i++){
    const response=await post('fixed',{intro:'en-01',scene:'otherSide',consent:true,text:'not a script'});
    assert.ok((await response.json()).audio);
  }
  assert.equal(payloads.length,1);
  assert.equal(payloads[0].text,"Here's his sister.");
  assert.equal((await post('fixed',{intro:'private',scene:'otherSide',consent:true})).status,404);
});
