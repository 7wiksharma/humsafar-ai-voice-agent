// Turns phone recordings into the format the phone line plays (mono MP3, even volume).
// Needs ffmpeg installed (https://ffmpeg.org/download.html).
//
//   npm run audio -- <folder with recordings>
//   npm run audio -- <folder> --trim 6        cut the first 6 seconds (the consent line)
//
// Each file must start with its story id, e.g. "hi-01-results.m4a" or "en-03 take2.mp3".
// The result is saved in public/audio/ under the name stories.json expects.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
const folder = args.find((a) => !a.startsWith('--'));
const trimIdx = args.indexOf('--trim');
const trim = trimIdx !== -1 ? Number(args[trimIdx + 1]) || 0 : 0;

if (!folder || !fs.existsSync(folder)) {
  console.log('Usage: npm run audio -- <folder with recordings> [--trim seconds]');
  process.exit(1);
}

const root = new URL('..', import.meta.url).pathname;
const stories = JSON.parse(fs.readFileSync(path.join(root, 'data/stories.json'), 'utf8'));
const outDir = path.join(root, 'public/audio');
fs.mkdirSync(outDir, { recursive: true });

let done = 0;
for (const file of fs.readdirSync(folder)) {
  const story = stories.find((s) => file.toLowerCase().startsWith(s.id));
  if (!story) {
    console.log(`skip  ${file} (name doesn't start with a story id like hi-01)`);
    continue;
  }
  const out = path.join(outDir, story.audio);
  const ffArgs = ['-y', '-loglevel', 'error'];
  if (trim > 0) ffArgs.push('-ss', String(trim));
  ffArgs.push(
    '-i', path.join(folder, file),
    // mono, phone-friendly sample rate, trim silence at the start, even out the volume
    '-af', 'silenceremove=start_periods=1:start_threshold=-45dB,loudnorm=I=-18:TP=-2:LRA=11',
    '-ac', '1', '-ar', '22050', '-b:a', '64k',
    out,
  );
  try {
    execFileSync('ffmpeg', ffArgs, { stdio: 'inherit' });
    console.log(`ok    ${file} -> public/audio/${story.audio}`);
    done += 1;
  } catch {
    console.log(`fail  ${file} (is ffmpeg installed?)`);
  }
}
console.log(`\n${done} recording(s) ready. Restart is not needed: the line picks them up on the next call.`);
