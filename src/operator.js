// The operator: one per phone call. It holds the call's state and turns what the
// caller says into a list of actions for the phone line:
//   { type: 'say',  text, lang }                 speak this line
//   { type: 'play', storyId, url }               play a recorded story
//   { type: 'end',  handoff: {action, lang}, delayMs }  end the AI part of the call
//
// It knows nothing about Twilio or WebSockets, so the typing simulator and the
// tests can drive it exactly like a real call does.

import { detectLang } from './lang.js';
import { isCrisis, HELPLINE, SAFETY_FOLLOW_UP } from './safety.js';
import { pickStory } from './matcher.js';
import { detectIntent, line } from './brain.js';

const MAX_LISTEN_TURNS = 2; // after this many caller turns we always connect a story

export const GREETING = {
  en: 'Humsafar line, namaste. You\'ve reached the night operator. I\'m an AI, and I connect callers to stories from the Humsafar library, told in human voices. You can talk to me in Hindi or English. What\'s on your mind tonight?',
};

const AFTER_STORY = {
  en: 'That was a voice from the Humsafar library. Would you like to hear another story, or leave your own story for the next caller? You can also press 1 for another story, 2 to record yours, or 0 to say goodbye.',
  hi: 'ये हमसफ़र की लाइब्रेरी से एक आवाज़ थी। क्या आप एक और कहानी सुनना चाहेंगे, या अगले कॉलर के लिए अपनी कहानी छोड़ना चाहेंगे? एक और कहानी के लिए एक दबाइए, अपनी कहानी रिकॉर्ड करने के लिए दो, और अलविदा कहने के लिए शून्य।',
};

const RECORD_CHOICE = {
  en: 'To record a story for review, press 2. For another story, press 1. To say goodbye, press 0.',
  hi: 'समीक्षा के लिए अपनी कहानी रिकॉर्ड करना चाहें तो दो दबाइए। दूसरी कहानी के लिए एक, या अलविदा कहने के लिए शून्य दबाइए।',
};

const NO_MORE_STORIES = {
  en: 'That\'s every voice I have tonight. You could leave your own story for the next caller, or we can say goodbye.',
  hi: 'आज रात मेरे पास इतनी ही आवाज़ें थीं। आप अगले कॉलर के लिए अपनी कहानी छोड़ सकते हैं, या हम अलविदा कह सकते हैं।',
};

// Rough speaking time, so we don't cut off the last line when ending the session.
export function speakingMs(text) {
  return Math.round(String(text).length / 12 * 1000) + 800;
}

export function createOperator({ brain, stories, audioUrl, onEvent = () => {}, log = console }) {
  const state = {
    stage: 'listening', // listening | after_story | safety | ended
    lang: 'en',
    turn: 0,           // caller turns in the current stage
    history: [],       // [{role, text}]
    callerText: [],    // everything the caller said, for matching
    played: [],
  };

  const say = (text, lang = state.lang) => {
    state.history.push({ role: 'operator', text });
    onEvent({ kind: 'operator', text, lang });
    return { type: 'say', text, lang };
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

  function storyActions(storyId) {
    let story = stories.find((s) => s.id === storyId && !state.played.includes(s.id));
    if (!story) story = pickStory(stories, state.callerText.join(' '), { lang: state.lang, exclude: state.played });
    if (!story) {
      state.stage = 'after_story';
      state.turn = 0;
      return [say(NO_MORE_STORIES[state.lang])];
    }
    state.played.push(story.id);
    onEvent({ kind: 'story', id: story.id, title: story.title, lang: story.lang, hasAudio: story.hasAudio });
    state.stage = 'after_story';
    state.turn = 0;
    const playback = story.hasAudio
      ? { type: 'play', storyId: story.id, url: audioUrl(story.audio) }
      // No recording yet: read the story text with the AI voice, so the flow can be tested.
      : { type: 'say', text: story.text, lang: story.lang, storyId: story.id, placeholder: true };
    return [playback, say(AFTER_STORY[state.lang])];
  }

  async function handleUtterance(rawText, twilioLang = '') {
    const text = String(rawText || '').trim();
    if (!text || state.stage === 'ended') return [];
    state.lang = detectLang(text, twilioLang, state.lang);
    state.history.push({ role: 'caller', text });
    state.callerText.push(text);
    onEvent({ kind: 'caller', text, lang: state.lang });

    // 1. Safety always comes first, and once triggered the call stays in safety mode.
    if (state.stage === 'safety' || isCrisis(text)) {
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

    // 2. Ask the brain what to do next.
    const decision = await brain.decide({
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
        return [say(bridge), ...storyActions(decision.storyId)];
      }
      case 'record':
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

  function handleDtmf(digit) {
    if (state.stage === 'ended') return [];
    if (state.stage !== 'after_story' && digit !== '0') return [];
    onEvent({ kind: 'dtmf', digit });
    if (digit === '0') return goodbye();
    if (digit === '1') return [say(line(state.lang, 'another')), ...storyActions()];
    if (digit === '2') {
      const reply = line(state.lang, 'record');
      return [say(reply), end('record', reply)];
    }
    return [];
  }

  return { state, handleUtterance, handleDtmf };
}
