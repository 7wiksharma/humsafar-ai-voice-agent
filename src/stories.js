// Loads the story library and works out which stories have a recording ready.
import fs from 'node:fs';
import path from 'node:path';

export function loadStories(dataDir, audioDir) {
  const raw = fs.readFileSync(path.join(dataDir, 'stories.json'), 'utf8');
  const stories = JSON.parse(raw);
  return stories.map((s) => ({
    ...s,
    hasAudio: Boolean(s.audio) && fs.existsSync(path.join(audioDir, s.audio)),
  }));
}

// Re-check which recordings exist (so new files work without a restart).
export function refreshAudio(stories, audioDir) {
  for (const s of stories) {
    s.hasAudio = Boolean(s.audio) && fs.existsSync(path.join(audioDir, s.audio));
  }
  return stories;
}

// A short list the AI sees when choosing a story (no full text, to keep it fast).
export function catalogue(stories) {
  return stories
    .map((s) => `${s.id} [${s.lang}] ${s.title}: ${s.tags.join(', ')}`)
    .join('\n');
}
