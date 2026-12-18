// Picks a story without AI, by counting keyword hits in what the caller said.
// Used by the offline "mock" brain and as a safety net when the AI picks badly.

export function scoreStory(story, text) {
  const lower = String(text).toLowerCase();
  let score = 0;
  for (const kw of story.keywords || []) {
    const k = kw.toLowerCase();
    // Whole-word match for Latin script, simple contains for Devanagari.
    const hit = /^[a-z' ]+$/.test(k)
      ? new RegExp(`(^|[^a-z])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(lower)
      : lower.includes(k);
    if (hit) score += k.includes(' ') ? 2 : 1;
  }
  return score;
}

/**
 * Returns the best story for this caller.
 * - Prefers stories in the caller's language.
 * - Skips stories already played on this call.
 * - With no keyword hits, returns the first unplayed story in the caller's language.
 */
export function pickStory(stories, text, { lang = 'en', exclude = [] } = {}) {
  const pool = stories.filter((s) => !exclude.includes(s.id));
  if (pool.length === 0) return null;
  const ranked = pool
    .map((s) => ({ s, score: scoreStory(s, text) + (s.lang === lang ? 0.5 : 0) }))
    .sort((a, b) => b.score - a.score);
  const best = ranked[0];
  if (best.score >= 1) return best.s;
  return pool.find((s) => s.lang === lang) || pool[0];
}
