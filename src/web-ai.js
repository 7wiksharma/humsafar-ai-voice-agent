// The browser keeps the conversation and safety state. These routes have no
// access to Twilio sessions, recordings, the live feed or the phone API key.
import express from 'express';
import { createBrain } from './brain.js';
import { isCrisis } from './safety.js';
import { line } from './rules.js';

export function webAI(config, library, limit) {
  const router = express.Router();
  const stories = library.filter(s => s.demo === true);
  // Only configure this separate key for a verified project without billing.
  const gemini = config.webFreeProject && config.webGeminiKey && /^gemini-[a-z0-9.-]+$/.test(config.llmModel)
    ? createBrain({
      llmProvider:'openai', llmApiKey:config.webGeminiKey, llmModel:config.llmModel,
      llmBaseUrl:'https://generativelanguage.googleapis.com/v1beta/openai', llmTimeoutMs:4500,
    }, {warn(){}}) : null;
  const key = config.webElevenKey;
  const api = 'https://api.elevenlabs.io/v1';
  const cache = new Map();
  let generating = false, pausedUntil = 0, calls = 0, day = -1;

  // Per-process throttles supplement provider limits. Never use them as proof of a free plan.
  async function voice(text, narrator = false) {
    if (!key || !text || text.length > 1800 || isCrisis(text)) return null;
    const id = narrator ? config.webNarrator : config.webOperator;
    if (!/^[a-zA-Z0-9]{20}$/.test(id)) return null;
    const ref = id + text;
    if (cache.has(ref)) return cache.get(ref);
    if (generating || Date.now() < pausedUntil) return null;
    generating = true;
    try {
      const headers = {'xi-api-key':key};
      const check = await fetch(api+'/user/subscription', {headers, redirect:'error',signal:AbortSignal.timeout(2000)});
      if (!check.ok) throw Error();
      const s = await check.json();
      if (s.tier !== 'free' || s.can_extend_character_limit === true ||
          !Number.isSafeInteger(s.character_count) || !Number.isSafeInteger(s.character_limit) ||
          s.character_count < 0 || s.character_limit - s.character_count < text.length + 500) throw Error();
      const response = await fetch(api+'/text-to-speech/'+id, {
        method:'POST', redirect:'error', signal:AbortSignal.timeout(9000),
        headers:{...headers,'Content-Type':'application/json',Accept:'audio/mpeg'},
        body:JSON.stringify({model_id:'eleven_flash_v2_5',text}),
      });
      if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/mpeg')) throw Error();
      const bytes = Buffer.from(await response.arrayBuffer());
      if (!bytes.length || bytes.length > 2500000) return null;
      const audio = bytes.toString('base64');
      // Only cache fixed library scripts, never a Gemini response.
      if (narrator) {
        if (cache.size >= 12) cache.delete(cache.keys().next().value);
        cache.set(ref,audio);
      }
      return audio;
    } catch {
      pausedUntil = Date.now()+60000;
      return null;
    } finally { generating = false; }
  }

  router.use((req,res,next) => { res.set('Cache-Control','no-store'); next(); });
  router.get('/availability', (req,res) => res.json({gemini:!!gemini,voice:!!key}));
  router.use(limit, express.json({limit:'6kb'}));
  router.post('/story', async (req,res) => {
    const {id,scene} = req.body || {};
    const story = stories.find(s => s.id === id);
    if (!story) return res.sendStatus(404);
    const script = ['otherSide','later'].includes(scene) ? story[scene] : story.spokenText || story.text;
    res.json({audio:await voice(script,true)});
  });
  router.post('/reply', async (req,res) => {
    const {messages,lang,read,consent,talking,previousReply} = req.body || {};
    const stage = talking === true ? 'talking' : 'listening';
    if (consent !== true || !['hi','en'].includes(lang) || !Array.isArray(messages) ||
        (previousReply !== undefined && (stage !== 'talking' || messages.length !== 2 ||
          typeof previousReply !== 'string' || previousReply.length > 300 || isCrisis(previousReply))) ||
        !messages.length || messages.length > 2 ||
        messages.some(t => typeof t !== 'string' || !t.trim() || t.length>1000 || isCrisis(t))) return res.sendStatus(400);
    const today = Math.floor(Date.now()/86400000);
    if (today !== day) { calls=0; day=today; }
    let decision = null;
    if (gemini && calls < 30) {
      calls++;
      const history = messages.map(text=>({role:'caller',text}));
      if (previousReply) history.splice(1,0,{role:'operator',text:previousReply});
      const result = await gemini.decide({lang,history,hinglish:req.body.hinglish===true,turn:messages.length-1,stage,
        stories,played:[],text:messages.at(-1),allText:messages.join(' ')});
      const allowed = stage === 'talking' ? ['stay'] : messages.length === 1 ? ['ask','stay','connect'] : ['stay','connect'];
      if (result.ms !== undefined && allowed.includes(result.action) && result.reply &&
          result.reply.length <= 300 && !isCrisis(result.reply)) {
        decision = {action:result.action, reply:result.reply,
          storyId:stories.find(s=>s.id===result.storyId)?.id};
      }
    }
    if (stage === 'talking' && !decision) return res.json({decision:null,audio:null});
    // Never offer a public arbitrary text-to-speech endpoint.
    const reply = decision?.reply || line(lang,messages.length===1?'ask':'connect');
    res.json({decision,reply,audio:read===true ? await voice(reply) : null});
  });
  return router;
}
