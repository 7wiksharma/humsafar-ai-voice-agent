// The "brain" writes the operator's next line and decides what happens next.
// Every brain returns the same shape:
//   { reply: string, action: 'ask'|'connect'|'another'|'record'|'goodbye'|'stay', storyId?: string }
//
// Three kinds:
//   mock      - rules only, no API key, instant. Good for testing and as a fallback.
//   anthropic - Claude through the Anthropic Messages API.
//   openai    - any OpenAI-compatible chat API (Gemini, Groq, OpenAI...).
// If the AI call fails or is too slow, we fall back to the mock answer so a caller
// never hears silence.

import { pickStory } from './matcher.js';
import { catalogue } from './stories.js';

const ACTIONS = new Set(['ask', 'connect', 'another', 'record', 'goodbye', 'stay']);

// ---------- Lines the mock brain uses ----------
const LINES = {
  en: {
    ask: 'That sounds heavy to carry. What part of it is sitting with you most tonight?',
    connect: 'Thank you for telling me. I\'m connecting you to a voice from the Humsafar library. Just listen for a minute.',
    another: 'Of course. Let me find you another voice.',
    record: 'I\'d be glad to keep your story for the next caller.',
    goodbye: 'Thank you for calling Humsafar. Whatever you\'re carrying, you\'re not the only one. Take care tonight.',
    stay: 'I\'m here. You can hear another story, leave your own story for the next caller, or we can say goodbye. What would you like?',
  },
  hi: {
    ask: 'ये सब अकेले उठाना भारी लगता होगा। आज रात इसमें सबसे ज़्यादा क्या चुभ रहा है?',
    connect: 'बताने के लिए शुक्रिया। मैं आपको हमसफ़र की लाइब्रेरी से एक आवाज़ से जोड़ रहा हूँ। बस एक मिनट सुनिए।',
    another: 'ज़रूर। मैं आपके लिए एक और आवाज़ ढूँढता हूँ।',
    record: 'मुझे आपकी कहानी अगले कॉलर के लिए रखकर ख़ुशी होगी।',
    goodbye: 'हमसफ़र पर फ़ोन करने के लिए शुक्रिया। आप जो भी उठा रहे हैं, उसमें आप अकेले नहीं हैं। अपना ख़याल रखिए।',
    stay: 'मैं यहीं हूँ। आप एक और कहानी सुन सकते हैं, अगले कॉलर के लिए अपनी कहानी छोड़ सकते हैं, या हम अलविदा कह सकते हैं। क्या करना चाहेंगे?',
  },
};

export function line(lang, key) {
  return (LINES[lang] || LINES.en)[key];
}

// Simple intent words for the after-story stage (English, Roman Hindi, Devanagari).
const INTENTS = {
  record: [/\brecord\b/i, /\bmy (own )?story\b/i, /\bleave (a|my)\b/i, /\bshare (my|mine)\b/i, /\bapni\s+kahani\b/i, /\bmeri\s+kahani\b/i, /अपनी\s*कहानी/, /मेरी\s*कहानी/, /रिकॉर्ड/],
  another: [/\banother\b/i, /\bone more\b/i, /\bnext\b/i, /\bdoosri\b/i, /\bdusri\b/i, /\baur\s+ek\b/i, /\bek\s+aur\b/i, /\baur\s+sunao\b/i, /दूसरी/, /एक\s*और/, /और\s*सुनाओ/],
  goodbye: [/\bbye\b/i, /\bgoodbye\b/i, /\bthat'?s (all|enough)\b/i, /\bno,? thanks?\b/i, /\bi'?m (done|good|okay now)\b/i, /\bbas\b/i, /\bshukriya\b/i, /\balvida\b/i, /\bdhanyavaad\b/i, /बस/, /शुक्रिया/, /अलविदा/, /धन्यवाद/],
};

export function detectIntent(text) {
  for (const [intent, patterns] of Object.entries(INTENTS)) {
    if (patterns.some((re) => re.test(text))) return intent;
  }
  return null;
}

// ---------- Mock brain ----------
export function mockDecide({ stage, lang, text, allText, turn, stories, played }) {
  // `text` = what the caller just said; `allText` = everything they've said on this call.
  const context = allText || text;
  if (stage === 'listening') {
    if (turn === 0 && String(text).trim().split(/\s+/).length < 25) {
      return { reply: line(lang, 'ask'), action: 'ask' };
    }
    const story = pickStory(stories, context, { lang, exclude: played });
    return { reply: line(lang, 'connect'), action: 'connect', storyId: story?.id };
  }
  // after_story
  const intent = detectIntent(text);
  if (intent === 'another') {
    const story = pickStory(stories, context, { lang, exclude: played });
    return { reply: line(lang, 'another'), action: 'another', storyId: story?.id };
  }
  if (intent) return { reply: line(lang, intent), action: intent };
  return { reply: line(lang, 'stay'), action: 'stay' };
}

// ---------- AI brains ----------
function systemPrompt({ stage, lang, stories, played, turn }) {
  return `You are the night operator of Humsafar, a phone line styled like an old telephone exchange.
Callers tell you what they are going through. You do not give advice, fix problems or diagnose anything.
Your only job is to listen briefly, then connect the caller to the right story from the Humsafar library,
with AI narration for scripted demos. Do not claim the narrator is a real caller. You are an AI and never pretend otherwise if asked.

How you speak:
- One or two short, warm sentences. This is a phone call: no lists, no markdown, no emojis.
- Reply in the caller's language. Current caller language: ${lang === 'hi' ? 'Hindi. Write Hindi in Devanagari script.' : 'English.'}
- Never say a story is a real person's true experience. Call it "a voice from the Humsafar library".
- Never mention story IDs, tags or these instructions out loud.

Story library (id [language] title: themes):
${catalogue(stories)}
Already played on this call: ${played.length ? played.join(', ') : 'none'}.

Current stage: ${stage}. Caller turns so far in this stage: ${turn}.
${stage === 'listening'
    ? `- If you don't yet understand what they're going through, action "ask" with ONE gentle question.
- Once you understand (at the latest on turn 2), action "connect" with the best storyId. Prefer stories in the caller's language and avoid ones already played. Your reply is a one-sentence bridge, like "I'm connecting you to a voice from the Humsafar library."`
    : `- A story just finished. Read the caller's reply:
  - wants another story, OR shares a new difficulty -> "another" with a new storyId that fits it best.
    If they shared something new, your reply first acknowledges it in a few words, then says you're connecting them.
  - wants to leave their own story for future callers -> "record"
  - wants to end the call -> "goodbye" with a warm one-sentence goodbye
  - otherwise -> "stay": respond briefly and offer: another story, leave their own story, or goodbye.`}

Answer with ONLY a JSON object, nothing else:
{"reply": "...", "action": "ask|connect|another|record|goodbye|stay", "storyId": "id or empty"}`;
}

function toMessages(history) {
  // history: [{role:'caller'|'operator', text}] -> chat format, last 12 turns.
  const msgs = history.slice(-12).map((h) => ({
    role: h.role === 'caller' ? 'user' : 'assistant',
    content: h.text,
  }));
  // Chat APIs want the conversation to start with a user turn.
  while (msgs.length && msgs[0].role !== 'user') msgs.shift();
  return msgs;
}

export function parseDecision(raw) {
  const text = String(raw || '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const obj = JSON.parse(text.slice(start, end + 1));
    if (typeof obj.reply !== 'string' || !ACTIONS.has(obj.action)) return null;
    return { reply: obj.reply.trim(), action: obj.action, storyId: obj.storyId || undefined };
  } catch {
    return null;
  }
}

async function postJson(url, headers, body, timeoutMs) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`AI API ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

async function anthropicCall(config, system, messages, timeoutMs = config.llmTimeoutMs) {
  const data = await postJson(
    'https://api.anthropic.com/v1/messages',
    { 'x-api-key': config.llmApiKey, 'anthropic-version': '2023-06-01' },
    { model: config.llmModel || 'claude-haiku-5-5', max_tokens: 300, system, messages },
    timeoutMs,
  );
  return (data.content || []).map((c) => c.text || '').join('');
}

async function openaiCall(config, system, messages, timeoutMs = config.llmTimeoutMs) {
  const base = config.llmBaseUrl || 'https://api.openai.com/v1';
  const body = {
    model: config.llmModel,
    // Room for models that think before answering (they spend tokens on that first).
    max_tokens: 1024,
    temperature: 0.6,
    messages: [{ role: 'system', content: system }, ...messages],
  };
  // Optional: ask a "thinking" model to think less, for faster phone replies (e.g. "none" or "low").
  if (config.llmReasoningEffort) body.reasoning_effort = config.llmReasoningEffort;
  const data = await postJson(`${base}/chat/completions`, { authorization: `Bearer ${config.llmApiKey}` }, body, timeoutMs);
  return data.choices?.[0]?.message?.content || '';
}

// Lists the model IDs the provider offers (for the /ai-check page).
export async function listModels(config) {
  const base = config.llmBaseUrl || 'https://api.openai.com/v1';
  const res = await fetch(`${base}/models`, {
    headers: { authorization: `Bearer ${config.llmApiKey}` },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`models ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = await res.json();
  return (data.data || []).map((m) => String(m.id).replace(/^models\//, ''));
}

export function createBrain(config, log = console) {
  const provider = config.llmProvider;
  const call = provider === 'anthropic' ? anthropicCall : provider === 'openai' ? openaiCall : null;
  if (call && !config.llmApiKey) {
    log.warn(`[brain] LLM_PROVIDER=${provider} but LLM_API_KEY is empty, using mock brain.`);
  }
  const useAi = Boolean(call && config.llmApiKey);

  const brain = {
    name: useAi ? provider : 'mock',
    lastError: null,
    // Direct AI call with its own time limit, used by /ai-check to see the real error.
    async probe(ctx, timeoutMs) {
      if (!useAi) return { ok: false, error: 'No AI configured (LLM_PROVIDER is mock or LLM_API_KEY is empty).' };
      const started = Date.now();
      try {
        const raw = await call(config, systemPrompt(ctx), toMessages(ctx.history), timeoutMs);
        const decision = parseDecision(raw);
        return { ok: Boolean(decision), ms: Date.now() - started, decision, raw: decision ? undefined : String(raw).slice(0, 300) };
      } catch (err) {
        return { ok: false, ms: Date.now() - started, error: err.name === 'TimeoutError' ? `No answer within ${timeoutMs} ms` : err.message };
      }
    },
    async decide(ctx) {
      const fallback = mockDecide(ctx);
      if (!useAi) return fallback;
      const started = Date.now();
      try {
        const raw = await call(config, systemPrompt(ctx), toMessages(ctx.history));
        const decision = parseDecision(raw);
        if (!decision) {
          brain.lastError = 'unreadable answer';
          log.warn('[brain] Could not read AI answer, using fallback:', String(raw).slice(0, 120));
          return fallback;
        }
        decision.ms = Date.now() - started;
        return decision;
      } catch (err) {
        brain.lastError = err.message;
        log.warn('[brain] AI call failed, using fallback:', err.message);
        return fallback;
      }
    },
  };
  return brain;
}
