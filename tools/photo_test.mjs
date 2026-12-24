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
const card = w => `<div style="background:#d9c7a0;border-radius:10px;border:2px solid #a98;padding:14px;height:150px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between">
 <i style="transform:rotate(180deg);font:italic 17px Arial;color:#987;border-top:1px solid #a98;text-align:left">${w}</i><b style="background:#fff;font:bold 27px Arial;text-align:center;padding:8px 0;border-radius:4px">${w}</b></div>`;
async function photo(cells, gap, turn = 0) {
  const p = await browser.newPage({ viewport: { width: 1500, height: 1200 }, deviceScaleFactor: 1.6 });
  await p.setContent(`<body style="margin:0;background:#6b4a30;height:1200px;overflow:hidden"><div style="perspective:2600px"><div id=g style="display:grid;grid-template-columns:repeat(5,220px);gap:${gap}px;width:max-content;margin:120px auto;transform:rotateX(14deg) rotateZ(${3 + turn}deg);filter:blur(.7px)">${cells.join("")}</div></div>
  <div style="position:fixed;inset:0;mix-blend-mode:multiply;background:linear-gradient(120deg,#ffe2b0,#b98a58)"></div></body>`);
  // Coins réels de la grille dans la photo, obtenus par quatre repères invisibles.
  const quad = await p.evaluate(() => { const g = document.getElementById("g"); g.style.position = "relative";
    return [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => { const m = document.createElement("s"); m.style.cssText = `position:absolute;width:0;height:0;left:${x * 100}%;top:${y * 100}%`; g.append(m); const r = m.getBoundingClientRect(); return [r.x / 1500, r.y / 1200] }) });
  const buffer = await p.screenshot({ type: "jpeg", quality: 80 }); await p.close();
  return { file: { name: "p.jpg", mimeType: "image/jpeg", buffer }, quad };
}
for (const lang of ["fr", "en"]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: lang === "fr" ? "fr-FR" : "en-US", hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on("pageerror", e => console.log("ERREUR", e.message)); page.on("console", m => m.type() === "error" && !/resolution|diacritics|scale|recognized/.test(m.text()) && console.log("console", m.text()));
  await page.goto(url); await page.waitForSelector(".clue");
  console.log(lang, await page.title(), "|", (await page.locator(".clue .head").allInnerTexts()).join(" ").replace(/\n/g, " "));
  const send = async (input, { file, quad }, shot) => {
    await page.setInputFiles(input, file); await page.waitForSelector("#framer[open]"); await page.waitForTimeout(300);
    const box = await page.locator("#framer canvas").boundingBox();
    const from = [[.07, .07], [.93, .07], [.93, .93], [.07, .93]];
    for (let i = 0; i < 4; i++) {
      const at = ([x, y]) => [box.x + x * box.width, box.y + y * box.height];
      await page.mouse.move(...at(from[i])); await page.mouse.down(); await page.mouse.move(...at(quad[i]), { steps: 4 }); await page.mouse.up();
    }
    if (shot) await page.screenshot({ path: SHOT + "/cadrage.png" });
    await page.click("#framer button[value=ok]");
  };
  for (const turn of lang === "fr" ? [0, 180] : [0]) {
    const words = WORDS[lang].split(","), shot = await photo(words.map(card), 14, turn), t0 = Date.now();
    if (turn) { shot.quad = [2, 3, 0, 1].map(i => shot.quad[i]) }
    await send("#inWords", shot, !turn && lang === "fr"); await page.waitForSelector("#bar:not([hidden])"); await page.waitForSelector("#bar", { state: "hidden", timeout: 180000 });
    const got = await page.evaluate(() => JSON.parse(localStorage["code-name-solver"]).words), want = turn ? [...words].reverse() : words;
    console.log(`${lang} ${turn}° mots justes : ${got.filter((w, i) => w === want[i]).length}/25 en ${Date.now() - t0} ms`, got.map((w, i) => w === want[i] ? null : `${want[i]}→${w}`).filter(Boolean).join(" "));
  }
  await send("#inKey", await photo(COLORS.map(c => `<div style="height:190px;border-radius:12px;background:${HEX[c]}"></div>`), 10));
  await page.waitForTimeout(500);
  console.log(lang, "couleurs justes :", (await page.evaluate(() => JSON.parse(localStorage["code-name-solver"]).colors)).filter((c, i) => c === COLORS[i]).length + "/25", "|", await page.locator("#status").textContent());
  console.log("largeur", await page.evaluate(() => document.documentElement.scrollWidth));
  if (lang === "en") {
    await page.waitForTimeout(3000); await ctx.setOffline(true); srv.closeAllConnections(); await page.reload(); await page.waitForSelector(".clue", { timeout: 15000 });
    console.log("hors ligne :", await page.locator(".clue .head").first().innerText());
    await page.screenshot({ path: SHOT + "/app.png", fullPage: true });
  }
  await ctx.close();
}
await browser.close(); srv.close();
