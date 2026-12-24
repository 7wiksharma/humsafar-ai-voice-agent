import { pickStory } from './matcher.js';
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
