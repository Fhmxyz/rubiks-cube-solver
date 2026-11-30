// Rubik's Cube solver entry: two-phase search (solver.mjs) over a cubie
// model (cube.mjs), written for this competition.
//
// For every instance in the input set it writes solution.txt with a move
// string in the half-turn metric. The strategy per cube is deterministic
// (all budgets are node counts, never the clock):
//   1. a first-solution two-phase search capped at 20 moves, run on the
//      cube and on its inverse (a solution of the inverse, inverted,
//      solves the cube, and the search often finds a shorter one there);
//   2. if neither view yields a solution, a first-solution search capped
//      at 22 moves;
//   3. improvement rounds: searches capped one move below the incumbent
//      with a fixed node budget, on both views, keeping any shorter
//      solution found. Two rounds with growing budgets.
// A solution is only written after it has been replayed on the cube and
// verified to solve it; the fallback for a cube no search solved (never
// seen on the practice set) is the empty string, which is at least a
// well-formed answer.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, invertMoves, moveName } from './cube.mjs';
import { initTables, solve } from './solver.mjs';

const INPUT = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const IMPROVE_BUDGETS = [3_000_000, 7_000_000];
// Node cap for a first-solution search at 20 moves: a few cubes make
// that search wander far past the point of usefulness, and the 22-move
// fallback plus the improvement rounds recover them more cheaply.
const FIRST20_NODES = 40_000_000;

function solveCube(cube: Cube): number[] {
  let best: number[] | null = null;
  const consider = (moves: number[] | null) => {
    if (moves && (!best || moves.length < best.length)) best = moves;
  };
  const views: { cube: Cube; flip: boolean }[] = [
    { cube, flip: false },
    { cube: cube.inverse(), flip: true },
  ];
  for (const v of views) {
    const r = solve(v.cube, { maxLength: 20, first: true, nodes: FIRST20_NODES });
    consider(v.flip && r.moves ? invertMoves(r.moves) : r.moves);
  }
  if (!best || best.length > 20) {
    for (const v of views) {
      const r = solve(v.cube, { maxLength: 22, first: true });
      consider(v.flip && r.moves ? invertMoves(r.moves) : r.moves);
    }
  }
  if (best) {
    for (const budget of IMPROVE_BUDGETS) {
      if (best.length <= 15) break;
      for (const v of views) {
        const r = solve(v.cube, { maxLength: best.length - 1, nodes: budget });
        const sol = v.flip && r.moves ? invertMoves(r.moves) : r.moves;
        if (sol && sol.length < best.length) best = sol;
      }
      // The big round is for cubes still far from par; a cube at 17 or
      // under already scores 750+, and its remaining gain is small.
      if (best.length <= 17) break;
    }
  }
  // Verify before answering: replay the moves on the scrambled cube.
  if (best && cube.clone().apply(best).isSolved()) return best;
  return [];
}

initTables();
for (const id of readdirSync(INPUT).sort()) {
  const facelets = readFileSync(join(INPUT, id, 'cube.txt'), 'utf8').trim();
  const cube = Cube.fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const moves = solveCube(cube);
  mkdirSync(join(OUTPUT, id), { recursive: true });
  writeFileSync(join(OUTPUT, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
