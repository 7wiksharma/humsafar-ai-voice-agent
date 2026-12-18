// All settings come from environment variables (see .env.example).
// loadConfig() is a function so tests can pass their own values.

function bool(value, fallback) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

function int(value, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : fallback;
}

export function loadConfig(env = process.env) {
  const publicBaseUrl = (env.PUBLIC_BASE_URL || 'http://localhost:8080').replace(/\/+$/, '');
  return {
    port: int(env.PORT, 8080),
    // The public https:// address of this server (for example your ngrok or Render URL).
    publicBaseUrl,
    // Same host, but wss:// for the ConversationRelay WebSocket.
    publicWsUrl: publicBaseUrl.replace(/^http/, 'ws') + '/relay',

    twilioAuthToken: env.TWILIO_AUTH_TOKEN || '',
    twilioAccountSid: env.TWILIO_ACCOUNT_SID || '',
    // Your Twilio number, used as caller ID for "call me" test calls.
    twilioNumber: env.TWILIO_NUMBER || '',
    // Only these numbers can be called by /call-me (comma-separated, +country code).
    allowedOutbound: (env.ALLOWED_OUTBOUND_NUMBERS || '').split(',').map((s) => s.trim()).filter(Boolean),
    // Reject webhooks that are not signed by Twilio. Needs TWILIO_AUTH_TOKEN.
    validateSignature: bool(env.VALIDATE_TWILIO_SIGNATURE, Boolean(env.TWILIO_AUTH_TOKEN)),
    // WebSocket signature check: "warn" (log only), "enforce" (reject), or "off".
    wsSignature: env.WS_SIGNATURE || 'warn',

    // Language set-up for ConversationRelay:
    //   "multi" = Deepgram detects Hindi or English per sentence, ElevenLabs speaks it back.
    //   "en-US" = English only (use this if "multi" gives trouble).
    languageMode: env.LANGUAGE_MODE || 'multi',
    ttsProvider: env.TTS_PROVIDER || 'ElevenLabs',
    voice: env.TTS_VOICE || '',

    // Which AI writes the operator's lines: "mock" (no key, rule-based),
    // "anthropic", or "openai" (any OpenAI-compatible API: Gemini, Groq, OpenAI...).
    llmProvider: env.LLM_PROVIDER || 'mock',
    llmApiKey: env.LLM_API_KEY || '',
    llmModel: env.LLM_MODEL || '',
    llmBaseUrl: (env.LLM_BASE_URL || '').replace(/\/+$/, ''),
    llmTimeoutMs: int(env.LLM_TIMEOUT_MS, 6000),

    // Cost guards for the $25 credit.
    maxCallsPerNumberPerDay: int(env.MAX_CALLS_PER_NUMBER_PER_DAY, 15),
    maxRecordSeconds: int(env.MAX_RECORD_SECONDS, 120),

    // Where the JSON data files live.
    dataDir: env.DATA_DIR || new URL('../data/', import.meta.url).pathname,
    audioDir: env.AUDIO_DIR || new URL('../public/audio/', import.meta.url).pathname,

    // Key for the /live and /contributions pages. Empty = pages switched off.
    adminKey: env.ADMIN_KEY || '',
  };
}
