// Rehearse a single opening sentence. Only prewritten lines are spoken back.
// No forwarding, recordings, model calls or predictions about a real person's reply.
const lines = {
  'hi-01': 'मुझे अपने नंबर बताने में डर लग रहा है। क्या पहले मेरी बात सुनेंगे?',
  'hi-02': 'माँ, यहाँ सब नया है। आज थोड़ी देर घर की बातें करें?',
  'hi-03': 'एक इंटरव्यू में फिर अटक गया। क्या एक सवाल की प्रैक्टिस साथ कर सकते हैं?',
  'hi-04': 'पापा, दुकान की बहुत याद आती है। आज साथ में चाय पिएँ?',
  'hi-05': 'आज फिर गलती से दो कप चाय बना ली। थोड़ी देर बात करोगे?',
  'hi-06': 'आज मम्मी की आवाज़ सुनने का मन है। वो पुराना मैसेज साथ सुनें?',
  'hi-07': 'रविवार को लैपटॉप बंद करके एक बाज़ी कैरम खेलें?',
  'hi-08': 'इस हफ़्ते पैसे कम पड़ रहे हैं। आज साथ में खाना बनाएँ?',
  'hi-09': 'उस दिन तुम्हारी बात पूरी सुननी चाहिए थी। क्या फिर से बात करें?',
  'hi-10': 'कल रात दिमाग़ में बहुत कुछ चल रहा था। आज शाम टहलने चलें?',
  'hi-11': 'चोट की वजह से खाना बनाना मुश्किल है। आज थोड़ी मदद कर सकते हो?',
  'hi-12': 'मीटिंग से पहले मेरी पहली दो स्लाइड देख लोगी?',
  'hi-13': 'यार, तेरी नौकरी की सच में खुशी है। आज अपनी नौकरी की बात छोड़कर पोहा खाने चलें?',
  'en-01': 'I lost my job. Could you hear me out before we make a plan?',
  'en-02': 'I want to tell you why teaching matters to me. Can we talk after dinner?',
  'en-03': 'I’m happy for you. Could we catch up without talking about work tonight?',
  'en-04': 'Could I try my opening slide with you before Friday?',
  'en-05': 'I’m getting used to living alone. Would you like to come over for tea?',
  'en-06': 'I miss Dad today. Can we take his shortcut again?',
  'en-07': 'I need a morning away from work. Can we agree on what can wait?',
  'en-08': 'I’m struggling with the payment. Could we talk through the dates?',
  'en-09': 'I saw something that made me laugh and thought of you. How have you been?',
  'en-10': 'Could you sit here for ten minutes while I get some air?',
  'en-11': 'I miss eating together. Want to have lunch on a video call?',
  'en-12': 'Could you carry one end of this bag while I unlock the door?',
};

export function practiceCommand(text) {
  const s = text.toLowerCase().replace(/[’']/g,'').replace(/[,.!?।…]/g,'').trim();
  if (/^(?:5|five|practice|first line|pehli line|पहली लाइन|प्रैक्टिस|practice with me|can we practice|let me practice|practice karo|practice karte hain|प्रैक्टिस करें)$/.test(s)) return '5';
  if (/^(?:6|six|repeat (?:that|the last line|the message|the ending)|last line|last line repeat karo|फिर से वो बात|आखिरी लाइन|आख़िरी लाइन|दोबारा सुनाओ)$/.test(s)) return '6';
}

export function opening(story,attempt=0,lang=story?.lang) {
  if (!story?.demo || !lines[story.id]) return null;
  if (attempt || lang!==story.lang) {
    const prompts = lang==='hi'
      ? ['इस बार अपने शब्दों में शुरू कीजिए। मैं सुन रहा हूँ।','जिससे बात करनी है, उसे सामने सोचिए। क्या कहेंगे?','बस एक लाइन में बताइए कि आपको उनसे क्या चाहिए।']
      : ['This time, try it in your own words. I’m listening.', 'Picture the person you have in mind. How would you start?', 'Try one sentence about what you need from them.'];
    return prompts[Math.max(0,attempt-(lang===story.lang?1:0))%prompts.length];
  }
  return story.lang === 'hi'
    ? 'पहली लाइन की प्रैक्टिस करें। जैसे, “' + lines[story.id] + '” अब अपने शब्दों में बोलिए। किसी को भेजा नहीं जाएगा। वापस जाने के लिए नौ।'
    : 'Try a first line, like “' + lines[story.id] + '” Now say it your way. Nothing gets sent to them. Nine goes back.';
}

export function practiceFeedback(text,lang) {
  const hi = lang === 'hi';
  if (/^(?:skip|cancel|back|stop|never mind|go back|वापस|बस|रुको|wapas|bas)[.!?।]*$/i.test(text))
    return hi ? 'ठीक है, इसे यहीं छोड़ते हैं।' : 'Of course. We can leave it there.';
  if (/^(?:i don.?t know|not sure|pata nahi|पता नहीं|क्या बोलूँ)[.!?।]*$/i.test(text))
    return hi ? 'बस इतना भी कह सकते हैं, “समझ नहीं आ रहा कहाँ से शुरू करूँ।”' : 'Even “I’m not sure how to start” can be your first line.';
  if (/just listen|someone to listen|need you to listen|hear me out|no advice|bas suno|बस सुन|बात सुन/i.test(text))
    return hi ? 'आपने साफ़ कहा कि अभी बस कोई सुन ले। शुरुआत के लिए इतना काफ़ी है।' : 'You named what you need from them. It’s okay to leave a pause there.';
  if (/\b(?:pa+pa+|dad|mum|mom|maa)\b|पापा|मम्मी/i.test(text) && /career|job|करियर|कैरियर|नौकरी/i.test(text))
    return hi ? 'आपने करियर की उलझन साफ़ कही। अब चाहें तो जोड़ें, “पहले मेरी पूरी बात सुनेंगे?”' : 'You named the career worry. You could add, “Could you hear me out first?”';
  if (/not spoken|haven.t (?:talked|spoken)|been a while|बहुत दिन/i.test(text))
    return hi ? 'आपने बीच की दूरी मान ली। उन्हें अपनी सुविधा से जवाब देने का वक़्त दीजिए।' : 'You acknowledged the gap without blaming them. You could add, “Whenever works for you.”';
  if (/(?:ten|dus|das|10|दस) (?:min|मिनट)/i.test(text))
    return hi ? 'दस मिनट कहना अच्छा है। सामने वाले को पता है कि आप कितना वक़्त माँग रहे हैं।' : 'Ten minutes is a clear request. They know how much time you’re asking for.';
  if (/[?]|\b(?:can (?:we|you)|could (?:we|you)|would you|kya|chaloge|karoge|kar sakte)\b|क्या|करोगे|चलें|कर सकते/i.test(text))
    return hi ? 'आपने सामने वाले को जवाब देने की जगह दी। अब एक पल रुककर उन्हें बोलने दीजिए।' : 'You gave them a question they can answer. Try pausing there and letting them speak.';
  return hi ? 'पहली बात कह दी। चाहें तो अब एक छोटी सी बात जोड़िए, “दो मिनट हैं?”' : 'You got the first words out. If you want an opening question, try “Have you got two minutes?”';
}

// A public demo may request only the pre-written example or retry cue by ID.
export const practiceVoice=Object.fromEntries(Object.keys(lines).map(id=>[
  'opening_'+id,opening({demo:true,id,lang:id.split('-')[0]})
]));
for (const lang of ['hi','en']) {
  for(let i=1;i<=3;i++) practiceVoice['retry_'+lang+i]=opening({demo:true,id:lang+'-01',lang},i);
}
