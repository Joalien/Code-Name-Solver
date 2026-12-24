// Essai de bout en bout dans un navigateur, sur des photos de synthèse (perspective, lumière chaude, flou).
import { createServer } from "node:http";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { chromium } from "playwright";
const SHOT = process.argv[2] ?? "/tmp", TYPE = { js: "text/javascript", html: "text/html", css: "text/css", json: "application/json", webmanifest: "application/json", png: "image/png" };
const srv = createServer((q, r) => {
  const f = "public" + (q.url === "/" ? "/index.html" : q.url);
  if (!existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { "content-type": TYPE[f.split(".").pop()] ?? "application/octet-stream" }).end(readFileSync(f));
}).listen(0);
const url = process.argv[3] ?? "http://localhost:" + srv.address().port;   // 2e argument : tester un site déployé
const cache = homedir() + "/.cache/ms-playwright/", dir = readdirSync(cache).find(d => /^chromium-/.test(d));
const exe = ["chrome-linux64/chrome", "chrome-linux/chrome"].map(p => cache + dir + "/" + p).find(existsSync);
const browser = await chromium.launch({ executablePath: exe });
const WORDS = { fr: "ÉGYPTE,PIANO,LION,CHÂTEAU,AVION,GLACE,ROI,BANQUE,VOLCAN,MICROSCOPE,CIRQUE,PILOTE,NEIGE,SERPENT,MONTAGNE,BOUTEILLE,LUNE,HÔPITAL,FER,DRAGON,ARAIGNÉE,CHOCOLAT,MASQUE,FORÊT,PRINCESSE",
  en: "EGYPT,PIANO,LION,CASTLE,PLANE,ICE,KING,BANK,VOLCANO,MICROSCOPE,CIRCUS,PILOT,SNOW,SNAKE,MOUNTAIN,BOTTLE,MOON,HOSPITAL,IRON,DRAGON,SPIDER,CHOCOLATE,MASK,FOREST,PRINCESS" };
const COLORS = [..."NRBNBBRRNBRBBNBRBRNXNBRRN"], HEX = { B: "#2a62ab", R: "#c0402f", N: "#dccfa9", X: "#1a1a1d" };
let seed = 11; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647, jit = n => (rnd() * 2 - 1) * n;
const card = (w, loose) => `<div style="background:#d9c7a0;border-radius:10px;border:2px solid #a98;padding:14px;height:150px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between;transform:translate(${jit(loose)}px,${jit(loose)}px) rotate(${jit(loose / 4)}deg)">
 <i style="transform:rotate(180deg);font:italic 17px Arial;color:#987;border-top:1px solid #a98;text-align:left">${w}</i><b style="background:#fff;font:bold 27px Arial;text-align:center;padding:8px 0;border-radius:4px">${w}</b></div>`;
const agent = () => `<div style="background:#2a62ab;border-radius:10px;height:150px;transform:rotate(${jit(4)}deg);display:grid;place-items:center;font-size:70px">🕵</div>`;
const square = c => `<div style="height:190px;border-radius:12px;background:${HEX[c]};display:grid;place-items:center;font:bold 90px Arial;color:#ffffff30">${{ B: "◆", R: "●", N: "", X: "✕" }[c]}</div>`;
const WOOD = "repeating-linear-gradient(92deg,#6b4a30 0 7px,#5d3f28 7px 9px,#75533a 9px 23px,#644429 23px 26px)";
async function photo(cells, { gap = 14, turn = 0, tilt = 14, far = 1, frame = "" } = {}) {
  const p = await browser.newPage({ viewport: { width: 1500, height: 1200 }, deviceScaleFactor: 1.6 });
  await p.setContent(`<body style="margin:0;background:${WOOD};height:1200px;overflow:hidden"><div style="perspective:2600px"><div style="display:grid;grid-template-columns:repeat(5,220px);gap:${gap}px;width:max-content;margin:110px auto;${frame};transform:scale(${far}) rotateX(${tilt}deg) rotateZ(${3 + turn}deg);filter:blur(.7px)">${cells.join("")}</div></div>
  <div style="position:fixed;inset:0;mix-blend-mode:multiply;background:linear-gradient(120deg,#ffe2b0,#b98a58)"></div></body>`);
  const buffer = await p.screenshot({ type: "jpeg", quality: 80 }); await p.close();
  return { name: "p.jpg", mimeType: "image/jpeg", buffer };
}
const KEYFRAME = "background:#3a3330;padding:46px;border-radius:30px";
for (const lang of ["fr", "en"]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US", hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on("pageerror", e => console.log("ERREUR", e.message)); page.on("console", m => m.type() === "error" && !/resolution|diacritics|scale|recognized|Error in/.test(m.text()) && console.log("console", m.text()));
  await page.goto(url); await page.waitForSelector(".clue");
  console.log(lang, await page.title(), "|", (await page.locator("#clues .head").allInnerTexts()).join(" ").replace(/\n/g, " "));
  const saved = () => page.evaluate(() => JSON.parse(localStorage["code-name-solver"]));
  const send = async (input, file) => { const t0 = Date.now(); await page.setInputFiles(input, file); await page.waitForSelector("#bar:not([hidden])"); await page.waitForSelector("#bar", { state: "hidden", timeout: 180000 }); return Date.now() - t0 };
  const words = WORDS[lang].split(","), hidden = [3, 8, 11, 17, 22];
  const boards = { "bien rangé": [{}, 0], "cartes de travers": [{}, 10], "de loin": [{ far: .72, tilt: 25 }, 6], "tête en bas": [{ turn: 180 }, 5], "sur le côté": [{ turn: 90, far: .8 }, 5], "5 cartes recouvertes": [{}, 6, true] };
  for (const [name, [shot, loose, covered]] of Object.entries(boards).slice(0, lang === "fr" ? 6 : 2)) {
    await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector("#clues .clue");
    const ms = await send("#inWords", await photo(words.map((w, i) => covered && hidden.includes(i) ? agent() : card(w, loose)), shot));
    const { words: got, example } = await saved(), want = shot.turn === 180 ? [...words].reverse() : words.map((w, i) => covered && hidden.includes(i) ? "" : w);
    console.log(`${lang} mots, ${name} : ${example ? "grille non trouvée" : got.filter((w, i) => w === want[i]).length + "/25"} en ${ms} ms`, example ? await page.locator("#status").textContent() : got.map((w, i) => w === want[i] ? null : `${want[i]}→${w}`).filter(Boolean).join(" "));
  }
  if (lang === "fr") for (const [name, shot] of Object.entries({ "de près": {}, "de loin": { far: .5, tilt: 25 }, "penchée": { turn: 14, far: .8 }, "cases collées": { gap: 4, far: .7 } })) {
    await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForSelector("#clues .clue");
    const ms = await send("#inKey", await photo(COLORS.map(square), { gap: 10, frame: KEYFRAME, far: .85, ...shot }));
    const { colors, example } = await saved();
    console.log(`couleurs, ${name} : ${example ? "grille non trouvée" : colors.filter((c, i) => c === COLORS[i]).length + "/25"} en ${ms} ms`, await page.locator("#status").textContent());
  }
  // Une photo sans plateau doit être refusée, puis se cadrer à la main.
  await send("#inWords", await photo([])); console.log("photo vide :", await page.locator("#status").textContent(), "| bouton", await page.locator("#frameBtn").isVisible());
  await page.click("#frameBtn"); await page.waitForSelector("#framer[open]"); await page.click("#framer button[value=cancel]");
  await page.click("#tab-list");
  const add = async (text, side) => { await page.fill("#listWord", text); await page.click(`#listForm button[value=${side}]`) };
  await add(lang === "fr" ? "neige, montagne, glace" : "snow, mountain, ice", "link"); await add(lang === "fr" ? "volcan" : "volcano", "avoid");
  console.log("liste :", (await page.locator("#listClues .clue").first().innerText()).replace(/\n/g, " · "), "| largeur", await page.evaluate(() => document.documentElement.scrollWidth));
  await page.screenshot({ path: `${SHOT}/liste-${lang}.png` });
  await page.click("#tab-board"); await page.evaluate(() => scrollTo(0, 0)); await page.screenshot({ path: `${SHOT}/plateau-${lang}.png` });
  if (lang === "en") {
    await page.evaluate(() => localStorage.clear());
    await page.waitForTimeout(3000); await ctx.setOffline(true); srv.closeAllConnections(); await page.reload(); await page.waitForSelector("#clues .clue", { timeout: 15000 });
    console.log("hors ligne :", await page.locator("#clues .head").first().innerText());
  }
  await ctx.close();
}
await browser.close(); srv.close();
