// The operator: one per phone call. It holds the call's state and turns what the
// caller says into a list of actions for the phone line:
//   { type: 'say',  text, lang }                 speak this line
//   { type: 'play', storyId, url }               play a recorded story
//   { type: 'end',  handoff: {action, lang}, delayMs }  end the AI part of the call
//
// It knows nothing about Twilio or WebSockets, so the typing simulator and the
// tests can drive it exactly like a real call does.

import { companion, welcome } from './companion.js';
import { mockDecide, comparesScores, sceneIntro } from './rules.js';
import { practiceCommand, opening, practiceFeedback } from './practice.js';
import { detectLang } from './lang.js';
import { isCrisis, HELPLINE, SAFETY_FOLLOW_UP } from './safety.js';
import { pickStory, scoreStory } from './matcher.js';
import { detectIntent, line, speech, preference, listeningReply, supportIntent } from './rules.js';

const MAX_LISTEN_TURNS = 2; // applies only to the default story search

export const GREETING = {
  en: welcome,
};

const MENU = {
  en: 'One for another story, two to record yours, or zero to say goodbye.',
  hi: 'नई कहानी के लिए एक, अपनी रिकॉर्ड करने के लिए दो, या अलविदा के लिए शून्य दबाइए।',
};

function sceneIntent(text) {
  const request = text.toLowerCase().replace(/[.?!।,]+/gu, '').trim();
  if (/^(?:(?:tell me |play |hear )?(?:the )?other side|another perspective|three|3|तीन|दूसरी तरफ़?|दूसरा पहलू|दूसरी तरफ़? की कहानी|dusri taraf|doosri taraf|dusra pehlu)$/u.test(request)) return '3';
  if (/^(?:what happened (?:next|later|after that)|then what|fast forward|four|4|चार|आगे क्या हुआ|फिर क्या हुआ|aage kya hua|age kya hua|phir kya hua|fir kya hua)$/u.test(request)) return '4';
  return null;
}

const RECORD_CHOICE = {
  en: 'To record a story for review, press 2. For another story, press 1. To say goodbye, press 0.',
  hi: 'समीक्षा के लिए अपनी कहानी रिकॉर्ड करना चाहें तो दो दबाइए। दूसरी कहानी के लिए एक, या अलविदा कहने के लिए शून्य दबाइए।',
};

const NO_MORE_STORIES = {
  en: 'That\'s every English story I have tonight. You could leave your own story for the next caller, or we can say goodbye.',
  hi: 'आज रात मेरे पास इतनी ही हिंदी कहानियाँ थीं। आप अगले कॉलर के लिए अपनी कहानी छोड़ सकते हैं, या हम अलविदा कह सकते हैं।',
};

// Rough speaking time, so we don't cut off the last line when ending the session.
export function speakingMs(text) {
  return Math.round(String(text).length / 12 * 1000) + 800;
}

export function createOperator({ brain, stories, audioUrl, allowRecording=true, deliver, onEvent: publish = () => {}, log = console }) {
  const state = {
    stage: 'listening', // listening | talking | practice | after_story | safety | ended
    lang: 'en', mood:[], ghost:false, language:'', slow:false,
    turn: 0,           // caller turns in the current stage
    history: [],       // [{role, text}]
    callerText: [],    // everything the caller said, for matching
    played: [],
  };

  const tools = companion(state,deliver);
  const onEvent = event => { if (!state.ghost) publish(event); };
  const say = (text, lang = state.lang, invitation = false) => {
    state.history.push({ role: 'operator', text, invitation });
    onEvent({ kind: 'operator', text, lang });
    return { type: 'say', text, lang, ...(state.slow?{slow:true}:{}) };
  };

  const end = (action, lastLine) => {
    state.stage = 'ended';
    onEvent({ kind: 'end', action });
    return { type: 'end', handoff: { action, lang: state.lang }, delayMs: lastLine ? speakingMs(lastLine) : 0 };
  };

  function goodbye() {
    const reply = line(state.lang, 'goodbye');
    return [say(reply), end('goodbye', reply)];
  }

  let currentStory;
  let attempts=0;
  let offeredStory;
  let lastOfferId;
  function matchingStory(context) {
    if(comparesScores(context)){
      const id=state.lang==='hi'?'hi-01':'en-03';
      return stories.find(s=>s.id===id && !state.played.includes(id));
    }
    const opts = {lang:state.lang,exclude:state.played};
    // A job mention alone should not drown out comparison with friends.
    const peers = /\bfriends?\b|dost|दोस्त/i.test(context) &&
      /job lag|placement|नौकरी लग|जॉब लग|got hired/i.test(context) &&
      /struggl|abhi|अभी|still|except me/i.test(context);
    if (peers || /peeche|pichhe|piche reh|पीछे रह|आगे निकल|falling behind|left behind|feel behind/i.test(context)) {
      const id = state.lang === 'hi' ? 'hi-13' : 'en-03';
      const comparison = stories.find(s=>s.id===id && !state.played.includes(id));
      if (comparison) return comparison;
    }
    const match = pickStory(stories,context,opts);
    return match && scoreStory(match,context) > 0 ? match : null;
  }
  function recentMatch(messages) {
    for (const text of messages.slice(-10).reverse()) {
      const match = matchingStory(text);
      if (match) return match;
    }
    return null;
  }
  const heard = new Set();

  function menu() {
    const story = currentStory;
    if (!story) return MENU[state.lang];
    const hi = story.lang === 'hi';
    const parts = [];
    if (story.otherSide && !heard.has('3')) {
      parts.push(hi ? `तीन दबाकर सुनिए, ${story.perspective} की ज़ुबानी।`
        : `Press three to hear from ${story.perspective}.`);
    }
    if (story.later && !heard.has('4')) {
      parts.push(hi ? 'आगे क्या हुआ, उसके लिए चार।' : 'Four to hear what happened later.');
    }
    if (opening(story)) parts.push(hi ? 'बात शुरू करने की प्रैक्टिस के लिए पाँच।' : 'Five to practice a first line.');
    if (story.reflection) parts.push(hi ? 'मेरी आख़िरी बात फिर सुनने के लिए छह।' : 'Six repeats my closing thought.');
    return [...parts, (state.ghost || !allowRecording) ? (hi?'एक और कहानी के लिए एक, अलविदा के लिए शून्य।':'One for another story, zero to leave.') : MENU[story.lang]].join(' ');
  }

  function exhausted() {
    const done=allowRecording && !state.ghost ? NO_MORE_STORIES[state.lang] : state.lang==='hi'
      ? 'आज की सारी हिंदी कहानियाँ हो गईं। चाहें तो हम बात कर सकते हैं।'
      : 'That’s every English story I have tonight. We can keep talking if you like.';
    return [{...say(done),exhausted:true}];
  }

  function practiceControl(digit) {
    if (!currentStory) return exhausted();
    if (digit === '6' && currentStory.reflection)
      return [{...say(currentStory.reflection,currentStory.lang),reflectionId:currentStory.id}];
    const lang = state.lang;
    if (digit === '5' && opening(currentStory)) {
      state.stage = 'practice';
      return [{type:'say',text:opening(currentStory,attempts++,lang),lang}];
    }
    return [];
  }

  function finishPractice(text) {
    const lang = state.lang;
    // Speech recognition sometimes finalizes halfway through an opening.
    if (/^(?:i don['’]?t|i was|i just|can i|i want to|main|mujhe|मैं|मुझे)[.!?।…]*$/iu.test(text)) {
      return [{type:'say',lang,text:lang==='hi'?'आराम से, आगे बोलिए।':'Go on when you’re ready.'}];
    }
    state.stage = 'after_story';
    const hint = lang === 'hi' ? 'दोबारा कोशिश के लिए पाँच, अलविदा के लिए शून्य।' : 'Five to try again, zero to say goodbye.';
    return [{type:'say',text:practiceFeedback(text,lang)+' '+hint,lang}];
  }

  function playScene(digit) {
    if (!currentStory) return exhausted();
    const { lang, id, title, perspective } = currentStory;
    const scene = digit === '3' ? 'otherSide' : 'later';
    if (!currentStory[scene] || heard.has(digit)) return [say(menu(), lang)];
    heard.add(digit);
    const intro=sceneIntro(currentStory,scene);
    onEvent({ kind: 'scene', id, title, scene, perspective, lang });
    return [{...say(intro, lang),sceneIntroId:id,sceneName:scene},
      { type: 'say', text: currentStory[scene], lang, storyId: id, scene, placeholder: true },
      {...say(menu(), lang),phoneMenu:true}];
  }

  function storyActions(storyId) {
    let story = stories.find((s) => s.lang === state.lang && s.id === storyId && !state.played.includes(s.id));
    if (!story) story = pickStory(stories, state.callerText.join(' '), { lang: state.lang, exclude: state.played });
    currentStory = story;
    attempts=0;
    heard.clear();
    if (!story) {
      state.stage = 'after_story';
      state.turn = 0;
      return exhausted();
    }
    state.played.push(story.id);
    onEvent({ kind: 'story', id: story.id, title: story.title, lang: story.lang, hasAudio: story.hasAudio });
    state.stage = 'after_story';
    state.turn = 0;
    const playback = story.hasAudio
      ? { type: 'play', storyId: story.id, url: audioUrl(story.audio) }
      // No recording yet: read the story text with the AI voice, so the flow can be tested.
      : { type: 'say', text: story.spokenText || story.text, lang: story.lang, storyId: story.id, placeholder: true };
    const reflection = story.demo && story.reflection;
    const closing = say(reflection ? reflection + ' ' + menu() : menu(), story.lang);
    if (reflection) Object.assign(closing,{reflection,reflectionId:story.id});
    return [playback, closing];
  }

  function erase(text) {
    if (/ghost|private|घोस्ट/i.test(text)) state.ghost=true;
    state.history.length=state.callerText.length=state.played.length=0;
    state.turn=0; currentStory=offeredStory=lastOfferId=undefined; heard.clear(); tools.reset();
    publish({kind:'forget'});
    if (state.stage==='safety') return [{type:'say',lang:state.lang,text:HELPLINE[state.lang],clear:true}];
    state.stage='listening';
    const message=state.lang==='hi'?'इस सत्र की यादें साफ़ हैं।':'Session memory cleared.';
    return [{type:'say',lang:state.lang,clear:true,text:message+(state.ghost?
      (state.lang==='hi'?' ऐप में रिकॉर्डिंग और लाइव ट्रांसक्रिप्ट बंद हैं। कॉल सेवा की प्रोसेसिंग जारी है।':' App recording and live transcripts are off. Voice providers still process speech.'):'')}];
  }

  function route(text,digit=false) {
    if (text==='9' && tools.menuOpen()) return erase('ghost mode');
    const result=tools.route(text,digit || (tools.menuOpen() && /^[1-9]$/.test(text)));
    if(result) offeredStory=undefined;
    if(result==='story')return [say(line(state.lang,'connect')),...storyActions(recentMatch(state.callerText)?.id || (state.lang==='hi'?'hi-11':'en-11'))];
    return result;
  }

  async function handleUtterance(rawText, twilioLang = '') {
    const text = String(rawText || '').trim();
    if (!text || state.stage === 'ended') return [];
    state.lang = state.language ? (state.language==='en'?'en':'hi') : detectLang(text, twilioLang, state.lang);
    if (/^(?:ghost mode|private mode|forget me|forget everything|bhool jao|भूल जाओ|घोस्ट मोड)[.!?।]*$/iu.test(text)) return erase(text);
    // 1. Safety always comes first, and once triggered the call stays in safety mode.
    if (state.stage === 'safety' || isCrisis(text)) {
      tools.reset();offeredStory=undefined;
      const first = state.stage !== 'safety';
      state.stage = 'safety';
      if (first) {
        onEvent({ kind: 'safety' });
        return [say(HELPLINE[state.lang])];
      }
      if (detectIntent(text) === 'goodbye') return goodbye();
      return [say(SAFETY_FOLLOW_UP[state.lang])];
    }

    // Only match standalone requests, not phrases like "my friend said goodbye".
    if (/^(?:bye|good\s*bye|hang up|end (?:the )?call|alvida|अलविदा)[.!?।]*$/i.test(text)) return goodbye();

    if(/^(?:i need a helpline|helpline|help line|हेल्पलाइन|मुझे हेल्पलाइन चाहिए)[.!?।]*$/iu.test(text))return [say(HELPLINE[state.lang])];
    if(/i (?:can.t|cannot) cope anymore|i am in severe distress|अब मुझसे सहा नहीं जा रहा|ab mujhse saha nahi ja raha/i.test(text)){
      state.stage='talking';offeredStory=undefined;tools.reset();
      return [say(state.lang==='hi'?'मैं सुन रहा हूँ। किसी प्रशिक्षित इंसान से बात करना चाहें तो हेल्पलाइन कहिए।':'I’m listening. If you’d like a trained person to talk to, say helpline.')];
    }
    if(state.stage==='practice' && /^(?:just talk|just a story|बस बात करनी है|बस कहानी सुनाओ)[.!?।]*$/iu.test(text))
      state.stage='after_story';
    if (state.stage === 'practice') {
      if (practiceCommand(text)==='5') return practiceControl('5');
      return finishPractice(text);
    }
    if (state.stage === 'after_story') {
      const command = practiceCommand(text);
      if (command) return practiceControl(command);
    }

    if(/^(?:(?:why is|what is|what.s) your name(?: [a-z]+)?|why (?:are you called|do you call yourself) [a-z]+|(?:aapka|tumhara) naam .{0,20}(?:kya|kyu+n?) hai|(?:आपका|तुम्हारा) नाम .{0,18}(?:क्या|क्यों) है)[?.!।]*$/iu.test(text)){
      offeredStory=undefined;
      return [say(state.lang==='hi'?speech.nameHi:speech.nameEn)];
    }
    const special=route(text);
    if(special)return special;
    state.history.push({role:'caller',text});
    state.callerText.push(text);
    onEvent({kind:'caller',text,lang:state.lang});
    // An invitation expires after one turn, including on a refusal or topic change.
    const offer = offeredStory;
    offeredStory = undefined;
    const accepted = offer && /^(?:yes|sure|yes please|go ahead|haan|ha|हाँ|हां|सुनाओ|sunao)(?:[ ,]+(?:sunao|सुनाओ|please))?[.!?।]*$/iu.test(text);
    if(state.stage==='talking' && comparesScores(text) && !preference(text)){
      const repeated=comparesScores(state.callerText.at(-2)||'');
      return [say(speech[(repeated?'compare':'marks')+(state.lang==='hi'?'Hi':'En')])];
    }
    const choice = accepted ? 'story' : preference(text);
    if (accepted) state.lang = offer.lang;
    if (!state.language && choice && /\b(?:baat|suno|sunao|kahani|kahaani|sunni|nahi|karu+n?|kru+n?|kaise|salah|chahiye|himmat|karo|kro|hausla)\b/i.test(text)) state.lang = 'hi';
    if (choice === 'pause') return [say(state.lang === 'hi' ? 'कोई जल्दी नहीं है। जब मन हो, बोलिए।' : 'No rush. Take your time.')];
    if (choice === 'talk' && state.stage !== 'talking') {
      state.stage = 'talking';
      state.turn = 0;
    }
    if (choice === 'story') {
      const requested=text.match(/story about (.+)/i)?.[1].replace(/[.!?]+$/,'').trim();
      const refersBack=/^(?:that|this|it|the same thing|what i said)$/i.test(requested||'');
      const previous=state.callerText.slice(0,-1);
      if(refersBack && !state.language && previous.length){
        state.lang=detectLang(previous.at(-1),'',state.lang);
      }
      const hi = state.lang === 'hi';
      const intro = hi ? speech.introHi
        : speech.introEn;
      // Respect a new topic before considering earlier messages in this session.
      const topic = refersBack ? null : requested;
      const match = accepted ? offer : topic ? matchingStory(topic) : recentMatch(state.callerText.slice(0,-1));
      const preferred = match?.id || (hi ? 'hi-11' : 'en-11');
      return [say(intro), ...storyActions(preferred)];
    }

    // Resolve story controls locally, after the safety check and before the model.
    if (state.stage === 'after_story' && currentStory) {
      const digit = sceneIntent(text);
      if (digit) {
        state.lang = currentStory.lang;
        return playScene(digit);
      }
    }

    // 2. Ask the brain what to do next.
    const decide=state.ghost?mockDecide:ctx=>brain.decide(ctx);
    const decision = await decide({
      hinglish:state.language==='mix',
      stage: state.stage,
      lang: state.lang,
      text,
      allText: state.callerText.join(' '),
      turn: state.turn,
      history: state.history,
      stories,
      played: state.played,
    });
    // A safety prompt or keypad exit can arrive while the model is thinking.
    if (state.stage === 'safety' || state.stage === 'ended') return [];
    state.turn += 1;
    onEvent({ kind: 'decision', ...decision });

    // 3. Enforce the rules, whatever the AI said.
    let { action } = decision;
    // Once someone asks to talk, only an explicit story request can restart playback.
    if (state.stage === 'talking' || (state.stage === 'listening' && action === 'stay')) {
      if (state.stage !== 'talking') {
        state.stage = 'talking';
        state.turn = 1;
      }
      const reply = action === 'stay' && decision.reply ? decision.reply : listeningReply(state.lang, text, state.turn - 1, state.history);
      const actions = [say(reply)];
      const intent = supportIntent(text);
      if (['advice','encourage'].includes(intent) && !/story|stories|kahaani|kahani|कहानी|स्टोरी/i.test(text)) {
        const match = recentMatch(state.callerText);
        if (match?.demo && match.id !== lastOfferId && !/\?$/.test(reply)) {
          offeredStory = match;
          lastOfferId = match.id;
          actions.push(say(state.lang === 'hi' ? speech.inviteHi : speech.inviteEn,state.lang,true));
        }
      }
      return actions;
    }
    if (state.stage === 'listening') {
      if (action !== 'ask' || state.turn >= MAX_LISTEN_TURNS) action = 'connect';
    } else if (action === 'ask' || action === 'connect') {
      action = 'another';
    }

    switch (action) {
      case 'ask':
        return [say(decision.reply)];
      case 'connect':
      case 'another': {
        // Keep the AI's own words whenever it was already heading to a story
        // (e.g. it said "connect" right after a story, when the caller shared something new).
        const aiWantedStory = decision.action === 'connect' || decision.action === 'another';
        const bridge = aiWantedStory && decision.reply ? decision.reply : line(state.lang, action === 'connect' ? 'connect' : 'another');
        // A direct comparison cue beats an unrelated model pick.
        const comparison = action === 'connect' && state.lang === 'hi' &&
          /(?:\b(?:pi(?:ch|chh)|peech)e\s+r[ae]h\s+gay[ai]|पीछे रह ग[यई]|सब आगे निकल|sab aage nikal)/iu.test(text);
        return [say(bridge), ...storyActions(comparison ? 'hi-13' : decision.storyId)];
      }
      case 'record':
        if(!allowRecording)return recordingUnavailable();
        if(state.ghost)return [say(state.lang==='hi'?'रिकॉर्डिंग बंद है।':'Recording is off in ghost mode.')];
        // Speech recognition and model intent can both miss a refusal.
        // Only a deliberate keypad selection can hand off to Twilio Record.
        return [say(RECORD_CHOICE[state.lang])];
      case 'goodbye': {
        const reply = decision.reply || line(state.lang, 'goodbye');
        return [say(reply), end('goodbye', reply)];
      }
      default:
        return [say(decision.reply || line(state.lang, 'stay'))];
    }
  }

  function recordingUnavailable(){
    return [say(state.lang==='hi'?'वेबसाइट पर रिकॉर्डिंग बंद है। हम बात कर सकते हैं या एक और कहानी सुन सकते हैं।':'Recording is off in this browser demo. We can talk or listen to another story.')];
  }

  function handleDtmf(digit) {
    if (state.stage === 'ended') return [];
    if (state.stage === 'practice' && digit !== '0') {
      if (digit === '9') return finishPractice('back');
      if (digit === '5') return practiceControl('5');
      return [{type:'say',lang:state.lang,text:state.lang==='hi'?'वापस जाने के लिए नौ दबाएँ।':'Press nine to return.'}];
    }
    if (digit!=='0' && state.stage!=='safety') {
      const special=route(digit,true);
      if(special)return special;
      if(!allowRecording && digit==='2' && state.stage==='after_story')return recordingUnavailable();
      if(state.ghost && digit==='2' && state.stage==='after_story')return [say(state.lang==='hi'?'रिकॉर्डिंग बंद है।':'Recording is off in ghost mode.')];
    }
    if (state.stage !== 'after_story' && digit !== '0') return [];
    onEvent({ kind: 'dtmf', digit });
    if (digit === '0') return goodbye();
    if (digit === '5' || digit === '6') return practiceControl(digit);
    if (digit === '3' || digit === '4') return playScene(digit);
    if (digit === '1') return [say(line(state.lang, 'another')), ...storyActions()];
    if (digit === '2') {
      const reply = line(state.lang, 'record');
      return [say(reply), end('record', reply)];
    }
    return [];
  }

  return { state, handleUtterance, handleDtmf };
}
