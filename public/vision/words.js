import { findLattice } from "./lattice.js";
import { patches } from "./patches.js";
import { quadImage, shrink } from "./warp.js";
import { isWord, snap } from "./snap.js";

const W = 480, H = 320;
const TESS = { fr: "fra", en: "eng" };
export const readerFiles = lang => ["tesseract.esm.min.js", "worker.min.js", TESS[lang] + ".traineddata.gz"].map(f => "/vendor/" + f);
let engine = null, engineLang = null;

async function getEngine(lang) {
  if (engineLang !== lang) {
    await engine?.then(w => w.terminate()).catch(() => {});
    engineLang = lang;
    engine = (async () => {
      const { default: T } = await import("../vendor/tesseract.esm.min.js");
      return T.createWorker(TESS[lang], 1, {
        workerPath: "/vendor/worker.min.js", workerBlobURL: false, corePath: "/vendor", langPath: "/vendor", cacheMethod: "none",
      });
    })();
    engine.catch(() => { engineLang = null });
  }
  return engine;
}

// Deux façons de chercher le mot : dans sa bande, en bas de la carte ; à défaut, n'importe où sur la carte.
const BAND = { mode: "7", top: .5, height: .46 }, WHOLE = { mode: "11", top: 0, height: 1 };
// Quand le mot est au milieu du cadrage. `side` rogne les bords, ce qui sauve les mots courts (ROI, FER).
const MIDDLE = [{ mode: "7", top: .16, height: .68 }, { mode: "7", top: .16, height: .68, side: .22 }, { mode: "7", top: .1, height: .8, side: .1 }, { mode: "6", top: .05, height: .9 }, WHOLE];
const SURE = 100;

// Met la carte à l'endroit, en gris, avec un contraste étiré pour gommer l'éclairage.
function toCanvas(image, upsideDown, { top, height, side = 0 }) {
  const { data, width } = image, from = Math.round(top * image.height), h = Math.round(height * image.height), left = Math.round(side * width), w = width - 2 * left;
  const gray = new Float32Array(w * h), seen = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let i = (y + from) * width + x + left; if (upsideDown) i = width * image.height - 1 - i;
    gray[y * w + x] = .3 * data[i * 4] + .59 * data[i * 4 + 1] + .11 * data[i * 4 + 2];
    if ((x + y) % 7 === 0) seen.push(gray[y * w + x]);
  }
  seen.sort((a, b) => a - b);
  const lo = seen[Math.floor(seen.length * .01)], hi = seen[Math.floor(seen.length * .9)], out = new ImageData(w, h);
  gray.forEach((g, i) => { out.data.fill(255 * (g - lo) / Math.max(1, hi - lo), i * 4, i * 4 + 3); out.data[i * 4 + 3] = 255 });
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  c.getContext("2d").putImageData(out, 0, 0);
  return c;
}
const linesOf = data => (data.blocks ?? []).flatMap(b => b.paragraphs).flatMap(p => p.lines).map(l => ({ text: l.text, confidence: l.confidence }));

// Lit une carte. Le mot y figure dans les deux sens : on essaie l'autre sens si le premier ne donne rien.
// `settled` : le sens de lecture est déjà connu par les cartes précédentes, l'autre sens devient suspect.
async function readCard(worker, image, lexicon, areas, flip, settled = false) {
  let best = null;
  for (const area of areas) for (const side of [flip, !flip]) {
    await worker.setParameters({ tessedit_pageseg_mode: area.mode });
    const { data } = await worker.recognize(toCanvas(image, side, area), {}, { blocks: true, text: false });
    const found = snap(linesOf(data), lexicon);
    if (found && settled && side !== flip) found.score -= 30;
    if (found && (!best || found.score > best.score)) best = { ...found, side };
    if (best?.score >= SURE) return best;
  }
  return best;
}

// `known` : mots déjà lus sans ambiguïté pendant la recherche des cartes.
export async function readWords(photo, cells, lang, lexicon, onProgress, known = []) {
  const worker = await getEngine(lang), words = [];
  let flip = false;
  for (let i = 0; i < 25; i++) {
    const card = known[i] ? { word: known[i], side: flip } : await readCard(worker, quadImage(photo, cells[i], W, H), lexicon, [BAND, WHOLE], flip);
    if (card?.score >= SURE) flip = card.side;
    words.push(card?.word ?? "");
    onProgress((i + 1) / 25);
  }
  return words;
}

// ---------- Recherche des 25 cartes sur la photo ----------
function turned(image, quarter) {
  const c = document.createElement("canvas"), side = quarter % 2, from = document.createElement("canvas");
  from.width = image.width; from.height = image.height; from.getContext("2d").putImageData(image, 0, 0);
  c.width = side ? image.height : image.width; c.height = side ? image.width : image.height;
  const g = c.getContext("2d"); g.translate(c.width / 2, c.height / 2); g.rotate(quarter * Math.PI / 2); g.drawImage(from, -image.width / 2, -image.height / 2);
  return g.getImageData(0, 0, c.width, c.height);
}

// Gris divisé par la luminosité du voisinage : ombres et reflets s'effacent, les lettres restent.
function flatten({ width: w, height: h, data }) {
  const sum = new Float64Array((w + 1) * (h + 1)), gray = new Float32Array(w * h), r = Math.round(w / 45), out = new ImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0, line = 0; x < w; x++) {
    const i = y * w + x; line += gray[i] = .3 * data[i * 4] + .59 * data[i * 4 + 1] + .11 * data[i * 4 + 2];
    sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + line;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r), W1 = w + 1, i = y * w + x;
    const mean = (sum[y1 * W1 + x1] - sum[y0 * W1 + x1] - sum[y1 * W1 + x0] + sum[y0 * W1 + x0]) / ((x1 - x0) * (y1 - y0));
    out.data.fill(210 * gray[i] / Math.max(1, mean), i * 4, i * 4 + 3); out.data[i * 4 + 3] = 255;
  }
  const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").putImageData(out, 0, 0);
  return c;
}

// Mots vus sur toute la photo : ceux du dictionnaire, puis ceux de même taille que lui ne connaît pas.
function sightings(data, lexicon) {
  const seen = [];
  for (const line of (data.blocks ?? []).flatMap(b => b.paragraphs).flatMap(p => p.lines)) {
    let last = null;
    for (const { text, confidence, bbox: b } of line.words) {
      const height = b.y1 - b.y0;
      if (last && b.x0 - last.x1 < .7 * height && b.x0 >= last.x0) Object.assign(last, { x1: b.x1, text: last.text + " " + text, confidence: Math.min(last.confidence, confidence) });
      else seen.push(last = { x0: b.x0, x1: b.x1, y: (b.y0 + b.y1) / 2, height, text, confidence });
    }
  }
  const good = seen.filter(s => s.confidence > 35 && isWord(s.text, lexicon)), mid = good.map(s => s.height).sort((a, b) => a - b)[good.length >> 1];
  const alike = seen.filter(s => !good.includes(s) && s.height > .7 * mid && s.height < 1.5 * mid && s.x1 - s.x0 > mid);
  return { good: good.length, points: [...good, ...alike].slice(0, 90).map(s => ({ x: (s.x0 + s.x1) / 2, y: s.y, weight: good.includes(s) ? 1 : .2, word: s.confidence >= 88 && good.includes(s) ? s.text : null })) };
}

// Quadrilatères des 25 cartes autour d'une grille de repères ; chacun suit le décalage de sa carte.
const around = (grid, scale, up, down) => grid.cells.map((p, k) => {
  const c = k % 5, r = Math.floor(k / 5), o = grid.at(c, r), dx = p ? p.x - o.x : 0, dy = p ? p.y - o.y : 0;
  return [[-.5, -up], [.5, -up], [.5, down], [-.5, down]].map(([x, y]) => { const q = grid.at(c + x, r + y); return { x: (q.x + dx) * scale, y: (q.y + dy) * scale } });
});

// Première piste : les bandes claires où les mots sont écrits, repérées à leur forme.
const BANDS = { wide: [2, 9], area: [.0003, .03] };
async function readByBands(photo, worker, lexicon, onProgress) {
  const search = view => [4, 6, 9, 14, 24].map(step => findLattice(patches(view, step, BANDS).map(p => ({ ...p, weight: .1 })), 14)).filter(g => g?.sure).sort((a, b) => b.score - a.score)[0];
  // En petit d'abord, c'est rapide ; en plus grand si le plateau est loin.
  for (const [size, quarter] of [[700, 0], [1300, 0], [1300, 1]]) {
    const { image } = shrink(photo, size), grid = search(quarter ? turned(image, 1) : image);
    if (!grid) continue;
    const view = quarter ? turned(photo, 1) : photo, quads = around(grid, view.width / (quarter ? image.height : image.width), .45, .45);
    const cards = [], sides = [0, 0], flip = () => sides[1] > sides[0], settled = () => Math.abs(sides[1] - sides[0]) >= 3;
    const look = async k => {
      const card = await readCard(worker, quadImage(view, quads[k], W, H), lexicon, MIDDLE, flip(), settled());
      if (card?.score >= SURE) sides[+card.side]++;
      return card;
    };
    for (let k = 0; k < 25; k++) {
      cards.push(await look(k)); onProgress((k + 1) / 25);
      if (k === 8 && cards.filter(Boolean).length < 4) break;
    }
    const read = cards.filter(Boolean).length;
    if (read < 15) continue;
    // Les cartes douteuses lues avant de connaître le sens de lecture méritent un second regard.
    for (let k = 0; k < 25; k++) if (cards[k]?.score < SURE && cards[k].side !== flip()) cards[k] = await look(k);
    const words = cards.map(c => c?.word ?? "");
    // Photo prise de côté : c'est le sens de lecture qui dit où est le haut.
    return quarter && flip() ? words.reverse() : words;
  }
  return null;
}

// Seconde piste : lire toute la photo et chercher une grille parmi les mots reconnus.
const WORD_AT = .7;   // hauteur du mot principal sur une carte
async function readByText(photo, worker, lang, lexicon, onProgress) {
  for (const quarter of [0, 2, 1, 3]) {
    const view = quarter ? turned(photo, quarter) : photo, { image, scale } = shrink(view, 1800);
    await worker.setParameters({ tessedit_pageseg_mode: "11" });
    const { data } = await worker.recognize(flatten(image), {}, { blocks: true, text: false });
    const { good, points } = sightings(data, lexicon), grid = good >= 6 ? findLattice(points, 10) : null;
    if (!grid?.sure) continue;
    const known = grid.cells.map(p => p?.word && snap([{ text: p.word, confidence: 100 }], lexicon)?.word);
    const words = await readWords(view, around(grid, scale, WORD_AT, 1 - WORD_AT), lang, lexicon, onProgress, known);
    return quarter === 2 ? words.reverse() : words;
  }
  return null;
}

// Trouve et lit seul les 25 cartes, dans l'ordre où la photo les montre. Rend null si la grille n'est pas nette.
export async function readBoard(photo, lang, lexicon, onProgress) {
  const worker = await getEngine(lang);
  return await readByBands(photo, worker, lexicon, onProgress) ?? readByText(photo, worker, lang, lexicon, onProgress);
}
