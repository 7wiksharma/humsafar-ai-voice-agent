// Builds the XML (TwiML) that tells Twilio what to do with a phone call.

export function xmlEscape(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

const wrap = (inner) => `<?xml version="1.0" encoding="UTF-8"?>\n<Response>\n${inner}\n</Response>`;

// A per-reply language selects the narrator without switching the caller's STT.
export function narratorCode(config, lang) {
  if (!config.storyVoice || config.languageMode !== 'multi' || config.ttsProvider !== 'ElevenLabs') return null;
  return lang === 'hi' ? 'hi-IN' : lang === 'en' ? 'en-US' : null;
}

// The first answer to an incoming call: hand the call to ConversationRelay.
export function connectTwiml(config, greeting) {
  const attrs = [
    `url="${xmlEscape(config.publicWsUrl)}"`,
    `welcomeGreeting="${xmlEscape(greeting)}"`,
    `ttsProvider="${xmlEscape(config.ttsProvider)}"`,
    'dtmfDetection="true"',
    'interruptible="any"',
  ];
  if (config.voice) attrs.push(`voice="${xmlEscape(config.voice)}"`);
  let children = '';
  if (config.languageMode === 'multi') {
    // "multi": Deepgram detects Hindi or English per sentence; ElevenLabs speaks either.
    attrs.push('language="multi"', 'transcriptionProvider="Deepgram"');
    const narrators = ['hi', 'en']
      .map((lang) => narratorCode(config, lang))
      .filter(Boolean)
      .map((code) => `<Language code="${code}" ttsProvider="ElevenLabs" voice="${xmlEscape(config.storyVoice)}" />`)
      .join('\n      ');
    children = `\n      <Language code="multi" transcriptionProvider="Deepgram" ttsProvider="${xmlEscape(config.ttsProvider)}" />\n      ${narrators}\n    `;
  } else {
    attrs.push(`language="${xmlEscape(config.languageMode)}"`);
  }
  const relay = children
    ? `    <ConversationRelay ${attrs.join(' ')}>${children}</ConversationRelay>`
    : `    <ConversationRelay ${attrs.join(' ')} />`;
  return wrap(
    `  <Connect action="${xmlEscape(config.publicBaseUrl)}/connect-action">\n${relay}\n  </Connect>`,
  );
}

const SAY_LANG = { en: 'en-US', hi: 'hi-IN' };

function sayTag(text, lang) {
  return `  <Say language="${SAY_LANG[lang] || 'en-US'}">${xmlEscape(text)}</Say>`;
}

const RECORD_PROMPT = {
  en: 'After the beep, tell your story in under two minutes. Please start by saying that Humsafar may share it with other callers. Press any key when you are done.',
  hi: 'बीप के बाद अपनी कहानी दो मिनट में सुनाइए। शुरू में बोलिए कि हमसफ़र इसे दूसरे कॉलर्स को सुना सकता है। ख़त्म होने पर कोई भी बटन दबाइए।',
};

const RECORD_THANKS = {
  en: 'Thank you. A person will listen to your story before anyone else hears it. Take care.',
  hi: 'शुक्रिया। किसी और को सुनाने से पहले, एक इंसान आपकी कहानी सुनेगा। अपना ख़याल रखिए।',
};

const LIMIT_REACHED = {
  en: 'Humsafar has had a lot of calls from this number today. Please call again tomorrow. Take care.',
};

// Called by Twilio when the ConversationRelay session ends.
export function recordTwiml(config, lang) {
  const base = config.publicBaseUrl;
  return wrap([
    sayTag(RECORD_PROMPT[lang] || RECORD_PROMPT.en, lang),
    `  <Record maxLength="${config.maxRecordSeconds}" playBeep="true" timeout="6" ` +
      `action="${xmlEscape(base)}/record-done?lang=${lang}" ` +
      `recordingStatusCallback="${xmlEscape(base)}/recording-status" recordingStatusCallbackMethod="POST" />`,
  ].join('\n'));
}

// ---------- Trial mode: one HTTP request per turn, using <Gather> ----------
// Twilio trial accounts can't use ConversationRelay, but they can use <Say>, <Play>
// and <Gather input="speech">. The same operator runs behind it.

const GATHER_LANG = { en: 'en-IN', hi: 'hi-IN' };

function trialSay(config, text, lang) {
  const voice = lang === 'hi' ? config.trialVoiceHi : config.trialVoiceEn;
  const v = voice ? ` voice="${xmlEscape(voice)}"` : '';
  return `  <Say language="${GATHER_LANG[lang] || 'en-IN'}"${v}>${xmlEscape(text)}</Say>`;
}

function gatherTag(config, lang, inner = '') {
  return `  <Gather input="dtmf speech" numDigits="1" language="${GATHER_LANG[lang] || 'en-IN'}" ` +
    `speechTimeout="auto" timeout="7" actionOnEmptyResult="true" ` +
    `action="${xmlEscape(config.publicBaseUrl)}/g/turn?lang=${lang}">${inner ? `\n  ${inner}\n  ` : ''}</Gather>`;
}

export const TRIAL_GREETING = 'Humsafar line, namaste. I\'m the night operator, and I\'m an AI. ' +
  'Hindi mein baat karne ke liye, ek dabaiye. Or in English, just tell me what\'s on your mind tonight.';

export function trialGreetingTwiml(config) {
  return wrap(gatherTag(config, 'en', trialSay(config, TRIAL_GREETING, 'en')));
}

export function trialPromptTwiml(config, text, lang) {
  return wrap(gatherTag(config, lang, trialSay(config, text, lang)));
}

// Turn the operator's actions into TwiML, then listen again unless the call ended.
export function trialActionsTwiml(config, actions, lang) {
  const parts = [];
  let ended = null;
  for (const a of actions) {
    if (a.type === 'say') parts.push(trialSay(config, a.text, a.lang || lang));
    else if (a.type === 'play') parts.push(`  <Play>${xmlEscape(a.url)}</Play>`);
    else if (a.type === 'end') ended = a.handoff;
  }
  if (ended?.action === 'record') {
    // Same recording step as the full version. (Trial accounts announce that <Record> isn't available yet.)
    const rec = recordTwiml(config, ended.lang === 'hi' ? 'hi' : 'en').replace(/^[\s\S]*<Response>\n|\n<\/Response>$/g, '');
    parts.push(rec);
  } else if (ended) {
    parts.push('  <Hangup/>');
  } else {
    parts.push(gatherTag(config, lang));
  }
  return wrap(parts.join('\n'));
}

export function recordDoneTwiml(lang) {
  return wrap([sayTag(RECORD_THANKS[lang] || RECORD_THANKS.en, lang), '  <Hangup/>'].join('\n'));
}

export function hangupTwiml() {
  return wrap('  <Hangup/>');
}

export function limitTwiml() {
  return wrap([sayTag(LIMIT_REACHED.en, 'en'), '  <Hangup/>'].join('\n'));
}
