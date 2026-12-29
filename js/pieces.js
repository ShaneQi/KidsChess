// The pieces, drawn as chunky wooden toys. Colours come from the CSS classes.

const foot = '<rect class="body" x="21" y="77" width="58" height="15" rx="7"/>';
const skirt = '<path class="body" d="M40 48C40 62 33 69 29 79H71C67 69 60 62 60 48Z"/>';
const collar = '<rect class="body" x="33" y="44" width="34" height="9" rx="4.5"/>';
const eyes = (x1, x2, y) =>
  `<circle class="eye" cx="${x1}" cy="${y}" r="3.4"/><circle class="eye" cx="${x2}" cy="${y}" r="3.4"/>`;
const smile = (x, y) => `<path class="smile" d="M${x - 4} ${y}q4 4 8 0"/>`;

const SHAPES = {
  p: skirt + foot + '<circle class="body" cx="50" cy="34" r="17"/>' + collar + eyes(44, 56, 32) + smile(50, 38),
  r:
    '<path class="body" d="M34 42H66L70 79H30Z"/>' + foot +
    '<path class="body" d="M27 15H38V23H44.5V15H55.5V23H62V15H73V38Q73 45 66 45H34Q27 45 27 38Z"/>' +
    eyes(43, 57, 56) + smile(50, 63),
  n:
    foot +
    '<path class="body" d="M31 79C31 65 45 61 46 50C41 53 36 57 29 57C20 57 16 48 21 42L32 27C34 20 39 17 41 9L52 17C71 20 79 41 70 79Z"/>' +
    '<path class="line" d="M59 25C68 36 69 50 65 64"/>' +
    '<circle class="eye" cx="41" cy="32" r="3.6"/><path class="smile" d="M23 48q5 1 8 -3"/>',
  b:
    skirt + foot +
    '<path class="body" d="M50 13C67 25 71 37 62 47H38C29 37 33 25 50 13Z"/><circle class="body" cx="50" cy="11" r="5.5"/>' +
    collar + '<path class="line" d="M54 25L61 18"/>' + eyes(44, 56, 34) + smile(50, 39.5),
  q:
    '<path class="body" d="M37 52L30 79H70L63 52Z"/>' + foot +
    '<path class="body" d="M20 25L33 56H67L80 25L63 38L50 17L37 38Z"/>' +
    '<circle class="body" cx="19" cy="23" r="5.5"/><circle class="body" cx="50" cy="14" r="5.5"/><circle class="body" cx="81" cy="23" r="5.5"/>' +
    eyes(44, 56, 43) + smile(50, 48),
  k:
    '<path class="body" d="M37 54L30 79H70L63 54Z"/>' + foot +
    '<path class="body" d="M46 5H54V11H60V19H54V28H46V19H40V11H46Z"/>' +
    '<path class="body" d="M33 57C17 44 25 25 41 28Q47 29 50 34Q53 29 59 28C75 25 83 44 67 57Z"/>' +
    eyes(42, 58, 43) + smile(50, 49),
};

export const NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

export const pieceSvg = (type) =>
  `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">${SHAPES[type]}</svg>`;
