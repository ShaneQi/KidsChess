// The computer player. It plays legal chess, but it is trying to lose nicely:
//
//   1. It only takes a piece it has earned: one for each piece the child has taken.
//   2. It keeps putting its own pieces where the child can take them.
//   3. It never checkmates the child and never makes a move that causes a tie.
//   4. Once it is nearly out of pieces, it walks its king to where the child has a checkmate.
//
// Everything it needs to know comes from the game itself, moves played included,
// so taking a move back also takes back anything it had earned.

import { WHITE, BLACK, SQUARES, fileOf, rankOf, other } from './chess.js';

// Chosen by playing many test games (see test/simulate.js).
const LAST_PIECES = 2; // stop giving pieces away when this few are left
const LOOK_AHEAD_MOVES = 6;
const LOOK_AHEAD_REPLIES = 16;
const LOOK_AHEAD_BUDGET = 100;

export const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

/** How many pieces each side has taken so far. */
export function captures(game) {
  const count = { [WHITE]: 0, [BLACK]: 0 };
  for (const { move } of game.stack) if (move.captured) count[move.color]++;
  return count;
}

function strength(game, color) {
  let total = 0;
  for (const sq of SQUARES) if (game.board[sq]?.color === color) total += VALUE[game.board[sq].type];
  return total;
}

function pieceCount(game, color) {
  let n = 0;
  for (const sq of SQUARES) if (game.board[sq]?.color === color && game.board[sq].type !== 'k') n++;
  return n;
}

/** Does `color` still have enough to force checkmate one day? */
function canStillWin(game, color) {
  let knights = 0;
  const shades = new Set();
  for (const sq of SQUARES) {
    const p = game.board[sq];
    if (!p || p.color !== color) continue;
    if (p.type === 'q' || p.type === 'r' || p.type === 'p') return true;
    if (p.type === 'n') knights++;
    if (p.type === 'b') shades.add((fileOf(sq) + rankOf(sq)) % 2);
  }
  return shades.size === 2 || (shades.size === 1 && knights > 0);
}

/**
 * The legal moves the computer lets itself play. This list can be empty even when
 * legal moves exist: then the child's last move left it nothing friendly to do.
 */
export function friendlyMoves(game) {
  const me = game.turn;
  const child = other(me);
  const taken = captures(game);
  const earned = taken[child] > taken[me];
  return game.moves().filter((move) => {
    if (move.captured && !earned) return false;
    game.make(move);
    const ok = game.result() === null && (!move.captured || canStillWin(game, child));
    game.undo();
    return ok;
  });
}

/** Which of the computer's squares can the child take on, and which replies end the game? */
function lookAtReplies(game) {
  const gifts = new Set();
  let mates = 0;
  let ties = 0;
  const replies = game.moves();
  for (const reply of replies) {
    if (reply.captured) gifts.add(reply.to);
    game.make(reply);
    if (!game.hasLegalMove()) {
      if (game.inCheck()) mates++;
      else ties++;
    } else if (reply.captured && game.isDead()) ties++;
    game.undo();
  }
  return { gifts, mates, ties, replies };
}

/** After `move`, how often could the computer answer the child's reply by offering a checkmate? */
function chanceOfMateNext(game, move, random) {
  game.make(move);
  const replies = game.moves();
  let tried = 0;
  let good = 0;
  let budget = LOOK_AHEAD_BUDGET;
  while (replies.length && tried < LOOK_AHEAD_REPLIES && budget > 0) {
    const [reply] = replies.splice(Math.floor(random() * replies.length), 1);
    tried++;
    game.make(reply);
    // King moves first: they are the ones that change what the child can checkmate.
    const answers = friendlyMoves(game).sort((a, b) => (b.piece === 'k') - (a.piece === 'k'));
    good += answers.some((next) => {
      if (budget-- <= 0) return false;
      game.make(next);
      const offered = game.canMate();
      game.undo();
      return offered;
    });
    game.undo();
  }
  game.undo();
  return good / tried;
}

const distance = (a, b) => Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));
const toEdge = (sq) => Math.min(fileOf(sq), 7 - fileOf(sq), rankOf(sq), 7 - rankOf(sq));

/** True once the computer has so little left that the game should head for checkmate. */
export function isLateGame(game, me) {
  return pieceCount(game, me) <= 4 || game.stack.length >= 100;
}

/** Taking is a treat, not a punishment: only straight after the child took something at least as good. */
function isFairTake(game, move, late) {
  const last = game.stack.at(-1)?.move;
  if (late || !last?.captured || VALUE[move.captured] > VALUE[last.captured]) return false;
  const child = other(move.color);
  return strength(game, child) - VALUE[move.captured] >= strength(game, move.color);
}

/**
 * Picks the computer's move, or returns null when every legal move would break its promises.
 * `random` is a function like Math.random, so tests can replay a game.
 */
export function chooseMove(game, random = Math.random) {
  const me = game.turn;
  const child = other(me);
  const late = isLateGame(game, me);
  const moves = friendlyMoves(game);
  if (!moves.length) return null;

  const seen = new Map();
  countPositions(game, seen);

  const scored = moves.map((move) => {
    let score = random() * 3;
    if (move.captured) score += isFairTake(game, move, late) ? 14 : -180;
    if (move.promotion) score += move.promotion === 'n' ? -20 : -30;

    game.make(move);
    const { gifts, mates, ties, replies } = lookAtReplies(game);
    if (game.inCheck()) score -= 8;
    score -= 6 * (seen.get(positionKey(game)) ?? 0);

    // Pieces to take: one or two at a time, usually small ones first. The very last
    // ones are kept back, because a king with a spare piece can't be stuck in a tie.
    const spare = pieceCount(game, me);
    const offers = [...gifts].map((sq) => VALUE[game.board[sq]?.type ?? 'p']);
    if (offers.length) {
      if (spare <= LAST_PIECES) score -= 10;
      else {
        score += 16 - 0.6 * Math.min(...offers) - 2 * Math.max(0, offers.length - 2);
        if (gifts.has(move.to)) score += 2;
      }
    }

    if (late) {
      const king = game.kings[me];
      if (mates) score += 60 + 4 * Math.min(mates, 6);
      score -= 300 * (ties / replies.length) + (ties && !mates ? 80 : 0);
      score -= 2 * toEdge(king) + 1.5 * distance(king, game.kings[child]);
    } else {
      if (mates) score -= 6;
      if (move.piece === 'k' && !move.flag) score -= 5;
      // Drift toward the child's side, so there is something to take next time too.
      const forward = me === BLACK ? rankOf(move.from) - rankOf(move.to) : rankOf(move.to) - rankOf(move.from);
      score += 0.5 * forward;
    }
    game.undo();
    return { move, score, mates };
  });

  scored.sort((a, b) => b.score - a.score);
  if (late && !scored[0].mates) {
    // No checkmate to offer yet: of the best few moves, take the one most likely to allow one next turn.
    const best = scored.slice(0, LOOK_AHEAD_MOVES);
    for (const option of best) option.score += 100 * chanceOfMateNext(game, option.move, random);
    best.sort((a, b) => b.score - a.score);
    return best[0].move;
  }
  return scored[0].move;
}

const positionKey = (game) => game.fen().split(' ').slice(0, 2).join(' ');

/** Counts the positions since the last capture or pawn move, to avoid shuffling back and forth. */
function countPositions(game, seen) {
  const undone = [];
  while (game.stack.length) {
    const { move } = game.stack.at(-1);
    seen.set(positionKey(game), (seen.get(positionKey(game)) ?? 0) + 1);
    if (move.captured || move.piece === 'p' || undone.length >= 24) break;
    undone.push(game.undo());
  }
  while (undone.length) game.make(undone.pop());
}
