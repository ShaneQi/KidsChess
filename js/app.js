// Draws the match and turns taps, drags and key presses into moves.

import { WHITE, BLACK, SQUARES, fileOf, rankOf, squareName } from './chess.js';
import { VALUE } from './friend.js';
import { Match } from './match.js';
import { NAMES, pieceSvg } from './pieces.js';
import { confetti } from './confetti.js';

const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const piecesEl = $('pieces');
const SAVE_KEY = 'kids-chess-moves';
const THINKING_MS = 700;

const match = new Match({ moves: loadMoves() });
let selected = -1; // the square of the piece the child has picked up, or -1
let focus = 0x14; // the square the arrow keys are on
let timer = 0; // the computer's next answer
let drag = null;

// ---------- Saving, so a closed tab does not lose the game ----------

function loadMoves() {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY)) ?? [];
  } catch {
    return [];
  }
}

function saveMoves() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(match.save()));
  } catch {
    // Private browsing: the game still works, it just isn't remembered.
  }
}

// ---------- Drawing ----------

const squareEls = new Map();
for (const sq of [...SQUARES].sort((a, b) => rankOf(b) - rankOf(a) || fileOf(a) - fileOf(b))) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = `square ${(fileOf(sq) + rankOf(sq)) % 2 ? '' : 'dark'}`;
  el.dataset.square = squareName(sq);
  if (fileOf(sq) === 0) el.innerHTML += `<i class="rank" aria-hidden="true">${rankOf(sq) + 1}</i>`;
  if (rankOf(sq) === 0) el.innerHTML += `<i class="file" aria-hidden="true">${'abcdefgh'[fileOf(sq)]}</i>`;
  $('squares').append(el);
  squareEls.set(sq, el);
}
$('face').innerHTML = pieceSvg('k');

let drawn = []; // { el, color, type, sq }

function place(el, sq) {
  el.style.setProperty('--x', fileOf(sq));
  el.style.setProperty('--y', 7 - rankOf(sq));
}

/** Matches the pieces on screen to the board, sliding the ones that moved. */
function drawPieces() {
  const { board } = match.game;
  const same = (d, sq) => board[sq]?.color === d.color && board[sq]?.type === d.type;
  const missing = new Set(SQUARES.filter((sq) => board[sq]));
  const keep = [];
  const loose = [];
  for (const d of drawn) {
    if (same(d, d.sq)) {
      missing.delete(d.sq);
      keep.push(d);
    } else loose.push(d);
  }
  for (const d of loose) {
    const to = [...missing].find((sq) => same(d, sq));
    if (to === undefined) {
      d.el.classList.add('gone');
      setTimeout(() => d.el.remove(), 400);
      continue;
    }
    missing.delete(to);
    d.sq = to;
    d.el.classList.add('moving');
    setTimeout(() => d.el.classList.remove('moving'), 350);
    place(d.el, to);
    keep.push(d);
  }
  for (const sq of missing) {
    const { color, type } = board[sq];
    const el = document.createElement('div');
    el.className = `piece ${color === WHITE ? 'white' : 'black'}`;
    el.innerHTML = pieceSvg(type);
    place(el, sq);
    piecesEl.append(el);
    keep.push({ el, color, type, sq });
  }
  drawn = keep;
}

function describe(sq, target) {
  const p = match.game.board[sq];
  const what = p ? `${p.color === WHITE ? 'your' : "computer's"} ${NAMES[p.type]}` : 'empty';
  const note = target ? (target.captured ? ', can take' : ', can move here') : sq === selected ? ', picked up' : '';
  return `${squareName(sq)}, ${what}${note}`;
}

function drawSquares() {
  const { game } = match;
  const targets = new Map(match.moves().filter((m) => m.from === selected).map((m) => [m.to, m]));
  const last = game.stack.at(-1)?.move;
  const checked = game.inCheck() ? game.kings[game.turn] : -1;
  for (const [sq, el] of squareEls) {
    const target = targets.get(sq);
    el.classList.toggle('selected', sq === selected);
    el.classList.toggle('last', sq === last?.from || sq === last?.to);
    el.classList.toggle('check', sq === checked);
    el.classList.toggle('go', Boolean(target && !target.captured));
    el.classList.toggle('take', Boolean(target?.captured));
    el.tabIndex = sq === focus ? 0 : -1;
    el.setAttribute('aria-label', describe(sq, target));
  }
}

function drawTray(el, taker, label) {
  const taken = match.game.stack
    .map(({ move }) => move)
    .filter((m) => m.captured && m.color === taker)
    .map((m) => m.captured);
  el.innerHTML = taken.map((t) => `<span class="${taker === WHITE ? 'black' : 'white'}">${pieceSvg(t)}</span>`).join('');
  el.setAttribute('aria-label', `${label}: ${taken.map((t) => NAMES[t]).join(', ') || 'nothing yet'}`);
}

function draw() {
  drawPieces();
  drawSquares();
  drawTray($('you-took'), WHITE, 'You took');
  drawTray($('friend-took'), BLACK, 'The computer took');
  $('undo').disabled = !match.canUndo;
  $('fresh').disabled = !match.canUndo;
  const over = match.status;
  document.body.classList.toggle('over-won', over === 'won');
  document.body.classList.toggle('over-tie', over === 'tie');
  $('ribbon').hidden = over !== 'won';
}

// ---------- What the computer says ----------

const say = (text) => {
  $('says').textContent = text;
};

/** What to say when it is the child's turn. */
function sayYourTurn() {
  const { game } = match;
  const last = game.stack.at(-1)?.move;
  if (!last) return say('You go first! Pick a white piece.');
  if (game.inCheck()) return say('Check! Keep your king safe.');
  if (game.canMate()) return say('Uh-oh, my king is in trouble! Can you checkmate me?');
  if (last.captured) return say(`You took one, so I took your ${NAMES[last.captured]}. Your turn!`);
  const gifts = match.moves().filter((m) => m.captured).map((m) => m.captured);
  if (gifts.length) {
    const best = gifts.reduce((a, b) => (VALUE[b] > VALUE[a] ? b : a));
    return say(`Oops! Can you take my ${NAMES[best]}?`);
  }
  return say('Your turn!');
}

function sayOver() {
  if (match.gaveUp) return say('I give up. You win!');
  if (match.status === 'won') return say('Checkmate! You win!');
  if (match.game.result() === 'stalemate') return say("I can't move, but I'm not in check. It's a tie! Tap Undo to try again.");
  return say("Nobody can checkmate now. It's a tie! Tap Undo to try again.");
}

const HAND_BACK = {
  take: (piece) => `Not there! I would have to take your ${piece}. Try another move.`,
  win: () => 'Not there! Your king would be trapped. Try another move.',
  tie: () => "Not there! That would make it a tie. Try another move.",
};

// ---------- Playing ----------

function afterChange() {
  saveMoves();
  draw();
  if (match.status) {
    sayOver();
    if (match.status === 'won') confetti($('confetti'));
  }
}

function pickUp(sq) {
  selected = match.moves().some((m) => m.from === sq) ? sq : -1;
  drawSquares();
}

async function tryMove(from, to) {
  const options = match.moves().filter((m) => m.from === from && m.to === to);
  if (!options.length) return false;
  let move = options[0];
  if (options.length > 1) {
    const choice = await askPromotion();
    move = options.find((m) => m.promotion === choice);
    if (!move) {
      draw();
      return true;
    }
  }
  selected = -1;
  focus = to;
  match.play(move);
  afterChange();
  if (match.status) return true;
  if (move.captured) say(`You got my ${NAMES[move.captured]}!`);
  else say('Hmm, let me think...');
  timer = setTimeout(computerTurn, THINKING_MS);
  return true;
}

function computerTurn() {
  const answer = match.answer();
  afterChange();
  if (answer.type === 'move') sayYourTurn();
  if (answer.type === 'handBack') say(HAND_BACK[answer.why](NAMES[answer.move.promotion ?? answer.move.piece]));
}

/** Stops whatever is going on, then goes to an earlier position. */
function goBack(change) {
  clearTimeout(timer);
  dropDrag();
  selected = -1;
  confetti.stop();
  change();
  afterChange();
  sayYourTurn();
}

const undo = () => match.canUndo && goBack(() => match.undo());
const restart = () => goBack(() => match.restart());

function askPromotion() {
  const dialog = $('promote');
  return new Promise((resolve) => {
    dialog.returnValue = '';
    dialog.addEventListener('close', () => resolve(dialog.returnValue), { once: true });
    dialog.showModal();
  });
}

$('choices').innerHTML = ['q', 'r', 'b', 'n']
  .map((t) => `<button type="button" class="choice white" value="${t}">${pieceSvg(t)}${NAMES[t]}</button>`)
  .join('');
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (button) dialog.close(button.value);
    else if (event.target === dialog) dialog.close('');
  });
}

$('undo').addEventListener('click', undo);
$('fresh').addEventListener('click', () => {
  if (match.status) return restart();
  const dialog = $('confirm');
  dialog.returnValue = '';
  dialog.addEventListener('close', () => dialog.returnValue === 'yes' && restart(), { once: true });
  dialog.showModal();
});

// ---------- Touch and mouse: tap a piece then a square, or drag it there ----------

function squareAt(x, y) {
  const box = boardEl.getBoundingClientRect();
  const file = Math.floor(((x - box.left) / box.width) * 8);
  const rank = 7 - Math.floor(((y - box.top) / box.height) * 8);
  return file >= 0 && file < 8 && rank >= 0 && rank < 8 ? rank * 16 + file : -1;
}

boardEl.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0 || !match.childToMove) return;
  const sq = squareAt(event.clientX, event.clientY);
  if (sq < 0) return;
  focus = sq;
  if (match.game.board[sq]?.color === WHITE) {
    const again = sq === selected;
    pickUp(sq);
    if (selected < 0) return;
    drag = { id: event.pointerId, sq, again, x: event.clientX, y: event.clientY, moved: false };
    drag.piece = drawn.find((d) => d.sq === sq).el;
    boardEl.setPointerCapture(event.pointerId);
  } else if (selected >= 0) {
    const from = selected;
    pickUp(-1);
    tryMove(from, sq);
  }
});

boardEl.addEventListener('pointermove', (event) => {
  if (event.pointerId !== drag?.id) return;
  const dx = event.clientX - drag.x;
  const dy = event.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 8) return;
  drag.moved = true;
  const size = boardEl.clientWidth / 8;
  drag.piece.classList.add('dragging');
  drag.piece.style.setProperty('--x', fileOf(drag.sq) + dx / size);
  drag.piece.style.setProperty('--y', 7 - rankOf(drag.sq) + dy / size);
});

/** Puts a piece that is being dragged back on its own square. */
function dropDrag() {
  if (!drag) return;
  drag.piece.classList.remove('dragging');
  place(drag.piece, drag.sq);
  drag = null;
}

function endDrag(event) {
  if (event.pointerId !== drag?.id) return;
  const { sq, again, moved } = drag;
  dropDrag();
  if (!moved) {
    if (again) pickUp(-1); // a second tap puts the piece down
    return;
  }
  const to = event.type === 'pointerup' ? squareAt(event.clientX, event.clientY) : -1;
  if (to >= 0 && to !== sq) tryMove(sq, to);
}
boardEl.addEventListener('pointerup', endDrag);
boardEl.addEventListener('pointercancel', endDrag);

// ---------- Keyboard: arrows to move around, Enter or Space to choose ----------

boardEl.addEventListener('click', (event) => {
  if (event.detail !== 0 || !match.childToMove) return; // real taps are handled above
  const name = event.target.closest('.square')?.dataset.square;
  if (!name) return;
  const sq = [...squareEls].find(([, el]) => el.dataset.square === name)[0];
  if (selected >= 0 && match.moves().some((m) => m.from === selected && m.to === sq)) tryMove(selected, sq);
  else pickUp(sq === selected ? -1 : sq);
});

boardEl.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') return pickUp(-1);
  const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 16, ArrowDown: -16 }[event.key];
  if (!step) return;
  event.preventDefault();
  if ((focus + step) & 0x88) return;
  focus += step;
  drawSquares();
  squareEls.get(focus).focus();
});

// ---------- Start, or carry on with the saved game ----------

draw();
if (match.status) sayOver();
else if (match.childToMove) sayYourTurn();
else timer = setTimeout(computerTurn, THINKING_MS);
