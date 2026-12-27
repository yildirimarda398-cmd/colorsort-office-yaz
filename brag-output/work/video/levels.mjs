// Board generator + BFS solver. Rules mirror game/levelGenerator.ts exactly:
// UNITS_PER_TUBE=4, canPour/pour/isComplete, complete tubes are locked (GameScreen.onTubePress).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const U = 4;
const isComplete = (t) => t.length === U && t.every((c) => c === t[0]);
const canPour = (from, to) => {
  if (from.length === 0) return false;
  if (to.length >= U) return false;
  if (to.length === 0) return true;
  return from[from.length - 1] === to[to.length - 1];
};
const pour = (from, to) => {
  const color = from[from.length - 1];
  const src = [...from];
  const dst = [...to];
  while (src.length > 0 && src[src.length - 1] === color && dst.length < U) {
    src.pop();
    dst.push(color);
  }
  return { from: src, to: dst };
};
const isWin = (tubes) => {
  const filled = tubes.filter((t) => t.length > 0);
  return filled.length > 0 && filled.every((t) => isComplete(t));
};

let seed = 123456789;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

function makeBoard(colors, emptyCount) {
  const pool = [];
  for (const c of colors) for (let i = 0; i < U; i++) pool.push(c);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const tubes = [];
  for (let t = 0; t < colors.length; t++) tubes.push(pool.slice(t * U, (t + 1) * U));
  for (let e = 0; e < emptyCount; e++) tubes.push([]);
  if (tubes.some((t) => isComplete(t))) return null;
  return tubes;
}

function solve(start) {
  const key = (tubes) => tubes.map((t) => t.join('.')).sort().join('|');
  const q = [start];
  const parent = new Map([[key(start), null]]);
  let head = 0;
  const MAX = 400000;
  while (head < q.length && q.length < MAX) {
    const cur = q[head++];
    if (isWin(cur)) {
      const moves = [];
      let s = cur;
      while (true) {
        const p = parent.get(key(s));
        if (!p) break;
        moves.push({ from: p.from, to: p.to });
        s = p.state;
      }
      moves.reverse();
      return moves;
    }
    for (let i = 0; i < cur.length; i++) {
      const src = cur[i];
      if (src.length === 0 || isComplete(src)) continue;
      const uniform = src.every((c) => c === src[0]);
      for (let j = 0; j < cur.length; j++) {
        if (i === j) continue;
        const dst = cur[j];
        if (isComplete(dst)) continue;
        if (!canPour(src, dst)) continue;
        if (dst.length === 0 && uniform) continue;
        const r = pour(src, dst);
        const next = cur.map((t, k) => (k === i ? r.from : k === j ? r.to : t));
        const k = key(next);
        if (parent.has(k)) continue;
        parent.set(k, { from: i, to: j, state: cur });
        q.push(next);
      }
    }
  }
  return null;
}

function simulate(start, moves) {
  let tubes = start.map((t) => [...t]);
  return moves.map(({ from, to }, idx) => {
    const r = pour(tubes[from], tubes[to]);
    tubes = tubes.map((t, k) => (k === from ? r.from : k === to ? r.to : t));
    return { from, to, completed: isComplete(tubes[to]) ? to : null };
  });
}

// ---------- normal board: level 12 → 5 colors, 1 extra empty ----------
function legalMoves(tubes) {
  const out = [];
  for (let i = 0; i < tubes.length; i++) {
    const src = tubes[i];
    if (src.length === 0 || isComplete(src)) continue;
    const uniform = src.every((c) => c === src[0]);
    for (let j = 0; j < tubes.length; j++) {
      if (i === j) continue;
      const dst = tubes[j];
      if (isComplete(dst)) continue;
      if (!canPour(src, dst)) continue;
      if (dst.length === 0 && uniform) continue;
      out.push([i, j]);
    }
  }
  return out;
}
const applyMove = (tubes, from, to) => {
  const r = pour(tubes[from], tubes[to]);
  return tubes.map((t, k) => (k === from ? r.from : k === to ? r.to : t));
};

// Find a 6-move prefix where completions land exactly on moves 2, 4 and 6 (1-indexed);
// the first move must go into the empty tube. The remainder must still be solvable.
function findPrefix(start, depth, path) {
  if (path.length === depth) {
    const sim = simulate(start, path);
    let tubes = start.map((t) => [...t]);
    for (const m of path) tubes = applyMove(tubes, m.from, m.to);
    return solve(tubes) ? sim : null;
  }
  const step = path.length;
  const wantComplete = step % 2 === 1;
  let tubes = start.map((t) => [...t]);
  for (const m of path) tubes = applyMove(tubes, m.from, m.to);
  for (const [i, j] of legalMoves(tubes)) {
    if (step === 0 && tubes[j].length !== 0) continue;
    const next = applyMove(tubes, i, j);
    const completes = isComplete(next[j]);
    if (completes !== wantComplete) continue;
    const res = findPrefix(start, depth, [...path, { from: i, to: j }]);
    if (res) return res;
  }
  return null;
}

function findNormal() {
  seed = 20261226;
  const colors = [0, 1, 2, 3, 4]; // red, blue, yellow, green, purple
  for (let tries = 0; tries < 4000; tries++) {
    const b = makeBoard(colors, 1);
    if (!b) continue;
    const sim = findPrefix(b, 6, []);
    if (!sim) continue;
    return { level: 12, colors, tubes: b, moves: sim, solutionLength: 6 };
  }
  throw new Error('no normal board');
}

// ---------- hard board: level 22 → 7 colors, 1 extra empty + hard-mode extra [] = 9 tubes ----------
function findHard() {
  seed = 77123;
  const colors = [0, 1, 2, 3, 4, 5, 7]; // red, blue, yellow, green, purple, pink, orange (no cyan)
  const stats = {};
  let fallback = null;
  for (let tries = 0; tries < 400; tries++) {
    const b = makeBoard(colors, 2);
    if (!b) continue;
    const sol = solve(b);
    if (!sol) { stats.none = (stats.none || 0) + 1; continue; }
    stats[sol.length] = (stats[sol.length] || 0) + 1;
    if (sol.length < 14 || sol.length > 16) continue;
    const sim = simulate(b, sol);
    if (sim[sim.length - 1].completed === null) continue;
    const completions = sim.filter((m) => m.completed !== null).length;
    const cand = { level: 22, colors, tubes: b, moves: sim, solutionLength: sol.length, tries, completions };
    if (!fallback) fallback = cand;
    const firstDst = b[sim[0].to];
    if (firstDst.length !== 0 && sol.length > 15) continue;
    if (completions < 4) continue;
    console.error('hard stats', JSON.stringify(stats));
    return cand;
  }
  console.error('hard stats', JSON.stringify(stats));
  if (!fallback) throw new Error('no hard board');
  return fallback;
}

const normal = findNormal();
const hard = findHard();

const outDir = process.argv[2] || '.';
const payload = { normal, hard };
fs.writeFileSync(path.join(outDir, 'levels.json'), JSON.stringify(payload, null, 2));

const show = (name, b) => {
  console.log(`\n== ${name} ==  level ${b.level}, solution ${b.solutionLength} moves, ${b.moves.length} animated`);
  b.tubes.forEach((t, i) => console.log(`  t${i}: [${t.join(',')}]${isComplete(t) ? ' LOCKED' : ''}`));
  b.moves.forEach((m, i) => console.log(`  ${String(i + 1).padStart(2)}. t${m.from} → t${m.to}${m.completed !== null ? '   ✔ t' + m.completed + ' complete' : ''}`));
};
show('NORMAL', normal);
show('HARD', hard);
