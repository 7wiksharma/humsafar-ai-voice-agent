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
    children = `\n      <Language code="multi" transcriptionProvider="Deepgram" ttsProvider="${xmlEscape(config.ttsProvider)}" />\n    `;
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

export function recordDoneTwiml(lang) {
  return wrap([sayTag(RECORD_THANKS[lang] || RECORD_THANKS.en, lang), '  <Hangup/>'].join('\n'));
}

export function hangupTwiml() {
  return wrap('  <Hangup/>');
}

export function limitTwiml() {
  return wrap([sayTag(LIMIT_REACHED.en, 'en'), '  <Hangup/>'].join('\n'));
}
