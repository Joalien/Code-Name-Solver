// Essaie le bouton « Plateau au hasard » dans un navigateur. node tools/draw_test.mjs [adresse] [capture.png]
import { createServer } from "node:http"; import { existsSync, readFileSync, readdirSync } from "node:fs"; import { homedir } from "node:os"; import { chromium } from "playwright";
const [site, shot] = process.argv.slice(2), TYPE = { js: "text/javascript", html: "text/html", css: "text/css", json: "application/json", webmanifest: "application/json" };
const srv = createServer((q, r) => { const f = "public" + (q.url === "/" ? "/index.html" : q.url); if (!existsSync(f)) return r.writeHead(404).end(); r.writeHead(200, { "content-type": TYPE[f.split(".").pop()] ?? "application/octet-stream" }).end(readFileSync(f)) }).listen(0);
const cache = homedir() + "/.cache/ms-playwright/", dir = readdirSync(cache).find(d => /^chromium-/.test(d));
const browser = await chromium.launch({ executablePath: ["chrome-linux64/chrome", "chrome-linux/chrome"].map(p => cache + dir + "/" + p).find(existsSync) });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", deviceScaleFactor: 2 })).newPage();
page.on("pageerror", e => { console.log("ERREUR", e.message); process.exitCode = 1 });
await page.goto(site || "http://localhost:" + srv.address().port); await page.waitForSelector("#clues .clue");
const board = () => page.evaluate(() => JSON.parse(localStorage["code-name-solver"]).words.join(" "));
await page.click(".card >> nth=0"); await page.click("#editBtn"); await page.click(".card >> nth=1"); await page.fill("#dWord", "zèbre"); await page.click("#dlg button[value=ok]"); await page.waitForTimeout(300);
const real = await board(), seen = new Set();
for (let i = 0; i < 25; i++) { await page.click("#drawBtn"); seen.add(await board()); if (!await page.locator("#clues .clue").count()) console.log("aucun indice :", await board()) }
console.log("plateaux différents :", seen.size, "/ 25 |", (await page.locator("#clues .clue").first().innerText()).replace(/\n+/g, " · "));
if (shot) await page.screenshot({ path: shot });
await page.click("#backBtn"); console.log("partie reprise :", await board() === real, "| bouton caché :", !await page.locator("#backBtn").isVisible(), "| largeur", await page.evaluate(() => document.documentElement.scrollWidth));
await page.selectOption("#lang", "en"); await page.waitForFunction(() => document.querySelector("#clues .clue")); await page.click("#drawBtn"); await page.waitForSelector("#clues .clue"); console.log("en :", (await page.locator("#clues .clue").first().innerText()).replace(/\n+/g, " · "));
await browser.close(); srv.close();
