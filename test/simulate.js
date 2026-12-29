// Plays many whole games against pretend children and prints how they went.
//   node test/simulate.js [games per child] [first seed] [only this child]
import { WHITE, BLACK, moveName } from '../js/chess.js';
import { captures, isLateGame } from '../js/friend.js';
import { Match } from '../js/match.js';
import { CHILDREN, seeded } from './children.js';

/** Plays one game. Throws if the computer ever breaks one of its promises. */
export function playGame(child, seed, { maxTurns = 300, undoAfterTie = false } = {}) {
  const random = seeded(seed);
  const match = new Match({ random });
  const stats = {
    match, result: 'unfinished', turns: 0, earlyTurns: 0, withGift: 0, lateTurns: 0, mateOffered: 0,
    forcedTakes: 0, handedBack: 0, ties: 0, slowest: 0,
  };
  while (stats.turns < maxTurns) {
    const { game } = match;
    const moves = match.moves();
    const gift = moves.some((m) => m.captured);
    if (isLateGame(game, BLACK)) {
      stats.lateTurns++;
      if (game.canMate()) stats.mateOffered++;
    } else {
      stats.earlyTurns++;
      if (gift) stats.withGift++;
    }
    stats.turns++;

    let move = child(game, random);
    // A child whose move was handed back tries a different one.
    if (match.handedBack.has(moveName(move))) move = moves[Math.floor(random() * moves.length)];
    match.play(move);
    if (match.status === 'tie') {
      stats.ties++;
      if (undoAfterTie) {
        match.undo();
        continue;
      }
      stats.result = game.result();
      break;
    }
    if (match.status === 'won') {
      stats.result = 'win';
      break;
    }

    const start = performance.now();
    const answer = match.answer();
    stats.slowest = Math.max(stats.slowest, performance.now() - start);
    if (answer.type === 'handBack') stats.handedBack++;
    if (answer.type === 'giveUp') {
      stats.result = 'gave up';
      break;
    }
    if (answer.type === 'move') {
      const count = captures(game);
      if (answer.move.captured && !move.captured) stats.forcedTakes++;
      if (count[BLACK] > count[WHITE]) throw new Error(`took a piece it had not earned: ${game.fen()}`);
      if (game.result()) throw new Error(`the computer ended the game (${game.result()}): ${game.fen()}`);
    }
  }
  const total = captures(match.game);
  stats.childTook = total[WHITE];
  stats.computerTook = total[BLACK];
  return stats;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const games = Number(process.argv[2] ?? 100);
  const first = Number(process.argv[3] ?? 1);
  const only = process.argv[4];
  const rows = {};
  for (const [name, child] of Object.entries(CHILDREN)) {
    if (only && only !== name) continue;
    const all = Array.from({ length: games }, (_, i) => playGame(child, first + i));
    const sum = (key) => all.reduce((t, s) => t + s[key], 0);
    const count = (result) => all.filter((s) => s.result === result).length;
    const wins = all.filter((s) => s.result === 'win').map((s) => s.turns).sort((a, b) => a - b);
    rows[name] = {
      won: count('win'),
      stalemate: count('stalemate'),
      'dead draw': count('dead'),
      'gave up': count('gave up'),
      unfinished: count('unfinished'),
      'median turns': wins[wins.length >> 1],
      'gift %': Math.round((100 * sum('withGift')) / sum('earlyTurns')),
      'mate offered % (late)': Math.round((100 * sum('mateOffered')) / sum('lateTurns')),
      'child took': (sum('childTook') / games).toFixed(1),
      'computer took': (sum('computerTook') / games).toFixed(1),
      'forced takes': (sum('forcedTakes') / games).toFixed(2),
      'handed back': (sum('handedBack') / games).toFixed(2),
      'slowest ms': Math.round(Math.max(...all.map((s) => s.slowest))),
    };
  }
  console.table(rows);
}
