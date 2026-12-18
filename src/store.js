// Tiny JSON-file storage: how often each story was played, and the stories callers recorded.
// Fine for a hackathon (a handful of calls a day). Phone numbers are masked before saving.
import fs from 'node:fs';
import path from 'node:path';

export function maskNumber(n = '') {
  const digits = String(n).replace(/\D/g, '');
  return digits.length > 4 ? `***${digits.slice(-4)}` : '***';
}

export function createStore(dataDir) {
  const dir = path.join(dataDir, 'runtime');
  fs.mkdirSync(dir, { recursive: true });
  const file = (name) => path.join(dir, name);

  const read = (name, fallback) => {
    try {
      return JSON.parse(fs.readFileSync(file(name), 'utf8'));
    } catch {
      return fallback;
    }
  };
  const write = (name, value) => {
    const tmp = file(`${name}.tmp`);
    fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
    fs.renameSync(tmp, file(name));
  };

  return {
    recordPlay(storyId) {
      const plays = read('plays.json', {});
      plays[storyId] = (plays[storyId] || 0) + 1;
      write('plays.json', plays);
    },
    plays() {
      return read('plays.json', {});
    },
    addContribution(entry) {
      const list = read('contributions.json', []);
      list.push({ ...entry, status: 'pending_review', receivedAt: new Date().toISOString() });
      write('contributions.json', list);
    },
    contributions() {
      return read('contributions.json', []);
    },
  };
}
