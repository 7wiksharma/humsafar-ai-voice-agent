# Raahi phone demo

This branch builds on Pehli Line (PR #11). Use Node 22.9+ and run `npm test`. The tests use local sessions and mocked delivery. No paid integration is necessary.

## Keypad and speech

At the opening prompt, 1 is conversation, 2 requests a story, 3 starts a spoken 4–7–8 count. Only try the optional breathing activity when resting. Skip the hold or stop if uncomfortable. Voice speed depends on the synthesizer. The counts are not precision timers.

7 switches Hindi and English. Say “Hinglish” for mixed AI replies, “auto” to resume detection. Scripted stories stay in Hindi or English. After a story, 1 is another story, 2 authorizes recording on the real line, 3 is the other perspective, 4 is the later chapter, 5 is practice and 6 repeats Raahi's closing thought. Zero ends a call.

Press 8 for more, then choose a digit. The website has a More selector.

| Key | Activity |
| --- | --- |
| 1 | Aaj ki Shayari, one of three original verses selected from recent topics |
| 2 | Teen Shukriya, three prompts. Say stop to skip |
| 3 | Raat Ki Lori, a short bedtime story without the breathing exercise |
| 4 / 5 | Exam or placement conversation starter |
| 6 | Senior mode. Say “normal speed” to leave slow speech |
| 7 | Mood. Self-report 1–5, repeat later for a browser graph. No mood inference or diagnosis |
| 8 | Promise. Say a short non-sensitive goal, then request SMS or check in if enabled |
| 9 | Ghost mode. Also available by voice |

On the public demo, breathing has timed visual cues. Stop speaking cancels the rest of the exercise. The demo omits the recording key. Cloud narration is opt-in and uses cached fixed lines when available. Browser speech slows locally. Gather adds pauses. Relay uses a slow voice cue only for an explicitly configured ElevenLabs v3/v4 operator voice. The reminder is a one-off demo in 24 hours, unsuitable for time-critical or medical use.

## Privacy and support

Say “ghost mode” before sharing. It clears the active conversation, prevents recording handoff, switches to rules, suppresses live transcript events and disables follow-ups. “Bhool jao” clears current app context, timeline, recent feed and cancels outstanding jobs tied to this session. It keeps the safety latch and existing Ghost setting. The live viewer clears its displayed feed. No cross-call profile is built. This does not delete prior contributions, providers’ logs, information already shared, or billing and rate-limit records. Browser speech recognition and voice providers still process speech. Say “helpline” for support. Detection is phrase-based and can miss distress.

## Delivery is OFF by default

The public browser demo cannot request a real follow-up. For a controlled test only, use a single continuously running instance. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_NUMBER, HTTPS PUBLIC_BASE_URL, VALIDATE_TWILIO_SIGNATURE=true, SIGNATURE_MODE=enforce, WS_SIGNATURE=enforce. Set a fresh ADMIN_KEY. Do not put credentials or real numbers in Git. Check the actual Relay signature and voice and messaging permissions before enabling. The regular call route is POST /voice. Configure POST /call-status as the number's status callback for final duration and SMS release. Keep signed callbacks enabled.

Only after documenting each recipient's opt-in, include their E.164 number in ALLOWED_OUTBOUND_NUMBERS and the applicable comma-separated purpose lists. Set ENABLE_OUTREACH=true last. Remove withdrawn consents and cancel pending work. Calls and texts may incur charges. No promise of free international calling.

- OPT_IN_MISSED. Use a dedicated inbound number configured as MISSED_NUMBER with signed POST /missed. This rejects the incoming call and queues a callback in about 12 seconds. Do not replace /voice on the primary judging number. Caller ID alone is not proof of identity. Use only pre-approved test recipients.
- OPT_IN_GIFT. Admin form at /gift. Schedule an AI reading of up to 160 characters in 1 minute to 7 days. Only send non-sensitive messages. The receiver presses 1 to hear it. This does not authenticate the recipient. The same form cancels pending requests for a number.
- OPT_IN_SMS. After a promise, say SMS and press 1. A signed completed status releases the text. No status, no message. This requires a compliant SMS sender and opt-out handling before any real use.
- OPT_IN_CHECK. Say check in after a promise, then press 1. In 24 hours the recipient presses 1 to hear the promise and 1 again to self-report completion.
- OPT_IN_MEDICINE. Say reminder and press 1 for a generic reminder in 24 hours. No drug or dosage details.

One request per purpose per recipient and five overall per rolling day per process. The queue and counters are in RAM. Restart clears pending work and limits. Sleep can delay or drop jobs. Jobs over 15 minutes late expire. No retries. This is not a hard billing cap or reliable production scheduler.

## Impact

Admin-only /impact uses the existing admin authentication. Counts normal voice sessions, languages observed on emitted turns, mean closed call duration and self-reported completed promises. Includes tests, can undercount private or interrupted calls, and resets on process restart. No caller numbers, text or names are displayed.
