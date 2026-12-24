// Retrouve une grille 5×5 parmi des points (centres de mots ou de cases), malgré la perspective, les trous et les intrus.
const REACH = .32;   // écart toléré autour de la position attendue, en part de l'espacement

// Homographie (i, j) → image par moindres carrés, à partir de paires { i, j, x, y }.
export function fitPlane(pairs) {
  const A = Array.from({ length: 8 }, () => Array(9).fill(0));
  const add = (row, y) => { for (let a = 0; a < 8; a++) { for (let b = 0; b < 8; b++) A[a][b] += row[a] * row[b]; A[a][8] += row[a] * y } };
  const mx = pairs.reduce((t, p) => t + p.x, 0) / pairs.length, my = pairs.reduce((t, p) => t + p.y, 0) / pairs.length;
  const k = pairs.reduce((t, p) => t + Math.hypot(p.x - mx, p.y - my), 0) / pairs.length || 1;
  for (const { i, j, x, y } of pairs) {
    const u = (x - mx) / k, v = (y - my) / k;
    add([i, j, 1, 0, 0, 0, -i * u, -j * u], u); add([0, 0, 0, i, j, 1, -i * v, -j * v], v);
  }
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    if (Math.abs(A[c][c]) < 1e-9) return null;
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let q = c; q < 9; q++) A[r][q] -= f * A[c][q] }
  }
  const h = A.map((r, i) => r[8] / r[i]);
  return (i, j) => { const w = h[6] * i + h[7] * j + 1; return { x: (h[0] * i + h[1] * j + h[2]) / w * k + mx, y: (h[3] * i + h[4] * j + h[5]) / w * k + my } };
}

const gap = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const nearest = (points, q, reach, skip) => {
  let best = null, d = reach;
  for (const p of points) if (!skip?.has(p)) { const e = gap(p, q); if (e < d) { d = e; best = p } }
  return best;
};

// Étend la grille de proche en proche depuis un point et deux pas (droite, bas).
function grow(points, seed, right, down) {
  const cells = new Map([["0,0", { i: 0, j: 0, p: seed, right, down }]]), used = new Set([seed]), queue = [cells.get("0,0")];
  while (queue.length) {
    const c = queue.shift();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const i = c.i + di, j = c.j + dj;
      if (Math.abs(i) > 4 || Math.abs(j) > 4 || cells.has(i + "," + j)) continue;
      const step = di ? c.right : c.down, n = di + dj;
      const p = nearest(points, { x: c.p.x + n * step.x, y: c.p.y + n * step.y }, REACH * Math.min(Math.hypot(c.right.x, c.right.y), Math.hypot(c.down.x, c.down.y)), used);
      if (!p) continue;
      const seen = { x: (p.x - c.p.x) / n, y: (p.y - c.p.y) / n }, mix = { x: (step.x + seen.x) / 2, y: (step.y + seen.y) / 2 };
      const cell = { i, j, p, right: di ? mix : c.right, down: di ? c.down : mix };
      cells.set(i + "," + j, cell); used.add(p); queue.push(cell);
    }
  }
  return [...cells.values()].map(({ i, j, p }) => ({ i, j, x: p.x, y: p.y, p }));
}

// Fenêtre 5×5 la mieux remplie. `sure` : ses quatre bords contiennent chacun au moins un point, elle ne peut donc pas glisser.
function window5(points, at) {
  const hit = new Map();
  for (let j = -5; j <= 9; j++) for (let i = -5; i <= 9; i++) {
    const q = at(i, j), reach = REACH * Math.min(gap(q, at(i + 1, j)), gap(q, at(i, j + 1)));
    const p = nearest(points, q, reach);
    if (p) hit.set(i + "," + j, { p, fit: 1 - (gap(p, q) / reach) ** 2 });
  }
  let best = null;
  for (let t = -5; t <= 5; t++) for (let l = -5; l <= 5; l++) {
    const found = Array.from({ length: 25 }, (_, k) => hit.get(`${l + k % 5},${t + Math.floor(k / 5)}`)), count = found.filter(Boolean).length;
    if (best && count < best.count) continue;
    const fit = found.reduce((s, h) => s + (h?.fit ?? 0), 0);
    if (best && count === best.count && fit <= best.fit) continue;
    const side = f => found.some((h, k) => h && f(k));
    best = { l, t, cells: found.map(h => h?.p ?? null), count, fit, sure: side(k => k < 5) && side(k => k >= 20) && side(k => k % 5 === 0) && side(k => k % 5 === 4) };
  }
  // Une bonne grille explique les points qu'elle recouvre ; une grille de biais en laisse beaucoup de côté.
  const { l, t, cells } = best, box = [at(l - .4, t - .4), at(l + 4.4, t - .4), at(l + 4.4, t + 4.4), at(l - .4, t + 4.4)];
  const inside = q => box.every((a, k) => { const b = box[(k + 1) % 4]; return (b.x - a.x) * (q.y - a.y) - (b.y - a.y) * (q.x - a.x) > 0 });
  const left = points.reduce((n, q) => n + (inside(q) && !cells.includes(q) ? q.weight ?? 1 : 0), 0);
  return { ...best, score: best.fit + (best.sure ? 2 : 0) - .7 * left };
}

export function findLattice(points, least) {
  let best = null;
  const steps = (p, ok) => points.filter(q => q !== p).map(q => ({ x: q.x - p.x, y: q.y - p.y })).filter(ok).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y)).slice(0, 3);
  for (const seed of points) {
    const rights = steps(seed, v => v.x > 0 && Math.abs(v.y) < .6 * v.x), downs = steps(seed, v => v.y > 0 && Math.abs(v.x) < .6 * v.y);
    for (const right of rights) for (const down of downs) {
      const ratio = Math.hypot(right.x, right.y) / Math.hypot(down.x, down.y);
      const lean = Math.abs(right.x * down.x + right.y * down.y) / (Math.hypot(right.x, right.y) * Math.hypot(down.x, down.y));
      if (ratio < .6 || ratio > 2.6 || lean > .35) continue;
      const pairs = grow(points, seed, right, down);
      if (pairs.length < least) continue;
      const at = fitPlane(pairs), win = at && window5(points, at);
      if (!win || win.count < least || (best && win.score <= best.score)) continue;
      const fit = fitPlane(win.cells.flatMap((p, k) => p ? [{ i: k % 5, j: Math.floor(k / 5), x: p.x, y: p.y }] : []));
      if (fit) best = { at: fit, cells: win.cells, count: win.count, sure: win.sure, score: win.score };
    }
    if (best?.score > 25) break;
  }
  return best && best.score > best.count / 2 ? best : null;
}
