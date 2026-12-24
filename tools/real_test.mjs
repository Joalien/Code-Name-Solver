// Passe de vraies photos dans l'app et compare au résultat attendu.
// node tools/real_test.mjs <dossier avec attendu.json> [adresse]   — attendu : 25 mots séparés par des virgules, ou 25 lettres B/R/N/X.
import { createServer } from "node:http";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { chromium } from "playwright";
const [dir, site] = process.argv.slice(2), TYPE = { js: "text/javascript", html: "text/html", css: "text/css", json: "application/json", webmanifest: "application/json" };
const srv = createServer((q, r) => {
  const f = "public" + (q.url === "/" ? "/index.html" : q.url);
  if (!existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { "content-type": TYPE[f.split(".").pop()] ?? "application/octet-stream" }).end(readFileSync(f));
}).listen(0);
const cache = homedir() + "/.cache/ms-playwright/", browserDir = readdirSync(cache).find(d => /^chromium-/.test(d));
const browser = await chromium.launch({ executablePath: ["chrome-linux64/chrome", "chrome-linux/chrome"].map(p => cache + browserDir + "/" + p).find(existsSync) });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", deviceScaleFactor: 2 })).newPage();
page.on("pageerror", e => console.log("ERREUR", e.message));
await page.goto(site ?? "http://localhost:" + srv.address().port); await page.waitForSelector("#clues .clue");
for (const [name, text] of Object.entries(JSON.parse(readFileSync(dir + "/attendu.json")))) {
  const isWords = text.includes(","), want = isWords ? text.split(",") : [...text], t0 = Date.now();
  await page.setInputFiles(isWords ? "#inWords" : "#inKey", dir + "/" + name);
  await page.waitForSelector("#bar:not([hidden])"); await page.waitForSelector("#bar", { state: "hidden", timeout: 180000 });
  const s = await page.evaluate(() => JSON.parse(localStorage["code-name-solver"])), got = isWords ? s.words : s.colors;
  console.log(`${name} : ${s.example ? "non lue" : got.filter((x, i) => x === want[i]).length + "/25"} en ${Date.now() - t0} ms`, got.map((x, i) => x === want[i] ? null : `${want[i]}→${x}`).filter(Boolean).join(" "), "|", await page.locator("#status").textContent());
}
console.log((await page.locator("#clues .clue").allInnerTexts()).map(c => c.replace(/\n+/g, " · ")).join("\n"));
await page.screenshot({ path: dir + "/resultat.png", fullPage: true });
await browser.close(); srv.close();
