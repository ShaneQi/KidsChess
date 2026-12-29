// One game between the child (White) and the computer (Black), without any drawing.

import { Chess, WHITE, moveName } from './chess.js';
import { chooseMove } from './friend.js';

export class Match {
  constructor({ random = Math.random, moves = [], fen } = {}) {
    this.random = random;
    this.restart(fen);
    for (const name of moves) {
      const move = this.game.moves().find((m) => moveName(m) === name);
      if (!move) {
        this.restart();
        return;
      }
      this.game.make(move);
    }
  }

  restart(fen) {
    this.game = new Chess(fen);
    this.handedBack = new Set(); // moves the computer had no friendly answer to
    this.gaveUp = false;
  }

  get childToMove() {
    return this.game.turn === WHITE && !this.status;
  }

  /** null while playing, then 'won' or 'tie'. There is no 'lost'. */
  get status() {
    if (this.gaveUp) return 'won';
    const result = this.game.result();
    if (!result) return null;
    return result === 'checkmate' && this.game.turn !== WHITE ? 'won' : 'tie';
  }

  /** The moves the child can play now. */
  moves() {
    if (!this.childToMove) return [];
    return this.game.moves().filter((m) => !this.handedBack.has(moveName(m)));
  }

  play(move) {
    this.game.make(move);
  }

  /**
   * The computer's turn. Returns { type: 'move', move } in nearly every case. When each legal
   * answer would break a promise, the child gets the move back: { type: 'handBack', move, why },
   * with `why` 'take', 'win' or 'tie'. If the child had nothing else to play, the computer gives up.
   */
  answer() {
    const { game } = this;
    const reply = chooseMove(game, this.random);
    if (reply) {
      game.make(reply);
      this.handedBack.clear();
      return { type: 'move', move: reply };
    }
    const why = this.#whyNot();
    const move = game.undo();
    this.handedBack.add(moveName(move));
    if (this.moves().length) return { type: 'handBack', move, why };
    this.gaveUp = true;
    return { type: 'giveUp' };
  }

  #whyNot() {
    const { game } = this;
    const answers = game.moves();
    if (answers.some((m) => m.captured)) return 'take';
    game.make(answers[0]);
    const result = game.result();
    game.undo();
    return result === 'checkmate' ? 'win' : 'tie';
  }

  get canUndo() {
    return this.game.stack.length > 0;
  }

  /** Back to the child's previous turn: takes back the child's last move and the computer's answer to it. */
  undo() {
    this.gaveUp = false;
    this.handedBack.clear();
    if (this.game.undo()?.color !== WHITE) this.game.undo();
  }

  /** The game so far as text, to carry on after the page is closed. */
  save() {
    return this.game.stack.map(({ move }) => moveName(move));
  }
}
