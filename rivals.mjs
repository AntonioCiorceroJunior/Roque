import { predict } from './ai/human.js';
import { best, analyzeCandidates } from './engine.mjs';
import { styleCandidates } from './style-book.mjs';
import { chooseMove, inspectProfile } from './strength.mjs';

let playersBookPromise = null;

async function getPlayersBook() {
  if (!playersBookPromise) {
    playersBookPromise = import('./players-book.json', { with: { type: 'json' } })
      .then(mod => mod?.default || mod || {})
      .catch(() => ({}));
  }
  return playersBookPromise;
}

export async function chooseDetailed(game, profile, rating = 800, options = {}) {
  const info = inspectProfile(profile);
  const playersBook = info.kind === 'legend' ? await getPlayersBook() : null;

  return chooseMove(game, profile, {
    rating,
    predict,
    analyzeCandidates,
    best,
    playersBook,
    styleCandidates,
    signal: options?.signal || null,
    rng: options?.rng || Math.random
  });
}

export async function choose(game, profile, rating = 800, options = {}) {
  const result = await chooseDetailed(game, profile, rating, options);
  return result.move;
}
