// Trial mode (<Gather> turns) and the browser test page.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer } from '../src/server.js';
import { loadConfig } from '../src/config.js';
import { computeSignature } from '../src/signature.js';

const TOKEN = 'trial-token';
let humsafar; let base; let config;

before(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'humsafar-trial-'));
  fs.mkdirSync(path.join(tmp, 'data'));
  fs.mkdirSync(path.join(tmp, 'audio'));
  fs.copyFileSync(new URL('../data/stories.json', import.meta.url), path.join(tmp, 'data', 'stories.json'));
  config = loadConfig({
    RENDER_EXTERNAL_URL: 'https://humsafar.onrender.com',
    VOICE_ENGINE: 'gather',
    TWILIO_AUTH_TOKEN: TOKEN,
    DATA_DIR: path.join(tmp, 'data'),
    AUDIO_DIR: path.join(tmp, 'audio'),
    ADMIN_KEY: 'k',
  });
  humsafar = createServer(config, { log: { log() {}, warn() {}, error() {} } });
  base = `http://127.0.0.1:${await humsafar.start(0)}`;
});
after(() => humsafar.stop());

async function post(p, params) {
  const sig = computeSignature(TOKEN, config.publicBaseUrl + p, params);
  const r = await fetch(base + p, { method: 'POST', headers: { 'x-twilio-signature': sig, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params) });
  return r.text();
}

test('Render URL is picked up automatically', () => {
  assert.equal(config.publicBaseUrl, 'https://humsafar.onrender.com');
});

test('trial call: greeting gathers speech, Hindi on keypad 1, then a story, then keypad options', async () => {
  const greet = await post('/voice', { CallSid: 'CT1', From: '+919000000001' });
  assert.match(greet, /<Gather input="dtmf speech"/);
  assert.match(greet, /action="https:\/\/humsafar\.onrender\.com\/g\/turn\?lang=en"/);
  assert.doesNotMatch(greet, /ConversationRelay/);

  const hindi = await post('/g/turn?lang=en', { CallSid: 'CT1', Digits: '1' });
  assert.match(hindi, /language="hi-IN"/);
  assert.match(hindi, /lang=hi"/);

  const ask = await post('/g/turn?lang=hi', { CallSid: 'CT1', SpeechResult: 'बोर्ड परीक्षा में बहुत कम नंबर आए' });
  assert.match(ask, /<Say language="hi-IN"/);
  assert.match(ask, /<Gather/);

  const story = await post('/g/turn?lang=hi', { CallSid: 'CT1', SpeechResult: 'सब कज़िन से तुलना करते हैं' });
  assert.match(story, /बारहवीं का रिज़ल्ट/, 'reads the matching story (no recording yet)');
  assert.match(story, /<Gather/);

  const side = await post('/g/turn?lang=hi', { CallSid: 'CT1', Digits: '3' });
  assert.match(side, /दूसरी थैली/);
  const later = await post('/g/turn?lang=hi', { CallSid: 'CT1', SpeechResult: 'आगे क्या हुआ?' });
  assert.match(later, /सर्दी/);
  const rec = await post('/g/turn?lang=hi', { CallSid: 'CT1', Digits: '2' });
  assert.match(rec, /<Record /);
});

test('trial call: silence re-prompts, then ends politely', async () => {
  const one = await post('/g/turn?lang=en', { CallSid: 'CT2', SpeechResult: '' });
  assert.match(one, /still here/);
  await post('/g/turn?lang=en', { CallSid: 'CT2', SpeechResult: '' });
  const three = await post('/g/turn?lang=en', { CallSid: 'CT2', SpeechResult: '' });
  assert.match(three, /<Hangup\/>/);
});

test('trial call: crisis words get the helpline and no story', async () => {
  const r = await post('/g/turn?lang=en', { CallSid: 'CT3', SpeechResult: 'I want to end my life' });
  assert.match(r, /one four four one six/);
  const again = await post('/g/turn?lang=en', { CallSid: 'CT3', Digits: '1' });
  assert.doesNotMatch(again, /<Play>|Eight months/);
});

test('browser test page and API work with the key, and are hidden without it', async () => {
  assert.equal((await fetch(`${base}/try`)).status, 404);
  const page = await (await fetch(`${base}/try?key=k`)).text();
  assert.match(page, /Call Humsafar/);

  const call = (body) => fetch(`${base}/api/try?key=k`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
  const a = await call({ session: 's1', lang: 'en', text: 'I froze in my presentation' });
  assert.equal(a.stage, 'listening');
  const b = await call({ session: 's1', lang: 'en', text: 'my manager had to finish it' });
  assert.equal(b.stage, 'after_story');
  const story = b.actions.find((x) => x.storyId);
  assert.equal(story.storyId, 'en-04');
  assert.equal(story.title, 'Froze during a presentation');
  const c = await call({ session: 's1', digit: '0' });
  assert.equal(c.actions.at(-1).type, 'end');
});

test('admin key with + / = characters works even when + arrives as a space', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'humsafar-key-'));
  fs.mkdirSync(path.join(tmp, 'data'));
  fs.copyFileSync(new URL('../data/stories.json', import.meta.url), path.join(tmp, 'data', 'stories.json'));
  const h = createServer(loadConfig({ ADMIN_KEY: 'ab+c/d=', DATA_DIR: path.join(tmp, 'data') }), { log: { log() {}, warn() {}, error() {} } });
  const b = `http://127.0.0.1:${await h.start(0)}`;
  assert.equal((await fetch(`${b}/try?key=ab+c/d=`)).status, 200, 'raw + in the address bar');
  assert.equal((await fetch(`${b}/try?key=${encodeURIComponent('ab+c/d=')}`)).status, 200, 'encoded');
  assert.equal((await fetch(`${b}/try?key=ab+c`)).status, 404);
  await h.stop();
});

test('TRY_KEY opens only the test page, and turns are rate-limited', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'humsafar-trykey-'));
  fs.mkdirSync(path.join(tmp, 'data'));
  fs.copyFileSync(new URL('../data/stories.json', import.meta.url), path.join(tmp, 'data', 'stories.json'));
  const h = createServer(loadConfig({ ADMIN_KEY: 'admin1', TRY_KEY: 'dost2026', TRY_TURNS_PER_HOUR: '2', DATA_DIR: path.join(tmp, 'data') }), { log: { log() {}, warn() {}, error() {} } });
  const b = `http://127.0.0.1:${await h.start(0)}`;
  assert.equal((await fetch(`${b}/try?key=dost2026`)).status, 200);
  assert.equal((await fetch(`${b}/live?key=dost2026`)).status, 404, 'friends cannot open the live transcript');
  assert.equal((await fetch(`${b}/contributions?key=dost2026`)).status, 404);
  const turn = () => fetch(`${b}/api/try?key=dost2026`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ session: 'f', text: 'hello there friend' }) });
  assert.equal((await turn()).status, 200);
  assert.equal((await turn()).status, 200);
  assert.equal((await turn()).status, 429);
  await h.stop();
});

test('ai-check reports when the built-in lines were used', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'humsafar-ai-'));
  fs.mkdirSync(path.join(tmp, 'data'));
  fs.copyFileSync(new URL('../data/stories.json', import.meta.url), path.join(tmp, 'data', 'stories.json'));
  const h = createServer(loadConfig({ ADMIN_KEY: 'a', DATA_DIR: path.join(tmp, 'data') }), { log: { log() {}, warn() {}, error() {} } });
  const b = `http://127.0.0.1:${await h.start(0)}`;
  assert.equal((await fetch(`${b}/ai-check`)).status, 404);
  const r = await (await fetch(`${b}/ai-check?key=a`)).json();
  assert.equal(r.aiAnswered, false);
  assert.match(r.error, /No AI configured/);
  await h.stop();
});

test('ai-check with a working OpenAI-compatible AI: answer, timing and model list', async () => {
  const http = await import('node:http');
  const fake = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      res.setHeader('content-type', 'application/json');
      if (req.url.endsWith('/models')) return res.end(JSON.stringify({ data: [{ id: 'models/fast-lite-1' }, { id: 'big-pro' }] }));
      const sent = JSON.parse(body);
      assert.equal(sent.reasoning_effort, 'none');
      return res.end(JSON.stringify({ choices: [{ message: { content: '```json\n{"reply":"सुनिए","action":"connect","storyId":"hi-01"}\n```' } }] }));
    });
  });
  await new Promise((r) => fake.listen(0, r));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'humsafar-ai2-'));
  fs.mkdirSync(path.join(tmp, 'data'));
  fs.copyFileSync(new URL('../data/stories.json', import.meta.url), path.join(tmp, 'data', 'stories.json'));
  const h = createServer(loadConfig({
    ADMIN_KEY: 'a', DATA_DIR: path.join(tmp, 'data'), LLM_PROVIDER: 'openai', LLM_API_KEY: 'x', LLM_MODEL: 'm',
    LLM_REASONING_EFFORT: 'none', LLM_BASE_URL: `http://127.0.0.1:${fake.address().port}`,
  }), { log: { log() {}, warn() {}, error() {} } });
  const b = `http://127.0.0.1:${await h.start(0)}`;
  const r = await (await fetch(`${b}/ai-check?key=a`)).json();
  assert.equal(r.aiAnswered, true);
  assert.equal(r.fastEnoughForTrialCalls, true);
  assert.equal(r.decision.storyId, 'hi-01');
  assert.deepEqual(r.fasterModelsYouCanTry, ['fast-lite-1']);
  await h.stop();
  fake.close();
});

test('trial mode: GET webhooks and unsigned (proxied) requests still get TwiML', async () => {
  const greet = await (await fetch(`${base}/voice?CallSid=CG1&From=%2B919000000002&To=%2B15550000000`)).text();
  assert.match(greet, /<Gather/);
  const turn = await (await fetch(`${base}/g/turn?lang=en&CallSid=CG1&SpeechResult=${encodeURIComponent('I lost my job')}`)).text();
  assert.match(turn, /<Say/);
  const unsigned = await fetch(`${base}/voice`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: 'CallSid=CG2&From=%2B919000000003' });
  assert.equal(unsigned.status, 200);
});
