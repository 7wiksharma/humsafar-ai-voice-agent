// One WebSocket connection = one phone call through Twilio ConversationRelay.
// Twilio sends us the caller's words as text; we send back text to speak,
// audio to play, or "end" to hand the call back to our /connect-action webhook.
import { narratorCode } from './twiml.js';
import { isCrisis } from './safety.js';
import { createOperator } from './operator.js';

export function handleRelayConnection(ws, { config, brain, stories, audioUrl, onEvent, outreach, log = console }) {
  let callSid = 'unknown';
  const emit = (event) => onEvent({ callSid, at: Date.now(), ...event });
  // Use the AI narrator for scripted demos only. Leave contributed audio intact.
  const callStories = stories.map(s => s.demo && narratorCode(config, s.lang)
    ? { ...s, hasAudio: false } : s);
  const operator = createOperator({ brain, stories: callStories, audioUrl, onEvent: emit, deliver:outreach?.enabled ? (...args)=>outreach.request(callSid,...args) : undefined, log });
  const timers = new Set();

  const send = (msg) => {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
  };

  function perform(actions) {
    for (const a of actions) {
      if (a.type === 'say') {
        const msg = { type: 'text', token: a.text, last: true };
        if (config.languageMode === 'multi') {
          if(a.slow && config.ttsProvider==='ElevenLabs' && /-v[34]$/.test(config.voice || '')) msg.token='[slow, gentle voice] '+a.text;
          msg.lang = (a.placeholder && narratorCode(config, a.lang)) || 'multi';
        }
        send(msg);
      } else if (a.type === 'play') {
        // Stories play to the end: background noise shouldn't cut someone's story off.
        send({ type: 'play', source: a.url, interruptible: false, preemptible: false });
      } else if (a.type === 'end') {
        const t = setTimeout(() => {
          timers.delete(t);
          send({ type: 'end', handoffData: JSON.stringify(a.handoff) });
        }, a.delayMs || 0);
        timers.add(t);
      }
    }
  }

  // Process ordinary turns in order. Urgent input starts a fresh queue so
  // it never waits for a pending model call or replays old keypad choices.
  let queue = Promise.resolve();
  let generation = 0, pending = 0;
  const enqueue = (fn, urgent = false) => {
    if (urgent) {
      generation++;
      queue = Promise.resolve();
    }
    const current = generation;
    pending++;
    queue = queue.then(async () => {
      if (current !== generation) return;
      const actions = await fn();
      if (current === generation) perform(actions);
    }).catch((err) => log.error('[relay] error handling message:', err)).finally(()=>{pending--;});
  };

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      log.warn('[relay] ignoring non-JSON message');
      return;
    }
    if (!msg || operator.state.stage === 'ended') return;
    switch (msg.type) {
      case 'setup':
        if(callSid!=='unknown')break;
        callSid = msg.callSid || callSid;
        emit({ kind: 'call-start' });
        break;
      case 'prompt':
        // With partial prompts off, Twilio only sends finished sentences (last=true).
        if (msg.last === false) break;
        enqueue(() => operator.handleUtterance(msg.voicePrompt, msg.lang),
          operator.state.stage !== 'safety' && isCrisis(msg.voicePrompt));
        break;
      case 'dtmf':
        // A digit pressed before the menu must not become consent later.
        if (['1','2'].includes(String(msg.digit)) && pending) break;
        enqueue(() => operator.handleDtmf(String(msg.digit)), String(msg.digit) === '0');
        break;
      case 'interrupt':
        if(!operator.state.ghost)emit({ kind: 'interrupt' });
        break;
      case 'error':
        log.error('[relay] Twilio reported an error:', msg.description);
        break;
      default:
        break;
    }
  });

  ws.on('close', () => {
    generation++;
    operator.state.stage = 'ended';
    for (const t of timers) clearTimeout(t);
    emit({ kind: 'call-end' });
  });

  return { operator, done: () => queue };
}
