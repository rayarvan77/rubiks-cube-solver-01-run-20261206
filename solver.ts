// Rubik's Cube solver — Kociemba two-phase, written from scratch.
// From the published two-phase algorithm (Kociemba 1992) and the cube model
// defined by the competition kit (facelet order U,R,F,D,L,B; 18 moves).
// No code is copied from any existing solver. Deterministic: every cutoff
// is a node count, never a clock, never random, never environment.

export const FACES = 'URFDLB';
export const MOVE_NAMES = ['U', "U2", "U'", 'R', 'R2', "R'", 'F', 'F2', "F'",
  'D', 'D2', "D'", 'L', 'L2', "L'", 'B', 'B2', "B'"];

// The six face turns as cubie permutations and orientation changes
// (the kit's cube model: corners URF UFL ULB UBR DFR DLF DBL DRB,
// edges UR UF UL UB DR DF DL DB FR FL BL BR).
const CP = [
  [3, 0, 1, 2, 4, 5, 6, 7],
  [4, 1, 2, 0, 7, 5, 6, 3],
  [1, 5, 2, 3, 0, 4, 6, 7],
  [0, 1, 2, 3, 5, 6, 7, 4],
  [0, 2, 6, 3, 4, 1, 5, 7],
  [0, 1, 3, 7, 4, 5, 2, 6],
];
const CO = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [2, 0, 0, 1, 1, 0, 0, 2],
  [1, 2, 0, 0, 2, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 2, 0, 0, 2, 1, 0],
  [0, 0, 1, 2, 0, 0, 2, 1],
];
const EP = [
  [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
  [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
  [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
  [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
  [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
  [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
];
const EO = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
];

// Facelet positions (0-based indices into the 54-letter string) of each
// corner's three stickers and each edge's two stickers.
const CORNER_FACELET = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const EDGE_FACELET = [
  [5, 10], [7, 19], [3, 37], [1, 46],
  [32, 16], [28, 25], [30, 43], [34, 52],
  [23, 12], [21, 41], [50, 39], [48, 14],
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];
const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

// A cube in cubie form: cp/co (8 corners), ep/eo (12 edges).
export class Cube {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
  constructor() {
    this.cp = [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }
  clone(): Cube {
    const c = new Cube();
    c.cp = this.cp.slice(); c.co = this.co.slice();
    c.ep = this.ep.slice(); c.eo = this.eo.slice();
    return c;
  }
  // One clockwise quarter turn of face f (0=U .. 5=B).
  turnFace(f: number): Cube {
    const cp = this.cp; const co = this.co; const ep = this.ep; const eo = this.eo;
    const ncp = new Array(8); const nco = new Array(8);
    const nep = new Array(12); const neo = new Array(12);
    const p = CP[f]; const q = CO[f]; const r = EP[f]; const s = EO[f];
    for (let to = 0; to < 8; to++) { ncp[to] = cp[p[to]]; nco[to] = (co[p[to]] + q[to]) % 3; }
    for (let to = 0; to < 12; to++) { nep[to] = ep[r[to]]; neo[to] = (eo[r[to]] + s[to]) % 2; }
    this.cp = ncp; this.co = nco; this.ep = nep; this.eo = neo;
    return this;
  }
  // Move number m = face*3 + power (0 quarter, 1 half, 2 counter-quarter).
  turn(m: number): Cube {
    const f = (m / 3) | 0;
    const n = (m % 3) + 1;
    for (let k = 0; k < n; k++) this.turnFace(f);
    return this;
  }
  apply(moves: number[]): Cube {
    for (const m of moves) this.turn(m);
    return this;
  }
  isSolved(): boolean {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }
  toFacelets(): string {
    const out = new Array(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++) for (let n = 0; n < 3; n++)
      out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_COLOR[this.cp[i]][n];
    for (let i = 0; i < 12; i++) for (let n = 0; n < 2; n++)
      out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_COLOR[this.ep[i]][n];
    return out.join('');
  }
  // Parity of the corner permutation (0 even, 1 odd). Equals edge parity.
  parity(): number {
    let inv = 0;
    for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++)
      if (this.cp[i] > this.cp[j]) inv++;
    return inv % 2;
  }
}

// The cube a 54-letter facelet string names, or null when it names none.
export function fromFacelets(s: string): Cube | null {
  if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
  for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
  const c = new Cube();
  const seenC = new Array(8).fill(false);
  for (let i = 0; i < 8; i++) {
    let ori = 0;
    while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
    if (ori === 3) return null;
    const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
    const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
    let j = -1;
    for (let k = 0; k < 8; k++) {
      const cc = CORNER_COLOR[k];
      if (cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2) { j = k; break; }
    }
    if (j < 0 || seenC[j]) return null;
    seenC[j] = true;
    c.cp[i] = j;
    c.co[i] = ori;
  }
  const seenE = new Array(12).fill(false);
  for (let i = 0; i < 12; i++) {
    const a = s[EDGE_FACELET[i][0]];
    const b = s[EDGE_FACELET[i][1]];
    let j = -1; let o = 0;
    for (let k = 0; k < 12; k++) {
      const ec = EDGE_COLOR[k];
      if (ec[0] === a && ec[1] === b) { j = k; o = 0; break; }
      if (ec[0] === b && ec[1] === a) { j = k; o = 1; break; }
    }
    if (j < 0 || seenE[j]) return null;
    seenE[j] = true;
    c.ep[i] = j;
    c.eo[i] = o;
  }
  if (c.toFacelets() !== s) return null;
  return c;
}

export function parseMoveToken(tok: string): number {
  const m = /^([URFDLB])([2']?)$/.exec(tok);
  if (m === null) return -1;
  return FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2);
}

export function solvedCube(): Cube {
  return fromFacelets(SOLVED) as Cube;
}

// ---- coordinates ----
// twist: base-3 number of co[0..6] (co[7] follows from sum%3==0). 2187.
// flip: bits eo[0..10] (eo[11] follows from sum%2==0). 2048.
// slice (FRtoBR): comb-rank of the 4 slice-edge slots x24 + perm-rank of
//   the slice edges in slot order. 11880.
// urf (URFtoDLF): positions of corners 0..5 among the 8 slots. 20160.
// urtoul: positions of edges 0..2 among the 12 slots. 1320.
// ubtodf: positions of edges 3..5 among the 12 slots. 1320.
// urd (URtoDF): positions of edges 0..5 among the 8 non-slice slots;
//   only defined when slice==0 (phase 2). 20160.
// parity: corner permutation parity. 2.

function encodeTwist(c: Cube): number {
  let t = 0;
  for (let i = 0; i < 7; i++) t = t * 3 + c.co[i];
  return t;
}
function decodeTwist(t: number): number[] {
  const co = new Array(8).fill(0);
  let s = 0;
  for (let i = 6; i >= 0; i--) { co[i] = t % 3; s += co[i]; t = (t / 3) | 0; }
  co[7] = (3 - (s % 3)) % 3;
  return co;
}
function encodeFlip(c: Cube): number {
  let f = 0;
  for (let i = 0; i < 11; i++) f = f * 2 + c.eo[i];
  return f;
}
function decodeFlip(f: number): number[] {
  const eo = new Array(12).fill(0);
  let s = 0;
  for (let i = 10; i >= 0; i--) { eo[i] = (f >> (10 - i)) & 1; s += eo[i]; }
  eo[11] = s % 2;
  return eo;
}
const SLICE_EDGES = [8, 9, 10, 11];
// Solved slice (edges 8..11 at slots 8..11) has comb-rank 494, so the
// coordinate is (494 - comb) * 24 + perm: solved == 0, as the search needs.
function encodeSlice(c: Cube): number {
  const slots: number[] = []; const seq: number[] = [];
  for (let s = 0; s < 12; s++) if (c.ep[s] >= 8) { slots.push(s); seq.push(c.ep[s]); }
  return (494 - combRank(slots)) * 24 + permRank(seq, SLICE_EDGES);
}
function decodeSlice(v: number): number[] {
  const perm = v % 24; const comb = 494 - ((v / 24) | 0);
  const slots = combUnrank(comb, 4);
  const seq = permUnrank(perm, SLICE_EDGES);
  const ep = new Array(12).fill(-1);
  for (let i = 0; i < 4; i++) ep[slots[i]] = seq[i];
  let e = 0;
  for (let s = 0; s < 12; s++) if (ep[s] < 0) ep[s] = e++;
  return ep;
}
function encodeUrf(c: Cube): number {
  const pos: number[] = new Array(6);
  for (let i = 0; i < 6; i++) pos[i] = c.cp.indexOf(i);
  return posRank(pos, 8);
}
function decodeUrf(v: number): number[] {
  const pos = posUnrank(v, 6, 8);
  const cp = new Array(8).fill(-1);
  for (let i = 0; i < 6; i++) cp[pos[i]] = i;
  let e = 6;
  for (let s = 0; s < 8; s++) if (cp[s] < 0) cp[s] = e++;
  return cp;
}
function encodeUrtoul(c: Cube): number {
  const pos: number[] = new Array(3);
  for (let i = 0; i < 3; i++) pos[i] = c.ep.indexOf(i);
  return posRank(pos, 12);
}
function decodeUrtoul(v: number): number[] {
  const pos = posUnrank(v, 3, 12);
  const ep = new Array(12).fill(-1);
  for (let i = 0; i < 3; i++) ep[pos[i]] = i;
  let e = 3;
  for (let s = 0; s < 12; s++) if (ep[s] < 0) ep[s] = e++;
  return ep;
}
function encodeUbtodf(c: Cube): number {
  const pos: number[] = new Array(3);
  for (let i = 0; i < 3; i++) pos[i] = c.ep.indexOf(3 + i);
  return posRank(pos, 12);
}
function decodeUbtodf(v: number): number[] {
  const pos = posUnrank(v, 3, 12);
  const ep = new Array(12).fill(-1);
  for (let i = 0; i < 3; i++) ep[pos[i]] = 3 + i;
  const rest = [0, 1, 2, 6, 7, 8, 9, 10, 11];
  let k = 0;
  for (let s = 0; s < 12; s++) if (ep[s] < 0) ep[s] = rest[k++];
  return ep;
}
function encodeUrd(c: Cube): number {
  const pos: number[] = new Array(6);
  for (let i = 0; i < 6; i++) pos[i] = c.ep.indexOf(i);
  return posRank(pos, 8);
}
function decodeUrd(v: number): number[] {
  const pos = posUnrank(v, 6, 8);
  const ep = new Array(12).fill(-1);
  for (let i = 0; i < 6; i++) ep[pos[i]] = i;
  let e = 6;
  for (let s = 0; s < 8; s++) if (ep[s] < 0) ep[s] = e++;
  for (let s = 8; s < 12; s++) ep[s] = s;
  return ep;
}
// URtoDF from the two 3-edge coordinates (valid when slice==0).
export function urdFromUlDf(urtoul: number, ubtodf: number): number {
  const p1 = posUnrank(urtoul, 3, 12);
  const p2 = posUnrank(ubtodf, 3, 12);
  return posRank([p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]], 8);
}

export interface Coords { twist: number; flip: number; slice: number; urf: number; urtoul: number; ubtodf: number; par: number; }
export function coordsOf(c: Cube): Coords {
  return {
    twist: encodeTwist(c), flip: encodeFlip(c), slice: encodeSlice(c),
    urf: encodeUrf(c), urtoul: encodeUrtoul(c), ubtodf: encodeUbtodf(c),
    par: c.parity(),
  };
}

// ---- move tables (built once at runtime, pure computation) ----

export interface Tables {
  twistMove: Int32Array; flipMove: Int32Array; sliceMove: Int32Array;
  urfMove: Int32Array; urtoulMove: Int32Array; ubtodfMove: Int32Array;
  urdMove: Int32Array; parityMove: Int32Array;
  twistPrun: Uint8Array; flipPrun: Uint8Array; slicePrun: Uint8Array;
  // Combination-based phase-1 pruning tables. The slice COMBINATION
  // (which 4 of 12 slots hold slice edges, 495 values, 0 = in the slice)
  // is what defines the subgroup; the permutation within the slice is
  // phase 2's job, so the tables target (comb=0, flip=0) / (comb=0, twist=0).
  sliceCombMove: Int32Array;
  sliceCombPrun: Uint8Array;
  combFlipPrun: Uint8Array; combTwistPrun: Uint8Array;
  // Phase-2 slice-permutation pruning (24 values, phase-2 moves only).
  slicePermPrun: Uint8Array;
  urfParPrun: Uint8Array; urdParPrun: Uint8Array;
}

function buildMoveTable(count: number, rep: (v: number) => Cube, enc: (c: Cube) => number): Int32Array {
  const t = new Int32Array(count * 18);
  for (let v = 0; v < count; v++) {
    const base = rep(v);
    for (let f = 0; f < 6; f++) {
      const c = base.clone();
      for (let p = 0; p < 3; p++) {
        c.turnFace(f);
        t[v * 18 + f * 3 + p] = enc(c);
      }
    }
  }
  return t;
}
function cubeWith(co: number[] | null, ep: number[] | null, cp: number[] | null, eo: number[] | null): Cube {
  const c = new Cube();
  if (co) c.co = co.slice();
  if (ep) c.ep = ep.slice();
  if (cp) c.cp = cp.slice();
  if (eo) c.eo = eo.slice();
  return c;
}

// BFS pruning table over a coordinate pair. `decode(s, out)` splits a state
// into its two coordinates (reusing `out`, no allocation); `next(a, b, m)`
// gives the successor state. `moves` is the move list, `n` the state count.
function bfsPrun(n: number, moves: number[], decode: (s: number, out: number[]) => void,
  next: (a: number, b: number, m: number) => number, queue: Int32Array): Uint8Array {
  const prun = new Uint8Array(n).fill(255);
  prun[0] = 0;
  queue[0] = 0;
  let head = 0; let tail = 1;
  let depth = 0;
  const d = [0, 0];
  while (head < tail) {
    const levelEnd = tail;
    depth++;
    while (head < levelEnd) {
      const s = queue[head++];
      decode(s, d);
      const a = d[0]; const b = d[1];
      for (let k = 0; k < moves.length; k++) {
        const ns = next(a, b, moves[k]);
        if (prun[ns] === 255) { prun[ns] = depth; queue[tail++] = ns; }
      }
    }
    if (depth > 30) break; // safety; real depths stay far below
  }
  return prun;
}

const ALL_MOVES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
// Phase-2 moves: U U2 U' D D2 D' R2 F2 L2 B2.
const P2_MOVES = [0, 1, 2, 9, 10, 11, 4, 7, 13, 16];

export function buildTables(): Tables {
  const twistMove = buildMoveTable(2187, (v) => cubeWith(decodeTwist(v), null, null, null), encodeTwist);
  const flipMove = buildMoveTable(2048, (v) => cubeWith(null, null, null, decodeFlip(v)), encodeFlip);
  const sliceMove = buildMoveTable(11880, (v) => cubeWith(null, decodeSlice(v), null, null), encodeSlice);
  const urfMove = buildMoveTable(20160, (v) => cubeWith(null, null, decodeUrf(v), null), encodeUrf);
  const urtoulMove = buildMoveTable(1320, (v) => cubeWith(null, decodeUrtoul(v), null, null), encodeUrtoul);
  const ubtodfMove = buildMoveTable(1320, (v) => cubeWith(null, decodeUbtodf(v), null, null), encodeUbtodf);
  const urdMove = new Int32Array(20160 * 18);
  for (let v = 0; v < 20160; v++) {
    const base = cubeWith(null, decodeUrd(v), null, null);
    for (const m of P2_MOVES) {
      const c = base.clone();
      c.turn(m);
      urdMove[v * 18 + m] = encodeUrd(c);
    }
  }
  const parityMove = new Int32Array(2 * 18);
  for (let p = 0; p < 2; p++) {
    const base = new Cube();
    if (p === 1) base.cp = [1, 0, 2, 3, 4, 5, 6, 7];
    for (let f = 0; f < 6; f++) {
      const c = base.clone();
      for (let pw = 0; pw < 3; pw++) { c.turnFace(f); parityMove[p * 18 + f * 3 + pw] = c.parity(); }
    }
  }
  // Single-coordinate pruning tables (cheap BFS).
  const qSmall = new Int32Array(11880);
  const twistPrun = bfsPrun(2187, ALL_MOVES, (s, o) => { o[0] = s; o[1] = 0; },
    (a, _b, m) => twistMove[a * 18 + m], qSmall);
  const flipPrun = bfsPrun(2048, ALL_MOVES, (s, o) => { o[0] = s; o[1] = 0; },
    (a, _b, m) => flipMove[a * 18 + m], qSmall);
  const slicePrun = bfsPrun(11880, ALL_MOVES, (s, o) => { o[0] = s; o[1] = 0; },
    (a, _b, m) => sliceMove[a * 18 + m], qSmall);
  // Phase-2 pruning tables: (coord, parity) BFS over phase-2 moves.
  const qP2 = new Int32Array(40320);
  const urfParPrun = bfsPrun(40320, P2_MOVES, (s, o) => { o[0] = s >> 1; o[1] = s & 1; },
    (a, b, m) => urfMove[a * 18 + m] * 2 + parityMove[b * 18 + m], qP2);
  const urdParPrun = bfsPrun(40320, P2_MOVES, (s, o) => { o[0] = s >> 1; o[1] = s & 1; },
    (a, b, m) => urdMove[a * 18 + m] * 2 + parityMove[b * 18 + m], qP2);
  // Slice-combination move table: the combination after a move depends
  // only on the old combination (a move permutes slots). comb 0 = slice
  // edges in the slice. Representative slice value for comb c is c*24.
  const sliceCombMove = new Int32Array(495 * 18);
  for (let c = 0; c < 495; c++) {
    for (let m = 0; m < 18; m++) sliceCombMove[c * 18 + m] = (sliceMove[c * 24 * 18 + m] / 24) | 0;
  }
  const sliceCombPrun = bfsPrun(495, ALL_MOVES, (s, o) => { o[0] = s; o[1] = 0; },
    (a, _b, m) => sliceCombMove[a * 18 + m], qSmall);
  // Combination-based phase-1 pruning tables (about 1M states each).
  const qComb = new Int32Array(495 * 2187);
  const combFlipPrun = bfsPrun(495 * 2048, ALL_MOVES, (s, o) => { o[0] = (s / 2048) | 0; o[1] = s % 2048; },
    (a, b, m) => sliceCombMove[a * 18 + m] * 2048 + flipMove[b * 18 + m], qComb);
  const combTwistPrun = bfsPrun(495 * 2187, ALL_MOVES, (s, o) => { o[0] = (s / 2187) | 0; o[1] = s % 2187; },
    (a, b, m) => sliceCombMove[a * 18 + m] * 2187 + twistMove[b * 18 + m], qComb);
  // Phase-2 slice-permutation pruning: 24 states, phase-2 moves only.
  // In phase 2 the full slice coordinate stays 0..23 (it IS the permutation).
  const slicePermPrun = bfsPrun(24, P2_MOVES, (s, o) => { o[0] = s; o[1] = 0; },
    (a, _b, m) => sliceMove[a * 18 + m], new Int32Array(24));
  return {
    twistMove, flipMove, sliceMove, urfMove, urtoulMove, ubtodfMove, urdMove, parityMove,
    twistPrun, flipPrun, slicePrun, sliceCombMove, sliceCombPrun,
    combFlipPrun, combTwistPrun, slicePermPrun, urfParPrun, urdParPrun,
  };
}

const C: number[][] = [];
for (let n = 0; n <= 12; n++) {
  C.push(new Array(13).fill(0));
  C[n][0] = 1;
  for (let k = 1; k <= n; k++) C[n][k] = C[n - 1][k - 1] + C[n - 1][k];
}
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040];

// Rank of sorted positions q0<q1<...<q_{k-1} (from n slots): sum C(q_i, i+1).
function combRank(q: number[]): number {
  let r = 0;
  for (let i = 0; i < q.length; i++) r += C[q[i]][i + 1];
  return r;
}
// Inverse of combRank for k positions out of n slots.
function combUnrank(rank: number, k: number): number[] {
  const q: number[] = new Array(k);
  let r = rank;
  for (let i = k - 1; i >= 0; i--) {
    let v = i;
    while (C[v + 1][i + 1] <= r) v++;
    q[i] = v;
    r -= C[v][i + 1];
  }
  return q;
}
// Rank of a sequence that is a permutation of a known sorted set:
// sum over i of (# remaining smaller elements) * (n-1-i)!.
function permRank(seq: number[], set: number[]): number {
  const rest = set.slice();
  let r = 0;
  for (let i = 0; i < seq.length; i++) {
    const idx = rest.indexOf(seq[i]);
    r += idx * FACT[seq.length - 1 - i];
    rest.splice(idx, 1);
  }
  return r;
}
function permUnrank(rank: number, set: number[]): number[] {
  const rest = set.slice();
  const out: number[] = new Array(set.length);
  let r = rank;
  for (let i = 0; i < set.length; i++) {
    const f = FACT[set.length - 1 - i];
    const idx = (r / f) | 0;
    out[i] = rest[idx];
    rest.splice(idx, 1);
    r -= idx * f;
  }
  return out;
}
// Rank of the positions of k tracked pieces among n slots (partial
// permutation): a_i = rank of pos[i] among slots not used before.
function posRank(pos: number[], n: number): number {
  const avail: number[] = [];
  for (let i = 0; i < n; i++) avail.push(i);
  let r = 0;
  for (let i = 0; i < pos.length; i++) {
    const idx = avail.indexOf(pos[i]);
    r = r * (n - i) + idx;
    avail.splice(idx, 1);
  }
  return r;
}
function posUnrank(rank: number, k: number, n: number): number[] {
  const avail: number[] = [];
  for (let i = 0; i < n; i++) avail.push(i);
  const pos: number[] = new Array(k);
  let rr = rank;
  const digits: number[] = new Array(k);
  for (let i = k - 1; i >= 0; i--) {
    const base = n - i;
    digits[i] = rr % base;
    rr = (rr / base) | 0;
  }
  for (let i = 0; i < k; i++) pos[i] = avail.splice(digits[i], 1)[0];
  return pos;
}

// ---- search ----
// Move-order pruning: no same face twice in a row; opposite faces only in
// the order U D, R L, F B (opposite faces commute, so one order suffices).
const OPP = [3, 4, 5, 0, 1, 2];

export interface CubeOutcome { moves: number[]; spent: number; found: boolean; }

export class Searcher {
  t: Tables;
  spent = 0;
  budget = 0;
  best: number[] | null = null;
  bestLen = 23;
  aborted = false;
  constructor(t: Tables) { this.t = t; }

  // One pass: best solution of length <= maxLen, or null. Node budget
  // caps the work; `spent` counts every node visited in both phases.
  solve(cube: Cube, budget: number, maxLen: number): number[] | null {
    this.spent = 0;
    this.budget = budget;
    this.best = null;
    this.bestLen = maxLen + 1;
    this.aborted = false;
    if (cube.isSolved()) { this.best = []; this.bestLen = 0; return []; }
    const start = coordsOf(cube);
    for (let d1 = 0; d1 <= 12 && d1 < this.bestLen && this.bestLen > 14; d1++) {
      this.phase1Level(start, d1);
      if (this.aborted) break;
    }
    return this.best;
  }

  private phase1Level(start: Coords, d1: number): void {
    const t = this.t;
    const n = d1 + 1;
    const tw = new Int32Array(n); const fl = new Int32Array(n); const sl = new Int32Array(n);
    const ur = new Int32Array(n); const ul = new Int32Array(n); const ub = new Int32Array(n);
    const pa = new Int32Array(n);
    const mv = new Int32Array(n); const nxt = new Int32Array(n); const pf = new Int32Array(n);
    tw[0] = start.twist; fl[0] = start.flip; sl[0] = start.slice;
    ur[0] = start.urf; ul[0] = start.urtoul; ub[0] = start.ubtodf;
    pa[0] = start.par;
    pf[0] = -1; nxt[0] = 0;
    let d = 0;
    while (d >= 0) {
      if (this.spent >= this.budget || this.bestLen <= 14) return;
      if (d === d1) {
        if (tw[d] === 0 && fl[d] === 0 && sl[d] < 24) {
          this.tryPhase2(ur[d], ul[d], ub[d], pa[d], sl[d], mv, d1);
          if (this.aborted) return;
        }
        d--;
        continue;
      }
      if (nxt[d] < 18) {
        const m = nxt[d]++;
        const g = (m / 3) | 0;
        const prev = pf[d];
        if (prev === g) continue;
        if (prev >= 0 && OPP[prev] === g && g < prev) continue;
        const nt = t.twistMove[tw[d] * 18 + m];
        const nf = t.flipMove[fl[d] * 18 + m];
        const ns = t.sliceMove[sl[d] * 18 + m];
        const rem = d1 - d - 1;
        const nsc = (ns / 24) | 0; // slice combination (0 = in the slice)
        if (t.combFlipPrun[nsc * 2048 + nf] > rem) continue;
        if (t.combTwistPrun[nsc * 2187 + nt] > rem) continue;
        const nur = t.urfMove[ur[d] * 18 + m];
        const nul = t.urtoulMove[ul[d] * 18 + m];
        const nub = t.ubtodfMove[ub[d] * 18 + m];
        const npa = t.parityMove[pa[d] * 18 + m];
        this.spent++;
        d++;
        tw[d] = nt; fl[d] = nf; sl[d] = ns; ur[d] = nur; ul[d] = nul; ub[d] = nub; pa[d] = npa;
        mv[d - 1] = m; pf[d] = g; nxt[d] = 0;
      } else {
        d--;
      }
    }
  }

  private tryPhase2(urf0: number, ul0: number, ub0: number, par0: number, slice0: number, p1mv: Int32Array, d1: number): void {
    const urd0 = urdFromUlDf(ul0, ub0);
    const h2 = Math.max(this.t.urfParPrun[urf0 * 2 + par0], this.t.urdParPrun[urd0 * 2 + par0],
      this.t.slicePermPrun[slice0]);
    const maxD2 = this.bestLen - d1 - 1;
    if (h2 > maxD2) return;
    for (let d2 = h2; d2 <= maxD2; d2++) {
      if (this.phase2(urf0, urd0, par0, slice0, d2, p1mv, d1)) return;
      if (this.aborted) return;
    }
  }

  // IDA* inside the subgroup for exactly d2 moves. Returns true on success.
  private phase2(urf0: number, urd0: number, par0: number, slice0: number, d2: number, p1mv: Int32Array, d1: number): boolean {
    const t = this.t;
    const n = d2 + 1;
    const urf = new Int32Array(n); const urd = new Int32Array(n); const par = new Int32Array(n);
    const sl = new Int32Array(n);
    const mv = new Int32Array(n); const nxt = new Int32Array(n); const pf = new Int32Array(n);
    urf[0] = urf0; urd[0] = urd0; par[0] = par0; sl[0] = slice0; pf[0] = -1; nxt[0] = 0;
    let d = 0;
    while (d >= 0) {
      if (this.spent >= this.budget) { this.aborted = true; return false; }
      if (d === d2) {
        if (urf[d] === 0 && urd[d] === 0 && par[d] === 0 && sl[d] === 0) {
          const sol: number[] = [];
          for (let i = 0; i < d1; i++) sol.push(p1mv[i]);
          for (let i = 0; i < d2; i++) sol.push(mv[i]);
          this.best = sol;
          this.bestLen = d1 + d2;
          return true;
        }
        d--;
        continue;
      }
      if (nxt[d] < 10) {
        const m = P2_MOVES[nxt[d]++];
        const g = (m / 3) | 0;
        const prev = pf[d];
        if (prev === g) continue;
        if (prev >= 0 && OPP[prev] === g && g < prev) continue;
        const nu = t.urfMove[urf[d] * 18 + m];
        const nd = t.urdMove[urd[d] * 18 + m];
        const np = t.parityMove[par[d] * 18 + m];
        const nsl = t.sliceMove[sl[d] * 18 + m];
        const rem = d2 - d - 1;
        if (t.urfParPrun[nu * 2 + np] > rem) continue;
        if (t.urdParPrun[nd * 2 + np] > rem) continue;
        if (t.slicePermPrun[nsl] > rem) continue;
        this.spent++;
        d++;
        urf[d] = nu; urd[d] = nd; par[d] = np; sl[d] = nsl;
        mv[d - 1] = m; pf[d] = g; nxt[d] = 0;
      } else {
        d--;
      }
    }
    return false;
  }
}

// Combine consecutive same-face moves; drop cancelling pairs.
export function simplify(moves: number[]): number[] {
  const out: number[] = [];
  for (const m of moves) {
    const f = (m / 3) | 0;
    const top = out.length > 0 ? out[out.length - 1] : -1;
    if (top >= 0 && ((top / 3) | 0) === f) {
      const total = (top % 3) + (m % 3) + 2; // quarter turns
      out.pop();
      const r = total % 4;
      if (r !== 0) out.push(f * 3 + (r - 1));
    } else {
      out.push(m);
    }
  }
  return out;
}

export function movesToString(moves: number[]): string {
  return moves.map((m) => MOVE_NAMES[m]).join(' ');
}

// Solve one cube: first pass capped at 22 moves, and if that finds nothing,
// one retry with a doubled budget and a 30-move cap. The returned moves are
// simplified and replay-verified; on any failure the answer is empty (a
// valid, answered, zero-point solution) so the instance stays answered.
export function solveCube(cube: Cube, searcher: Searcher, budget: number): CubeOutcome {
  let sol = searcher.solve(cube, budget, 22);
  let spent = searcher.spent;
  if (sol === null) {
    sol = searcher.solve(cube, budget * 2, 30);
    spent += searcher.spent;
  }
  if (sol === null) return { moves: [], spent, found: false };
  const simple = simplify(sol);
  if (!cube.clone().apply(simple).isSolved()) return { moves: [], spent, found: false };
  return { moves: simple, spent, found: true };
}
