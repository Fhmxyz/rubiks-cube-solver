# Rubik's Cube Solver

A two-phase (Kociemba) solver for the make.fun bounty
"Build the best Rubik's Cube solver" (rubiks-cube-solver-01-run-20261129).

- `cube.mjs` — a cubie model of the 3x3x3: permutations and orientations
  of the 8 corners and 12 edges, facelet-string parsing in Kociemba's
  U, R, F, D, L, B order, move application and inversion.
- `solver.mjs` — the two-phase search. Phase 1 reaches the subgroup
  <U, D, R2, F2, L2, B2> (orientations solved, slice edges home); phase 2
  solves inside it. Both phases are iterative-deepening searches guided
  by exact BFS pruning tables over coordinate pairs (twist/slice,
  flip/slice, and the two phase-2 coordinates with slice permutation and
  parity), all generated at startup from the move tables.
- `main.ts` — the entrypoint. For each cube it runs a first-solution
  search capped at 20 moves on the cube and on its inverse, then
  improvement rounds capped one move below the incumbent with fixed
  node budgets, and verifies the winning sequence by replaying it
  before writing `solution.txt`.

Everything is budgeted in search nodes, never in wall-clock time, so
runs are byte-for-byte deterministic. No dependencies; Node 22 runs
`main.ts` directly.

Scoring reminder: a solved cube earns 200 + 800 x min(1, par/moves)^2
points, where par is the scramble length minus two (14-16 here), so
every move below 20 is worth real points and a solution at or under
par scores the full 1,000.

![Competition](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)
![Rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/Fhmxyz/rubiks-cube-solver/rank.svg)
![Reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/Fhmxyz/rubiks-cube-solver/reward.svg)

Bounty: https://make.fun/bounty/rubiks-cube-solver-01-run-20261129
