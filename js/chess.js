// Full chess rules: move generation, make/undo, check, mate and draws.
// The board is "0x88": square = rank * 16 + file, with a1 = 0 and h8 = 0x77,
// so `square & 0x88` is non-zero exactly when a square is off the board.

export const WHITE = 'w';
export const BLACK = 'b';
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const KNIGHT = [31, 33, 14, 18, -31, -33, -14, -18];
const DIAGONAL = [15, 17, -15, -17];
const STRAIGHT = [1, -1, 16, -16];
const ALL_AROUND = [...DIAGONAL, ...STRAIGHT];
const CASTLE_BITS = { K: 1, Q: 2, k: 4, q: 8 };

// Castling rights that survive a move touching each square.
const RIGHTS_MASK = new Uint8Array(128).fill(15);
RIGHTS_MASK[0x00] = 15 & ~2;
RIGHTS_MASK[0x07] = 15 & ~1;
RIGHTS_MASK[0x04] = 15 & ~3;
RIGHTS_MASK[0x70] = 15 & ~8;
RIGHTS_MASK[0x77] = 15 & ~4;
RIGHTS_MASK[0x74] = 15 & ~12;

export const fileOf = (sq) => sq & 7;
export const rankOf = (sq) => sq >> 4;
export const squareName = (sq) => 'abcdefgh'[fileOf(sq)] + (rankOf(sq) + 1);
export const parseSquare = (name) => (Number(name[1]) - 1) * 16 + 'abcdefgh'.indexOf(name[0]);
export const other = (color) => (color === WHITE ? BLACK : WHITE);

export const SQUARES = [];
for (let sq = 0; sq < 128; sq++) if (!(sq & 0x88)) SQUARES.push(sq);

/** A move as text, such as "e2e4" or "a7a8q". */
export const moveName = (m) => squareName(m.from) + squareName(m.to) + (m.promotion ?? '');

export class Chess {
  constructor(fen = START_FEN) {
    this.load(fen);
  }

  load(fen) {
    const [placement, turn, castling, ep, half, full] = fen.trim().split(/\s+/);
    this.board = new Array(128).fill(null); // null or { color, type }
    this.kings = { w: -1, b: -1 };
    placement.split('/').forEach((row, i) => {
      let sq = (7 - i) * 16;
      for (const ch of row) {
        if (ch >= '1' && ch <= '8') {
          sq += Number(ch);
          continue;
        }
        const type = ch.toLowerCase();
        const color = ch === type ? BLACK : WHITE;
        this.board[sq] = { color, type };
        if (type === 'k') this.kings[color] = sq;
        sq++;
      }
    });
    this.turn = turn;
    this.castling = [...castling].reduce((bits, ch) => bits | (CASTLE_BITS[ch] ?? 0), 0);
    this.ep = ep && ep !== '-' ? parseSquare(ep) : -1;
    this.halfmoves = Number(half ?? 0);
    this.fullmoves = Number(full ?? 1);
    this.stack = [];
  }

  fen() {
    const rows = [];
    for (let r = 7; r >= 0; r--) {
      let row = '';
      let gap = 0;
      for (let f = 0; f < 8; f++) {
        const p = this.board[r * 16 + f];
        if (!p) {
          gap++;
          continue;
        }
        if (gap) row += gap;
        gap = 0;
        row += p.color === WHITE ? p.type.toUpperCase() : p.type;
      }
      rows.push(row + (gap || ''));
    }
    const rights = Object.keys(CASTLE_BITS).filter((k) => this.castling & CASTLE_BITS[k]).join('');
    const ep = this.ep < 0 ? '-' : squareName(this.ep);
    return `${rows.join('/')} ${this.turn} ${rights || '-'} ${ep} ${this.halfmoves} ${this.fullmoves}`;
  }

  /** Is `sq` attacked by any piece of `color`? */
  attacked(sq, color) {
    const { board } = this;
    const pawn = color === WHITE ? -16 : 16; // where an attacking pawn would stand
    for (const side of [-1, 1]) {
      const from = sq + pawn + side;
      if (!(from & 0x88) && board[from]?.color === color && board[from].type === 'p') return true;
    }
    for (const step of KNIGHT) {
      const from = sq + step;
      if (!(from & 0x88) && board[from]?.color === color && board[from].type === 'n') return true;
    }
    for (let i = 0; i < 8; i++) {
      const step = ALL_AROUND[i];
      const slider = i < 4 ? 'b' : 'r';
      let from = sq + step;
      for (let far = 0; !(from & 0x88); from += step, far++) {
        const p = board[from];
        if (!p) continue;
        if (p.color === color) {
          if (p.type === 'q' || p.type === slider || (far === 0 && p.type === 'k')) return true;
        }
        break;
      }
    }
    return false;
  }

  inCheck(color = this.turn) {
    return this.attacked(this.kings[color], other(color));
  }

  /** Moves that follow how pieces move, before asking whether the king is left in check. */
  #pseudoMoves() {
    const { board, turn } = this;
    const moves = [];
    const add = (from, to, piece, captured, flag, promotion) =>
      moves.push({ from, to, color: turn, piece, captured, flag, promotion });

    for (const from of SQUARES) {
      const p = board[from];
      if (!p || p.color !== turn) continue;

      if (p.type === 'p') {
        const ahead = turn === WHITE ? 16 : -16;
        const homeRank = turn === WHITE ? 1 : 6;
        const lastRank = turn === WHITE ? 7 : 0;
        const push = (to, captured, flag) => {
          if (rankOf(to) === lastRank) {
            for (const promotion of ['q', 'r', 'b', 'n']) add(from, to, 'p', captured, flag, promotion);
          } else {
            add(from, to, 'p', captured, flag);
          }
        };
        if (!board[from + ahead]) {
          push(from + ahead);
          if (rankOf(from) === homeRank && !board[from + 2 * ahead]) {
            push(from + 2 * ahead, undefined, 'double');
          }
        }
        for (const side of [-1, 1]) {
          const to = from + ahead + side;
          if (to & 0x88) continue;
          if (board[to] && board[to].color !== turn) push(to, board[to].type);
          else if (to === this.ep) push(to, 'p', 'ep');
        }
        continue;
      }

      const slides = p.type === 'b' || p.type === 'r' || p.type === 'q';
      const steps =
        p.type === 'n' ? KNIGHT : p.type === 'b' ? DIAGONAL : p.type === 'r' ? STRAIGHT : ALL_AROUND;
      for (const step of steps) {
        for (let to = from + step; !(to & 0x88); to += step) {
          const target = board[to];
          if (!target || target.color !== turn) add(from, to, p.type, target?.type);
          if (target || !slides) break;
        }
      }

      if (p.type === 'k') {
        const enemy = other(turn);
        const short = turn === WHITE ? 1 : 4;
        const long = turn === WHITE ? 2 : 8;
        if (this.castling & (short | long) && !this.attacked(from, enemy)) {
          if (this.castling & short && !board[from + 1] && !board[from + 2] && !this.attacked(from + 1, enemy)) {
            add(from, from + 2, 'k', undefined, 'short');
          }
          if (
            this.castling & long &&
            !board[from - 1] && !board[from - 2] && !board[from - 3] &&
            !this.attacked(from - 1, enemy)
          ) {
            add(from, from - 2, 'k', undefined, 'long');
          }
        }
      }
    }
    return moves;
  }

  #isSafe(move) {
    this.make(move);
    const safe = !this.inCheck(move.color);
    this.undo();
    return safe;
  }

  /** Every legal move for the side to move. */
  moves() {
    return this.#pseudoMoves().filter((m) => this.#isSafe(m));
  }

  hasLegalMove() {
    return this.#pseudoMoves().some((m) => this.#isSafe(m));
  }

  /** Could the side to move give checkmate right now? */
  canMate() {
    const enemy = other(this.turn);
    return this.#pseudoMoves().some((m) => {
      this.make(m);
      const mate = this.inCheck(enemy) && !this.inCheck(m.color) && !this.hasLegalMove();
      this.undo();
      return mate;
    });
  }

  /** Plays a move that came from `moves()`. */
  make(move) {
    const { board } = this;
    this.stack.push({
      move,
      castling: this.castling,
      ep: this.ep,
      halfmoves: this.halfmoves,
      fullmoves: this.fullmoves,
      moved: board[move.from],
      taken: move.flag === 'ep' ? board[epVictim(move)] : board[move.to],
    });
    board[move.to] = move.promotion ? { color: move.color, type: move.promotion } : board[move.from];
    board[move.from] = null;
    if (move.flag === 'ep') board[epVictim(move)] = null;
    if (move.flag === 'short' || move.flag === 'long') {
      const [rookFrom, rookTo] = castledRook(move);
      board[rookTo] = board[rookFrom];
      board[rookFrom] = null;
    }
    if (move.piece === 'k') this.kings[move.color] = move.to;
    this.castling &= RIGHTS_MASK[move.from] & RIGHTS_MASK[move.to];
    this.ep = move.flag === 'double' ? (move.from + move.to) / 2 : -1;
    this.halfmoves = move.piece === 'p' || move.captured ? 0 : this.halfmoves + 1;
    if (this.turn === BLACK) this.fullmoves++;
    this.turn = other(this.turn);
  }

  /** Takes back the last move and returns it. */
  undo() {
    const last = this.stack.pop();
    if (!last) return null;
    const { board } = this;
    const { move } = last;
    board[move.from] = last.moved;
    board[move.to] = null;
    if (move.flag === 'ep') board[epVictim(move)] = last.taken;
    else board[move.to] = last.taken;
    if (move.flag === 'short' || move.flag === 'long') {
      const [rookFrom, rookTo] = castledRook(move);
      board[rookFrom] = board[rookTo];
      board[rookTo] = null;
    }
    if (move.piece === 'k') this.kings[move.color] = move.from;
    this.castling = last.castling;
    this.ep = last.ep;
    this.halfmoves = last.halfmoves;
    this.fullmoves = last.fullmoves;
    this.turn = move.color;
    return move;
  }

  /** True when no series of moves could ever checkmate: bare kings, or one lone knight or bishop. */
  isDead() {
    const bishops = [];
    let knights = 0;
    for (const sq of SQUARES) {
      const p = this.board[sq];
      if (!p || p.type === 'k') continue;
      if (p.type === 'n') knights++;
      else if (p.type === 'b') bishops.push((fileOf(sq) + rankOf(sq)) % 2);
      else return false;
    }
    if (knights) return knights === 1 && bishops.length === 0;
    return bishops.every((shade) => shade === bishops[0]);
  }

  /**
   * 'checkmate' (the side to move has lost), 'stalemate', 'dead' or null while the game goes on.
   * Threefold repetition and the fifty-move rule are draws a player may claim; nobody claims them here.
   */
  result() {
    if (!this.hasLegalMove()) return this.inCheck() ? 'checkmate' : 'stalemate';
    return this.isDead() ? 'dead' : null;
  }
}

/** Where the pawn taken en passant stands. */
export const epVictim = (move) => rankOf(move.from) * 16 + fileOf(move.to);

/** The rook's [from, to] in a castling move. */
export const castledRook = (move) =>
  move.flag === 'short' ? [move.from + 3, move.from + 1] : [move.from - 4, move.from - 1];
