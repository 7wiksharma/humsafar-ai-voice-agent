# Humsafar

**An AI night operator connects you to a story in Hindi or English.**

Humsafar (Hindi for "fellow traveller") is a phone line run by an AI night operator. You call and say what you're going through, in Hindi or English. The operator doesn't give advice. It listens, asks at most one gentle question, then connects you to a story from the Humsafar library about getting through something similar. Afterwards you can hear another story, or leave your own for the next caller.

It works on any phone, including a basic keypad phone, with no app, no internet and no reading.

Built for the [Twilio Voice AI Hackathon](https://twilio.devpost.com/), Track 2: The Voice-First NPC.

## A call, start to finish

1. **Greeting.** The operator answers: "Humsafar line, namaste. I'm your AI night operator…"
2. **Listening.** The caller talks. The operator replies in the caller's language and asks one question if it needs to.
3. **Connecting.** By the second turn at the latest, the operator selects a story and hands it to the narrator.
4. **After the story.** Press **1** for another story, **2** to start the recording instructions, or **0** to say goodbye. A spoken recording request prompts the caller to press **2** before recording.
5. **Leaving a story.** The AI part of the call ends and Twilio records up to two minutes. The recording is saved for human review before anyone else hears it.

**Safety first.** Every caller sentence is checked before any AI call. If someone talks about ending their life or hurting themselves, stories stop for the rest of the call and the operator gives a helpline instead: Tele-MANAS (14416) in India, 988 in the US.

## How Twilio powers it

| Twilio feature | What Humsafar uses it for |
| --- | --- |
| Programmable Voice phone number | Callers and judges dial in |
| **ConversationRelay** | Speech-to-text (Deepgram, Hindi and English auto-detected), text-to-speech (ElevenLabs), turn-taking, interruptions and keypad digits over one WebSocket |
| ConversationRelay `play` messages | Plays an approved recording when using recorded stories |
| ConversationRelay `end` + `handoffData` | Hands the call from the AI to a recording step |
| TwiML `<Record>` + recording callbacks | Callers leave their own story for the next caller |
| Webhook signatures (`X-Twilio-Signature`) | Rejects requests that don't come from Twilio |

```mermaid
flowchart LR
  Caller((Caller)) -- phone call --> Number[Twilio number]
  Number -- POST /voice --> Server[Humsafar server]
  Server -- TwiML Connect + ConversationRelay --> CR[ConversationRelay]
  CR <-- "WebSocket /relay: prompts, text, play, dtmf" --> Server
  Server --> Safety{Safety check}
  Safety -- crisis --> Helpline[Helpline message]
  Safety -- ok --> Brain[AI brain: Claude / Gemini / rules]
  Brain --> Library[(Story library + recordings)]
  CR -- "end: record" --> Action[POST /connect-action]
  Action -- TwiML Record --> Review[(Stories waiting for review)]
```

## Two ways back into the same story

After any of the 20 scripted stories, press **3** or say “the other side” to hear the scene from another character. Press **4** or ask “आगे क्या हुआ?” to hear what happened later. Both options work in either order, once per story. They use the same ElevenLabs narrator, with the operator introducing the character. These are written scenes, not caller recordings.

Try “I lost my job and I have been hiding it.” After the library story, press 3 to find out why the sister asked for exactly ten names. Press 4 to hear who needs help a year later. For Hindi, try “बोर्ड के रिज़ल्ट में नंबर कम आए।” Press 3 to find out why Grandma bought a second bag of peas.

The server handles both choices without another AI decision. A new story resets the choices. Safety mode blocks both.

## About the demo stories

The twenty demo stories are scripted composites. On the bilingual phone line a separate ElevenLabs AI voice reads these scripts. The operator resumes after each story. Contributed recordings are separate and require review. Hindi narration uses Devanagari and the first four Hindi stories also retain their Roman Hindi scripts.

In multilingual ConversationRelay calls, the operator uses `TTS_VOICE` (Twilio default if unset). Only AI story replies use `STORY_VOICE` (default `21m00Tcm4TlvDq8ikWAM-v4`). Set it to an empty string to prefer available recordings and otherwise reuse the operator voice. The browser simulator and Gather use their own speech engines.

## Run it

Needs Node.js 22.9 or newer.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/7wiksharma/humsafar-ai-voice-agent)

```bash
npm install
cp .env.example .env      # then fill in the values
npm test                  # automated tests, no Twilio needed
npm run chat              # talk to the operator by typing, no cost
npm start                 # the real server
```

To take real calls:

1. Expose the server over HTTPS, for example `ngrok http 8080`, and put that address in `PUBLIC_BASE_URL`.
2. In the Twilio Console, open your phone number. Under **Voice**, set "A call comes in" to **Webhook**, `https://<your address>/voice`, **HTTP POST**.
3. Call the number. Or have Humsafar ring you: set `TWILIO_ACCOUNT_SID`, `TWILIO_NUMBER` and `ALLOWED_OUTBOUND_NUMBERS`, then `POST /call-me?key=<ADMIN_KEY>&to=<your number>`.

Add recordings with `npm run audio -- <folder>` (needs ffmpeg). Files must start with the story id, for example `hi-01-results.m4a`.

### Two phone modes

| `VOICE_ENGINE` | How it works | Needs |
| --- | --- | --- |
| `relay` (the submission) | ConversationRelay: streaming speech, interruptions, ElevenLabs voices, `play` for recordings | Upgraded Twilio account |
| `gather` (testing) | One webhook per turn with `<Gather input="speech dtmf">`, `<Say>` and `<Play>`; keypad 1 switches to Hindi | Works on a Twilio trial account |

Both run the same operator, safety check and story matching.

### Test from a phone browser, no Twilio

Open `/try?key=<ADMIN_KEY>` in Chrome on a phone, tap **Call Humsafar** and talk. It uses the browser's speech recognition and voices, and the same operator as the phone line.

### Settings

| Variable | What it does |
| --- | --- |
| `PUBLIC_BASE_URL` | Public https address of the server |
| `TWILIO_AUTH_TOKEN` | Used only to check webhook signatures |
| `LANGUAGE_MODE` | `multi` (Hindi + English) or `en-US` |
| `LLM_PROVIDER` | `mock` (no key), `anthropic`, or `openai` (any OpenAI-compatible API) |
| `LLM_API_KEY`, `LLM_MODEL`, `LLM_BASE_URL` | AI provider settings |
| `LLM_TIMEOUT_MS` | If the AI is slower than this, the operator uses built-in lines |
| `MAX_CALLS_PER_NUMBER_PER_DAY` | Cost guard |
| `VOICE_ENGINE` | `relay` or `gather` (see above) |
| `ADMIN_KEY` | Opens `/try` (browser test), `/live` (live call transcript) and `/contributions` |

## Project layout

```
src/server.js     HTTP webhooks + WebSocket server
src/relay.js      one ConversationRelay session (one call)
src/operator.js   the call's state machine: listen, connect, after-story, safety
src/brain.js      AI providers + rule-based fallback
src/safety.js     crisis check and helpline lines (English + Hindi)
src/matcher.js    keyword story matching (fallback and offline mode)
src/twiml.js      TwiML for connect, record and hangup
src/live.js       /live switchboard page for the demo
src/try.js        /try browser test page
src/sessions.js   per-call state for gather mode and /try
data/stories.json the story library
scripts/chat.js   typing simulator
test/             unit and end-to-end tests
```

## What's next

- Text a caller when their recorded story helps someone else.
- A review page to approve caller stories into the library.
- More languages, starting with Marathi and Tamil.

## License

MIT
