import { cellImage } from "./warp.js";
import { snap } from "./snap.js";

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
const SURE = 100;

// Met la carte à l'endroit, en gris, avec un contraste étiré pour gommer l'éclairage.
function toCanvas(image, upsideDown, { top, height }) {
  const { data, width: w } = image, from = Math.round(top * image.height), h = Math.round(height * image.height);
  const gray = new Float32Array(w * h), seen = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let i = (y + from) * w + x; if (upsideDown) i = w * image.height - 1 - i;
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

// Lit les 25 mots. Chaque carte porte son mot dans les deux sens : on essaie l'autre sens si le premier ne donne rien.
export async function readWords(photo, quad, lang, lexicon, onProgress) {
  const worker = await getEngine(lang), words = [];
  let flip = false;
  for (let i = 0; i < 25; i++) {
    const image = cellImage(photo, quad, i, W, H);
    let best = null;
    for (const [side, area] of [[flip, BAND], [!flip, BAND], [flip, WHOLE], [!flip, WHOLE]]) {
      await worker.setParameters({ tessedit_pageseg_mode: area.mode });
      const { data } = await worker.recognize(toCanvas(image, side, area), {}, { blocks: true, text: false });
      const found = snap(linesOf(data), lexicon);
      if (found && (!best || found.score > best.score)) best = { ...found, side };
      if (best?.score >= SURE) { flip = best.side; break }
    }
    words.push(best?.word ?? "");
    onProgress((i + 1) / 25);
  }
  return words;
}
