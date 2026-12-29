import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess, BLACK, WHITE, moveName } from '../js/chess.js';
import { captures, chooseMove, friendlyMoves } from '../js/friend.js';
import { Match } from '../js/match.js';
import { CHILDREN, seeded } from './children.js';
import { playGame } from './simulate.js';

const named = (match, name) => match.moves().find((m) => moveName(m) === name);

test('never wins, never takes unearned, never causes a tie, whoever it plays', () => {
  // playGame throws when a promise is broken.
  for (const [name, child] of Object.entries(CHILDREN)) {
    for (let seed = 1; seed <= 12; seed++) {
      const { match, result } = playGame(child, seed, { maxTurns: 150 });
      assert.notEqual(result, 'dead', `${name} ${seed}`);
      const count = captures(match.game);
      assert.ok(count[BLACK] <= count[WHITE], `${name} ${seed}`);
    }
  }
});

test('a child who undoes ties always wins', () => {
  for (let seed = 1; seed <= 25; seed++) {
    assert.equal(playGame(CHILDREN.beginner, seed, { undoAfterTie: true }).result, 'win', `seed ${seed}`);
  }
});

test('leaves a free piece alone until the child has taken something', () => {
  const game = new Chess('rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 1');
  assert.ok(game.moves().some((m) => m.captured));
  assert.ok(friendlyMoves(game).every((m) => !m.captured));
});

test("walks past a checkmate it could give (fool's mate)", () => {
  for (let seed = 1; seed <= 20; seed++) {
    const match = new Match({ random: seeded(seed), moves: ['f2f3', 'e7e5', 'g2g4'] });
    assert.equal(match.answer().type, 'move');
    assert.equal(match.status, null);
  }
});

test('hands the move back when the only legal answer is an unearned take', () => {
  // The queen steps next to the king: taking it is Black's only legal move.
  const match = new Match({ fen: '3rkr2/3ppp2/8/8/7Q/8/P7/4K3 w - - 0 1' });
  match.play(named(match, 'h4e7'));
  assert.equal(match.answer().type, 'move', 'that queen took a pawn, so it may be taken');

  const other = new Match({ fen: '3qkr2/3p1p2/8/8/7Q/8/P7/4K3 w - - 0 1' });
  const before = other.game.fen();
  other.play(named(other, 'h4e7'));
  const answer = other.answer();
  assert.deepEqual([answer.type, answer.why], ['handBack', 'take']);
  assert.equal(other.game.fen(), before);
  assert.equal(named(other, 'h4e7'), undefined, 'the same move is not offered again');
});

test('moves the king to where the child can checkmate', () => {
  // From a5 the king can go to a4, which is safe, or a6, where Ra3 is checkmate.
  for (let seed = 1; seed <= 20; seed++) {
    const game = new Chess('8/8/8/k7/8/7R/8/1R4K1 b - - 0 1');
    assert.equal(moveName(chooseMove(game, seeded(seed))), 'a5a6');
  }
});

test('undo takes back the answer too, and whatever the computer had earned', () => {
  const match = new Match({ moves: ['e2e4', 'd7d5'], random: seeded(3) });
  const before = match.game.fen();
  match.play(named(match, 'e4d5'));
  assert.equal(captures(match.game)[WHITE], 1);
  match.answer();
  match.undo();
  assert.equal(match.game.fen(), before);
  assert.deepEqual(captures(match.game), { w: 0, b: 0 });

  match.play(named(match, 'e4d5'));
  match.undo(); // before the computer has answered
  assert.equal(match.game.fen(), before);
});

test('undo goes all the way back to the start', () => {
  const { match } = playGame(CHILDREN.careful, 4);
  while (match.canUndo) match.undo();
  assert.equal(match.game.fen(), new Chess().fen());
});

test('a saved game carries on where it was, and a broken save starts fresh', () => {
  const { match } = playGame(CHILDREN.beginner, 2, { maxTurns: 15 });
  assert.equal(new Match({ moves: match.save() }).game.fen(), match.game.fen());
  assert.equal(new Match({ moves: ['e2e4', 'e2e4'] }).canUndo, false);
});
