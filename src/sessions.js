// Keeps one operator per conversation for the request-by-request modes
// (trial phone calls with <Gather>, and the browser test page).
// Old conversations are cleaned up after 30 minutes of silence.
import { createOperator } from './operator.js';

const TTL_MS = 30 * 60 * 1000;
const MAX_SESSIONS = 500;

export function createSessions({ brain, stories, audioUrl, onEvent, outreach }) {
  const map = new Map();

  function sweep(now = Date.now()) {
    for (const [id, s] of map) if (now - s.lastSeen > TTL_MS) map.delete(id);
    while (map.size > MAX_SESSIONS) map.delete(map.keys().next().value);
  }

  return {
    get(id) {
      sweep();
      let s = map.get(id);
      if (!s) {
        const emit = (e) => onEvent({ callSid: id, at: Date.now(), ...e });
        s = {
          operator: createOperator({ brain, stories, audioUrl, onEvent: emit,deliver:outreach?.enabled?(...args)=>outreach.request(id,...args):undefined }),
          empties: 0,
          isNew: true,
          lastSeen: Date.now(),
        };
        map.set(id, s);
        emit({ kind: 'call-start' });
      } else {
        s.isNew = false;
      }
      s.lastSeen = Date.now();
      return s;
    },
    end(id) {
      if (map.has(id)) onEvent({ callSid: id, at: Date.now(), kind: 'call-end' });
      map.delete(id);
    },
    size: () => map.size,
  };
}
