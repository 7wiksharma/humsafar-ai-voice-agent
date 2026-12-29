import { practiceVoice } from './practice.js';
import { activityVoice, eveningVoice } from './companion.js';
import { pickStory, scoreStory } from './matcher.js';
// ---------- Lines the mock brain uses ----------
export const speech = {
  nameEn:"I’m Raahi. It means a traveller. I like the idea of walking beside you for a little while.",
  nameHi:"मेरा नाम राही है, यानी मुसाफ़िर। सोचा, थोड़ी दूर आपके साथ चलूँ।",
  marksHi:"लगता है आप अपने नंबर किसी और के नंबरों से मिला रहे हैं। क्या मैंने सही समझा?",
  marksEn:"It sounds like you’re comparing two results. Did I get that right?",
  compareHi:"अच्छा, आप दोनों के नंबरों में फ़र्क की बात कर रहे हैं। एक रिज़ल्ट से आपकी पूरी मेहनत कहाँ दिखती है।",
  compareEn:"I hear you. When two results come up together, it’s easy to lose sight of your own work.",
  laterHi:"कुछ वक़्त बाद।",
  laterEn:"A little later, in the same story.",

  unsureEn:"Would you like to talk for a bit, or hear a story?",
  unsureHi:"अभी बस बात करें, या कोई कहानी सुनना चाहेंगे?",
  pauseEn:"Of course. Take a minute. I’m listening.",
  pauseHi:"हाँ, आराम से। कोई जल्दी नहीं है।",
  missedEn:"You wanted one small sign that someone had noticed. Even a message would’ve meant something.",
  missedHi:"मन था कि कोई ख़ुद से पूछ ले, है ना? बस एक छोटा सा मैसेज भी काफ़ी होता।",
  quietEn:"You’ve been the one reaching out. It makes sense to want someone else to make the first move this time.",
  quietHi:"हर बार ख़ुद ही बात शुरू करनी पड़े, तो थकान होती है। इस बार आपका भी मन था कि कोई आगे आए।",
  retryEn:"If you’d rather keep it short, try this. “Got a minute? I could use a friend.”",
  retryHi:"लंबी बात लिखना मुश्किल हो तो इतना ही कह सकते हैं, “यार, थोड़ी देर बात करोगे?”",
  stuckEn:"Freezing in an interview and knowing the answer later is frustrating. Which question stayed with you?",
  stuckHi:"कभी जवाब बाहर आते ही याद आ जाता है। इंटरव्यू में किस सवाल पर अटक गए थे?",
  doubtJobEn:"I get why you’re doubting yourself. Your friends getting offers says nothing about the limits of what you can do.",
  doubtJobHi:"दोस्तों को ऑफ़र मिलते देख अपने ऊपर शक होने लगा है। पर आपकी बारी कब आती है, उससे आपकी काबिलियत तय नहीं होती।",
  nextJobEn:"Where does it usually stall for you, getting a call back or getting through the interview?",
  nextJobHi:"एक बात बताइए, कॉल ही कम आ रहे हैं या इंटरव्यू तक पहुँचकर बात अटकती है?",
  sleepEn:"It’s quiet now, and home is on your mind. What do you miss most tonight?",
  sleepHi:"रात को घर की याद कुछ ज़्यादा ही आती है। आज घर की कौन सी बात याद आ रही है?",
  roomEn:"Coming back to a quiet room after work can be the loneliest part of the day. Who would you usually tell about your day?",
  roomHi:"ऑफ़िस से लौटकर कभी बस कोई इतना पूछ ले कि दिन कैसा था। आज आपका दिन कैसा गया?",

  "interview1Hi": "जिस सवाल पर अटके थे, उसका जवाब एक मिनट में बोलकर रिकॉर्ड करिए। कहाँ रुक रहे हैं, वहाँ से शुरू करें?",
  "interview2Hi": "किसी दोस्त से वही सवाल दोबारा पूछने को कह सकते हैं। इस बार अपने किसी प्रोजेक्ट का उदाहरण देकर देखिए।",
  "interview1En": "Try recording a one-minute answer to the question that tripped you up. Where do you lose your train of thought?",
  "interview2En": "Ask a friend to try that question with you again. This time, use one example from your own work.",
  "job1Hi": "जिस तरह की नौकरी आप चाहते हैं, उसकी एक पोस्टिंग खोलिए। उसमें माँगी गई किसी एक स्किल का उदाहरण अपने रिज़्यूमे में जोड़कर देखिए।",
  "job2Hi": "जिस दोस्त की अभी नौकरी लगी है, उससे पूछ सकते हैं, “इंटरव्यू की तैयारी में तुम्हारे सबसे ज़्यादा काम क्या आया?”",
  "job1En": "Pick one job you actually want. Could you add a project to your résumé that shows one skill from that posting?",
  "job2En": "Try asking a friend who just got hired, “What helped you most when you prepared for the interview?”",
  "lonely1Hi": "किसी भरोसेमंद दोस्त को छोटा सा मैसेज भेज सकते हैं, “आज थोड़ा अकेला लग रहा है। दस मिनट बात करोगे?”",
  "lonely2Hi": "अगर कॉल करना मुश्किल लग रहा है, तो एक छोटा सा वॉइस नोट भेजना कैसा रहेगा?",
  "lonely1En": "You could text someone you trust, “I could use some company today. Have you got ten minutes?”",
  "lonely2En": "If a call feels like too much, would a short voice note feel easier?",
  "exampleHi": "अभी किस बात में मदद चाहिए? एक छोटा सा उदाहरण बता देंगे?",
  "exampleEn": "Which part would you like help with? Could you give me one example?",
  "encInterviewHi": "एक इंटरव्यू में अटकने से आपकी सारी मेहनत गायब नहीं हो जाती। आज बस उस एक सवाल का जवाब अपने शब्दों में आज़माकर देखिए।",
  "encInterviewEn": "One rough interview can’t erase what you’ve learned. Try one answer again, in your own words, without the clock running.",
  "encJobHi": "दोस्तों की तारीख़ अलग है, आपकी अलग। एक काम याद कीजिए जो आज आप कर लेते हैं और छह महीने पहले मुश्किल लगता था।",
  "encJobEn": "Your friends’ timelines don’t measure your progress. Try naming one thing you can do now that felt out of reach six months ago.",
  "injuryHi": "चोट के बाद किसी का एक बार हाल पूछना भी मायने रखता है। उस वक़्त आपको किसकी याद आई?",
  "injuryEn": "Even a quick “How are you?” would have mattered. Was there someone you especially hoped to hear from?",
  "reciprocityHi": "आप अक्सर दूसरों का हाल पूछते हैं। इस बार आप चाहते थे कि कोई ख़ुद आपका हाल पूछे।",
  "reciprocityEn": "You’re usually the one who checks in. This time you wanted someone to think of you first.",
  "encCareHi": "दूसरों की परवाह करने वाले को भी सहारे की ज़रूरत होती है। आप कह सकते हैं, “आज मुझे थोड़ी देर तुम्हारा साथ चाहिए।”",
  "encCareEn": "You deserve the same care you give others. It’s okay to say, “I could use some company today.”",
  "encHomeHi": "आपने अभी अपने अकेलेपन को शब्द दिए। यही बात किसी अपने को एक छोटे से मैसेज में भी कह सकते हैं।",
  "encHomeEn": "You just put loneliness into words. That same sentence could be the start of a message to someone you trust.",
  "encGeneralHi": "आज पूरा रास्ता दिखना ज़रूरी नहीं है। जितना सँभल रहा है, उतना भी काफ़ी है।",
  "encGeneralEn": "You were honest about needing a little encouragement. Give yourself some credit for that, especially on a day like this.",
  "listenHi": "हाँ, मैं सुन रहा हूँ।",
  "listenEn": "Of course. I’m listening.",
  "moodHi": "आज कुछ हुआ या सुबह से ही मन नहीं लग रहा?",
  "moodEn": "Did something happen today, or has it been one of those days?",
  "comparisonHi": "आपको ज़्यादा फ़िक्र नौकरी मिलने की है या दोस्तों से पीछे रह जाने की?",
  "comparisonEn": "Is it the job search itself or feeling behind your friends that’s bothering you more?",
  "startHi": "हाँ, मैं सुन रहा हूँ। जहाँ से मन करे, शुरू कीजिए।",
  "startEn": "Of course. I’m listening. Start wherever you like.",
  "doubtHi": "अपने ऊपर ये शक कब से होने लगा?",
  "doubtEn": "When did you start doubting yourself?",
  "mixedHi": "दोस्तों के लिए खुश होना और अपने लिए परेशान होना, दोनों साथ हो सकते हैं। चाहें तो हम नौकरी की तलाश का एक छोटा कदम सोचें?",
  "mixedEn": "You can be happy for them and worried about yourself at the same time. Would it help to think through one next step?",
  "behindHi": "जब लगता है कि सब आगे निकल गए हैं, तो अपने बारे में सोचना भी मुश्किल हो सकता है।",
  "behindEn": "It can be hard to see your own progress when everyone else seems ahead.",
  "careHi": "आप चाह रहे थे कि कोई एक बार पूछ ले कि आप कैसे हैं।",
  "careEn": "It sounds like even one person checking in would have mattered.",
  "clarifyHi": "शायद मैंने बात ठीक से नहीं समझी। एक बार फिर बताओगे?",
  "clarifyEn": "I might have missed your point. Could you say that another way?",
  "detailHi": "इसमें किस बात पर थोड़ा और बात करना चाहोगे?",
  "detailEn": "Which part would you like to talk through?",
  "hereHi": "मैं यहीं हूँ।",
  "nextHi": "फिर क्या हुआ?",
  "timeHi": "हम्म। आराम से बताइए।",
  "hearingHi": "मैं सुन रहा हूँ।",
  "hereEn": "I’m here.",
  "nextEn": "What happened next?",
  "timeEn": "Take your time.",
  "hearingEn": "I’m listening.",
  "introHi": "ज़रूर। हमसफ़र की लाइब्रेरी से एक कहानी सुनिए।",
  "introEn": "Of course. Here’s a story from the Humsafar library.",
  "inviteHi": "इसी बात से जुड़ी एक छोटी सी कहानी है। सुनाऊँ?",
  "inviteEn": "I have a short story about that. Want to hear it?",
  "greetingHi": "नमस्ते, मैं राही, हमसफ़र का ए आई ऑपरेटर। मैं डॉक्टर या थेरेपिस्ट नहीं हूँ। आज की कौन सी बात मन में रह गई?",
  "greetingEn": "Humsafar, night shift. I’m Raahi, your AI operator, not a doctor or therapist. What stayed with you today?"
};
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

export const scriptedVoice = {...activityVoice,...practiceVoice,...eveningVoice,...speech,...Object.fromEntries(Object.entries(LINES).flatMap(
  ([lang,lines])=>Object.entries(lines).map(([key,value])=>[lang+'_'+key,value])))};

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
  const s = text.toLowerCase().replace(/[’']/g,'').replace(/\s+/g,' ').replace(/\bcha+hi+y?e\b/g,'chahiye');
  if (/\b(?:just listen|only listen|hear me out|bas suno|sirf suno|meri baat suno)\b|(?:बस|सिर्फ़?|मेरी बात) सुन|\b(?:no|without|dont|do not|not looking for)\b.{0,22}\b(?:advice|suggestions?|solutions?|tips?)\b|(?:advice|salah|सलाह|सुझाव).{0,12}(?:nahi|nhi|mat\b|नहीं|मत)/u.test(s)) return 'listen';
  if (/\b(?:dont|do not|no)\b.{0,12}\bmotivat|(?:motivation|himmat|हिम्मत|मोटिवेशन).{0,12}(?:nahi|nhi|नहीं|मत)/u.test(s)) return 'listen';
  if (/\b(?:motivate me|motivate (?:kar|karo|kr|kro)|need (?:some )?(?:motivation|encouragement)|encourage me|himmat (?:do|chahiye|badhao)|hausla do|motivation (?:do|chahiye))\b|हिम्मत (?:दो|बढ़ाओ|चाहिए)|हौसला (?:दो|बढ़ाओ)|मोटिवेट करो/u.test(s)) return 'encourage';
  if (/\b(?:what (?:should|can|could|do) i (?:do|say|try)|how (?:can|should|do) i (?!hear|listen|play|record)|(?:any|some|need|want|your|me) (?:advice|tips?|suggestions?)|advice (?:do|chahiye)|suggest (?:a|something)|kya (?:karu+n?|kru+n?|karna chahiye|bolu+n?)|kaise (?:karu+n?|kru+n?|handle|deal)|salah do|kuch suggest|aur kya kar sakta)\b|क्या (?:करूँ|करूं|करना चाहिए|बोलूँ)|कैसे (?:करूँ|करूं|संभालूँ)|सलाह (?:दो|दीजिए|चाहिए)|सुझाव (?:दो|दीजिए)/u.test(s)) return 'advice';
  return null;
}

const overlooked = /nobody (?:even )?(?:bothered to )?(?:ask|check|show)|no one (?:asked|checked|showed)|ignored me|kisi ne nahi|किसी ने नहीं पूछा/i;
const giving = /show(?:s|ed)? up for (?:everyone|everybody|others)|always there for|सबका साथ|sabke liye/i;
function practicalReply(lang, history, text) {
  const hi = lang === 'hi';
  const last = history.findLast(h=>h.role==='operator' && !h.invitation)?.text;
  const choose = (first,second) => first === last ? second : first;
  // Look for the latest recognizable topic, never infer it from our own words.
  for (const detail of [text,...history.filter(h=>h.role==='caller').slice(-5).reverse().map(h=>h.text)]) {
    if (overlooked.test(detail) || giving.test(detail)) return hi ? choose(speech.lonely1Hi,speech.retryHi) : choose(speech.lonely1En,speech.retryEn);
    if (/interview|इंटरव्यू/i.test(detail)) return hi
      ? choose(speech.interview1Hi, speech.interview2Hi)
      : choose(speech.interview1En, speech.interview2En);
    if (/\b(?:jobs?|placements?|resume|career|naukri|linkedin)\b|नौकरी|प्लेसमेंट|जॉब/i.test(detail)) return hi
      ? choose(speech.job1Hi, speech.job2Hi)
      : choose(speech.job1En, speech.job2En);
    if (/lonely|alone|homesick|akela|akeli|अकेल|घर की याद|nobody asked|किसी ने नहीं पूछा/i.test(detail)) return hi
      ? choose(speech.lonely1Hi, speech.lonely2Hi)
      : choose(speech.lonely1En, speech.lonely2En);
  }
  return hi ? speech.exampleHi : speech.exampleEn;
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
    const recent = history.filter(h=>h.role==='caller').slice(-8).map(h=>h.text).join(' ') + ' ' + text;
    const hindi = lang === 'hi';
    if (overlooked.test(recent) || giving.test(recent)) return hindi ? speech.encCareHi : speech.encCareEn;
    if (/interview|इंटरव्यू/i.test(recent)) return hindi
      ? speech.encInterviewHi
      : speech.encInterviewEn;
    if (/job|placement|behind|peeche|pichhe|नौकरी|पीछे|जॉब/i.test(recent)) return hindi
      ? speech.encJobHi
      : speech.encJobEn;
    if (/alone|lonely|akela|akeli|अकेल|homesick/i.test(recent)) return hindi
      ? speech.encHomeHi
      : speech.encHomeEn;
    return hindi ? speech.encGeneralHi : speech.encGeneralEn;
  }
  if (intent === 'advice' || accepted) return practicalReply(lang,history,text);
  if (intent === 'listen') return lang === 'hi' ? speech.listenHi : speech.listenEn;
  const hi = lang === 'hi';
  const pair = key=>speech[key+(hi?'Hi':'En')];
  const recent=history.filter(h=>h.role==='caller').slice(-7).map(h=>h.text).join(' ');
  const job=/job|placement|career|naukri|नौकरी|प्लेसमेंट|जॉब/i.test(recent);
  if (/^(?:can i (?:just )?wait|give me a (?:minute|moment)|one second|ek minute|एक मिनट)[.!?।]*$/i.test(text)) return pair('pause');
  if (job && /capable (?:nahi|nhi)|not (?:good|capable) enough|काबिल नहीं/i.test(text))
    return pair(last===pair('doubtJob')?'nextJob':'doubtJob');
  if (/interview|इंटरव्यू/i.test(text) && /blank|froze|freeze|atak|अटक|भूल/i.test(text))return pair('stuck');
  if (/ghar|घर|home/i.test(text) && /sleep|neend|नींद/i.test(text))return pair('sleep');
  if (/room|कमरे|flat/i.test(text) && /nobody|no one|koi|कोई|alone/i.test(text))return pair('room');
  if (giving.test(text) && last===pair('reciprocity'))return pair('quiet');
  if (giving.test(text)) return hi ? speech.reciprocityHi : speech.reciprocityEn;
  if (overlooked.test(text) && /injur|hurt|चोट|chot/i.test(text))
    return last === (hi?speech.injuryHi:speech.injuryEn) ? (hi?speech.careHi:speech.careEn) : hi?speech.injuryHi:speech.injuryEn;
  if (overlooked.test(text) && last===pair('injury'))return pair('quiet');
  if (/ignored me|didn.t check|kisi ne (?:bhi )?(?:nahi|nhi) pooch|किसी ने भी नहीं पूछा/i.test(text))return pair('missed');
  if (/(?:man+|mood) (?:khara+b|udaas)|मन खराब/i.test(text))
    return hi ? speech.moodHi : speech.moodEn;
  if (/friends?|dost|दोस्त/i.test(text) && /job|placement|नौकरी|जॉब/i.test(text))
    return hi ? speech.comparisonHi : speech.comparisonEn;
  if (/\b(?:not (?:good|capable) enough|not capable|capable nahi|capable nhi)\b|काबिल नहीं/i.test(text))
    return hi ? speech.doubtHi : speech.doubtEn;
  if (/khush|खुश|happy for/i.test(text) && /behind|pichhe|peeche|पीछे|bura|बुरा/i.test(text))
    return hi ? speech.mixedHi : speech.mixedEn;
  if (turn <= 1 && /behind|pichhe|peeche|पीछे|aage nikal|आगे निकल/i.test(text))
    return hi ? speech.behindHi : speech.behindEn;
  if (turn <= 1 && /nobody asked|no one asked|kisi ne nahi|किसी ने नहीं/i.test(text))
    return hi ? speech.careHi : speech.careEn;
  if (!turn && text.split(/\s+/).length < 9) return hi ? speech.startHi : speech.startEn;
  const unclear = text.trim().split(/\s+/).length < 4 || /[?？]$/.test(text.trim());
  if (unclear && last!==pair('clarify')) return pair('clarify');
  return pair(last===pair('detail')?'clarify':'detail');
}

// ---------- Mock brain ----------
export function mockDecide({ stage, lang, text, allText, turn, stories, played, history }) {
  // `text` = what the caller just said; `allText` = everything they've said on this call.
  if (stage === 'talking') return {action:'stay',reply:listeningReply(lang,text,turn,history)};
  const context = allText || text;
  if (stage === 'listening') {
    if (!stories.some(s => s.lang === lang && scoreStory(s,context))) {
      if (turn > 0) return {action:'stay',reply:listeningReply(lang,text,turn,history)};
      const reply = lang === 'hi' ? speech.unsureHi : speech.unsureEn;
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

export function sceneIntro(story, scene) {
  if(scene==='later')return story.lang==='hi'?speech.laterHi:speech.laterEn;
  return story.lang==='hi'?'अब सुनिए, '+story.perspective+' की ज़ुबानी।':"Here's "+story.perspective+".";
}

// Speech recognition may keep the percentages but lose 'marks' and 'cousin'.
export function comparesScores(text){
  const values=text.match(/(?:^|[^0-9०-९])[0-9०-९]{1,3}(?![0-9०-९])/gu)||[];
  return values.length>=2 && /%|percent|प्रतिशत/iu.test(text) &&
    /\b(?:10th|12th|class|grades?|marks?|results?|cousin|kazan|board|exam)\b|कज़िन|नंबर|मार्क्स|रिज़ल्ट|बोर्ड/iu.test(text);
}
