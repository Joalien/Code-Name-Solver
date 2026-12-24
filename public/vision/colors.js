import { findLattice } from "./lattice.js";
import { patches } from "./patches.js";
import { quadImage, shrink } from "./warp.js";

const SQUARE = { wide: [.55, 1.8], area: [.0006, .04] };
const median = list => list.sort((a, b) => a - b)[list.length >> 1];

export function cellColor(photo, quad) {
  const { data } = quadImage(photo, quad, 24, 24, .22), ch = [[], [], []];
  for (let i = 0; i < data.length; i += 4) for (let k = 0; k < 3; k++) ch[k].push(data[i + k]);
  return ch.map(median);
}

// Classe les 25 cases entre elles plutôt que sur des teintes absolues, que l'éclairage déplace.
// La carte-clé contient toujours 1 noir, 7 neutres, 9 cases d'une équipe et 8 de l'autre.
export function classifyColors(cells) {
  const all = cells.map(([r, g, b], i) => ({ i, light: Math.max(r, g, b), blue: Math.log((b + 8) / (r + 8)), red: Math.log((r + 8) / (g + 8)) }));
  const byLight = [...all].sort((a, b) => a.light - b.light);
  const rest = byLight.slice(1).sort((a, b) => b.blue - a.blue);
  const split = blues => {
    const others = rest.slice(blues).sort((a, b) => b.red - a.red), reds = 17 - blues;
    const gapBlue = rest[blues - 1].blue - rest[blues].blue, gapRed = others[reds - 1].red - others[reds].red;
    return { blues, others, reds, gap: Math.min(gapBlue, gapRed) };
  };
  const best = [split(8), split(9)].sort((a, b) => b.gap - a.gap)[0];
  const colors = Array(25).fill("N");
  colors[byLight[0].i] = "X";
  rest.slice(0, best.blues).forEach(c => colors[c.i] = "B");
  best.others.slice(0, best.reds).forEach(c => colors[c.i] = "R");
  return { colors, sure: best.gap > .12 && byLight[1].light - byLight[0].light > 15 };
}

export const readColors = (photo, cells) => classifyColors(cells.map(quad => cellColor(photo, quad)));

// Trouve seul les 25 cases de la carte-clé. Rend leurs quadrilatères, ou null.
export function locateKey(photo) {
  const { image, scale } = shrink(photo, 520);
  let best = null;
  for (const step of [6, 10, 16, 26, 40]) {
    const grid = findLattice(patches(image, step, SQUARE), 13);
    if (grid?.sure && (!best || grid.score > best.score)) best = grid;
    if (best?.count === 25) break;
  }
  return best && Array.from({ length: 25 }, (_, k) => [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(([dx, dy]) => {
    const p = best.at(k % 5 + dx, Math.floor(k / 5) + dy); return { x: p.x * scale, y: p.y * scale };
  }));
}
