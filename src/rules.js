import { pickStory, scoreStory } from './matcher.js';
// ---------- Lines the mock brain uses ----------
const LINES = {
  en: {
    ask: 'Take your time. Which part of the day keeps coming back to you?',
    connect: 'I’ve got a story here at the night desk. Here’s a voice from the Humsafar library.',
    another: 'Of course. Let me find you another voice.',
    record: 'I\'d be glad to keep your story for the next caller.',
    goodbye: 'Thanks for keeping me company on the night shift. Good night from Humsafar.',
    stay: 'I\'m here. You can hear another story, leave your own story for the next caller, or we can say goodbye. What would you like?',
  },
  hi: {
    ask: 'आराम से बताइए। आज की कौन सी बात बार बार याद आ रही है?',
    connect: 'मेरी मेज़ पर एक कहानी है। सुनिए, हमसफ़र की लाइब्रेरी से एक आवाज़।',
    another: 'ज़रूर। मैं आपके लिए एक और आवाज़ ढूँढता हूँ।',
    record: 'मुझे आपकी कहानी अगले कॉलर के लिए रखकर ख़ुशी होगी।',
    goodbye: 'रात की इस शिफ़्ट में थोड़ा साथ देने के लिए शुक्रिया। अपना ख़याल रखिए।',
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
  // A refusal can contain a menu keyword such as "another".
  if (/(?:don['’]?t|do not|no more|stop).{0,32}(?:story|stories|another)|(?:kahani|कहानी).{0,15}(?:nahi|nhi|नहीं|mat sunao|मत सुनाओ)/iu.test(text)) {
    return { action: 'stay', reply: lang === 'hi' ? 'ठीक है। मैं सुन रहा हूँ।' : 'Okay. I’m listening.' };
  }
  // after_story
  const intent = detectIntent(text);
  if (intent === 'another') {
    const story = pickStory(stories, context, { lang, exclude: played });
    return { reply: line(lang, 'another'), action: 'another', storyId: story?.id };
  }
  if (intent) return { reply: line(lang, intent), action: intent };
  // New details after playback should outweigh older topics. Avoid matching
  // acknowledgements or an explicit refusal to another unsolicited story.
  if (text.trim().split(/\s+/).length >= 5 &&
      !/\b(?:stop|don't|do not|no more|not now|mat sunao)\b|मत सुनाओ|नहीं सुन/i.test(text)) {
    const story = pickStory(stories, text, { lang, exclude: played });
    if (story && scoreStory(story, text) >= 2) {
      const reply = lang === 'hi' ? 'मैं सुन रहा हूँ। आपकी बात से एक और कहानी याद आई।'
        : 'I’m listening. What you just said reminded me of this story.';
      return { reply, action: 'another', storyId: story.id };
    }
  }
  return { reply: line(lang, 'stay'), action: 'stay' };
}
