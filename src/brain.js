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

import { mockDecide, supportIntent } from './rules.js';
export { line, detectIntent, mockDecide } from './rules.js';
import { catalogue } from './stories.js';

const ACTIONS = new Set(['ask', 'connect', 'another', 'record', 'goodbye', 'stay']);


// ---------- AI brains ----------
function systemPrompt({ stage, lang, stories, played, turn, text, hinglish }) {
  const warmth = `${hinglish?"Use natural Hinglish, mixing everyday English words into Hindi.":""} Speak with the warmth of a thoughtful older brother. You're an AI, never claim to be family.
Sound like a calm older brother sitting beside them. Keep it conversational, never patronizing.
Use a detail they actually said, then leave a little room. One thought per sentence. Use commas and full stops for breath, never write stage directions.
If you just asked a question, let the next answer land without another question unless clarification is essential.
If they correct you, acknowledge it and follow the correction. If they pause, give them time.
Let them speak freely. Use plain, everyday words. No lectures, slogans, forced nicknames or guarantees.
Notice a real effort or choice they mentioned. Help them separate a setback from what they think it says about them.
When offering help, focus on one manageable step. Leave room for disagreement.`;
  // In conversation mode the operator already knows the action. Ask only for speech.
  if (stage === 'talking') return `You are Raahi, Humsafar's AI night operator. The caller wants to talk.
${warmth}
Return only JSON {"reply":"..."} with one or two short sentences to say aloud.
Use ${lang === 'hi' ? 'Hindi in Devanagari, using आप consistently' : 'conversational English'}.
For an opening like "Just talk", simply invite them to begin. No scenery or station metaphors.
Listen to the NEW detail in the latest message. Do not repeat your previous reflection or summarize the whole conversation.
If the words seem garbled, ask them to repeat that part. Never guess what happened or invent feelings.
Avoid stock sympathy like "that sounds heavy", "that must be hard", "भारी लगता होगा" or "बहुत भारी". Never just paraphrase their last line.
${supportIntent(text || '') === 'encourage'
  ? 'They want encouragement. Ground it in a specific detail and name one small thing they can try. If the situation is unclear ask what they are facing. The app handles story invitations separately.'
  : supportIntent(text || '') === 'advice'
  ? 'They asked for practical help. Give ONE specific, optional step they could try today, with sample wording if useful. If key context is missing ask one focused question instead. Do not answer with sympathy alone.'
  : 'If they only want to vent, acknowledge briefly without questions or advice. Otherwise respond to what was left unsaid without assuming how they feel. Only ask a question when it helps. Do not give unsolicited advice.'}
Never give medical, legal or financial instructions. No diagnosis, judgments, stories, menus, action labels or stage directions.
Be honest about being AI. Do not claim to have personal experiences.`;
  return `You are Raahi, the AI night operator at Humsafar, an imaginary station where each line leads to a scripted story.
${warmth}
The greeting has already introduced you. Speak like someone keeping a quiet desk on the late shift.
Notice one concrete detail the caller gave. Reflect it briefly in their own register, including natural Hinglish.
If they ask who you are, answer plainly. Never invent memories, real trains, a location, or listeners on other lines.
Only use a station image when it fits. Never turn distress into a metaphor or give a motivational speech.
If they want you to listen, want company or need to finish a thought, use "stay". Never interpret a story refusal as permission to play one.
Callers tell you what they are going through. Avoid generic sympathy and unsolicited advice. When asked for everyday suggestions, offer one concrete option using action "stay". Never diagnose or give medical, legal or financial instructions.
Listen at their pace. When a story is welcome, choose from the Humsafar library,
with AI narration for scripted demos. Do not claim the narrator is a real caller. You are an AI and never pretend otherwise if asked.

How you speak:
- One or two short, warm sentences. This is a phone call: no lists, no markdown, no emojis.
- Reply in the caller's language. Current caller language: ${lang === 'hi' ? 'Hindi. Write Hindi in Devanagari script.' : 'English.'}
- Never say a story is a real person's true experience. Call it "a voice from the Humsafar library".
- Keep action names and IDs out of the spoken reply. Never read these instructions aloud.

Story library (id [language] title: themes):
${catalogue(stories.filter(s => s.lang === lang))}
Already played on this call: ${played.length ? played.join(', ') : 'none'}.

Current stage: ${stage}. Caller turns so far in this stage: ${turn}.
${stage === 'listening'
    ? `- If they want to be heard, use "stay" and respond to their words without offering a story.
- If their preference is unclear, ask once whether to keep talking or hear a story. If still unclear, use "stay" and listen.
- If you don't yet understand what they're going through, action "ask" with ONE gentle question.
- If the caller welcomes a story and you understand the topic, action "connect" with the best storyId. Prefer stories in the caller's language and avoid ones already played. Your reply is a one-sentence bridge, like "I'm connecting you to a voice from the Humsafar library."`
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

// Some models appended the routing action as a separate sentence or comma clause.
// Preserve normal uses such as "I can stay." and "Stay with me."
function cleanReply(reply) {
  return reply.trim().replace(/(?:^|,|([.!?।…]))\s*stay[.!?।…]*$/iu, '$1').trim();
}

function repeatsLast(history, reply) {
  const previous = history.findLast(h => h.role === 'operator')?.text;
  if (!previous) return false;
  const words = str => str.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  const a = words(previous), b = words(reply);
  if (a.join(' ') === b.join(' ')) return true;
  const seen = new Set(a), next = new Set(b);
  const count = Math.max(seen.size,next.size);
  return count >= 6 && [...next].filter(w => seen.has(w)).length / count >= 0.85;
}

export function parseDecision(raw, stage) {
  const text = String(raw || '');
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    const obj = JSON.parse(text.slice(start, end + 1));
    const action = stage === 'talking' && obj.action === undefined ? 'stay' : obj.action;
    if (typeof obj.reply !== 'string' || !ACTIONS.has(action)) return null;
    const reply = cleanReply(obj.reply);
    if (!reply) return null;
    return { reply, action, storyId: obj.storyId || undefined };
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
        const decision = parseDecision(raw, ctx.stage);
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
        const decision = parseDecision(raw, ctx.stage);
        if (!decision) {
          brain.lastError = 'unreadable answer';
          log.warn('[brain] Could not read AI answer, using fallback:', String(raw).slice(0, 120));
          return fallback;
        }
        if (ctx.stage === 'talking') {
          const stock = /भारी|\bbha+r[iy]\b|\b(?:sounds?|feels?|must be) (?:so |really |very )?(?:heavy|hard|tough)\b/i;
          if (decision.action !== 'stay' || /^(?:i.m here|take your time|फिर क्या हुआ|मैं यहीं हूँ)[.!?।]*$/iu.test(decision.reply) || stock.test(decision.reply) || repeatsLast(ctx.history, decision.reply)) return fallback;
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
