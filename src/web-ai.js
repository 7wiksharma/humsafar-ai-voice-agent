// The browser keeps the conversation and safety state. These routes have no
// access to Twilio sessions, recordings, the live feed or the phone API key.
import express from 'express';
import { createBrain } from './brain.js';
import { isCrisis } from './safety.js';
import { scriptedVoice, sceneIntro } from './rules.js';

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
  async function voice(text, narrator = false, fixed = false) {
    if (!key || !text || text.length > 1800 || isCrisis(text)) return {audio:null,reason:'unavailable'};
    const id = narrator ? config.webNarrator : config.webOperator;
    if (!/^[a-zA-Z0-9]{20}$/.test(id)) return {audio:null,reason:'voice configuration'};
    const ref = (narrator?'story:':'operator:') + id + text;
    if ((narrator || fixed) && cache.has(ref)) return {audio:cache.get(ref)};
    if (generating || Date.now() < pausedUntil) return {audio:null,reason:generating?'busy':'cooldown'};
    let reason='plan check failed';
    generating = true;
    try {
      const headers = {'xi-api-key':key};
      const check = await fetch(api+'/user/subscription', {headers, redirect:'error',signal:AbortSignal.timeout(2000)});
      if (!check.ok) throw Error();
      const s = await check.json();
      reason='free quota guard';
      if (s.tier !== 'free' || s.can_extend_character_limit === true ||
          !Number.isSafeInteger(s.character_count) || !Number.isSafeInteger(s.character_limit) ||
          s.character_count < 0 || Math.min(s.character_limit,10000) - s.character_count < text.length + 500) throw Error();
      reason='voice request failed';
      const response = await fetch(api+'/text-to-speech/'+id, {
        method:'POST', redirect:'error', signal:AbortSignal.timeout(9000),
        headers:{...headers,'Content-Type':'application/json',Accept:'audio/mpeg'},
        body:JSON.stringify({model_id:'eleven_flash_v2_5',text,
          voice_settings:{stability:narrator?0.52:0.44,similarity_boost:0.75,speed:narrator?0.94:0.97}}),
      });
      if (response.status===429) reason='rate limited';
      if (response.status===401 || response.status===403) reason='voice access denied';
      if (!response.ok || !response.headers.get('content-type')?.startsWith('audio/mpeg')) throw Error();
      const bytes = Buffer.from(await response.arrayBuffer());
      if (!bytes.length || bytes.length > 2500000) return {audio:null,reason:'audio unavailable'};
      const audio = bytes.toString('base64');
      // Only cache fixed library scripts, never a Gemini response.
      if (narrator || fixed) {
        if (cache.size >= 32) cache.delete(cache.keys().next().value);
        cache.set(ref,audio);
      }
      return {audio};
    } catch {
      pausedUntil = Date.now()+60000;
      return {audio:null,reason};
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
    res.json(await voice(script,true));
  });
  // Look up only reviewed strings on the server. No caller text accepted here.
  router.post('/fixed', async (req,res)=>{
    const {key,reflection,consent,intro,scene}=req.body||{};
    if(consent!==true)return res.sendStatus(400);
    const chapter=stories.find(s=>s.id===intro && ['otherSide','later'].includes(scene) && s[scene]);
    const script=chapter ? sceneIntro(chapter,scene) : typeof key==='string' && Object.hasOwn(scriptedVoice,key)
      ? scriptedVoice[key] : stories.find(s=>s.id===reflection)?.reflection;
    if(!script)return res.sendStatus(404);
    res.json(await voice(script,false,true));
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
    // The local operator chooses its own exact line. Synthesizing a guessed
    // bridge here can spend credits on speech the browser never plays.
    if (!decision) return res.json({decision:null,audio:null});
    // Never offer a public arbitrary text-to-speech endpoint.
    const reply = decision.reply;
    res.json({decision,reply,...(read===true ? await voice(reply) : {audio:null})});
  });
  return router;
}
