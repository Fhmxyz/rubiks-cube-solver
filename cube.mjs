// Cubie model of the 3x3x3 cube, written for this entry.
//
// A cube state is the permutation and orientation of its 8 corner cubies
// and 12 edge cubies. Facelet strings use Kociemba's order: faces
// U, R, F, D, L, B, nine facelets each, row by row as seen from outside
// that face (for U the F edge is at the bottom of the picture, for D the
// F edge is at the top). A move token is a face letter, plus "2" for a
// half turn or "'" for a counter-clockwise quarter turn; every token
// counts one move (half-turn metric). Internally a move is an integer
// face * 3 + power, power 0 = clockwise quarter, 1 = half, 2 = counter.

export const FACE_ORDER = 'URFDLB';

// Corner positions, in the order used everywhere below.
const CP_NAMES = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
// Edge positions.
const EP_NAMES = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

const idx = (face, n) => 9 * FACE_ORDER.indexOf(face) + n - 1;

// Facelets of each corner position, primary (U/D) facelet first.
const CORNER_FACELETS = [
  [idx('U', 9), idx('R', 1), idx('F', 3)],
  [idx('U', 7), idx('F', 1), idx('L', 3)],
  [idx('U', 1), idx('L', 1), idx('B', 3)],
  [idx('U', 3), idx('B', 1), idx('R', 3)],
  [idx('D', 3), idx('F', 9), idx('R', 7)],
  [idx('D', 1), idx('L', 9), idx('F', 7)],
  [idx('D', 7), idx('B', 9), idx('L', 7)],
  [idx('D', 9), idx('R', 9), idx('B', 7)],
];
// Facelets of each edge position, primary facelet first.
const EDGE_FACELETS = [
  [idx('U', 6), idx('R', 2)],
  [idx('U', 8), idx('F', 2)],
  [idx('U', 4), idx('L', 2)],
  [idx('U', 2), idx('B', 2)],
  [idx('D', 6), idx('R', 8)],
  [idx('D', 2), idx('F', 8)],
  [idx('D', 4), idx('L', 8)],
  [idx('D', 8), idx('B', 8)],
  [idx('F', 6), idx('R', 4)],
  [idx('F', 4), idx('L', 6)],
  [idx('B', 6), idx('L', 4)],
  [idx('B', 4), idx('R', 6)],
];

// The six clockwise quarter turns as cubie moves: after the turn, the
// cubie at position `to` is the one that sat at `move.cp[to]` (likewise
// for edges), with orientation increased by the listed delta. These are
// the defining facts of the cube's geometry in this cubie numbering.
export const QUARTER = [
  // U
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // R
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // F
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  // D
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // L
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // B
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
];

export class Cube {
  constructor(src) {
    if (src) {
      this.cp = src.cp.slice(); this.co = src.co.slice();
      this.ep = src.ep.slice(); this.eo = src.eo.slice();
    } else {
      this.cp = [0, 1, 2, 3, 4, 5, 6, 7]; this.co = [0, 0, 0, 0, 0, 0, 0, 0];
      this.ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]; this.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    }
  }

  clone() { return new Cube(this); }

  /** Multiply this cube's corners by move-cube m (this * m, corners only). */
  mulCorners(m) {
    const cp = new Array(8), co = new Array(8);
    for (let to = 0; to < 8; to++) {
      const from = m.cp[to];
      cp[to] = this.cp[from];
      co[to] = (this.co[from] + m.co[to]) % 3;
    }
    this.cp = cp; this.co = co;
    return this;
  }

  /** Multiply this cube's edges by move-cube m (this * m, edges only). */
  mulEdges(m) {
    const ep = new Array(12), eo = new Array(12);
    for (let to = 0; to < 12; to++) {
      const from = m.ep[to];
      ep[to] = this.ep[from];
      eo[to] = (this.eo[from] + m.eo[to]) % 2;
    }
    this.ep = ep; this.eo = eo;
    return this;
  }

  /** Apply move integer m (face * 3 + power). */
  turn(m) {
    const q = QUARTER[(m / 3) | 0];
    const times = (m % 3) + 1;
    for (let k = 0; k < times; k++) { this.mulCorners(q); this.mulEdges(q); }
    return this;
  }

  apply(moves) { for (const m of moves) this.turn(m); return this; }

  isSolved() {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  /** The inverse cube: applying it after this cube solves the cube. */
  inverse() {
    const inv = new Cube();
    for (let i = 0; i < 8; i++) inv.cp[this.cp[i]] = i;
    for (let i = 0; i < 8; i++) inv.co[this.cp[i]] = (3 - this.co[i]) % 3;
    for (let i = 0; i < 12; i++) { inv.ep[this.ep[i]] = i; inv.eo[this.ep[i]] = this.eo[i]; }
    return inv;
  }

  toFacelets() {
    const out = new Array(54);
    for (let f = 0; f < 6; f++) out[9 * f + 4] = FACE_ORDER[f];
    for (let i = 0; i < 8; i++)
      for (let n = 0; n < 3; n++)
        out[CORNER_FACELETS[i][(n + this.co[i]) % 3]] = CP_NAMES[this.cp[i]][n];
    for (let i = 0; i < 12; i++)
      for (let n = 0; n < 2; n++)
        out[EDGE_FACELETS[i][(n + this.eo[i]) % 2]] = EP_NAMES[this.ep[i]][n];
    return out.join('');
  }

  /** Parse a 54-letter facelet string, or return null if it names no legal cube. */
  static fromFacelets(s) {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let f = 0; f < 6; f++) if (s[9 * f + 4] !== FACE_ORDER[f]) return null;
    const c = new Cube();
    const usedC = new Set(), usedE = new Set();
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_FACELETS[i][ori]] !== 'U' && s[CORNER_FACELETS[i][ori]] !== 'D') ori++;
      if (ori === 3) return null;
      const want = s[CORNER_FACELETS[i][ori]] + s[CORNER_FACELETS[i][(ori + 1) % 3]] + s[CORNER_FACELETS[i][(ori + 2) % 3]];
      const j = CP_NAMES.indexOf(want);
      if (j < 0 || usedC.has(j)) return null;
      usedC.add(j); c.cp[i] = j; c.co[i] = ori;
    }
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_FACELETS[i][0]], b = s[EDGE_FACELETS[i][1]];
      let j = EP_NAMES.indexOf(a + b), o = 0;
      if (j < 0) { j = EP_NAMES.indexOf(b + a); o = 1; }
      if (j < 0 || usedE.has(j)) return null;
      usedE.add(j); c.ep[i] = j; c.eo[i] = o;
    }
    return c.toFacelets() === s ? c : null;
  }
}

export const moveName = (m) => FACE_ORDER[(m / 3) | 0] + ['', '2', "'"][m % 3];

/** Invert a move sequence: reverse order, invert each move's power. */
export function invertMoves(moves) {
  const out = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) {
    const m = moves[moves.length - 1 - i];
    const p = m % 3;
    out[i] = m - p + (p === 0 ? 2 : p === 1 ? 1 : 0);
  }
  return out;
}
