// Pretend children for the test games, from "moves anything anywhere" to "plays quite well".
import { VALUE } from '../js/friend.js';

export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (list, random) => list[Math.floor(random() * list.length)];
const after = (game, move, look) => {
  game.make(move);
  const seen = look();
  game.undo();
  return seen;
};
const mates = (game, moves) =>
  moves.filter((m) => after(game, m, () => game.inCheck() && !game.hasLegalMove()));

/** Any legal move at all. */
const random = (game, rng) => pick(game.moves(), rng);

/** Likes taking things, spots a checkmate half the time, otherwise moves at random. */
const beginner = (game, rng) => {
  const moves = game.moves();
  const wins = mates(game, moves);
  if (wins.length && rng() < 0.5) return wins[0];
  const takes = moves.filter((m) => m.captured);
  return takes.length && rng() < 0.7 ? pick(takes, rng) : pick(moves, rng);
};

/** Always takes the biggest piece and always sees a checkmate in one. */
const greedy = (game, rng) => {
  const moves = game.moves();
  const wins = mates(game, moves);
  if (wins.length) return wins[0];
  const best = Math.max(...moves.map((m) => VALUE[m.captured] ?? 0));
  return pick(moves.filter((m) => (VALUE[m.captured] ?? 0) === best), rng);
};

/** Like greedy, but also makes queens, avoids ties and does not leave pieces hanging. */
const careful = (game, rng) => {
  const moves = game.moves();
  const wins = mates(game, moves);
  if (wins.length) return wins[0];
  const me = game.turn;
  const scored = moves.map((m) => ({
    m,
    score: after(game, m, () => {
      if (!game.hasLegalMove()) return -100;
      const risk = game.attacked(m.to, game.turn) ? VALUE[m.promotion ?? m.piece] : 0;
      const push = m.piece === 'p' ? 0.4 : 0;
      const check = game.inCheck() ? 0.5 : 0;
      return (VALUE[m.captured] ?? 0) + (m.promotion ? VALUE[m.promotion] : 0) - risk + push + check + rng();
    }),
  }));
  return scored.sort((a, b) => b.score - a.score)[0].m;
};

/** Never takes anything. The computer must then never take either. */
const pacifist = (game, rng) => {
  const moves = game.moves();
  return pick(moves.filter((m) => !m.captured), rng) ?? pick(moves, rng);
};

/** Charges its queen and other pieces right next to the computer's king. */
const reckless = (game, rng) => {
  const moves = game.moves();
  const checks = moves.filter((m) => !m.captured && after(game, m, () => game.inCheck() && game.hasLegalMove()));
  return pick(checks, rng) ?? pick(moves, rng);
};

export const CHILDREN = { random, beginner, greedy, careful, pacifist, reckless };
