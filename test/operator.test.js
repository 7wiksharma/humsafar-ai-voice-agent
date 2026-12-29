import { EventEmitter } from 'node:events';
import { handleRelayConnection } from '../src/relay.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createOperator } from '../src/operator.js';
import { createBrain, parseDecision } from '../src/brain.js';

const base = JSON.parse(fs.readFileSync(new URL('../data/stories.json', import.meta.url), 'utf8'));
const freshStories = (withAudio = []) => base.map((s) => ({ ...s, hasAudio: withAudio.includes(s.id) }));
const mock = createBrain({ llmProvider: 'mock' });
const audioUrl = (f) => `https://line.example.com/audio/${f}`;

function setup({ brain = mock, audio = [] } = {}) {
  const events = [];
  const op = createOperator({ brain, stories: freshStories(audio), audioUrl, onEvent: (e) => events.push(e) });
  return { op, events };
}
const types = (actions) => actions.map((a) => a.type);

test('flow: asks one question, then connects a matching story, then offers next steps', async () => {
  const { op } = setup({ audio: ['en-01'] });
  const first = await op.handleUtterance('I lost my job');
  assert.deepEqual(types(first), ['say']);
  assert.equal(op.state.stage, 'listening');

  const second = await op.handleUtterance('I got laid off and nobody knows');
  assert.deepEqual(types(second), ['say', 'play', 'say']);
  assert.equal(second[1].url, 'https://line.example.com/audio/en-01-layoff.mp3');
  assert.equal(op.state.stage, 'after_story');
  assert.deepEqual(op.state.played, ['en-01']);
});

test('flow: without a recording the story text is read instead', async () => {
  const { op } = setup();
  await op.handleUtterance('board exam mein marks kam aaye');
  const actions = await op.handleUtterance('sab cousin se compare karte hain');
  const story = actions.find((a) => a.storyId);
  assert.equal(story.type, 'say');
  assert.equal(story.placeholder, true);
  assert.equal(story.storyId, 'hi-01');
  assert.equal(op.state.lang, 'hi');
});

test('flow: "another" plays a different story; keypad 2 ends into recording; 0 says goodbye', async () => {
  const { op } = setup();
  await op.handleUtterance('I lost my job');
  await op.handleUtterance('laid off');
  const again = await op.handleUtterance('can I hear another one');
  assert.equal(op.state.played.length, 2);
  assert.notEqual(op.state.played[0], op.state.played[1]);
  assert.ok(again.some((a) => a.storyId));

  const rec = op.handleDtmf('2');
  const end = rec.find((a) => a.type === 'end');
  assert.deepEqual(end.handoff, { action: 'record', lang: 'en' });
  assert.ok(end.delayMs > 1000, 'waits for the last line to be spoken');
  assert.deepEqual(await op.handleUtterance('hello?'), [], 'nothing happens after the call ended');

  const { op: op2 } = setup();
  await op2.handleUtterance('a long day');
  await op2.handleUtterance('really long');
  assert.equal(op2.handleDtmf('0').at(-1).handoff.action, 'goodbye');
});

test('safety: crisis words stop stories for the rest of the call', async () => {
  const { op, events } = setup();
  const a = await op.handleUtterance('I lost my job and I want to die');
  assert.deepEqual(types(a), ['say']);
  assert.match(a[0].text, /one four four one six/);
  assert.equal(op.state.stage, 'safety');
  assert.ok(events.some((e) => e.kind === 'safety'));

  const b = await op.handleUtterance('can I hear a story');
  assert.ok(!b.some((x) => x.type === 'play' || x.storyId), 'no story in safety mode');
  assert.deepEqual(op.handleDtmf('1'), [], 'keypad cannot start a story either');
  assert.equal(op.state.played.length, 0);
});

test('safety: Hindi crisis gets the Hindi helpline', async () => {
  const { op } = setup();
  const a = await op.handleUtterance('ab jeena nahi chahta yaar');
  assert.match(a[0].text, /टेली मानस/);
});

test('rules hold even if the AI misbehaves', async () => {
  // An AI that always wants to keep asking and names a story that doesn't exist.
  const stubborn = { name: 'stub', decide: async () => ({ reply: 'Tell me more?', action: 'ask', storyId: 'zz-99' }) };
  const { op } = setup({ brain: stubborn });
  await op.handleUtterance('I froze during my presentation');
  const second = await op.handleUtterance('everyone saw it');
  assert.ok(second.some((a) => a.storyId), 'connects by turn 2 regardless');
  assert.equal(op.state.played[0], 'en-04', 'falls back to the matcher for an unknown story id');
});

test('when every story in the current language has been played, the operator says so', async () => {
  const { op } = setup();
  await op.handleUtterance('long day');
  await op.handleUtterance('really long day at work');
  for (let i = 0; i < base.length; i++) op.handleDtmf('1');
  assert.equal(op.state.played.length, base.filter(s=>s.lang==='en').length);
  const last = op.handleDtmf('1');
  assert.match(last.at(-1).text, /every English story I have tonight/);
});

test('after a story, a new difficulty keeps the AI\'s own words and finds a fitting story', async () => {
  let call = 0;
  const ai = {
    name: 'stub',
    decide: async () => (++call === 1
      ? { reply: 'Connecting you.', action: 'connect', storyId: 'hi-01' }
      : { reply: 'Freezing in front of everyone stays with you. Here is a voice for that.', action: 'connect', storyId: 'en-04' }),
  };
  const { op } = setup({ brain: ai });
  await op.handleUtterance('board exam mein kam marks aaye');
  const a = await op.handleUtterance('I froze during my presentation and everyone saw it');
  assert.equal(a[0].text, 'Freezing in front of everyone stays with you. Here is a voice for that.');
  assert.deepEqual(op.state.played, ['hi-01', 'en-04']);
});

test('a spoken recording request or refusal never starts recording without keypad 2', async () => {
  const { op } = setup();
  await op.handleUtterance('Work has been tough');
  await op.handleUtterance('I lost my job');
  for (const text of ["I don't want to record", 'I want to record my story', 'apni kahani record karni hai']) {
    const actions = await op.handleUtterance(text);
    assert.deepEqual(types(actions), ['say']);
    assert.match(actions[0].text, /press 2|दो दबाइए/i);
    assert.equal(op.state.stage, 'after_story');
  }
  assert.equal(op.handleDtmf('2').at(-1).handoff.action, 'record');
});

test('an erroneous record decision cannot send a caller into recording', async () => {
  const { op } = setup({ brain: { decide: async () => ({ action: 'record', reply: 'Recording now' }) } });
  await op.handleUtterance('My interview was rough');
  const actions = await op.handleUtterance('I am not sure');
  assert.deepEqual(types(actions), ['say']);
  assert.doesNotMatch(actions[0].text, /recording now/i);
});

test('0 exits from listening or safety without playing a story', async () => {
  for (const safety of [false, true]) {
    const { op } = setup();
    if (safety) await op.handleUtterance('I want to die');
    assert.equal(op.handleDtmf('0').at(-1)?.handoff.action, 'goodbye');
    assert.deepEqual(op.handleDtmf('0'), []);
    assert.deepEqual(op.state.played, []);
  }
});

test('a clear spoken goodbye exits immediately, but never overrides a safety signal', async () => {
  for (const text of ['Goodbye!', 'bye', 'अलविदा।', 'alvida']) {
    const { op } = setup();
    assert.equal((await op.handleUtterance(text)).at(-1)?.handoff?.action, 'goodbye');
  }
  const { op } = setup();
  await op.handleUtterance('goodbye, I want to die');
  assert.equal(op.state.stage, 'safety');
});

test('a late AI reply cannot override a newer safety turn on the same session', async () => {
  const pending = Promise.withResolvers();
  const { op } = setup({ brain: { decide: () => pending.promise } });
  const first = op.handleUtterance('I lost my job');
  await op.handleUtterance('I want to die');
  pending.resolve({ action: 'connect', reply: 'A story' });
  assert.deepEqual(await first, []);
  assert.equal(op.state.stage, 'safety');
  assert.deepEqual(op.state.played, []);
});

test('relay prioritizes safety over pending AI and discards queued story requests', async () => {
  const pending = Promise.withResolvers();
  const ws = new EventEmitter();
  const sent = [];
  ws.readyState = ws.OPEN = 1;
  ws.send = raw => sent.push(JSON.parse(raw));
  let requests = 0;
  const relay = handleRelayConnection(ws, {
    config: {}, brain: { decide() { requests++; return pending.promise; } },
    stories: freshStories(['en-01']), audioUrl, onEvent() {},
  });
  const prompt = voicePrompt => ws.emit('message', JSON.stringify({ type: 'prompt', voicePrompt, last: true }));
  prompt('I lost my job');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(requests, 1);
  prompt('another story');
  prompt('I want to die');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent.length, 1);
  assert.match(sent[0].token, /one four four one six/);
  pending.resolve({ action: 'connect', reply: 'A story', storyId: 'en-01' });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(sent.length, 1);
  assert.equal(requests, 1);
  assert.deepEqual(relay.operator.state.played, []);
  ws.emit('close');
});

test('a keypad 2 received during the initial AI wait cannot authorize a later recording', async () => {
  const pending = Promise.withResolvers();
  const ws = new EventEmitter();
  ws.readyState = ws.OPEN = 1;
  ws.send = () => {};
  const relay = handleRelayConnection(ws, {
    config: {}, brain: { decide: () => pending.promise },
    stories: freshStories(), audioUrl, onEvent() {},
  });
  ws.emit('message', JSON.stringify({ type: 'prompt', voicePrompt: 'A hard day', last: true }));
  await new Promise(resolve => setImmediate(resolve));
  ws.emit('message', JSON.stringify({ type: 'dtmf', digit: '2' }));
  pending.resolve({ action: 'connect', reply: 'A story', storyId: 'en-01' });
  await relay.done();
  assert.equal(relay.operator.state.stage, 'after_story');
  ws.emit('close');
});

test('every demo has two distinct optional scenes in either order, without another model call', async () => {
  assert.equal(base.length, 25);
  assert.equal(new Set(base.map(s => s.id)).size, base.length);
  assert.equal(new Set(base.flatMap(s => [s.text, s.otherSide, s.later])).size, base.length * 3);
  for (const story of base) {
    assert.ok(story.perspective && story.otherSide && story.later);
    for (const order of ['34', '43']) {
      let calls = 0;
      const { op, events } = setup({ brain: { decide() {
        calls++;
        return { action: 'connect', storyId: story.id, reply: 'Listen.' };
      } } });
      const menu = (await op.handleUtterance('Hello', story.lang)).at(-1);
      assert.ok(menu.text.includes(story.perspective));
      for (const key of order) {
        const actions = op.handleDtmf(key);
        assert.equal(actions[1].text, key === '3' ? story.otherSide : story.later);
        assert.equal(actions[1].lang, story.lang);
        assert.ok(actions[1].placeholder);
        assert.equal(op.handleDtmf(key).length, 1);
      }
      assert.equal(calls, 1);
      assert.deepEqual(op.state.played, [story.id]);
      assert.equal(events.filter(e => e.kind === 'scene').length, 2);
      assert.equal(events.filter(e => e.kind === 'story').length, 1);
      assert.equal(op.handleDtmf('0').at(-1).handoff.action, 'goodbye');
    }
  }
});

test('spoken scene choices in English, Hindi and Hinglish reset for a different story', async () => {
  const { op } = setup();
  assert.match(setup().op.handleDtmf('3')[1].text,/Breathe in/);
  await op.handleUtterance('board exam mein fail ho gaya');
  await op.handleUtterance('marks kam aaye');
  assert.match((await op.handleUtterance('The other side.'))[1].text, /दूसरी थैली/);
  assert.match((await op.handleUtterance('आगे क्या हुआ?'))[1].text, /सर्दी/);
  const next = op.handleDtmf('1')[1];
  assert.notEqual(next.storyId, 'hi-01');
  assert.equal((await op.handleUtterance('phir kya hua?'))[1].storyId, next.storyId);
  assert.equal((await op.handleUtterance('दूसरा पहलू'))[1].scene, 'otherSide');
});

test('safety preempts scene speech and blocks both keys', async () => {
  const { op, events } = setup();
  await op.handleUtterance('a rough week');
  await op.handleUtterance('exhausted after overtime');
  await op.handleUtterance('what happened next? I want to die');
  assert.equal(op.state.stage, 'safety');
  for (const key of ['3', '4']) assert.deepEqual(op.handleDtmf(key), []);
  await op.handleUtterance('the other side');
  assert.ok(!events.some(e => e.kind === 'scene'));
});

test('wrong-language AI choices fall back to a matching local story', async () => {
  for (const [text,lang,bad,want] of [
    ['I moved to a new city yesterday','en','hi-02','en-11'],
    ['I got injured and nobody asked me about it','en','hi-11','en-12'],
    ['मीटिंग में बोल नहीं पाया','hi','en-04','hi-12'],
    ['पैर में चोट लगी और किसी ने नहीं पूछा','hi','en-12','hi-11'],
  ]) {
    const {op}=setup({brain:{decide:()=>({action:'connect',reply:'Listen',storyId:bad})}});
    const actions=await op.handleUtterance(text,lang);
    assert.equal(actions[1].storyId,want);
    assert.equal(op.handleDtmf('3')[1].lang,lang);
    assert.equal(op.handleDtmf('4')[1].lang,lang);
    assert.equal(op.handleDtmf('1')[1].lang,lang);
  }
});

test('exhausting English stories does not silently switch to Hindi', async () => {
  const {op}=setup();
  await op.handleUtterance('I moved to a new city');
  await op.handleUtterance('I miss home');
  const count=base.filter(s=>s.lang==='en').length;
  for(let i=1;i<count;i++) assert.equal(op.handleDtmf('1')[1].lang,'en');
  assert.equal(new Set(op.state.played).size,count);
  assert.equal(op.handleDtmf('1').some(a=>a.storyId),false);
});

test('a comparison cue overrides an unrelated recommendation and keeps Hindi on keypad', async () => {
  const { op } = setup({brain:{decide:()=>({action:'connect',storyId:'hi-02',reply:'सुनिए।'})}});
  const actions = await op.handleUtterance('Main sabse pichhe rah gaya hoon', 'en-IN');
  assert.equal(actions[1].storyId, 'hi-13');
  assert.equal(op.handleDtmf('1')[1].lang, 'hi');
});

test('fresh details after a story take priority over previous topics', async () => {
  const { op } = setup();
  await op.handleUtterance('Yaar pata nahi aaj');
  for (const [text,id] of [
    ['लगता है मैं पीछे रह गया हूँ','hi-13'],
    ['Meri class mein sabki job lag gayi hai','hi-03'],
    ['Hostel mein koi baat karne vaala nahi hai','hi-02'],
    ['I got hurt yesterday playing tennis','en-12']
  ]) assert.equal((await op.handleUtterance(text,'en-IN'))[1]?.storyId,id);
  assert.equal((await op.handleUtterance('I understand what you mean')).length,1);
});

test('a refusal after playback does not queue another story', async () => {
  const {op} = setup();
  await op.handleUtterance('Just a story');
  for (const text of ["I don't want another story", 'aur kahani nahi sunni', 'एक और कहानी नहीं सुननी']) {
    const actions = await op.handleUtterance(text);
    assert.deepEqual(types(actions), ['say']);
    assert.equal(op.state.played.length, 1);
  }
});

test('browser keypad retains detected Hindi despite initial English selector', async () => {
  const {tryPage} = await import('../src/try.js');
  const script = tryPage(null);
  const turn = script.slice(script.indexOf('async function localTurn'), script.indexOf('let muted'));
  const {op} = setup();
  await op.handleUtterance('बस कहानी सुनाओ');
  const local = new Function('operator','stories', "let lang='en', pendingVoice, cloud={};" + turn + ';return localTurn')(op,base);
  assert.equal((await local({digit:'1'})).actions[1].lang, 'hi');
});

test('listening is sticky across turns and can switch to a relevant story on request', async () => {
  for (const [start,detail,next,id] of [
    ['Just listen','I got hurt yesterday and nobody asked','Can I hear a story now?', 'en-12'],
    ['Yaar bas baat karni hai','Mujhe lagta hai main pichhe rah gaya hoon','Ab kahani sunao','hi-13'],
    ['बस मेरी बात सुनो','लगता है मैं पीछे रह गया हूँ','अब कहानी सुनाओ','hi-13'],
  ]) {
    const {op} = setup();
    for (const text of [start,detail,'...']) {
      assert.deepEqual(types(await op.handleUtterance(text)),['say']);
      assert.equal(op.state.stage,'talking');
      assert.deepEqual(op.state.played,[]);
    }
    assert.equal((await op.handleUtterance(next))[1].storyId,id);
    assert.equal(op.state.stage,'after_story');
  }
});

test('talking can resume after a story even when the model insists on playback', async () => {
  const {op}=setup({brain:{decide:()=>({action:'connect',reply:'Playing now.'})}});
  await op.handleUtterance('Tell me a story');
  for (const text of ['No more stories please','I lost my job','And nobody knows']) {
    const actions=await op.handleUtterance(text);
    assert.deepEqual(types(actions),['say']);
    assert.notEqual(actions[0].text,'Playing now.');
    assert.equal(op.state.stage,'talking');
  }
  assert.equal(op.state.played.length,1);
  assert.equal(op.handleDtmf('0').at(-1).handoff.action,'goodbye');
});

test('talking respects safety and does not let story requests escape it',async()=>{
  const {op}=setup();
  await op.handleUtterance('Can I vent?');
  await op.handleUtterance('I want to die');
  await op.handleUtterance('Just a story');
  assert.equal(op.state.stage,'safety');
  assert.deepEqual(op.state.played,[]);
});

test('unclear local opening offers a choice and respects a short answer',async()=>{
  const {op}=setup();
  assert.match((await op.handleUtterance('Not sure today'))[0].text,/talk.*story/);
  await op.handleUtterance('Talk');
  assert.equal(op.state.stage,'talking');
});

test('two vague answers never default to a layoff and a later topic wins',async()=>{
  const {op}=setup();
  await op.handleUtterance('Hmm');
  await op.handleUtterance('I really cannot explain');
  assert.equal(op.state.stage,'talking');
  assert.equal((await op.handleUtterance('Tell me a story about a presentation'))[1].storyId,'en-04');
});

test('polite story requests after self-doubt switch back to a Hindi comparison story',async()=>{
  for (const request of ['Achchha AAP kahani sunao.', 'अच्छा आप कहानी सुनाइए।', 'Accha ab ek kahani suna do']) {
    const {op}=setup();
    await op.handleUtterance('Just talk');
    await op.handleUtterance('Main sabse peeche rah gaya hoon');
    const doubt=await op.handleUtterance('Mujhe lagta hai main capable nahi hu');
    assert.match(doubt[0].text,/शक/);
    assert.equal((await op.handleUtterance(request,'en-IN'))[1]?.storyId,'hi-13');
  }
});

test('speech recognition variants respect a refusal and do not trigger on casual went',async()=>{
  const {op}=setup();
  await op.handleUtterance('I went for a walk');
  assert.equal(op.state.stage,'listening');
  await op.handleUtterance('Hey Rahi, can I just went for a minute.');
  assert.equal(op.state.stage,'talking');
  await op.handleUtterance('Achchha aap kahani mat sunao');
  assert.equal(op.state.stage,'talking');
  assert.deepEqual(op.state.played,[]);
});

test('remove isolated routing labels but keep ordinary spoken uses of stay',()=>{
  const parse=reply=>parseDecision(JSON.stringify({reply,action:'stay'}))?.reply;
  assert.equal(parse('मैं सुन रहा हूँ, stay.'),'मैं सुन रहा हूँ');
  assert.equal(parse('हाँ। Stay.'),'हाँ।');
  assert.equal(parse('Stay.'),undefined);
  assert.equal(parse('Stay with me.'),'Stay with me.');
  assert.equal(parse('I can stay.'),'I can stay.');
});

test('a practical request uses job context, then a refusal turns suggestions off',async()=>{
  const {op}=setup();
  await op.handleUtterance('Just talk');
  await op.handleUtterance('Mere doston ki job lag gayi hai');
  const first=await op.handleUtterance('Main kya karu?');
  assert.match(first[0].text,/रिज़्यूमे/);
  const second=await op.handleUtterance('और क्या करूँ?');
  assert.match(second[0].text,/इंटरव्यू/);
  const stop=await op.handleUtterance('Advice nahi chahiye, bas suno');
  assert.equal(stop[0].text,'हाँ, मैं सुन रहा हूँ।');
  assert.deepEqual(op.state.played,[]);
});

test('English practical requests after a story get help without starting playback',async()=>{
  const {op}=setup();
  await op.handleUtterance('Just a story');
  const result=await op.handleUtterance('I feel lonely. What should I do?');
  assert.match(result[0].text,/text someone/);
  assert.equal(op.state.stage,'talking');
  assert.equal(op.state.played.length,1);
  assert.equal((await op.handleUtterance('I do not want advice, just listen'))[0].text,'Of course. I’m listening.');
});

test('a help request never overrides crisis handling',async()=>{
  const {op}=setup();
  await op.handleUtterance('I want to die, what should I do?');
  assert.equal(op.state.stage,'safety');
});

test('encouragement offers a matching story and waits for consent in both languages',async()=>{
  for (const [topic,request,yes,id] of [
    ['Main sabse peeche rah gaya hoon','Bhai thodi himmat do','Haan, sunao','hi-13'],
    ['I feel behind my friends','Can you motivate me?','Yes please','en-03'],
    ['मैं सबसे पीछे रह गया हूँ','थोड़ी हिम्मत दो','हाँ सुनाओ','hi-13'],
  ]) {
    const {op}=setup();
    await op.handleUtterance('Just talk');
    await op.handleUtterance(topic);
    const offer=await op.handleUtterance(request);
    assert.match(offer.at(-1).text,/सुनाऊँ|Want to hear/);
    assert.deepEqual(op.state.played,[]);
    const actions=await op.handleUtterance(yes);
    assert.equal(actions[1].storyId,id);
    assert.equal(actions.at(-1).reflection,base.find(s=>s.id===id).reflection);
    assert.ok(actions.at(-1).text.startsWith(actions.at(-1).reflection));
    assert.ok(!op.handleDtmf('3').some(a=>a.reflection));
  }
});

test('declining an invitation clears it and a crisis overrides a pending story',async()=>{
  for (const response of ['No thanks, just listen','I want to die']) {
    const {op}=setup();
    await op.handleUtterance('I feel behind my friends. Motivate me');
    assert.match(op.state.history.at(-1).text,/Want to hear/);
    await op.handleUtterance(response);
    await op.handleUtterance('yes');
    assert.deepEqual(op.state.played,[]);
    assert.equal(op.state.stage,response.startsWith('No')?'talking':'safety');
  }
});

test('each story has a distinct short closing in its own language',()=>{
  assert.equal(new Set(base.map(s=>s.reflection)).size, base.length);
  for(const s of base){
    assert.ok(s.reflection.length>30 && s.reflection.length<210);
    assert.equal(/[\u0900-\u097f]/.test(s.reflection),s.lang==='hi');
  }
});

test('each scripted story supports a practice line and closing replay without a model call',async()=>{
  for (const story of base) {
    let calls=0;
    const {op,events}=setup({brain:{decide(){calls++;return {action:'connect',storyId:story.id,reply:'Listen.'}}}});
    await op.handleUtterance('Hello',story.lang);
    const history=op.state.history.length;
    const prompt=op.handleDtmf('5');
    assert.equal(op.state.stage,'practice');
    assert.equal(prompt[0].lang,story.lang);
    assert.ok(!op.handleDtmf('2').some(a=>a.type==='end'));
    const line=story.lang==='hi'?'क्या दस मिनट हैं?':'Could we talk for ten minutes?';
    const answer=await op.handleUtterance(line);
    assert.match(answer[0].text,/Ten minutes|दस मिनट/);
    assert.equal(op.state.stage,'after_story');
    assert.equal(op.state.history.length,history);
    assert.ok(!events.some(e=>e.text===line));
    assert.ok(!op.state.callerText.includes(line));
    assert.equal(op.handleDtmf('6')[0].text,story.reflection);
    assert.equal(op.handleDtmf('3')[1].scene,'otherSide');
    assert.equal(calls,1);
    assert.deepEqual(op.state.played,[story.id]);
  }
});

test('spoken practice works after playback, back exits and safety always wins',async()=>{
  const {op}=setup();
  await op.handleUtterance('बस कहानी सुनाओ');
  const thought=(await op.handleUtterance('आख़िरी लाइन'))[0];
  assert.equal(thought.text,base.find(s=>s.id==='hi-11').reflection);
  await op.handleUtterance('पहली लाइन');
  assert.equal(op.state.stage,'practice');
  op.handleDtmf('9');
  assert.equal(op.state.stage,'after_story');
  await op.handleUtterance('Can we practice?');
  await op.handleUtterance('I want to die');
  assert.equal(op.state.stage,'safety');
  for(const key of ['5','6','9']) assert.deepEqual(op.handleDtmf(key),[]);
  assert.equal(op.handleDtmf('0').at(-1).handoff.action,'goodbye');
});

test('Hinglish career context survives several follow-ups before a story request',async()=>{
  const {op}=setup();
  await op.handleUtterance('Just talk','en');
  const opener=await op.handleUtterance('Aaj thoda man kharaab hai','en');
  assert.equal(opener[0].lang,'hi');
  await op.handleUtterance('Meri friend ki job lag gayi aur main abhi struggle kar raha hoon','en');
  await op.handleUtterance('Unke liye khush hun lekin khud ke liye bura lagta hai','en');
  await op.handleUtterance('Shayad main capable nahi hun','en');
  const help=await op.handleUtterance('Bhaai ab mujhe kya karna chaahiye','en');
  assert.match(help[0].text,/रिज़्यूमे/);
  await op.handleUtterance('Thodi himmat do','en');
  const story=await op.handleUtterance('Achchha aap kahani sunao','en');
  assert.equal(story[1].storyId,'hi-13');
  assert.equal(story[2].reflectionId,'hi-13');
});

test('practice changes language and retry prompts, waits on fragments, and stays out of history',async()=>{
  const {op}=setup();
  await op.handleUtterance('Just a story');
  const history=op.state.history.length;
  const first=op.handleDtmf('5')[0].text;
  const career=await op.handleUtterance('Paapa, main career ko lekar confused hoon','en-IN');
  assert.equal(career[0].lang,'hi');
  assert.match(career[0].text,/करियर/);
  const next=op.handleDtmf('5')[0];
  assert.equal(next.lang,'hi');
  assert.notEqual(next.text,first);
  await op.handleUtterance("I don't.",'en-IN');
  assert.equal(op.state.stage,'practice');
  const listen=await op.handleUtterance("Honestly, I just need someone to listen.",'en-IN');
  assert.equal(listen[0].lang,'en');
  assert.match(listen[0].text,/named what you need/);
  assert.equal(op.state.history.length,history);
  assert.equal(op.state.stage,'after_story');
});

test('local injury support acknowledges the specific social context through advice and encouragement',async()=>{
  const {op}=setup();
  await op.handleUtterance('Just talk');
  await op.handleUtterance('Can I wait a minute?');
  const hurt=await op.handleUtterance('I got injured and nobody even bothered to ask how I felt');
  assert.match(hurt[0].text,/How are you/);
  const effort=await op.handleUtterance('I show up for everyone, but nobody shows up for me');
  assert.match(effort[0].text,/checks in/);
  assert.match((await op.handleUtterance('What should I do?'))[0].text,/text someone/);
  assert.match((await op.handleUtterance('Can you motivate me?'))[0].text,/same care/);
  assert.equal((await op.handleUtterance('Tell me a story'))[1].storyId,'en-12');
});

test('career self-doubt gets perspective before a practical next step',async()=>{
  const {op}=setup();
  await op.handleUtterance('Just talk');
  await op.handleUtterance('Mere dost ki job lag gayi hai');
  const doubt=await op.handleUtterance('Shayad main capable nahi hoon');
  assert.match(doubt[0].text,/काबिलियत/);
  assert.doesNotMatch(doubt[0].text,/\?/);
  const follow=await op.handleUtterance('Main capable nahi hoon');
  assert.match(follow[0].text,/इंटरव्यू/);
  assert.equal(op.state.played.length,0);
});

test('a second request for help uses different wording, then respects listening',async()=>{
  const {op}=setup();
  await op.handleUtterance('Just talk');
  await op.handleUtterance('I got hurt but nobody asked how I was');
  const first=await op.handleUtterance('What should I do?');
  const next=await op.handleUtterance('What should I say?');
  assert.notEqual(first[0].text,next[0].text);
  assert.match(next[0].text,/Got a minute/);
  assert.equal((await op.handleUtterance('No advice, just listen'))[0].text,'Of course. I’m listening.');
});

test('misheard name and Hindi percent comparison survive an English reference back',async()=>{
  const {op}=setup();
  await op.handleUtterance('Just talk');
  assert.match((await op.handleUtterance('Why is your name Anahi?'))[0].text,/Raahi.*traveller/);
  const a=await op.handleUtterance('Mere 61% aaye 10th mein aur uske 89%.','en-IN');
  assert.match(a[0].text,/नंबर/);
  const b=await op.handleUtterance('Meri sirf 61% aaye hain dance mein aur meri Kazan ke 89','en-IN');
  assert.notEqual(a[0].text,b[0].text);
  const story=await op.handleUtterance('Tell me a story about that.','en-IN');
  assert.equal(story[1].storyId,'hi-01');
  assert.equal(op.handleDtmf('6')[0].reflectionId,'hi-01');
  const scene=op.handleDtmf('3');
  assert.match(scene[0].text,/दादी/);
  assert.equal(scene[1].scene,'otherSide');
  assert.equal(scene[2].phoneMenu,true);
});

test('unrelated percentages do not force a board result',async()=>{
  const {comparesScores}=await import('../src/rules.js');
  assert.equal(comparesScores('My battery went from 94% to 58%'),false);
  assert.equal(comparesScores('My exam score is 58%'),false);
});
