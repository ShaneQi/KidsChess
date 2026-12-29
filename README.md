# KidsChess

A chess game for kids, played against a computer that is trying to lose nicely.
It is a plain static site: no server, no build step, no tracking.

Play: https://shaneqi.github.io/KidsChess/

## How the computer plays

The child plays White. All the rules of chess apply, castling, en passant and promotion included.

- **It only takes what it has earned.** Each piece the child takes earns the computer one take.
  By choice it takes only straight after the child did, never something worth more than what it
  just lost, and not at all once it is down to its last few pieces.
- **It gives pieces away.** It looks for moves that leave a piece where the child can take it.
- **It never wins,** and it never makes a move that causes a tie.
- **Late in the game it walks into checkmate.** It picks king moves that give the child a
  checkmate on the next move, or are likely to soon.

Those rules can clash with the rules of chess:

- If every legal answer would break a promise (say the child's queen steps next to the king, and
  taking it is the only legal move, but the child has not taken anything yet), the computer hands
  the move back and asks for a different one. If there is no different one, it gives up and the child wins.
- If it has earned a take and the only other moves break a promise or most likely end in a tie, it takes,
  whatever the piece is worth.
- The child can still cause a tie by leaving the king no move without giving check. The game says so
  and points at Undo.
- Draws that a player has to claim (threefold repetition, fifty moves) are never claimed.

Undo goes back one turn at a time, as far as the start of the game. The game is kept in the
browser's local storage, so it survives a reload.

## Files

- `js/chess.js`: the rules
- `js/friend.js`: how the computer picks a move
- `js/match.js`: one game, with undo and handing moves back
- `js/app.js`, `js/pieces.js`, `js/confetti.js`, `style.css`: what you see

## Run and test

```sh
python3 -m http.server         # then open http://localhost:8000
npm test                       # rules (perft counts) and the computer's promises
node test/simulate.js 100      # 100 games against each pretend child, with statistics
```

The font is Baloo 2, under the SIL Open Font License (`fonts/OFL.txt`).
