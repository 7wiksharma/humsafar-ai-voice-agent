// End-to-end: starts the real server and talks to it the way Twilio does.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import WebSocket from 'ws';
import { createServer } from '../src/server.js';
import { loadConfig } from '../src/config.js';
import { computeSignature } from '../src/signature.js';

const TOKEN = 'test-auth-token';
let humsafar; let base; let config;

before(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'humsafar-'));
  const dataDir = path.join(tmp, 'data');
  const audioDir = path.join(tmp, 'audio');
  fs.mkdirSync(dataDir);
  fs.mkdirSync(audioDir);
  fs.copyFileSync(new URL('../data/stories.json', import.meta.url), path.join(dataDir, 'stories.json'));
  fs.writeFileSync(path.join(audioDir, 'en-01-layoff.mp3'), 'fake mp3');
  config = loadConfig({
    PUBLIC_BASE_URL: 'https://line.example.com',
    TWILIO_AUTH_TOKEN: TOKEN,
    DATA_DIR: dataDir,
    AUDIO_DIR: audioDir,
    ADMIN_KEY: 'admin',
    ALLOWED_OUTBOUND_NUMBERS: '+12025550123',
    STORY_VOICE: '', // This fixture exercises the optional MP3 playback route.
    MAX_CALLS_PER_NUMBER_PER_DAY: '2',
  });
  const quiet = { log() {}, warn() {}, error() {} };
  humsafar = createServer(config, { log: quiet });
  const port = await humsafar.start(0);
  base = `http://127.0.0.1:${port}`;
});

after(() => humsafar.stop());

// POST like Twilio, with a valid signature for the public URL.
async function twilioPost(pathname, params, { sign = true } = {}) {
  const headers = { 'content-type': 'application/x-www-form-urlencoded' };
  if (sign) headers['x-twilio-signature'] = computeSignature(TOKEN, config.publicBaseUrl + pathname, params);
  return fetch(base + pathname, { method: 'POST', headers, body: new URLSearchParams(params) });
}

test('incoming call gets ConversationRelay TwiML', async () => {
  const res = await twilioPost('/voice', { CallSid: 'CA1', From: '+911111111111' });
  assert.equal(res.status, 200);
  const xml = await res.text();
  assert.match(xml, /<ConversationRelay url="wss:\/\/line\.example\.com\/relay"/);
  assert.match(xml, /welcomeGreeting="Humsafar line/);
});

test('unsigned webhooks are rejected', async () => {
  const res = await twilioPost('/voice', { CallSid: 'CA2', From: '+912222222222' }, { sign: false });
  assert.equal(res.status, 403);
});

test('daily limit per number protects the credit', async () => {
  const from = { CallSid: 'CA3', From: '+913333333333' };
  await twilioPost('/voice', from);
  await twilioPost('/voice', from);
  const third = await (await twilioPost('/voice', from)).text();
  assert.match(third, /call again tomorrow/);
});

test('connect-action: record handoff starts a recording, anything else hangs up', async () => {
  const rec = await (await twilioPost('/connect-action', { SessionStatus: 'ended', HandoffData: JSON.stringify({ action: 'record', lang: 'hi' }) })).text();
  assert.match(rec, /<Record /);
  assert.match(rec, /language="hi-IN"/);
  const bye = await (await twilioPost('/connect-action', { SessionStatus: 'ended', HandoffData: JSON.stringify({ action: 'goodbye' }) })).text();
  assert.match(bye, /<Hangup\/>/);
  const broken = await (await twilioPost('/connect-action', { SessionStatus: 'failed', HandoffData: 'not json' })).text();
  assert.match(broken, /<Hangup\/>/);
});

test('recorded stories are saved for review with a masked number', async () => {
  const res = await twilioPost('/recording-status', {
    RecordingStatus: 'completed', RecordingSid: 'RE1', RecordingUrl: 'https://api.twilio.com/rec/RE1', RecordingDuration: '42', CallSid: 'CA9', From: '+919876543210',
  });
  assert.equal(res.status, 204);
  const data = await (await fetch(`${base}/contributions?key=admin`)).json();
  assert.equal(data.contributions.at(-1).from, '***3210');
  assert.equal(data.contributions.at(-1).status, 'pending_review');
  assert.equal((await fetch(`${base}/contributions?key=wrong`)).status, 404);
});

test('audio files are served and health reports which recordings exist', async () => {
  assert.equal(await (await fetch(`${base}/audio/en-01-layoff.mp3`)).text(), 'fake mp3');
  const health = await (await fetch(`${base}/health`)).json();
  assert.deepEqual(health.recordingsReady, ['en-01']);
  assert.equal(health.brain, 'mock');
});

test('a full call over the WebSocket, the way ConversationRelay talks', async () => {
  const ws = new WebSocket(base.replace('http', 'ws') + '/relay');
  const inbox = [];
  const waiters = [];
  ws.on('message', (m) => {
    inbox.push(JSON.parse(m.toString()));
    waiters.splice(0).forEach((w) => w());
  });
  const next = (pred, ms = 9000) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out waiting for message')), ms);
    const check = () => {
      const i = inbox.findIndex(pred);
      if (i !== -1) { clearTimeout(timer); resolve(inbox.splice(i, 1)[0]); } else waiters.push(check);
    };
    check();
  });
  await new Promise((r) => ws.on('open', r));
  const send = (m) => ws.send(JSON.stringify(m));

  send({ type: 'setup', sessionId: 'VX1', callSid: 'CA100', from: '+919999999999', to: '+15550000000', customParameters: {} });
  send({ type: 'prompt', voicePrompt: 'I got laid off last week', lang: 'en', last: true });
  const ask = await next((m) => m.type === 'text');
  assert.equal(ask.last, true);
  assert.equal(ask.lang, 'multi');

  send({ type: 'prompt', voicePrompt: 'and I have not told anyone', lang: 'en', last: true });
  const play = await next((m) => m.type === 'play');
  assert.equal(play.source, 'https://line.example.com/audio/en-01-layoff.mp3');
  assert.equal(play.interruptible, false);

  send({ type: 'dtmf', digit: '2' });
  const end = await next((m) => m.type === 'end');
  assert.deepEqual(JSON.parse(end.handoffData), { action: 'record', lang: 'en' });
  ws.close();
});

test('call-me is disabled even for authenticated requests to an approved number', async () => {
  assert.equal((await fetch(`${base}/call-me?key=wrong&to=%2B911234567890`, { method: 'POST' })).status, 404);
  const res = await fetch(`${base}/call-me?key=admin&to=%2B911234567890`, { method: 'POST' });
  assert.equal(res.status, 403);
  assert.match(await (await fetch(base+'/call-me')).text(), /disabled/);
  assert.equal((await fetch(base+'/call-me',{method:'POST',body:new URLSearchParams({key:'admin',to:'+12025550123'})})).status,403);
});

test('private responses prevent caching and referrer leaks', async () => {
  for (const route of ['/live', '/try', '/contributions']) {
    const res = await fetch(`${base}${route}?key=admin`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
    await res.text();
  }
});

test('server startup keeps credentials out of logs', { timeout: 10000 }, async (t) => {
  const key = 'private-startup-test-key';
  const child = spawn(process.execPath, [fileURLToPath(new URL('../src/server.js', import.meta.url))], {
    env: { PORT: '0', ADMIN_KEY: key, TRY_KEY: 'private-tester-key' },
  });
  t.after(() => child.kill());
  let output = '';
  for (const stream of [child.stdout, child.stderr]) {
    stream.on('data', (chunk) => {
      output += chunk;
      // With no Twilio token the final startup line is a warning.
      if (output.includes('Twilio signature check is OFF')) child.kill();
    });
  }
  await once(child, 'close');
  assert.match(output, /Humsafar is listening/);
  assert.match(output, /Twilio signature check is OFF/);
  assert.ok(!output.includes(key));
  assert.ok(!output.includes('private-tester-key'));
});

test('public journey lists only scripted reader fields', async () => {
  const home = await fetch(base + '/');
  assert.match(await home.text(), /Try free in browser/);
  const library = await (await fetch(base + '/library.json')).json();
  assert.equal(library.length, humsafar.stories.filter(s => s.demo === true).length);
  for (const story of library) {
    assert.deepEqual(Object.keys(story).sort(), ['lang','later','otherSide','perspective','text','title']);
    assert.ok(story.text && story.otherSide && story.later);
  }
  assert.equal((await fetch(base + '/data/stories.json')).status, 404);
});

test('public browser demo uses only local rules and scripted stories', async () => {
  const html = await (await fetch(base + '/demo')).text();
  assert.match(html, /Start free demo/);
  assert.doesNotMatch(html, /api\/try|call-me|const KEY|tel:/);
  const script = html.split('<script>')[1].split('</script>')[0];
  new Function(script);
  for (const name of ['operator','rules','lang','matcher','safety','practice']) {
    assert.equal((await fetch(base + '/demo-lib/' + name + '.js')).status, 200);
  }
  assert.equal((await fetch(base + '/demo-lib/server.js')).status, 404);
  const stories = await (await fetch(base + '/demo-library.json')).json();
  const {createOperator} = await import('../src/operator.js');
  const {mockDecide} = await import('../src/rules.js');
  const op = createOperator({stories,brain:{decide:mockDecide}});
  await op.handleUtterance('I froze during a presentation', 'en');
  const answer = await op.handleUtterance('My manager had to finish it', 'en');
  assert.ok(answer.some(a => a.type === 'say' && a.storyId === 'en-04'));
  assert.ok(answer.at(-1).reflection);
  const talk = createOperator({stories,brain:{decide:mockDecide}});
  const offer = await talk.handleUtterance('I feel behind my friends. Motivate me');
  assert.match(offer.at(-1).text,/Want to hear/);
  assert.ok((await talk.handleUtterance('yes')).at(-1).reflection);
  assert.ok(op.handleDtmf('3').some(a => a.scene === 'otherSide'));
});

test('impact is aggregate only, outreach is dormant, new browser modules are available',async()=>{
  assert.equal((await fetch(base+'/impact')).status,404);
  const html=await (await fetch(base+'/impact?key=admin')).text();
  assert.match(html,/Promises marked done/);
  assert.doesNotMatch(html,/\+91|CA100|999999/);
  assert.equal((await fetch(base+'/demo-lib/companion.js')).status,200);
  assert.equal((await fetch(base+'/demo-lib/outreach.js')).status,404);
  assert.equal((await twilioPost('/missed',{From:'+12025550123'},{sign:false})).status,403);
  assert.match(await (await twilioPost('/missed',{Direction:'inbound',CallSid:'TEST'})).text(),/<Reject/);
  assert.match(await (await fetch(base+'/gift')).text(),/disabled/);
  assert.equal((await fetch(base+'/gift',{method:'POST',body:new URLSearchParams({key:'admin',action:'schedule',minutes:'3',consent:'on',message:'Hi'})})).status,400);
});
