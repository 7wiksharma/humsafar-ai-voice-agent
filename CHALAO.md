# Humsafar chalane ki guide (Satwik ke liye)

Har step ek baar mein ek. Koi step atke toh wahin ruk jao, aage mat badho.

## 1. Apne laptop par code chalao (aaj hi, free)

1. **Node.js install karo:** [nodejs.org](https://nodejs.org) se **LTS** version (22.9 ya naya) download karke install karo.
2. **Code laao:** VS Code kholo, Terminal mein yeh chalao:
   ```
   git clone https://github.com/7wiksharma/humsafar-ai-voice-agent
   cd humsafar-ai-voice-agent
   npm install
   ```
3. **Tests chalao:** `npm test`. Aakhir mein `# pass 31` aur `# fail 0` dikhna chahiye.
4. **Operator se baat karo, typing se:** `npm run chat`
   - Likho jaise caller bolta hai, jaise *"board exam mein marks kam aaye"* ya *"I got laid off"*.
   - `/1` = ek aur kahani, `/2` = apni kahani record karna, `/0` = alvida, `/quit` = band.
   - Isme Twilio ka koi kharcha nahi lagta.

## 1.5 Internet par live karo (Render, free) aur phone se test karo

1. Yeh link kholo: https://render.com/deploy?repo=https://github.com/7wiksharma/humsafar-ai-voice-agent
2. **GitHub se sign in** karo. Render ka free plan card nahi maangta.
3. Service ka naam `humsafar` rehne do, **Apply** / **Deploy** dabao. 2–3 minute mein build hoga.
4. Render dashboard → humsafar → **Environment** tab → `ADMIN_KEY` ki value copy karo. Yeh tumhara password jaisa hai, kisi ko mat dena.
5. Upar tumhara address dikhega, jaise `https://humsafar-xxxx.onrender.com`.
6. **Phone ke Chrome mein kholo:** `https://humsafar-xxxx.onrender.com/try?key=<ADMIN_KEY>`
   - Microphone ki permission do, **Call Humsafar** dabao, aur Hindi ya English mein bolo.
   - Hindi bolne se pehle upar **हिंदी** button chuno.

**Free plan 15 minute khali rehne par so jaata hai.** Pehli baar kholne par lagbhag ek minute lag sakta hai. Page na khule toh ek minute ruk kar dobara kholo.

Code mein badlaav push karoge toh Render apne aap naya version chala dega.

## 1.6 Trial account se asli phone call (abhi, bina $25 ke)

Trial account mein ConversationRelay nahi chalta, isliye Render par `VOICE_ENGINE=gather` rakha hai. Isme har baat ek-ek turn mein chalti hai, thodi slow, par asli phone call hai.

1. Render → Environment → `TWILIO_AUTH_TOKEN` mein Twilio ka Auth Token daalo (Console → Account Info). Save karo.
2. Twilio Console → **Communications → Voice → Overview → Try out Voice** kholo. Wahan trial number dikhega.
3. **Inbound** chuno, **From** mein apna verified number, test type mein **Custom**, aur webhook URL mein `https://humsafar-xxxx.onrender.com/voice` daalo. Save karo.
4. Call se pehle browser mein `https://humsafar-xxxx.onrender.com/health` khol lo, taaki server jag jaaye. Twilio sirf 5 second wait karta hai.
5. Apne verified phone se trial number par call karo. Pehle Twilio ka trial message aayega, koi bhi button dabao. Phir Humsafar bolega: **1 dabao Hindi ke liye**, ya English mein bolna shuru karo.

Dhyan rakhna:
- Trial number shayad US ka hoga. India se US call ka kharcha tumhare mobile plan par lagega, ISD pack chahiye ho sakta hai.
- Trial mein apni kahani record karne wala step nahi chalega. Twilio khud bata dega ki Record trial mein available nahi hai.
- Trial mein kul 75 minute milte hain, aur ek call max 10 minute ki.
- Agar "Custom" option na mile ya call na jude, toh `/try` page se testing karte raho. Code aane ke baad asli version chalega.

**$25 code aane ke baad:** upgrade karo, US number kharido, Render mein `VOICE_ENGINE=relay` kar do, aur number ka webhook `https://humsafar-xxxx.onrender.com/voice` par set karo. Bas.

## 2. AI ko asli banao (Gemini, free)

**Render par (sabse aasaan):**
1. [Google AI Studio](https://aistudio.google.com) mein Google account se login karo → **Get API key** → **Create API key**. Key copy karo.
2. Render → humsafar → **Environment** mein yeh 4 values set karo, phir **Save**:
   - `LLM_PROVIDER` = `openai`
   - `LLM_BASE_URL` = `https://generativelanguage.googleapis.com/v1beta/openai`
   - `LLM_MODEL` = `gemini-4-hydrogen`
   - `LLM_API_KEY` = tumhari Gemini key
3. 2 minute baad kholo: `https://humsafar-65yt.onrender.com/ai-check?key=<ADMIN_KEY>`
   - `"aiAnswered": true` aaye toh AI chal raha hai.
   - `false` aaye toh key, model ka naam ya base URL check karo.

Free tier mein Google tumhare prompts apne products sudharne ke liye use kar sakta hai, isliye testing mein koi bahut personal baat mat bolna.

## 2b. Laptop par AI (optional)

Abhi operator **mock** mode mein hai, yaani fixed lines bolta hai. Asli AI ke liye:

1. `.env.example` ko copy karke `.env` naam ki file banao.
2. Kisi AI provider ki API key lo. Free tier wale options: Google AI Studio (Gemini) ya Groq. Free limits khud check kar lena.
3. `.env` mein bharo:
   ```
   LLM_PROVIDER=openai
   LLM_API_KEY=tumhari-key
   LLM_MODEL=provider-ke-console-mein-likha-model-ka-naam
   LLM_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
   ```
   Groq ke liye base URL hai `https://api.groq.com/openai/v1`.
4. `npm run chat` dobara chalao. Upar `brain: openai` likha aana chahiye.

**API key kabhi GitHub par mat daalna, aur kisi ko mat bhejna.** `.env` file `.gitignore` mein hai, isliye woh apne aap upload nahi hogi.

AI fail ho ya slow ho, toh operator apne aap mock lines par chala jaata hai. Call kabhi chup nahi hogi.

## 3. Asli phone call (promo code aane ke baad)

1. **Upgrade:** Twilio Console → Upgrade → Starting balance page par **Promo Code** tab → code daalo. Card ka amount mat chuno. Yeh trial khatam hone se pehle karna hai, yaani **16 January se pehle**.
2. **Number kharido:** Phone Numbers → Buy a number → **United States**, aur **Voice** tick ho.
3. **Server ko internet par laao:** [ngrok](https://ngrok.com) install karo, phir:
   ```
   npm start
   ngrok http 8080
   ```
   ngrok jo `https://...` address de, use `.env` mein `PUBLIC_BASE_URL` mein daalo, aur `npm start` dobara chalao.
4. **Number ko server se jodo:** Twilio Console → tumhara number → **Voice configuration** → "A call comes in" → **Webhook** → `https://<ngrok-address>/voice` → **HTTP POST** → Save.
5. `.env` mein `TWILIO_AUTH_TOKEN` daalo (Console → Account Info). Yeh sirf yeh check karta hai ki request sach mein Twilio se aayi hai.
6. **Call karo, sasta tareeka:** US number dial karne ke bajay Humsafar se apne phone par call karwao. Isme Twilio credit se lagbhag $0.05 per minute lagta hai, aur tumhare mobile ka koi kharcha nahi.
   - `.env` mein `TWILIO_ACCOUNT_SID`, `TWILIO_NUMBER` (tumhara US number, jaise `+1555...`) aur `ALLOWED_OUTBOUND_NUMBERS=+91XXXXXXXXXX` (tumhara mobile) bharo.
   - Doosre terminal mein chalao: `curl -X POST "https://<ngrok-address>/call-me?key=<ADMIN_KEY>&to=%2B91XXXXXXXXXX"`
   - Phone bajega, uthao, aur Humsafar se baat karo.
   - Judges US number par seedha call karenge, unke liye kuch alag nahi karna.

**Hindi pehli call mein test karo.** Agar Hindi theek se samajh ya bol nahi pa raha, toh `.env` mein `LANGUAGE_MODE=en-US` kar do aur mujhe ya kisi AI ko batao.

**Live screen (video ke liye):** `.env` mein `ADMIN_KEY` rakho, phir browser mein `https://<address>/live?key=<ADMIN_KEY>` kholo. Call ke dauraan caller ki baat, operator ka jawab, aur kaunsi kahani chali, sab dikhega.

## 4. Recordings jodna

1. Saari recordings ek folder mein rakho, jaise `recordings/`. Har file ka naam story id se shuru ho, jaise `hi-01-results.m4a`.
2. [ffmpeg](https://ffmpeg.org/download.html) install karo.
3. Chalao: `npm run audio -- recordings --trim 6`
   - `--trim 6` shuru ke 6 second kaat deta hai, jahan consent line hai. Consent line chhoti ya lambi ho toh number badal do.
4. Files `public/audio/` mein aa jaayengi. Agli call se recording bajegi.

## 5. Submission se pehle (deadline: 26 January, subah 6:30 IST)

- [ ] Server aisi jagah chale jo **16 February tak band na ho**. ngrok laptop band hone par band ho jaata hai. Free hosting jo "sleep" karti hai, usme pehli call fail ho sakti hai. Isliye hosting soch-samajh kar chuno.
- [ ] Twilio number us server se juda ho, aur ek test call ho chuki ho.
- [ ] Video **3 minute se kam**, YouTube par **Public**, aur pehle 10–15 second mein asli call chalti dikhe. Hindi wale hisson par English subtitles.
- [ ] GitHub repo public ho, aur upar About section mein MIT license dikhe.
- [ ] Devpost description mein yeh line zaroor ho: *"The 8 demo stories are scripted composites written for this prototype and read aloud by volunteers."*
- [ ] Devpost form mein phone number aur testing instructions.

**Deadline ke baad repo, video ya server mein kuch mat badalna**, warna prize risk mein pad sakta hai.
