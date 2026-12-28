// Decide whether the caller is speaking Hindi or English.
// Twilio sends a `lang` tag with each prompt when transcription is set to "multi"
// (for example "hi" or "en"). We trust that first, then look at the text itself.
// Short replies like "haan" or "okay" keep the previous language.

const DEVANAGARI = /[\u0900-\u097F]/;

// Common Roman-Hindi words that rarely appear in English sentences.
const ROMAN_HINDI = new Set([
  'hai', 'hain', 'nahi', 'nahin', 'mujhe', 'mera', 'meri', 'mere', 'main', 'hoon', 'hu', 'kya',
  'kyun', 'kaise', 'bahut', 'ghar', 'yaar', 'bhai', 'tha', 'thi', 'raha', 'rahi', 'gaya', 'gayi',
  'kuch', 'sab', 'koi', 'aur', 'lekin', 'ab', 'abhi', 'mein', 'se', 'ko', 'ka', 'ki', 'ke',
  'aaj', 'thoda', 'thodi', 'kharaab', 'kharab', 'bura', 'liye', 'khush', 'bhaai', 'chaahiye', 'kam', 'aaye', 'aaya', 'chot', 'lagi', 'kisi', 'poocha', 'poochha', 'naya', 'shehar', 'haan', 'accha', 'achha', 'theek', 'nhi', 'kar', 'karna', 'lagta', 'samajh', 'pata', 'ek',
]);

export function detectLang(text = '', twilioLang = '', previous = 'en') {
  const tag = String(twilioLang || '').toLowerCase();
  if (tag.startsWith('hi')) return 'hi';
  if (DEVANAGARI.test(text)) return 'hi';
  const words = String(text).toLowerCase().match(/[a-z]+/g) || [];
  const hindiHits = words.filter((w) => ROMAN_HINDI.has(w)).length;
  // Roman Hindi: at least 2 Hindi words and a meaningful share of the sentence.
  if (hindiHits >= 2 && hindiHits / words.length >= 0.2) return 'hi';
  if (tag.startsWith('en') && words.length >= 3) return 'en';
  // A clear English sentence with no Hindi words.
  if (words.length >= 3 && hindiHits === 0) return 'en';
  return previous;
}
