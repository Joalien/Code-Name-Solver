// Copie dans public/vendor les fichiers de lecture de texte (Tesseract), servis par le site lui-même.
import { cpSync, mkdirSync } from "node:fs";
const N = "node_modules/", OUT = "public/vendor/";
mkdirSync(OUT, { recursive: true });
for (const f of ["tesseract.esm.min.js", "worker.min.js"]) cpSync(`${N}tesseract.js/dist/${f}`, OUT + f);
for (const v of ["-lstm", "-simd-lstm", "-relaxedsimd-lstm"]) cpSync(`${N}tesseract.js-core/tesseract-core${v}.wasm.js`, `${OUT}tesseract-core${v}.wasm.js`);
cpSync(`${N}@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz`, `${OUT}fra.traineddata.gz`);
