[![make.fun · rubiks-cube-solver-01-run-20261206](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/rayarvan77/rubiks-cube-solver-01-run-20261206/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/rayarvan77/rubiks-cube-solver-01-run-20261206/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261206?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261206)

# Rubik's Cube Solver

A from-scratch Kociemba two-phase solver in TypeScript, built for the [make.fun](https://make.fun) Rubik's Cube solver bounty. It reads ten scrambled cubes and writes a short solving move sequence for each, in the half-turn metric.

## How it works

The solver works in the cubie model (corner/edge permutation plus orientation) and searches in two phases, as Kociemba described: phase 1 drives the cube into the subgroup where all corners and edges are oriented and the slice edges sit in the middle layer; phase 2 finishes the cube inside that subgroup. Pruning tables are built at runtime from pure computation — corner twist (2,187), edge flip (2,048), slice combination (495), plus the phase-2 corner/edge coordinates — so the repository stays small and no tables are shipped.

The search is secure-then-improve in a single loop: it first finds a solution of at most 22 moves, then keeps looking for shorter ones until the node budget runs out. Every cutoff is a node count, never a clock reading, so two runs on the same set produce byte-identical output. A shared pool of 10M nodes per cube is split across the ten cubes, and cubes that finish early hand their leftover nodes to the ones still searching. Every solution is simplified (same-face moves merged, cancelling pairs dropped) and verified by replaying it on the cube model before it is written; a cube that cannot be solved still gets a valid empty answer so the set stays fully answered.

## Practice-set result

On the kit's practice set the entry scores **663,744** (all 10 cubes answered), against the house two-phase baseline's 585,405 — solutions of 18–21 moves in about 14 seconds on this machine.

## Files

- `main.ts` — entrypoint: reads `/input/<id>/cube.txt`, writes `/output/<id>/solution.txt`
- `solver.ts` — cube model, coordinates, pruning tables, and the two-phase search

Run locally with `MAKEFUN_INPUT_DIR=<input> MAKEFUN_OUTPUT_DIR=<output> node main.ts` (Node 22+, no dependencies).
