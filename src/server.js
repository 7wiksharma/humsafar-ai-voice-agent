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

import http from 'node:http';
import express from 'express';
import { WebSocketServer } from 'ws';
import { fileURLToPath } from 'node:url';

import { loadConfig } from './config.js';
import { createBrain } from './brain.js';
import { loadStories, refreshAudio } from './stories.js';
import { createStore, maskNumber } from './store.js';
import { handleRelayConnection } from './relay.js';
import { isValidSignature } from './signature.js';
import { GREETING } from './operator.js';
import { connectTwiml, recordTwiml, recordDoneTwiml, hangupTwiml, limitTwiml } from './twiml.js';
import { livePage } from './live.js';

export function createServer(config = loadConfig(), { brain, log = console } = {}) {
  const stories = loadStories(config.dataDir, config.audioDir);
  const store = createStore(config.dataDir);
  brain = brain || createBrain(config, log);
  const audioUrl = (file) => `${config.publicBaseUrl}/audio/${encodeURIComponent(file)}`;

  // ---- live event feed (for /live) ----
  const listeners = new Set();
  const recent = [];
  function onEvent(event) {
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
  app.use(express.urlencoded({ extended: false }));

  const twilioOnly = (req, res, next) => {
    if (!config.validateSignature) return next();
    const url = config.publicBaseUrl + req.originalUrl;
    if (isValidSignature(config.twilioAuthToken, req.get('X-Twilio-Signature'), url, req.body || {})) return next();
    log.warn(`[http] rejected unsigned request to ${req.originalUrl}`);
    return res.status(403).send('Forbidden');
  };
  const adminOnly = (req, res, next) => {
    if (config.adminKey && req.query.key === config.adminKey) return next();
    return res.status(404).send('Not found');
  };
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

  app.post('/voice', twilioOnly, (req, res) => {
    refreshAudio(stories, config.audioDir);
    // For calls Humsafar places itself (/call-me), count the person being called.
    const person = req.body.Direction === 'outbound-api' ? req.body.To : req.body.From;
    if (overDailyLimit(person || 'unknown')) return xml(res, limitTwiml());
    return xml(res, connectTwiml(config, GREETING.en));
  });

  // Test calls without dialling the US: Humsafar rings your own phone.
  // POST /call-me?key=ADMIN_KEY&to=+91XXXXXXXXXX  (only numbers in ALLOWED_OUTBOUND_NUMBERS)
  app.post('/call-me', adminOnly, async (req, res) => {
    const to = String(req.query.to || req.body.to || '').trim();
    if (!config.allowedOutbound.includes(to)) return res.status(400).json({ error: 'Number not in ALLOWED_OUTBOUND_NUMBERS' });
    if (!config.twilioAccountSid || !config.twilioAuthToken || !config.twilioNumber) {
      return res.status(500).json({ error: 'Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_NUMBER' });
    }
    try {
      const auth = Buffer.from(`${config.twilioAccountSid}:${config.twilioAuthToken}`).toString('base64');
      const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${config.twilioAccountSid}/Calls.json`, {
        method: 'POST',
        headers: { authorization: `Basic ${auth}`, 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ To: to, From: config.twilioNumber, Url: `${config.publicBaseUrl}/voice` }),
      });
      const body = await r.json();
      if (!r.ok) return res.status(502).json({ error: body.message || 'Twilio refused the call' });
      return res.json({ ok: true, callSid: body.sid });
    } catch (err) {
      return res.status(502).json({ error: err.message });
    }
  });

  app.post('/connect-action', twilioOnly, (req, res) => {
    let handoff = {};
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

  app.post('/record-done', twilioOnly, (req, res) => {
    xml(res, recordDoneTwiml(req.query.lang === 'hi' ? 'hi' : 'en'));
  });

  app.post('/recording-status', twilioOnly, (req, res) => {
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
    res.set({ 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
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
      handleRelayConnection(ws, { config, brain, stories, audioUrl, onEvent, log });
    });
  });

  return {
    app,
    server,
    stories,
    store,
    start(port = config.port) {
      return new Promise((resolve) => server.listen(port, () => resolve(server.address().port)));
    },
    stop() {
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
  if (config.adminKey) console.log(`  Live page: ${config.publicBaseUrl}/live?key=${config.adminKey}`);
  if (!config.validateSignature) console.log('  WARNING: Twilio signature check is OFF (set TWILIO_AUTH_TOKEN).');
}
