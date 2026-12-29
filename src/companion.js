// Shared voice and browser activities. No provider calls or persistent caller profiles.
export const welcome = "Humsafar line, namaste. I'm Raahi, an AI, not a doctor or therapist. Stories are scripted and AI voiced. Speak freely, or press one to talk, two for a story, three to breathe, seven for Hindi, eight for more.";
const poems = {
  work:['दूसरों की मंज़िल का हिसाब रहने दो। आज की कॉपी में एक पन्ना रहने दो। जो सवाल कल तक अनजाना था। उसके नीचे अपना जवाब रहने दो।','Let the other trains roll by. One page is open underneath the sky. Write one answer, cross one line. This little stretch of track is mine.'],
  home:['शहर नया है, चाय पुरानी। फ़ोन पे माँ की आधी कहानी। दूर सही, पर साथ तो है। दो कपों में एक सी शाम सुहानी।','A cup of tea, a distant voice. A kitchen full of familiar noise. A little home comes down the line. Your evening leaning into mine.'],
  rest:['दिन की गठरी रख दो यहीं। हर उलझन सुलझानी अभी नहीं। चाँद भी आधा निकला है। फिर भी रोशनी कुछ कम नहीं।','Fold the day and set it down. One last window lights the town. Even half a moon tonight. Has enough to lend us light.']
};
// Only these authored lines are eligible for shared speech caching.
const evening={
  hi:{
    breath:['आराम से बैठें। गाड़ी चलाते समय नहीं। असहज लगे तो रुकें और सामान्य साँस लें।','धीरे से साँस अंदर लें।','सहज लगे तो ही रोकें।','अब धीरे से छोड़ें।'],
    lori:['आख़िरी डिब्बे में एक बच्चा खिड़की से तारे गिन रहा था। हर मोड़ पर एक तारा पेड़ों में छुप जाता।','दादी ने उसके सिर पर हाथ फेरा। धीरे से बोलीं, बाकी कल गिन लेंगे।','उसने आँखें मूँद लीं। बाहर रात धीरे धीरे सफ़र करती रही।']
  },
  en:{
    breath:['Only when resting, never while driving. Stop if uncomfortable and breathe normally.','Breathe in gently.','Hold only if comfortable.','Slowly breathe out.'],
    lori:['In the last carriage, a child counted stars. At every bend, one slipped behind the trees.','Grandma brushed his hair back and whispered, we can count the rest tomorrow.','The child closed his eyes. Outside, the night travelled on.']
  }
};
export const eveningVoice=Object.fromEntries(Object.entries(evening).flatMap(([lang,v])=>
  [...v.breath,...v.lori].map((text,i)=>['evening_'+lang+i,text])));
const prompts={
  thanks:['आज की एक छोटी सी अच्छी बात बताइए। चाहें तो कभी भी रुक सकते हैं।','Name one small good thing from today. You can stop at any time.'],
  exam:['बोर्ड या जेईई की तैयारी में कौन सा हिस्सा अटक रहा है, समय, कोई विषय या घबराहट?','For boards or JEE, what’s getting in the way, time, a topic or nerves?'],
  placement:['प्लेसमेंट में कहाँ अटक रहे हैं, रिज़्यूमे या इंटरव्यू?','Where are you getting stuck, the résumé or interviews?'],
  senior:['नमस्ते। आज दिन कैसा रहा? दवा की याद के लिए कहिए, रिमाइंडर।','Hello. How was your day? Say reminder for a medicine reminder.'],
  mood:['अभी कैसा लग रहा है? एक बहुत उदास, पाँच बहुत अच्छा। एक से पाँच दबाएँ।','How do you feel right now? Press one for very low through five for very good.'],
  promise:['कल के लिए एक छोटा वादा बोलिए। नाम या निजी जानकारी छोड़ दें।','Say one small promise for tomorrow. Leave out names and private details.'],
  thirdJoy:['तीन छोटी बातें। इनमें से कौन सी बात कल फिर चाहेंगे?','Three small things. Which would you like to make room for tomorrow?'],
  secondJoy:['दूसरी कोई छोटी खुशी?','What’s a second small joy?'],
  lastJoy:['और तीसरी?','And a third?'],
  time:['बस दस मिनट के लिए एक पुराना सवाल चुनें। फिर देखें कहाँ समय गया।','Try one past question for ten minutes. Notice where the time went.'],
  topic:['एक मुश्किल सवाल चुनिए। पहली लाइन जहाँ अटके, वहीं से शिक्षक को दिखाइए।','Mark the first line where a practice problem stops making sense. You can start there with a teacher.'],
  resume:['एक प्रोजेक्ट में आपने क्या बदला, उसे एक लाइन में लिखिए।','Try one line on what you changed in a project and what happened.'],
  interview:['एक जवाब मेरे साथ बोलकर देखिए। किसी प्रोजेक्ट में आपने क्या मुश्किल हल की?','Try one answer aloud. What problem did you solve in a project?'],
};

// Voice requests use IDs for these reviewed scripts, never a mood score or a promise.
export const activityVoice=Object.fromEntries(Object.entries({...prompts,...poems}).flatMap(
  ([key,[hi,en]])=>[['activity_'+key+'_hi',hi],['activity_'+key+'_en',en]]));
export function companion(state, deliver) {
  let activity='', count=0, promise='', request='';
  const hi=()=>state.lang==='hi';
  const pick=(h,e)=>hi()?h:e;
  const line=(text,extra={})=>({type:'say',lang:state.lang,text,...extra});
  function reset() {
    activity=request=promise='';
    state.mood=[]; state.slow=false; state.language='';
    count=0;
  }
  function topic(){
    const ctx=state.callerText.slice(-4).join(' ');
    return /exam|job|placement|work|interview|padhai|नौकरी|परीक्षा|काम/i.test(ctx)?'work':
      /home|city|lonely|ghar|akela|घर|शहर|अकेल/i.test(ctx)?'home':'rest';
  }
  function start(name){
    state.stage='talking'; state.turn=0;
    activity=''; request='';
    const say=(h,e,extra)=>[line(pick(h,e),extra)];
    switch(name) {
      case 'talk':return say('आराम से कहिए। मैं सुन रहा हूँ।','Take your time. I’m listening.');
      case 'menu':activity='menu';return say('एक शायरी, दो तीन शुक्रिया, तीन लोरी, चार परीक्षा, पाँच प्लेसमेंट, छह बुज़ुर्गों के लिए, सात मूड, आठ वादा, नौ घोस्ट मोड।','One for a poem, two for three thanks, three for a bedtime story, four for exams, five for placement, six for senior mode, seven for mood, eight for a promise, nine for ghost mode.');
      case 'lori':return evening[state.lang].lori.map((text,i)=>line(text,{slow:true,pauseMs:[1100,1450,0][i]}));
      case 'breathe':{
        const cues=pick(['आराम से बैठें। गाड़ी चलाते समय नहीं। असहज लगे तो रुकें और सामान्य साँस लें।','साँस अंदर, दो, तीन, चार।','अगर सहज लगे तो रोकें, दो, तीन, चार, पाँच, छह, सात।','धीरे छोड़ें, दो, तीन, चार, पाँच, छह, सात, आठ।'],
        ['Only when resting, never while driving. Stop if uncomfortable and breathe normally.','Breathe in, two, three, four.','Hold only if comfortable, two, three, four, five, six, seven.','Breathe out, two, three, four, five, six, seven, eight.']);
        return cues.map((text,i)=>line(text,{slow:true,webCue:evening[state.lang].breath[i],phaseMs:[0,4000,7000,8000][i]}));
      }
      case 'poem':return [line(poems[topic()][hi()?0:1],{slow:true})];
      case 'thanks':activity=name;count=0;return say(...prompts.thanks);
      case 'exam':case 'placement':activity=name;return name==='exam'
        ?say(...prompts.exam)
        :say(...prompts.placement);
      case 'senior':state.slow=true;return say(...prompts.senior,{slow:true});
      case 'mood':activity=name;return [line(pick(...prompts.mood),{moodPrompt:true})];
      case 'promise': activity=name;return say(...prompts.promise);
      case 'sms':case 'check':case 'medicine':
        if(state.ghost || !deliver) return say('इस सत्र में फ़ोन या मैसेज सेवा बंद है।','Phone follow-ups are off in this session.');
        if(name!=='medicine' && !promise)return start('promise');
        activity='confirm';request=name;
        return say((name==='sms'?'कॉल के बाद वादे का एक एसएमएस आएगा।':name==='medicine'?'कल इसी समय दवा की याद के लिए एक कॉल आएगी।':'कल इसी समय एक कॉल आएगी।')+' सहमति के लिए एक, रद्द करने के लिए नौ।',
          (name==='sms'?'One SMS with your promise after this call.':name==='medicine'?'One medicine reminder call in 24 hours.':'One promise check-in call in 24 hours.')+' Press one to consent or nine to cancel.');
    }
    return null;
  }
  function route(raw,digit=false){
    const s=raw.trim().toLowerCase().replace(/[.?!।,]+$/u,'');
    const say=(h,e)=>[line(pick(h,e))];
    if(!digit && activity && /^(?:just talk|just a story|tell me a story|can we just talk|kahani sunao|बस बात करनी है|बस कहानी सुनाओ|कहानी सुनाओ)$/.test(s)){
      activity=request='';
      return null;
    }
    const language=s.match(/^(?:switch to |speak |please speak |change to )?(hindi|english|hinglish|हिंदी|हिन्दी|अंग्रेज़ी|हिंग्लिश|auto)(?: please| mein| mein bolo| में बोलो| में बात करो)?$/u);
    if(language || (!activity && digit && s==='7')){
      activity=request='';
      const lang=language?.[1] || (hi()?'english':'hindi');
      state.language=/english|अंग्रेज़ी/.test(lang)?'en':lang==='auto'?'':/hinglish|हिंग्लिश/.test(lang)?'mix':'hi';
      state.lang=state.language==='en'?'en':state.language?'hi':state.lang;
      return [line(!state.language?'Automatic language detection is on.':state.language==='mix'?'ठीक है, अब Hinglish में बात करते हैं।':pick('जी, अब हिंदी में बात करते हैं।','Sure, let’s speak English.'))];
    }
    if(activity && /^(?:9|cancel|stop|back|बस|रुको|bas|skip|no|nahi|नहीं)$/.test(s) && !(activity==='menu' && s==='9')){
      activity=request='';return say('ठीक है, यहीं रुकते हैं।','Okay, we can stop here.');
    }
    if(activity==='menu' && digit) return start(['','poem','thanks','lori','exam','placement','senior','mood','promise'][+s]||'menu');
    // A new activity replaces any incomplete prompt, including pending consent.
    if(!digit){
      const commands={
        menu:/^(?:menu|more options|मेनू|विकल्प)$/,
        breathe:/^(?:breathing|breathe|help me breathe|साँस|सांस|breathing exercise)$/,
        lori:/^(?:(?:(?:haan|हाँ|हां|yaar|raahi|please|mujhe|मुझे|एक|ek|aap|आप)[, ]+)*(?:(?:raat ki |रात की )?(?:lori|लोरी))(?: (?:sunao|suna do|sunaiye|सुना दो|सुनाओ|सुनाइए))?|(?:please |can you )?(?:tell me a |sing me a |play a )?(?:bedtime story|lullaby))$/,
        poem:/^(?:(?:aaj ki |आज की )?(?:shayari|शायरी)(?: sunao| सुनाओ)?|poem|a poem)$/,
        thanks:/^(?:teen shukriya|तीन शुक्रिया|three thanks|gratitude)$/,
        exam:/^(?:exam|jee|board|परीक्षा|एग्जाम)(?: mode| मोड)?$/,
        placement:/^(?:placement|प्लेसमेंट)(?: mode| मोड)?$/,
        senior:/^(?:senior|dadi dada|dadi-dada|दादी दादा)(?: mode| मोड)?$/,
        promise:/^(?:promise|one small promise|vaada|वादा)$/,
        sms:/^(?:sms|text my promise|एसएमएस)$/,
        check:/^(?:check in|check-in|kal ka check.in|चेक इन)$/,
        medicine:/^(?:medicine reminder|reminder|रिमाइंडर)$/,
        mood:/^(?:mood|mood check|मूड)$/
      };
      const name=Object.keys(commands).find(k=>commands[k].test(s));
      if(name)return start(name);
      if(/^(?:normal speed|सामान्य गति)$/.test(s)){activity=request='';state.slow=false;return say('ठीक है।','Normal speed.');}
    }
    if(activity==='confirm'){
      const ok=digit && s==='1' && deliver?.(request,promise,state.lang);
      activity=request='';
      return ok?say('अनुरोध रख लिया है।','Your request is queued.'):say('कोई अनुरोध दर्ज नहीं हुआ।','Nothing was scheduled.');
    }
    if(activity==='mood'){
      const names=[['1','१','one','ek','एक'],['2','२','two','do','दो'],['3','३','three','teen','तीन'],['4','४','four','chaar','char','चार'],['5','५','five','paanch','panch','पांच','पाँच']];
      const v=names.findIndex(group=>group.includes(s))+1;
      if(!Number.isInteger(v)||v<1||v>5)return start('mood');
      state.mood=[...state.mood.slice(-11),v];activity='';
      if(v===1)return [line(pick('मैं सुन रहा हूँ। किसी प्रशिक्षित इंसान से बात करना चाहें तो हेल्पलाइन कहिए।','I’m listening. Say helpline if you’d like support from a trained person.'),{moodScore:v})];
      return [line(pick('आपने '+v+' चुना। ये सिर्फ़ आपका अपना अनुभव है।','You chose '+v+'. This is your own reflection.'),{moodScore:v})];
    }
    // Never interpret an unrelated digit as a request to start a story.
    if(digit && ['promise','thanks','exam','placement'].includes(activity))
      return say('बोलकर जवाब दें या नौ दबाकर वापस जाएँ।','Answer aloud, or press nine to go back.');
    if(activity==='promise' && !digit){
      if(raw.length>120)return say('कृपया वादा १२० अक्षरों में रखें।','Please keep it under 120 characters.');
      promise=raw.trim().slice(0,120);activity='';
      return say('वादा इस सत्र के लिए रखा है।'+(deliver&&!state.ghost?' एसएमएस या कल की कॉल के लिए कहिए, एसएमएस या चेक इन।':''),'I’ll keep that for this session.'+(deliver&&!state.ghost?' Say SMS or check in to request a follow-up.':''));
    }
    if(activity==='thanks' && !digit){
      if(++count===3){activity='';return say(...prompts.thirdJoy);}
      return count===1?say(...prompts.secondJoy):say(...prompts.lastJoy);
    }
    if(activity==='exam'||activity==='placement'){
      const exam=activity==='exam';activity='';
      if(exam)return /time|समय|waqt/.test(s)?say(...prompts.time):say(...prompts.topic);
      return /resume|cv|रिज़्यूमे/.test(s)?say(...prompts.resume):say(...prompts.interview);
    }
    if(digit && !activity && s==='8')return start('menu');
    if(digit && !activity && ['listening','talking'].includes(state.stage)){
      if(s==='2')return 'story';
      return start(({1:'talk',3:'breathe',8:'menu'})[s]);
    }
    if(digit)return null;
    if(activity==='menu')activity='';

    return null;
  }
  return {route,reset,menuOpen:()=>activity==="menu"};
}
