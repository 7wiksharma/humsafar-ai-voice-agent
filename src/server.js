// Humsafar web server: Twilio webhooks + the ConversationRelay WebSocket.
//
//   POST /voice            incoming call  -> hand the call to ConversationRelay
//   WS   /relay            the live conversation (see relay.js)
//   POST /connect-action   ConversationRelay ended -> record a story, or hang up
//   POST /record-done      recording finished -> thank the caller
//   POST /recording-status Twilio says the recording file is ready -> save it for review
//   GET  /audio/<file>     the story recordings Twilio plays
//   GET  /live?key=...     live transcript page (for the demo video)
//   GET  /health           quick check that the server is up

import { outreach } from './outreach.js';
import http from 'node:http';
import express from 'express';
import { webAI } from './web-ai.js';
import { WebSocketServer } from 'ws';
import { fileURLToPath } from 'node:url';

import { loadConfig } from './config.js';
import { createBrain, listModels } from './brain.js';
import { loadStories, refreshAudio } from './stories.js';
import { createStore, maskNumber } from './store.js';
import { handleRelayConnection } from './relay.js';
import { isValidSignature } from './signature.js';
import { GREETING } from './operator.js';
import {
  connectTwiml, recordTwiml, recordDoneTwiml, hangupTwiml, limitTwiml,
  trialGreetingTwiml, trialPromptTwiml, trialActionsTwiml,
} from './twiml.js';
import { livePage } from './live.js';
import { tryPage } from './try.js';
import { createSessions } from './sessions.js';

export function createServer(config = loadConfig(), { brain, log = console } = {}) {
  const out=outreach(config);
  const active=new Map();
  const totals={calls:0,ended:0,seconds:0,hi:0,en:0};
  function closeCall(id) {
    const current=active.get(id);
    if(!current)return;
    totals.ended++; totals.seconds+=Math.max(0,(Date.now()-current.start)/1000);
    active.delete(id);
  }
  const stories = loadStories(config.dataDir, config.audioDir);
  const store = createStore(config.dataDir);
  const injectedBrain = Boolean(brain);
  brain = brain || createBrain(config, log);
  // Trial calls and the browser test page wait on each answer, and Twilio only waits
  // 5 seconds for one, so give the AI less time there before falling back.
  const fastBrain = injectedBrain || brain.name === 'mock' ? brain : createBrain({ ...config, llmTimeoutMs: Math.min(config.llmTimeoutMs, 3500) }, log);
  const audioUrl = (file) => `${config.publicBaseUrl}/audio/${encodeURIComponent(file)}`;

  // ---- live event feed (for /live) ----
  const listeners = new Set();
  const recent = [];
  function onEvent(event) {
    const id=event.callSid;
    if(event.kind==='forget'){
      for(let i=recent.length-1;i>=0;i--)if(recent[i].callSid===id)recent.splice(i,1);
      out.finish(id,true);
      for(const send of listeners)send(event);
      return;
    }
    if(event.kind==='safety')out.finish(id,true);
    if(event.kind==='call-end')closeCall(id);
    const session=active.get(id);
    if(session && ['hi','en'].includes(event.lang) && !session[event.lang]){
      session[event.lang]=true; totals[event.lang]++;
    }
    if (event.kind === 'story') store.recordPlay(event.id);
    recent.push(event);
    if (recent.length > 200) recent.shift();
    for (const send of listeners) send(event);
  }

  // ---- per-number daily limit (protects the $25 credit) ----
  const callCounts = new Map();
  function overDailyLimit(from) {
    const key = `${new Date().toISOString().slice(0, 10)}:${from}`;
    const n = (callCounts.get(key) || 0) + 1;
    callCounts.set(key, n);
    return n > config.maxCallsPerNumberPerDay;
  }

  const app = express();
  app.disable('x-powered-by');
  // Serve only the dedicated homepage and explicitly scripted stories.
  app.use(express.static(fileURLToPath(new URL('../public/site/', import.meta.url))));
  // Public, browser-only operator. No credentials, server brain or live feed.
  for (const name of ['operator', 'rules', 'safety', 'lang', 'matcher', 'practice', 'companion']) {
    app.get('/demo-lib/' + name + '.js', (req, res) => res.sendFile(fileURLToPath(new URL('./' + name + '.js', import.meta.url))));
  }
  app.get('/demo', (req, res) => res.set(privateHeaders).type('html').send(tryPage(null)));
  app.get('/demo-library.json', (req, res) => res.json(stories.filter(s => s.demo === true)
    .map(({ id, demo, lang, title, text, spokenText, reflection, keywords, perspective, otherSide, later }) =>
      ({ id, demo, lang, title, text, spokenText, reflection, keywords, perspective, otherSide, later }))));
  app.get('/library.json', (req, res) => res.json(stories.filter(s => s.demo === true)
    .map(({ lang, title, text, spokenText, perspective, otherSide, later }) => ({
      lang, title, text: spokenText || text, perspective, otherSide, later,
    }))));
  app.set('trust proxy', 1); // Render and ngrok sit in front of the app
  app.use(express.urlencoded({ extended: false }));

  // Twilio may call webhooks with POST (fields in the body) or GET (fields in the URL).
  const params = (req) => ({ ...req.query, ...(req.body || {}) });
  const twilioOnly = (req, res, next) => {
    const path = req.originalUrl.split('?')[0];
    if (!config.validateSignature) {
      log.log(`[twilio] ${req.method} ${path}`);
      return next();
    }
    const sig = req.get('X-Twilio-Signature');
    const url = config.publicBaseUrl + req.originalUrl;
    const ok = isValidSignature(config.twilioAuthToken, sig, url, req.method === 'POST' ? req.body || {} : {});
    log.log(`[twilio] ${req.method} ${path} signature=${ok ? 'ok' : sig ? 'mismatch' : 'missing'}`);
    if (ok || config.signatureMode !== 'enforce') return next();
    return res.status(403).send('Forbidden');
  };
  // In a URL, "+" turns into a space, so a key like "ab+cd" arrives as "ab cd".
  const givenKey = (req) => String(req.query.key || '').replace(/ /g, '+');
  // Private pages include credentials or caller data. Keep URLs out of Referer headers.
  const privateHeaders = { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };
  const adminOnly = (req, res, next) => {
    res.set(privateHeaders);
    if (config.adminKey && givenKey(req) === config.adminKey) return next();
    return res.status(404).send('Not found');
  };
  // The test page opens with the admin key or the shareable TRY_KEY.
  const testersOnly = (req, res, next) => {
    res.set(privateHeaders);
    const k = givenKey(req);
    if ((config.adminKey && k === config.adminKey) || (config.tryKey && k === config.tryKey)) return next();
    return res.status(404).send('Not found');
  };
  // Simple per-IP limit for /api/try.
  const tryHits = new Map();
  const tryLimit = (req, res, next) => {
    const hour = Math.floor(Date.now() / 3600000);
    const key = `${hour}:${req.ip}`;
    const n = (tryHits.get(key) || 0) + 1;
    tryHits.set(key, n);
    if (tryHits.size > 5000) tryHits.clear();
    if (n > config.tryTurnsPerHour) return res.status(429).json({ error: 'Too many turns this hour. Please try again later.' });
    return next();
  };
  app.use('/web-ai', webAI(config, stories, tryLimit));
  const xml = (res, body) => res.type('text/xml').send(body);

  app.get('/health', (req, res) => {
    refreshAudio(stories, config.audioDir);
    res.json({
      ok: true,
      brain: brain.name,
      languageMode: config.languageMode,
      stories: stories.length,
      recordingsReady: stories.filter((s) => s.hasAudio).map((s) => s.id),
    });
  });

  app.all('/voice', twilioOnly, (req, res) => {
    refreshAudio(stories, config.audioDir);
    const p = params(req);
    // For calls Humsafar places itself (/call-me), count the person being called.
    const person = p.Direction === 'outbound-api' ? p.To : p.From;
    if (overDailyLimit(person || 'unknown')) return xml(res, limitTwiml());
    if(p.CallSid && !active.has(p.CallSid)){
      active.set(p.CallSid,{start:Date.now()}); totals.calls++;
      if(active.size>1000)active.delete(active.keys().next().value);
      out.bind(p.CallSid,person);
    }
    if (config.voiceEngine === 'gather') return xml(res, trialGreetingTwiml(config));
    return xml(res, connectTwiml(config, GREETING.en));
  });

  app.post('/missed',twilioOnly,(req,res)=>{
    const p=req.body;
    if(out.enabled && p.Direction==='inbound' && p.To===(config.missedNumber||config.twilioNumber) && p.CallSid)
      out.queue('missed',p.From,Date.now()+12000);
    return xml(res,'<Response><Reject reason="busy"/></Response>');
  });
  app.post('/follow/:phase/:id',twilioOnly,(req,res)=>xml(res,out.answer(req.params.id,req.params.phase,req.body)));
  app.post('/call-status',twilioOnly,(req,res)=>{
    if(['completed','canceled','failed','no-answer','busy'].includes(req.body.CallStatus)){
      closeCall(req.body.CallSid); out.finish(req.body.CallSid,req.body.CallStatus!=='completed');
      sessions.end(req.body.CallSid);
    }
    res.sendStatus(204);
  });
  app.get('/impact',adminOnly,(req,res)=>{
    const cells=[['Calls',totals.calls],['Hindi calls',totals.hi],['English calls',totals.en],
      ['Average completed seconds',Math.round(totals.seconds/(totals.ended||1))],
      ['Promises marked done',out.metrics.completed],['Outbound requests submitted',out.metrics.submitted]];
    res.type('html').send(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Humsafar · Impact</title>
    <style>body{background:#0a1026;color:#ffe2aa;max-width:900px;margin:8vh auto;padding:1rem;font:18px system-ui}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px}article{padding:24px;border:1px solid #886d52;border-radius:18px;background:#181e35;color:white}strong{display:block;font:46px Georgia;color:#f3ca8b}</style>
    <h1>Humsafar · Impact</h1><p>Since server start · Includes test calls. Languages may overlap. Completion is self-reported.</p><main>${cells.map(([title,value])=>'<article><strong>'+value+'</strong>'+title+'</article>').join('')}</main>`);
  });
  app.get('/gift',(req,res)=>{
    res.set(privateHeaders);res.set('Content-Security-Policy',"default-src 'none'; form-action 'self'; frame-ancestors 'none'");
    res.type('html').send(`<!doctype html><title>Humsafar · Gift a call</title><h1>Gift a call</h1><p>Admin only. Voice delivery ${out.enabled?'enabled. Charges apply.':'disabled.'} Schedule within seven days. No sensitive details.</p>
    <form method="post"><label>Admin key <input type="password" name="key" required></label><label>Recipient (+country code)<input name="to" required></label><select name="lang"><option>hi</option><option>en</option></select>
    <label>Delay in minutes<input type="number" name="minutes" min="1" max="10080"></label><textarea name="message" maxlength="160"></textarea>
    <label><input type="checkbox" name="consent">Recipient opted in to this call</label>
    <button name="action" value="schedule">Schedule call</button><button name="action" value="cancel">Cancel queued deliveries for number</button></form>`);
  });
  app.post('/gift',(req,res)=>{
    res.set(privateHeaders);
    const b=req.body;
    if(!config.adminKey||b?.key!==config.adminKey)return res.sendStatus(403);
    if(b.action==='cancel'){out.cancel(b.to);return res.sendStatus(204);}
    const minutes=Number(b.minutes);
    if(b.action!=='schedule'||b.consent!=='on'||!Number.isInteger(minutes)||minutes<1||
      !out.queue('gift',b.to,Date.now()+minutes*60000,b.message,b.lang))return res.status(400).send('Not queued. Check consent, configuration, schedule and limits.');
    res.status(202).send('Gift queued. A restart can cancel this test delivery.');
  });
  // ---- Trial mode: each caller turn is one webhook (see twiml.js) ----
  const sessions = createSessions({ brain: fastBrain, stories, audioUrl, onEvent, outreach:out });

  const TRIAL_STILL_HERE = { en: 'I\'m still here. Take your time, and tell me when you\'re ready.', hi: 'मैं यहीं हूँ। आराम से, जब तैयार हों तब बताइए।' };

  app.all('/g/turn', twilioOnly, async (req, res) => {
    const p = params(req);
    const callSid = p.CallSid || 'unknown';
    const session = sessions.get(callSid);
    const op = session.operator;
    const heardLang = req.query.lang === 'hi' ? 'hi' : 'en';
    const digit = String(p.Digits || '').trim();
    const speech = String(p.SpeechResult || '').trim();

    // Seven switches languages on both voice engines.


    let actions = [];
    if (digit) actions = op.handleDtmf(digit);
    else if (speech) actions = await op.handleUtterance(speech, heardLang);

    if (actions.length === 0) {
      session.empties += 1;
      if (session.empties >= 3) {
        sessions.end(callSid);
        return xml(res, trialActionsTwiml(config, [{ type: 'end', handoff: { action: 'goodbye' } }], op.state.lang));
      }
      return xml(res, trialPromptTwiml(config, TRIAL_STILL_HERE[op.state.lang], op.state.lang));
    }
    session.empties = 0;
    if (actions.some((a) => a.type === 'end')) sessions.end(callSid);
    return xml(res, trialActionsTwiml(config, actions, op.state.lang));
  });

  // ---- Browser test page: talk to the operator from a phone's Chrome, no Twilio ----
  const trySessions = createSessions({ brain: fastBrain, stories, audioUrl, onEvent });
  app.get('/try', testersOnly, (req, res) => res.type('html').send(tryPage(req.query.key)));
  app.post('/api/try', testersOnly, tryLimit, express.json({ limit: '10kb' }), async (req, res) => {
    const id = `web-${String(req.body?.session || 'x').slice(0, 40)}`;
    const session = trySessions.get(id);
    const op = session.operator;
    if (req.body?.lang === 'hi' || req.body?.lang === 'en') op.state.lang = req.body.lang;
    const text = String(req.body?.text || '').slice(0, 1000);
    const digit = String(req.body?.digit || '');
    refreshAudio(stories, config.audioDir);
    const actions = digit ? op.handleDtmf(digit) : await op.handleUtterance(text, req.body?.lang || '');
    if (actions.some((a) => a.type === 'end')) trySessions.end(id);
    const titles = Object.fromEntries(stories.map((st) => [st.id, st.title]));
    res.json({
      stage: op.state.stage, ghost:op.state.ghost, slow:op.state.slow,
      lang: op.state.lang,
      actions: actions.map((a) => (a.storyId ? { ...a, title: titles[a.storyId] } : a)),
    });
  });

  // Test calls without dialling the US: Humsafar rings your own phone.
  // POST /call-me?key=ADMIN_KEY&to=+91XXXXXXXXXX  (only numbers in ALLOWED_OUTBOUND_NUMBERS)
  // Never put the admin key or destination in the browser URL.
  app.get('/call-me', (req, res) => {
    res.set(privateHeaders);
    if (!out.enabled) return res.type('text').send('Humsafar outbound test calls are disabled.');
    res.set('Content-Security-Policy', "default-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
    res.type('html').send(`<!doctype html><html lang="en"><meta charset="utf-8">
      <meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Humsafar test call</title><h1>Humsafar test call</h1>
      <p>Admin only. One call to an approved number. Twilio usage charges apply.</p>
      <form method="post" action="/call-me" autocomplete="off">
        <p><label>Approved number <input type="tel" name="to" required></label></p>
        <p><label>Admin key <input type="password" name="key" autocomplete="off" required></label></p>
        <button>Call once</button>
      </form></html>`);
  });
  const lastDial = new Map();
  app.post('/call-me', (req, res, next) => {
    if (config.adminKey && req.body?.key === config.adminKey) {
      res.set(privateHeaders);
      return next();
    }
    return adminOnly(req, res, next);
  }, async (req, res) => {
    if (!out.enabled) return res.status(403).json({ error: 'Outbound test calls are disabled' });
    const to = String(req.query.to || req.body?.to || '').trim();
    if (!config.allowedOutbound.includes(to)) return res.status(400).json({ error: 'Number not in ALLOWED_OUTBOUND_NUMBERS' });
    if (!config.twilioAccountSid || !config.twilioAuthToken || !config.twilioNumber) {
      return res.status(500).json({ error: 'Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_NUMBER' });
    }
    const now = Date.now();
    if (now - (lastDial.get(to) || 0) < 60000) {
      return res.status(429).json({ error: 'Please wait one minute between test calls.' });
    }
    lastDial.set(to, now);
    try {
      const auth = Buffer.from(`${config.twilioAccountSid}:${config.twilioAuthToken}`).toString('base64');
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${config.twilioAccountSid}/Calls.json`, {
        method: 'POST',
        headers: { authorization: `Basic ${auth}`, 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ To: to, From: config.twilioNumber, TimeLimit: '180', Url: `${config.publicBaseUrl}/voice` }),
      });
      const body = await r.json();
      if (!r.ok) return res.status(502).json({ error: body.message || 'Twilio refused the call' });
      return res.json({ ok: true, callSid: body.sid });
    } catch (err) {
      return res.status(502).json({ error: err.message });
    }
  });

  app.all('/connect-action', twilioOnly, (req, res) => {
    let handoff = {};
    req.body = params(req);
    try {
      handoff = JSON.parse(req.body.HandoffData || '{}');
    } catch {
      handoff = {};
    }
    if (req.body.SessionStatus === 'failed') {
      log.error('[relay] session failed:', req.body.ErrorCode, req.body.ErrorMessage);
    }
    if (handoff.action === 'record') return xml(res, recordTwiml(config, handoff.lang === 'hi' ? 'hi' : 'en'));
    return xml(res, hangupTwiml());
  });

  app.all('/record-done', twilioOnly, (req, res) => {
    xml(res, recordDoneTwiml(req.query.lang === 'hi' ? 'hi' : 'en'));
  });

  app.all('/recording-status', twilioOnly, (req, res) => {
    req.body = params(req);
    if (req.body.RecordingStatus === 'completed' || req.body.RecordingUrl) {
      store.addContribution({
        recordingSid: req.body.RecordingSid,
        recordingUrl: req.body.RecordingUrl,
        durationSeconds: Number(req.body.RecordingDuration) || null,
        callSid: req.body.CallSid,
        from: maskNumber(req.body.From),
      });
      onEvent({ kind: 'contribution', callSid: req.body.CallSid, at: Date.now() });
    }
    res.sendStatus(204);
  });

  app.use('/audio', express.static(config.audioDir, { fallthrough: false, maxAge: '1h' }));

  app.get('/live', adminOnly, (req, res) => res.type('html').send(livePage(req.query.key)));
  app.get('/events', adminOnly, (req, res) => {
    res.set({ 'content-type': 'text/event-stream', connection: 'keep-alive' });
    res.flushHeaders();
    const send = (e) => res.write(`data: ${JSON.stringify(e)}\n\n`);
    recent.forEach(send);
    listeners.add(send);
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => {
      clearInterval(ping);
      listeners.delete(send);
    });
  });
  // Quick check that the AI key works: /ai-check?key=ADMIN_KEY
  // Calls the AI with a long time limit, shows the real error, how long it took,
  // and the fastest-looking models the provider offers.
  app.get('/ai-check', adminOnly, async (req, res) => {
    const sample = 'Board exam mein bahut kam marks aaye, ghar pe sab cousin se compare karte hain';
    const ctx = {
      stage: 'listening', lang: 'hi', text: sample, allText: sample, turn: 1,
      history: [{ role: 'caller', text: sample }], stories, played: [],
    };
    const probe = await brain.probe(ctx, 20000);
    let models;
    if (config.llmProvider === 'openai' && config.llmApiKey) {
      try {
        models = (await listModels(config)).filter((id) => /flash|lite|mini|fast|instant|haiku/i.test(id)).slice(0, 30);
      } catch (err) {
        models = `could not list models: ${err.message}`;
      }
    }
    const phoneLimitMs = Math.min(config.llmTimeoutMs, 3500);
    res.json({
      provider: config.llmProvider,
      model: config.llmModel || '(default)',
      reasoningEffort: config.llmReasoningEffort || '(default)',
      aiAnswered: probe.ok,
      ms: probe.ms,
      fastEnoughForTrialCalls: probe.ok ? probe.ms <= phoneLimitMs : false,
      error: probe.error,
      unreadableAnswer: probe.raw,
      decision: probe.decision,
      lastErrorDuringCalls: brain.lastError,
      fasterModelsYouCanTry: models,
    });
  });
  app.get('/contributions', adminOnly, (req, res) => res.json({ plays: store.plays(), contributions: store.contributions() }));

  // ---- WebSocket for ConversationRelay ----
  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    const { pathname } = new URL(req.url, 'http://x');
    if (pathname !== '/relay') return socket.destroy();
    if (config.wsSignature !== 'off' && config.twilioAuthToken) {
      const ok = isValidSignature(config.twilioAuthToken, req.headers['x-twilio-signature'], config.publicWsUrl + (req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : ''));
      if (!ok && config.wsSignature === 'enforce') {
        log.warn('[ws] rejected unsigned WebSocket connection');
        return socket.destroy();
      }
      if (!ok) log.warn('[ws] WebSocket signature did not match (WS_SIGNATURE=warn, allowing).');
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      handleRelayConnection(ws, { config, brain, stories, audioUrl, onEvent, outreach:out, log });
    });
  });

  const timer=out.enabled?setInterval(()=>out.tick(),5000).unref():null;
  return {
    app,
    server,
    stories,
    store,
    start(port = config.port) {
      return new Promise((resolve) => server.listen(port, () => resolve(server.address().port)));
    },
    stop() {
      clearInterval(timer);
      for (const client of wss.clients) client.terminate();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

// Run directly: `npm start`
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const config = loadConfig();
  const humsafar = createServer(config);
  const port = await humsafar.start();
  const ready = humsafar.stories.filter((s) => s.hasAudio).length;
  console.log(`Humsafar is listening on port ${port}`);
  console.log(`  Twilio voice webhook: ${config.publicBaseUrl}/voice`);
  console.log(`  AI brain: ${createBrain(config, { warn() {} }).name} | language: ${config.languageMode}`);
  console.log(`  Stories: ${humsafar.stories.length} (${ready} with recordings)`);
  console.log(`  Phone mode: ${config.voiceEngine === 'gather' ? 'gather (Twilio trial)' : 'ConversationRelay'}`);
  if (config.adminKey) console.log('  Admin pages enabled. Keep access URLs private.');
  if (!config.validateSignature) console.log('  WARNING: Twilio signature check is OFF (set TWILIO_AUTH_TOKEN).');
}
