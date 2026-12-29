import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess, moveName, START_FEN } from '../js/chess.js';

function perft(game, depth) {
  const moves = game.moves();
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (const m of moves) {
    game.make(m);
    nodes += perft(game, depth - 1);
    game.undo();
  }
  return nodes;
}

// Published node counts: https://www.chessprogramming.org/Perft_Results
const PERFT = [
  ['start', START_FEN, [20, 400, 8902, 197281]],
  ['kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['endgame', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238, 674624]],
  ['promotions', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467, 422333]],
  ['castling', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ['middlegame', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890]],
];

for (const [name, fen, counts] of PERFT) {
  test(`perft: ${name}`, () => {
    const game = new Chess(fen);
    counts.forEach((want, i) => assert.equal(perft(game, i + 1), want, `depth ${i + 1}`));
    assert.equal(game.fen(), fen, 'undo restores the position exactly');
  });
}

const play = (game, ...names) => {
  for (const name of names) game.make(game.moves().find((m) => moveName(m) === name));
};

test('checkmate, stalemate and dead positions', () => {
  const mate = new Chess();
  play(mate, 'e2e4', 'e7e5', 'd1h5', 'b8c6', 'f1c4', 'g8f6', 'h5f7');
  assert.equal(mate.result(), 'checkmate');
  assert.equal(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').result(), 'stalemate');
  assert.equal(new Chess('8/8/4k3/8/8/3K4/8/8 w - - 0 1').result(), 'dead');
  assert.equal(new Chess('8/8/4k3/8/8/3KN3/8/8 w - - 0 1').result(), 'dead');
  assert.equal(new Chess('8/8/4k3/8/8/3KP3/8/8 w - - 0 1').result(), null);
  assert.equal(new Chess().result(), null);
});
