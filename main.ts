// Rubik's Cube solver entrypoint: reads every /input/<id>/cube.txt and
// writes /output/<id>/solution.txt. Node 22 type-stripping: TypeScript
// erasable syntax only, Node built-ins only, no network, no clock, no
// randomness. All work is budgeted by node counts, so two runs on the
// same set produce byte-identical output. The ten cubes share one node
// pool: a cube that finishes early hands its leftover nodes to the
// cubes that still need them, which is why the per-cube budget below
// is recomputed from the remaining pool on every cube.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fromFacelets, buildTables, Searcher, solveCube, movesToString } from './solver.ts';

const IN_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Node budget: 10M nodes per cube, shared as one pool so cubes that finish
// early (best length 14 or the search completing) hand their leftover
// nodes to the cubes that still need them. A cube never gets less than
// 3M nodes while the pool allows it: the hardest first solution on the
// practice set needed ~2.6M nodes.
const NODES_PER_CUBE = 10000000;
const NODES_MIN_CUBE = 3000000;

const tables = buildTables();
const searcher = new Searcher(tables);

const ids = readdirSync(IN_DIR).sort();
let pool = NODES_PER_CUBE * ids.length;
let remaining = ids.length;
for (const id of ids) {
  let moves: number[] = [];
  try {
    const raw = readFileSync(join(IN_DIR, id, 'cube.txt'), 'utf8').trim();
    const cube = fromFacelets(raw);
    if (cube !== null) {
      // Fair share of what is left; never less than the minimum while
      // the pool can still afford it, so a hard cube can always reach
      // its first solution.
      let budget = Math.floor(pool / remaining);
      if (budget < NODES_MIN_CUBE && pool >= NODES_MIN_CUBE) budget = Math.min(NODES_MIN_CUBE, pool);
      if (budget < 1) budget = 1;
      const out = solveCube(cube, searcher, budget);
      pool -= out.spent;
      if (pool < 0) pool = 0;
      moves = out.moves;
    }
  } catch {
    moves = [];
  }
  remaining--;
  mkdirSync(join(OUT_DIR, id), { recursive: true });
  writeFileSync(join(OUT_DIR, id, 'solution.txt'), movesToString(moves) + '\n');
}
