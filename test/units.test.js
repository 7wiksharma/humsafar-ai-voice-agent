import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

import { isCrisis } from '../src/safety.js';
import { detectLang } from '../src/lang.js';
import { pickStory } from '../src/matcher.js';
import { parseDecision, detectIntent, createBrain } from '../src/brain.js';
import { computeSignature, isValidSignature } from '../src/signature.js';
import { connectTwiml, recordTwiml, xmlEscape } from '../src/twiml.js';
import { loadConfig } from '../src/config.js';
import { maskNumber } from '../src/store.js';

const stories = JSON.parse(fs.readFileSync(new URL('../data/stories.json', import.meta.url), 'utf8'));

test('safety: catches crisis language in English, Roman Hindi and Devanagari', () => {
  for (const t of [
    'sometimes I want to die',
    'I keep thinking about killing myself',
    'I have been self-harming',
    'everyone would be better off without me',
    'mujhe marna chahta hoon',
    'ab jeena nahi chahta',
    'मैं आत्महत्या के बारे में सोचता हूँ',
    'मुझे मरना चाहिए',
  ]) assert.equal(isCrisis(t), true, t);
});

test('safety: ordinary sad or work talk is not flagged', () => {
  for (const t of [
    'I failed my board exam',
    'my dad passed away last year and I miss him',
    'this deadline is killing me',
    'papa ki dukaan band ho gayi',
    'marks bahut kam aaye',
  ]) assert.equal(isCrisis(t), false, t);
});

test('lang: detects Hindi from Twilio tag, Devanagari and Roman Hindi; short replies keep the language', () => {
  assert.equal(detectLang('anything', 'hi'), 'hi');
  assert.equal(detectLang('मुझे नौकरी नहीं मिल रही'), 'hi');
  assert.equal(detectLang('yaar mujhe kuch samajh nahi aa raha'), 'hi');
  assert.equal(detectLang('I lost my job last week'), 'en');
  assert.equal(detectLang('haan', '', 'hi'), 'hi');
  assert.equal(detectLang('okay', '', 'hi'), 'hi');
});

test('matcher: picks the story that fits, in the caller\'s language', () => {
  assert.equal(pickStory(stories, 'I got laid off and lost my job', { lang: 'en' }).id, 'en-01');
  assert.equal(pickStory(stories, 'board exam mein fail ho gaya, marks kam aaye', { lang: 'hi' }).id, 'hi-01');
  assert.equal(pickStory(stories, 'मैं नए शहर में बिल्कुल अकेला हूँ', { lang: 'hi' }).id, 'hi-02');
  assert.equal(pickStory(stories, 'I froze in my presentation in front of my manager', { lang: 'en' }).id, 'en-04');
  assert.equal(pickStory(stories, 'interview mein reject ho gaya', { lang: 'hi' }).id, 'hi-03');
});

test('matcher: never repeats a played story and falls back to the caller\'s language', () => {
  const s = pickStory(stories, 'I got laid off', { lang: 'en', exclude: ['en-01'] });
  assert.notEqual(s.id, 'en-01');
  assert.equal(pickStory(stories, 'hmm', { lang: 'hi' }).lang, 'hi');
  assert.equal(pickStory(stories, 'x', { exclude: stories.map((s2) => s2.id) }), null);
});

test('brain: reads JSON answers and rejects bad ones', () => {
  assert.deepEqual(parseDecision('Sure! {"reply":"Hi","action":"connect","storyId":"en-01"}'), { reply: 'Hi', action: 'connect', storyId: 'en-01' });
  assert.equal(parseDecision('{"reply":"Hi","action":"dance"}'), null);
  assert.equal(parseDecision('no json here'), null);
});

test('brain: intents after a story', () => {
  assert.equal(detectIntent('can I hear another one'), 'another');
  assert.equal(detectIntent('ek aur sunao'), 'another');
  assert.equal(detectIntent('I want to leave my own story'), 'record');
  assert.equal(detectIntent('apni kahani record karni hai'), 'record');
  assert.equal(detectIntent('no thanks, bye'), 'goodbye');
  assert.equal(detectIntent('bas shukriya'), 'goodbye');
  assert.equal(detectIntent('that was nice'), null);
});

test('brain: falls back to rules when the AI is unreachable', async () => {
  const quiet = { warn() {}, error() {} };
  const brain = createBrain({ llmProvider: 'openai', llmApiKey: 'x', llmModel: 'm', llmBaseUrl: 'http://127.0.0.1:9', llmTimeoutMs: 1000 }, quiet);
  const d = await brain.decide({ stage: 'listening', lang: 'en', text: 'I lost my job', turn: 1, history: [{ role: 'caller', text: 'I lost my job' }], stories, played: [] });
  assert.equal(d.action, 'connect');
  assert.ok(d.storyId);
});

test('signature: matches Twilio\'s algorithm, with and without the port', () => {
  const token = 'secret';
  const url = 'https://example.ngrok.app/voice';
  const params = { CallSid: 'CA1', From: '+911234567890' };
  const sig = computeSignature(token, url, params);
  assert.equal(isValidSignature(token, sig, url, params), true);
  assert.equal(isValidSignature(token, computeSignature(token, 'https://example.ngrok.app:443/voice', params), url, params), true);
  assert.equal(isValidSignature(token, sig, url, { ...params, From: '+10000000000' }), false);
  assert.equal(isValidSignature(token, '', url, params), false);
});

test('twiml: connects to the wss relay with bilingual settings, and records with a time limit', () => {
  const config = loadConfig({ PUBLIC_BASE_URL: 'https://line.example.com/' });
  const xml = connectTwiml(config, 'Hello & welcome');
  assert.match(xml, /<ConversationRelay url="wss:\/\/line\.example\.com\/relay"/);
  assert.match(xml, /welcomeGreeting="Hello &amp; welcome"/);
  assert.match(xml, /<Language code="multi"/);
  assert.match(xml, /<Connect action="https:\/\/line\.example\.com\/connect-action">/);
  assert.match(xml, /dtmfDetection="true"/);
  const en = connectTwiml(loadConfig({ LANGUAGE_MODE: 'en-US' }), 'Hi');
  assert.match(en, /language="en-US"/);
  assert.doesNotMatch(en, /<Language/);
  assert.match(recordTwiml(config, 'hi'), /<Record maxLength="120"/);
  assert.match(recordTwiml(config, 'hi'), /language="hi-IN"/);
  assert.equal(xmlEscape(`<"'&>`), '&lt;&quot;&apos;&amp;&gt;');
});

test('store: masks phone numbers', () => {
  assert.equal(maskNumber('+91 98765 43210'), '***3210');
  assert.equal(maskNumber(''), '***');
});

test('every Hindi story has Devanagari narration', () => {
  const hindi = stories.filter(s => s.lang === 'hi');
  assert.ok(hindi.length >= 10);
  for (const s of hindi) {
    assert.match(s.spokenText, /[अ-ह]/);
    assert.ok(s.text.length > 0);
  }
});

test('narrator settings apply only to multilingual ElevenLabs calls', () => {
  const xml = connectTwiml(loadConfig({ TTS_VOICE: 'operator', STORY_VOICE: 'story&voice' }), 'Hi');
  assert.match(xml, /<ConversationRelay [^>]*voice="operator"/);
  for (const code of ['hi-IN', 'en-US']) {
    assert.ok(xml.includes(`<Language code="${code}" ttsProvider="ElevenLabs" voice="story&amp;voice"`));
  }
  assert.doesNotMatch(connectTwiml(loadConfig({ STORY_VOICE: '' }), 'Hi'), /code="hi-IN"/);
});

test('the relay returns to the operator after English and Hindi AI stories', async () => {
  const { EventEmitter } = await import('node:events');
  const { handleRelayConnection } = await import('../src/relay.js');
  for (const [id, code] of [['en-01', 'en-US'], ['hi-01', 'hi-IN']]) {
    const ws = new EventEmitter();
    ws.readyState = ws.OPEN = 1;
    const sent = [];
    ws.send = raw => sent.push(JSON.parse(raw));
    const relay = handleRelayConnection(ws, {
      config: loadConfig({}), stories: stories.map(s => ({ ...s, hasAudio: true })), onEvent() {},
      brain: { decide: async () => ({ action: 'connect', storyId: id, reply: 'Listen.' }) },
    });
    ws.emit('message', JSON.stringify({ type: 'prompt', voicePrompt: 'A rough day', lang: code, last: true }));
    await relay.done();
    assert.deepEqual(sent.map(m => m.lang), ['multi', code, 'multi']);
    const s = stories.find(s => s.id === id);
    assert.equal(sent[1].token, s.spokenText || s.text);
    for (const digit of ['3', '4']) {
      ws.emit('message', JSON.stringify({ type: 'dtmf', digit }));
      await relay.done();
      assert.deepEqual(sent.slice(-3).map(m => m.lang), ['multi', code, 'multi']);
      assert.equal(sent.at(-2).token, digit === '3' ? s.otherSide : s.later);
    }
    ws.emit('close');
  }
});
