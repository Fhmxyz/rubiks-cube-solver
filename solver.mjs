// Two-phase solver (Kociemba's algorithm), implemented for this entry.
//
// Phase 1 brings the cube into the subgroup G1 = <U, D, R2, F2, L2, B2>:
// corner orientation (twist) and edge orientation (flip) become zero and
// the four middle-slice edges (FR, FL, BL, BR) move into the slice.
// Phase 2 solves inside G1 with only the ten G1 moves, tracked by a
// corner coordinate, an edge coordinate, the slice permutation and the
// permutation parity.
//
// Both phases are iterative-deepening searches guided by pruning tables
// (exact BFS distances of coordinate pairs). The search is budgeted in
// visited nodes, never in wall-clock time, so it is fully deterministic:
// the same cube always yields the same answer. solve() returns the
// shortest solution it found within maxLength and the node budget; with
// first=true it stops at the first solution found.
//
// Coordinates. A subset coordinate ranks which slots hold a chosen set
// of cubies (colex rank of the slot set) together with the order those
// cubies appear in along increasing slots (Lehmer rank):
//   rank = colex(slots) * k! + lehmer(order),
// a bijection onto [0, C(N, k) * k!). The phase-2 edge coordinate is the
// one exception: inside G1 the six U/D edges it tracks always sit in the
// eight U/D slots, so it ranks them over those slots only
// (C(8, 6) * 6! = 20160 states) and reports -1 outside that situation,
// which the search only ever meets on states it never queries.

import { QUARTER, Cube } from './cube.mjs';

function choose(n, k) {
  if (k < 0 || k > n) return 0;
  if (k > n - k) k = n - k;
  let r = 1;
  for (let i = 0; i < k; i++) { r *= n - i; r /= i + 1; }
  return r;
}
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

function subsetCoord(perm, home) {
  const inside = new Set(home);
  const order = [];
  let comb = 0;
  for (let s = 0; s < perm.length; s++) {
    if (inside.has(perm[s])) { comb += choose(s, order.length + 1); order.push(perm[s]); }
  }
  let lehmer = 0;
  for (let i = 0; i < order.length; i++) {
    let smaller = 0;
    for (let j = i + 1; j < order.length; j++) if (order[j] < order[i]) smaller++;
    lehmer += smaller * FACT[order.length - 1 - i];
  }
  return comb * FACT[home.length] + lehmer;
}

function setSubsetCoord(perm, home, value) {
  const k = home.length, n = perm.length;
  let lehmer = value % FACT[k];
  let comb = (value / FACT[k]) | 0;
  const slots = new Array(k);
  for (let i = k - 1; i >= 0; i--) {
    let s = i;
    while (choose(s + 1, i + 1) <= comb) s++;
    slots[i] = s;
    comb -= choose(s, i + 1);
  }
  const pool = home.slice();
  for (let i = 0; i < k; i++) {
    const f = FACT[k - 1 - i];
    const d = (lehmer / f) | 0;
    lehmer -= d * f;
    perm[slots[i]] = pool.splice(d, 1)[0];
  }
  const inSlot = new Set(slots);
  for (let s = 0; s < n; s++) if (!inSlot.has(s)) perm[s] = -1;
}

// Orientation coordinates.
function twistCoord(cube) {
  let v = 0;
  for (let i = 0; i < 7; i++) v = 3 * v + cube.co[i];
  return v;
}
function setTwist(cube, v) {
  let sum = 0;
  for (let i = 6; i >= 0; i--) { cube.co[i] = v % 3; v = (v / 3) | 0; sum += cube.co[i]; }
  cube.co[7] = (3 - (sum % 3)) % 3;
}
function flipCoord(cube) {
  let v = 0;
  for (let i = 0; i < 11; i++) v = 2 * v + cube.eo[i];
  return v;
}
function setFlip(cube, v) {
  let sum = 0;
  for (let i = 10; i >= 0; i--) { cube.eo[i] = v % 2; v = (v / 2) | 0; sum += cube.eo[i]; }
  cube.eo[11] = (2 - (sum % 2)) % 2;
}

const ALL_SLOTS_E = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
void ALL_SLOTS_E;
const sliceFull = (cube) => subsetCoord(cube.ep, [8, 9, 10, 11]);
const setSliceFull = (cube, v) => setSubsetCoord(cube.ep, [8, 9, 10, 11], v);
const corner6 = (cube) => subsetCoord(cube.cp, [0, 1, 2, 3, 4, 5]);
const setCorner6 = (cube, v) => setSubsetCoord(cube.cp, [0, 1, 2, 3, 4, 5], v);
const edgeUR = (cube) => subsetCoord(cube.ep, [0, 1, 2]);
const setEdgeUR = (cube, v) => setSubsetCoord(cube.ep, [0, 1, 2], v);
const edgeUB = (cube) => subsetCoord(cube.ep, [3, 4, 5]);
const setEdgeUB = (cube, v) => setSubsetCoord(cube.ep, [3, 4, 5], v);

// The phase-2 edge coordinate: cubies 0..5 ranked over slots 0..7 only.
// Returns -1 when those cubies are not all inside slots 0..7.
function edge6(cube) {
  const order = [];
  let comb = 0;
  for (let s = 0; s < 8; s++) {
    const c = cube.ep[s];
    if (c >= 0 && c <= 5) { comb += choose(s, order.length + 1); order.push(c); }
  }
  if (order.length !== 6) return -1;
  let lehmer = 0;
  for (let i = 0; i < 6; i++) {
    let smaller = 0;
    for (let j = i + 1; j < 6; j++) if (order[j] < order[i]) smaller++;
    lehmer += smaller * FACT[5 - i];
  }
  return comb * 720 + lehmer;
}
function setEdge6(cube, v) {
  let lehmer = v % 720;
  let comb = (v / 720) | 0;
  const slots = new Array(6);
  for (let i = 5; i >= 0; i--) {
    let s = i;
    while (choose(s + 1, i + 1) <= comb) s++;
    slots[i] = s;
    comb -= choose(s, i + 1);
  }
  const pool = [0, 1, 2, 3, 4, 5];
  for (let s = 0; s < 12; s++) cube.ep[s] = -1;
  for (let i = 0; i < 6; i++) {
    const f = FACT[5 - i];
    const d = (lehmer / f) | 0;
    lehmer -= d * f;
    cube.ep[slots[i]] = pool.splice(d, 1)[0];
  }
}

function cornerParity(cube) {
  let s = 0;
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) if (cube.cp[i] > cube.cp[j]) s++;
  return s & 1;
}

// ---- tables ------------------------------------------------------------------

const N_TWIST = 2187, N_FLIP = 2048, N_SLICE_FULL = 11880, N_SLICE = 495;
const N_C6 = 20160, N_E6 = 20160, N_E3 = 1320, N_SLICE_PERM = 24;
// Combination index of the slice when the slice edges are home (slots 8-11).
const SLICE_HOME_COMB = choose(8, 1) + choose(9, 2) + choose(10, 3) + choose(11, 4); // 494

const PHASE2_MOVES = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16]; // U,U2,U',R2,F2,D,D2,D',L2,B2
const IS_PHASE2 = new Uint8Array(18);
for (const m of PHASE2_MOVES) IS_PHASE2[m] = 1;
const PARITY_AFTER = Array.from({ length: 18 }, (_, m) => (m % 3 === 1 ? 0 : 1));

function successors(moves) {
  return Array.from({ length: 7 }, (_, last) => {
    const out = [];
    for (const m of moves) {
      const f = (m / 3) | 0;
      if (last === 6 || (f !== last && f !== last - 3)) out.push(m);
    }
    return Int8Array.from(out);
  });
}
const NEXT1 = successors(Array.from({ length: 18 }, (_, m) => m));
const NEXT2 = successors(PHASE2_MOVES);

const T = { ready: false };

function buildMoveTable(kind, get, set, size) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  const mul = kind === 'cp' ? 'mulCorners' : 'mulEdges';
  for (let i = 0; i < size; i++) {
    set(cube, i);
    for (let f = 0; f < 6; f++) {
      for (let p = 0; p < 3; p++) {
        cube[mul](QUARTER[f]);
        const v = get(cube);
        table[i * 18 + f * 3 + p] = v < 0 ? 0 : v;
      }
      cube[mul](QUARTER[f]); // fourth quarter turn restores the state
    }
  }
  return table;
}

/** Exact-distance pruning table over `size` states, BFS from `root`. */
function buildPruning(size, step, root = 0) {
  const dist = new Uint8Array(size).fill(255);
  dist[root] = 0;
  let frontier = [root];
  for (let d = 0; frontier.length > 0; d++) {
    const next = [];
    for (const s of frontier) {
      for (let m = 0; m < 18; m++) {
        const j = step(s, m);
        if (j >= 0 && dist[j] === 255) { dist[j] = d + 1; next.push(j); }
      }
    }
    frontier = next;
  }
  return dist;
}

export function initTables() {
  if (T.ready) return;
  T.twist = buildMoveTable('cp', twistCoord, setTwist, N_TWIST);
  T.flip = buildMoveTable('ep', flipCoord, setFlip, N_FLIP);
  T.sliceFull = buildMoveTable('ep', sliceFull, setSliceFull, N_SLICE_FULL);
  T.c6 = buildMoveTable('cp', corner6, setCorner6, N_C6);
  T.e6 = buildMoveTable('ep', edge6, setEdge6, N_E6);
  T.eUR = buildMoveTable('ep', edgeUR, setEdgeUR, N_E3);
  T.eUB = buildMoveTable('ep', edgeUB, setEdgeUB, N_E3);

  // Merge the two 3-edge coordinates into the phase-2 edge coordinate.
  T.merge = new Int32Array(N_E3 * 336);
  {
    const a = new Cube(), b = new Cube();
    for (let x = 0; x < N_E3; x++) {
      setEdgeUR(a, x);
      for (let y = 0; y < 336; y++) {
        setEdgeUB(b, y);
        let ok = true;
        for (let i = 0; i < 12; i++) {
          if (a.ep[i] !== -1) {
            if (b.ep[i] !== -1) { ok = false; break; }
            b.ep[i] = a.ep[i];
          }
        }
        T.merge[x * 336 + y] = ok ? edge6(b) : -1;
      }
    }
  }

  const sliceCombOf = (full) => (full / 24) | 0;
  // Phase-1 goal pair: orientation 0 with the slice home (combination
  // index SLICE_HOME_COMB), so the BFS roots there, not at state 0.
  T.pruneTwistSlice = buildPruning(N_TWIST * N_SLICE, (s, m) => {
    const tw = (s / N_SLICE) | 0, sl = s % N_SLICE;
    return T.twist[tw * 18 + m] * N_SLICE + sliceCombOf(T.sliceFull[sl * 24 * 18 + m]);
  }, SLICE_HOME_COMB);
  T.pruneFlipSlice = buildPruning(N_FLIP * N_SLICE, (s, m) => {
    const fl = (s / N_SLICE) | 0, sl = s % N_SLICE;
    return T.flip[fl * 18 + m] * N_SLICE + sliceCombOf(T.sliceFull[sl * 24 * 18 + m]);
  }, SLICE_HOME_COMB);
  // Phase-2 pruning: state (coord, slicePerm, parity); the representative
  // full slice coordinate of a slice permutation is SLICE_HOME_COMB*24+perm.
  const step2 = (table) => (s, m) => {
    if (!IS_PHASE2[m]) return -1;
    const par = s % 2;
    const rest = (s / 2) | 0;
    const perm = rest % N_SLICE_PERM, co = (rest / N_SLICE_PERM) | 0;
    const rep = SLICE_HOME_COMB * 24 + perm;
    const newPerm = T.sliceFull[rep * 18 + m] % N_SLICE_PERM;
    return (table[co * 18 + m] * N_SLICE_PERM + newPerm) * 2 + (par ^ PARITY_AFTER[m]);
  };
  T.pruneC6 = buildPruning(N_C6 * N_SLICE_PERM * 2, step2(T.c6));
  T.pruneE6 = buildPruning(N_E6 * N_SLICE_PERM * 2, step2(T.e6));
  T.ready = true;
}

// ---- search ------------------------------------------------------------------

/**
 * Shortest solution of `cube` found within the limits.
 * options: maxLength (cap on solution length), nodes (search budget),
 * first (stop at the first solution). Returns { moves, nodes, complete }
 * with moves === null when nothing was found within the limits.
 */
export function solve(cube, { maxLength = 22, nodes = Infinity, first = false } = {}) {
  initTables();
  const twist0 = twistCoord(cube), flip0 = flipCoord(cube);
  const sliceFull0 = sliceFull(cube), slice0 = (sliceFull0 / 24) | 0;
  const c60 = corner6(cube), eUR0 = edgeUR(cube), eUB0 = edgeUB(cube);
  const parity0 = cornerParity(cube);

  const path = new Int8Array(64);
  let best = null, bestLen = maxLength + 1, spent = 0, stop = false;

  const dist1 = (tw, fl, sl) => Math.max(
    T.pruneTwistSlice[tw * N_SLICE + sl], T.pruneFlipSlice[fl * N_SLICE + sl]);
  const dist2 = (e6, c6, slf, par) => Math.max(
    T.pruneE6[(e6 * N_SLICE_PERM + (slf % N_SLICE_PERM)) * 2 + par],
    T.pruneC6[(c6 * N_SLICE_PERM + (slf % N_SLICE_PERM)) * 2 + par]);

  function phase2(depth, togo, e6, c6, slf, par, last) {
    if (++spent > nodes) { stop = true; return false; }
    if (togo === 0) return dist2(e6, c6, slf, par) === 0;
    if (dist2(e6, c6, slf, par) > togo) return false;
    const nx = NEXT2[last];
    for (let k = 0; k < nx.length; k++) {
      const m = nx[k];
      path[depth] = m;
      if (phase2(depth + 1, togo - 1, T.e6[e6 * 18 + m], T.c6[c6 * 18 + m],
        T.sliceFull[slf * 18 + m], par ^ PARITY_AFTER[m], (m / 3) | 0)) return true;
      if (stop) return false;
    }
    return false;
  }

  function startPhase2(d1) {
    let c6 = c60, slf = sliceFull0, par = parity0, eUR = eUR0, eUB = eUB0;
    for (let i = 0; i < d1; i++) {
      const m = path[i];
      c6 = T.c6[c6 * 18 + m];
      slf = T.sliceFull[slf * 18 + m];
      par ^= PARITY_AFTER[m];
      eUR = T.eUR[eUR * 18 + m];
      eUB = T.eUB[eUB * 18 + m];
    }
    const e6 = T.merge[eUR * 336 + eUB];
    if (e6 < 0) return;
    const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
    for (let d2 = dist2(e6, c6, slf, par); d1 + d2 < bestLen; d2++) {
      if (phase2(d1, d2, e6, c6, slf, par, last)) {
        best = Array.from(path.subarray(0, d1 + d2));
        bestLen = d1 + d2;
        if (first) stop = true;
        return;
      }
      if (stop) return;
    }
  }

  function phase1(depth, togo, tw, fl, sl, last) {
    if (++spent > nodes) { stop = true; return; }
    if (togo === 0) {
      if (dist1(tw, fl, sl) === 0 && (depth === 0 || !IS_PHASE2[path[depth - 1]])) startPhase2(depth);
      return;
    }
    if (dist1(tw, fl, sl) > togo) return;
    const nx = NEXT1[last];
    for (let k = 0; k < nx.length; k++) {
      const m = nx[k];
      path[depth] = m;
      phase1(depth + 1, togo - 1, T.twist[tw * 18 + m], T.flip[fl * 18 + m],
        (T.sliceFull[sl * 24 * 18 + m] / 24) | 0, (m / 3) | 0);
      if (stop) return;
    }
  }

  const lb = dist1(twist0, flip0, slice0);
  for (let d1 = lb; d1 < bestLen && !stop; d1++) phase1(0, d1, twist0, flip0, slice0, 6);
  return { moves: best, nodes: Math.min(spent, nodes), complete: !stop };
}

// Internals, exported for the entry's own local consistency tests.
export const _internals = {
  T, twistCoord, flipCoord, sliceFull, corner6, edge6, edgeUR, edgeUB,
  cornerParity, N_SLICE, SLICE_HOME_COMB,
};
