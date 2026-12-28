// Safety check that runs on EVERY caller sentence, before any AI call.
// If someone talks about ending their life or hurting themselves, Humsafar
// stops playing stories and gives a helpline instead. This is deliberately
// simple and over-cautious: a false alarm costs a few seconds, a miss costs more.

const PATTERNS = [
  /i (?:cannot|can.t|cant|can not) keep myself safe|i feel unsafe with myself|खुद को सुरक्षित नहीं रख|khud ko safe nahi rakh/i,
  /\b(?:i (?:do not|don'?t) want to (?:live|exist|be alive)|cutting myself|i (?:feel like|am thinking (?:of|about)) ending my life)\b/i,
  /\b(?:jee|ji)na (?:nahi|nahin|nhi) (?:cha|hai)|\b(?:zindagi|jindagi) (?:khatm|khatam|khtm)/i,
  /ख़?ुद को (?:नुक़सान|हानि|चोट पहुँच)|अपनी जान (?:लेना|ले लू|देना|दे दू)/,
  // English
  /\bkill(ing)?\s+my\s?self\b/i,
  /\bsuicid(e|al)\b/i,
  /\bend\s+(my|it)\s+(life|all)\b/i,
  /\bend\s+it\s+all\b/i,
  /\bwant\s+to\s+die\b/i,
  /\bwanna\s+die\b/i,
  /\bdon'?t\s+want\s+to\s+(live|be\s+alive|exist)\b/i,
  /\bno\s+reason\s+to\s+live\b/i,
  /\b(hurt|harm|cut)(ing)?\s+my\s?self\b/i,
  /\bself[\s-]?harm/i,
  /\bbetter\s+off\s+(dead|without\s+me)\b/i,
  // Roman Hindi
  /\bmar\s*(na|jaana|jana|jaun|jau|jaunga|jaungi)\b/i,
  /\bmarna\s+chah/i,
  /\bjee?na\s+nahi\s+(chah|hai)/i,
  /\bzind(a|agi)\s+(khatam|nahi\s+chah)/i,
  /\bkhud\s*ko\s+(khatam|maar|nuksan|nuksaan|hurt)/i,
  /\baatm?a?hatya\b/i,
  /\bsuicide\b/i,
  // Devanagari
  /आत्महत्या/,
  /मरना\s*चाह/,
  /मर\s*जा(ना|ऊं|ऊँ|ऊंगा|ऊँगा|ऊंगी|ऊँगी)/,
  /जीना\s*नहीं/,
  /ज़िंदगी\s*(ख़त्म|खत्म)|जिंदगी\s*(ख़त्म|खत्म)/,
  /खुद\s*को\s*(ख़त्म|खत्म|मार|नुकसान)/,
];

export function isCrisis(text = '') {
  const normalized=String(text).normalize('NFC').replace(/[’‘]/g,"'").replace(/[,।.!?…\s]+/gu,' ').trim();
  return PATTERNS.some((re) => re.test(normalized));
}

export const HELPLINE = {
  en: 'I\'m going to pause the stories for a moment, because what you just said matters. ' +
    'You deserve to talk to a real person right now. In India, you can call Tele MANAS on one four four one six, free, any time of day. ' +
    'In the US, call or text nine eight eight. If you are in danger right now, please call your local emergency number. ' +
    'I\'m still here on the line if you want to keep talking.',
  hi: 'मैं कहानियाँ अभी रोक रहा हूँ, क्योंकि आपने जो कहा वो बहुत मायने रखता है। ' +
    'आपको अभी किसी असली इंसान से बात करनी चाहिए। टेली मानस को फ़ोन कीजिए, नंबर है एक चार चार एक छह। ये मुफ़्त है और दिन-रात चलता है। ' +
    'अगर आप अभी खतरे में हैं, तो एक एक दो पर फ़ोन कीजिए। मैं अभी भी लाइन पर हूँ, अगर आप बात करना चाहें।',
};

export const SAFETY_FOLLOW_UP = {
  en: 'I\'m listening. The number again is one four four one six in India, or nine eight eight in the US. ' +
    'Is there someone near you, a friend or someone at home, you could be with right now?',
  hi: 'मैं सुन रहा हूँ। नंबर फिर से, एक चार चार एक छह। क्या आपके पास अभी कोई है, घर में या कोई दोस्त, जिसके साथ आप रह सकें?',
};
