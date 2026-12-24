// Typing simulator: talk to the Humsafar operator in your terminal.
// It runs the same operator and brain as a real call, with no Twilio and no cost.
//
//   npm run chat
//
// Type what a caller would say. Extra commands:
//   /1  /2  /0   press a keypad button (1 = another story, 2 = record, 0 = goodbye)
//   /quit        leave
import readline from 'node:readline';
import { stdin, stdout } from 'node:process';
import { loadConfig } from '../src/config.js';
import { createBrain } from '../src/brain.js';
import { loadStories } from '../src/stories.js';
import { createOperator, GREETING } from '../src/operator.js';

const config = loadConfig();
const brain = createBrain(config);
const stories = loadStories(config.dataDir, config.audioDir);
const operator = createOperator({
  brain,
  stories,
  audioUrl: (f) => `${config.publicBaseUrl}/audio/${f}`,
  onEvent: (e) => {
    if (e.kind === 'safety') console.log('\n  [SAFETY MODE: stories paused, helpline given]');
    if (e.kind === 'decision' && e.ms) console.log(`  [AI answered in ${e.ms} ms]`);
  },
});

const short = (t, n = 160) => (t.length > n ? `${t.slice(0, n)}…` : t);

function show(actions) {
  for (const a of actions) {
    if (a.type === 'say' && a.placeholder) console.log(`\n  ▶ story ${a.storyId} (no recording yet, AI voice reads it): ${short(a.text)}`);
    else if (a.type === 'say') console.log(`\nOperator: ${a.text}`);
    else if (a.type === 'play') console.log(`\n  ▶ story ${a.storyId}: playing ${a.url}`);
    else if (a.type === 'end') {
      console.log(a.handoff.action === 'record'
        ? '\n  [The call now goes to recording: the caller hears instructions and a beep.]'
        : '\n  [Call ended.]');
      return true;
    }
  }
  return false;
}

console.log(`Humsafar typing simulator  |  brain: ${brain.name}  |  ${stories.length} stories`);
console.log('Type like a caller (Hindi or English). /1 /2 /3 (other side) /4 (later) /0 = keypad, /quit = exit.\n');
console.log(`Operator: ${GREETING.en}`);

// Works both when you type and when lines are piped in (e.g. from a test file).
const rl = readline.createInterface({ input: stdin, output: stdout, terminal: stdin.isTTY });
rl.setPrompt('\nYou: ');
rl.prompt();
for await (const raw of rl) {
  const input = raw.trim();
  if (!stdin.isTTY) console.log(input);
  if (input === '/quit') break;
  if (input) {
    const keypad = input.match(/^\/([0-9*#])$/);
    const actions = keypad ? operator.handleDtmf(keypad[1]) : await operator.handleUtterance(input);
    if (show(actions)) break;
  }
  rl.prompt();
}
rl.close();
