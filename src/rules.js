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

// Advice is opt-in for the current turn. A refusal takes priority even if
// speech recognition drops punctuation or spells Hindi in Latin letters.
export function supportIntent(text) {
  const s = text.toLowerCase().replace(/[’']/g,'').replace(/\s+/g,' ');
  if (/\b(?:just listen|only listen|hear me out|bas suno|sirf suno|meri baat suno)\b|(?:बस|सिर्फ़?|मेरी बात) सुन|\b(?:no|without|dont|do not|not looking for)\b.{0,22}\b(?:advice|suggestions?|solutions?|tips?)\b|(?:advice|salah|सलाह|सुझाव).{0,12}(?:nahi|nhi|mat\b|नहीं|मत)/u.test(s)) return 'listen';
  if (/\b(?:dont|do not|no)\b.{0,12}\bmotivat|(?:motivation|himmat|हिम्मत|मोटिवेशन).{0,12}(?:nahi|nhi|नहीं|मत)/u.test(s)) return 'listen';
  if (/\b(?:motivate me|motivate (?:kar|karo|kr|kro)|need (?:some )?(?:motivation|encouragement)|encourage me|himmat (?:do|chahiye|badhao)|hausla do|motivation (?:do|chahiye))\b|हिम्मत (?:दो|बढ़ाओ|चाहिए)|हौसला (?:दो|बढ़ाओ)|मोटिवेट करो/u.test(s)) return 'encourage';
  if (/\b(?:what (?:should|can|could|do) i (?:do|say|try)|how (?:can|should|do) i (?!hear|listen|play|record)|(?:any|some|need|want|your|me) (?:advice|tips?|suggestions?)|advice (?:do|chahiye)|suggest (?:a|something)|kya (?:karu+n?|kru+n?|karna chahiye|bolu+n?)|kaise (?:karu+n?|kru+n?|handle|deal)|salah do|kuch suggest|aur kya kar sakta)\b|क्या (?:करूँ|करूं|करना चाहिए|बोलूँ)|कैसे (?:करूँ|करूं|संभालूँ)|सलाह (?:दो|दीजिए|चाहिए)|सुझाव (?:दो|दीजिए)/u.test(s)) return 'advice';
  return null;
}

function practicalReply(lang, history, text) {
  const hi = lang === 'hi';
  const last = history.findLast(h=>h.role==='operator' && !h.invitation)?.text;
  const choose = (first,second) => first === last ? second : first;
  // Look for the latest recognizable topic, never infer it from our own words.
  for (const detail of [text,...history.filter(h=>h.role==='caller').slice(-5).reverse().map(h=>h.text)]) {
    if (/interview|इंटरव्यू/i.test(detail)) return hi
      ? choose('जिस सवाल पर अटके थे, उसका जवाब एक मिनट में बोलकर रिकॉर्ड करिए। कहाँ रुक रहे हैं, वहाँ से शुरू करें?', 'किसी दोस्त से वही सवाल दोबारा पूछने को कह सकते हैं। इस बार अपने किसी प्रोजेक्ट का उदाहरण देकर देखिए।')
      : choose('Try recording a one-minute answer to the question that tripped you up. Where do you lose your train of thought?', 'Ask a friend to try that question with you again. This time, use one example from your own work.');
    if (/\b(?:jobs?|placements?|resume|career|naukri|linkedin)\b|नौकरी|प्लेसमेंट|जॉब/i.test(detail)) return hi
      ? choose('जिस तरह की नौकरी आप चाहते हैं, उसकी एक पोस्टिंग खोलिए। उसमें माँगी गई किसी एक स्किल का उदाहरण अपने रिज़्यूमे में जोड़कर देखिए।', 'जिस दोस्त की अभी नौकरी लगी है, उससे पूछ सकते हैं, “इंटरव्यू की तैयारी में तुम्हारे सबसे ज़्यादा काम क्या आया?”')
      : choose('Pick one job you actually want. Could you add a project to your résumé that shows one skill from that posting?', 'Try asking a friend who just got hired, “What helped you most when you prepared for the interview?”');
    if (/lonely|alone|homesick|akela|akeli|अकेल|घर की याद|nobody asked|किसी ने नहीं पूछा/i.test(detail)) return hi
      ? choose('किसी भरोसेमंद दोस्त को छोटा सा मैसेज भेज सकते हैं, “आज थोड़ा अकेला लग रहा है। दस मिनट बात करोगे?”', 'अगर कॉल करना मुश्किल लग रहा है, तो एक छोटा सा वॉइस नोट भेजना कैसा रहेगा?')
      : choose('You could text someone you trust, “I could use some company today. Have you got ten minutes?”', 'If a call feels like too much, would a short voice note feel easier?');
  }
  return hi ? 'अभी किस बात में मदद चाहिए? एक छोटा सा उदाहरण बता देंगे?' : 'Which part would you like help with? Could you give me one example?';
}

// Interpret spoken preferences before the model, including after playback.
// A story refusal wins over words like "another" in the same sentence.
export function preference(text) {
  const s = text.toLowerCase().replace(/[’']/g, '').replace(/[,.!?।…]+/g,' ').replace(/\s+/g,' ').trim();
  if (supportIntent(text)) return 'talk';
  const decline = [
    /\b(?:no (?:more )?(?:stories|story)|not a story)\b/,
    /\b(?:dont|do not|not ready for|not in the mood for|skip|stop|without)\b.{0,32}\b(?:stories|story|another)\b/,
    /(?:kahaani|kahani|story|कहानी|स्टोरी).{0,18}(?:nahi|nhi|नहीं|मत|\bmat\b)|mat sunao|मत सुनाओ/,
    /^(?:not now|abhi nahi|अभी नहीं|no thanks|no thank you)$/,
  ];
  if (decline.some(re=>re.test(s))) return 'talk';

  if (/^(?:i )?(?:dont|do not) want to talk(?: right now)?$/.test(s)) return 'pause';
  const talk = [
    /^(?:hey raa?hi )?can i (?:just )?went for a (?:minute|min|second)$/,
    /^(?:talk|vent|chat|keep listening|baat|बात|बातचीत|suno|सुनो)$/,
    /\b(?:just listen(?! to a story)|listen to me|hear me out|let me (?:finish|vent)|keep talking|not done (?:talking|yet)|more to say)\b/,
    /\b(?:just|want to|wanna|need to|can i|can we|rather) (?:talk|vent|chat)\b|\bsomeone to (?:listen|talk to)\b/,
    /\b(?:baat|bat) (?:karni|krni|karna|karo|karein|karu)\b|\b(?:bas|sirf|meri baat) (?:suno|sun lo|sunni)\b/,
    /बात (?:करनी|करना|करो|करूँ|करें)|(?:बस|सिर्फ़?|मेरी बात) सुन(?:ो| लो|िए)/,
  ];
  if (talk.some(re=>re.test(s))) return 'talk';

  const request = s.replace(/^(?:okay |ok |haan |हाँ |yes |hey |raa?hi |राही |please |now |ab |अब |ac+h+a |achchha |अच्छा |aap |आप |tum |तुम )+/u,'').replace(/ (?:now|please)$/,'');
  const story = [
    /^(?:(?:can (?:you|i)|could you|id like to|i (?:just )?want to) )?(?:(?:tell me|play|hear|listen to) )?(?:just )?(?:a |the |another |one more )?story$/,
    /^(?:i (?:just )?want to listen|another one|one more|im ready for a story)$/,
    /^(?:mujhe |muje |bas |sirf )?(?:ek |koi )?(?:kahaani|kahani|story)(?: sunao| sunaao| suna do| sunaiye| sunni hai)?$/,
    /^(?:मुझे |बस |सिर्फ़? )?(?:एक |कोई )?(?:कहानी|स्टोरी)(?: सुनाओ| सुनाइए| सुना दो| सुननी है)?$/,
  ];
  if (story.some(re=>re.test(request))) return 'story';
  if (/^(?:tell me|play|can i hear|can you tell me) (?:a|another) story about .+/.test(request)) return 'story';
  return null;
}

export function listeningReply(lang, text, turn, history = []) {
  const intent = supportIntent(text);
  const last = history.findLast(h=>h.role==='operator')?.text || '';
  const accepted = /छोटा कदम सोचें|think through one next step/i.test(last) && /^(?:yes|sure|okay|haan|ha|हाँ|हां|बताओ|batao)(?: please)?[.!।]*$/i.test(text);
  if (intent === 'encourage') {
    const recent = history.filter(h=>h.role==='caller').slice(-4).map(h=>h.text).join(' ') + ' ' + text;
    const hindi = lang === 'hi';
    if (/interview|इंटरव्यू/i.test(recent)) return hindi
      ? 'एक इंटरव्यू में अटकने से आपकी सारी मेहनत गायब नहीं हो जाती। आज बस उस एक सवाल का जवाब अपने शब्दों में आज़माकर देखिए।'
      : 'One rough interview can’t erase what you’ve learned. Try one answer again, in your own words, without the clock running.';
    if (/job|placement|behind|peeche|pichhe|नौकरी|पीछे|जॉब/i.test(recent)) return hindi
      ? 'दोस्तों की तारीख़ अलग है, आपकी अलग। एक काम याद कीजिए जो आज आप कर लेते हैं और छह महीने पहले मुश्किल लगता था।'
      : 'Your friends’ timelines don’t measure your progress. Try naming one thing you can do now that felt out of reach six months ago.';
    if (/alone|lonely|akela|akeli|अकेल|homesick/i.test(recent)) return hindi
      ? 'आपने अभी अपने अकेलेपन को शब्द दिए। यही बात किसी अपने को एक छोटे से मैसेज में भी कह सकते हैं।'
      : 'You just put loneliness into words. That same sentence could be the start of a message to someone you trust.';
    return hindi ? 'आपने बात शुरू की, ये भी एक कदम है। अभी सबसे मुश्किल हिस्सा कौन सा है?' : 'You found the words to ask for support. Which part feels hardest to face right now?';
  }
  if (intent === 'advice' || accepted) return practicalReply(lang,history,text);
  if (intent === 'listen') return lang === 'hi' ? 'हाँ, मैं सुन रहा हूँ।' : 'Of course. I’m listening.';
  const hi = lang === 'hi';
  if (/friends|dost|दोस्त/i.test(text) && /job|placement|नौकरी|जॉब/i.test(text))
    return hi ? 'आपको ज़्यादा फ़िक्र नौकरी मिलने की है या दोस्तों से पीछे रह जाने की?' : 'Is it the job search itself or feeling behind your friends that’s bothering you more?';
  if (!turn && text.split(/\s+/).length < 9) return hi ? 'हाँ, मैं सुन रहा हूँ। जहाँ से मन करे, शुरू कीजिए।' : 'Of course. I’m listening. Start wherever you like.';
  if (/\b(?:not (?:good|capable) enough|not capable|capable nahi|capable nhi)\b|काबिल नहीं/i.test(text))
    return hi ? 'अपने ऊपर ये शक कब से होने लगा?' : 'When did you start doubting yourself?';
  if (/khush|खुश|happy for/i.test(text) && /behind|pichhe|peeche|पीछे/i.test(text))
    return hi ? 'दोस्तों के लिए खुश होना और अपने लिए परेशान होना, दोनों साथ हो सकते हैं। चाहें तो हम नौकरी की तलाश का एक छोटा कदम सोचें?' : 'You can be happy for them and worried about yourself at the same time. Would it help to think through one next step?';
  if (turn <= 1 && /behind|pichhe|peeche|पीछे|aage nikal|आगे निकल/i.test(text))
    return hi ? 'जब लगता है कि सब आगे निकल गए हैं, तो अपने बारे में सोचना भी मुश्किल हो सकता है।' : 'It can be hard to see your own progress when everyone else seems ahead.';
  if (turn <= 1 && /nobody asked|no one asked|kisi ne nahi|किसी ने नहीं/i.test(text))
    return hi ? 'आप चाह रहे थे कि कोई एक बार पूछ ले कि आप कैसे हैं।' : 'It sounds like even one person checking in would have mattered.';
  const replies = hi ? ['मैं यहीं हूँ।', 'फिर क्या हुआ?', 'हम्म। आराम से बताइए।', 'मैं सुन रहा हूँ।']
    : ['I’m here.', 'What happened next?', 'Take your time.', 'I’m listening.'];
  return replies[turn % replies.length];
}

// ---------- Mock brain ----------
export function mockDecide({ stage, lang, text, allText, turn, stories, played, history }) {
  // `text` = what the caller just said; `allText` = everything they've said on this call.
  if (stage === 'talking') return {action:'stay',reply:listeningReply(lang,text,turn,history)};
  const context = allText || text;
  if (stage === 'listening') {
    if (!stories.some(s => s.lang === lang && scoreStory(s,context))) {
      if (turn > 0) return {action:'stay',reply:listeningReply(lang,text,turn,history)};
      const reply = lang === 'hi' ? 'अभी बस बात करें, या कोई कहानी सुनना चाहेंगे?' : 'Would you like to talk for a bit, or hear a story?';
      return { action:'ask', reply };
    }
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
