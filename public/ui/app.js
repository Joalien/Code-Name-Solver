import { BOLD, countColors, norm, rotate } from "../core/rules.js";
import { Lexicon } from "../core/lexicon.js";
import { readColors } from "../vision/colors.js";
import { readerFiles, readWords } from "../vision/words.js";
import { EXAMPLE_WORDS, LANGS, texts } from "./i18n.js";
import { framePhoto } from "./framer.js";

const KEY = "code-name-solver", $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n };
const example = lang => ({ example: true, lang, team: "B", bold: "mid", words: EXAMPLE_WORDS[lang].split(","), colors: [..."NRBNBBRRNBRBBNBRBRNXNBRRN"], out: Array(25).fill(false) });

let state = null, t = null, clues = [], selected = 0, shown = 4, editing = false, lexicon = null;
try { const s = JSON.parse(localStorage.getItem(KEY)); if (LANGS.includes(s?.lang) && [s.words, s.colors, s.out].every(a => a?.length === 25)) state = s } catch {}
state ??= example(navigator.language?.startsWith("fr") ? "fr" : "en");

const live = () => state.words.map((word, i) => ({ word, color: state.colors[i], i })).filter(k => k.word && !state.out[k.i]);
function say(text, warn) { $("status").hidden = !text; $("status").textContent = text || ""; $("status").classList.toggle("warn", !!warn) }
function changed() {
  shown = 4; selected = 0;
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch {}
  solve();
}

function solve() {
  const cards = live();
  clues = [];
  if (!lexicon) say(t.loading);
  else if (!cards.length) say(t.needWords, true);
  else if (cards.some(k => !k.color)) say(t.needColors, true);
  else if (!cards.some(k => k.color === state.team)) say(t.done, true);
  else {
    clues = lexicon.solve(cards, state.words.filter(Boolean), state.team, BOLD[state.bold], shown);
    const unknown = cards.filter(k => lexicon.find(k.word) < 0).map(k => k.word);
    if (unknown.length) say(t.ignored(unknown.join(", ")), true);
    else say(clues.length ? "" : t.none, true);
  }
  render();
}

const cards = Array.from({ length: 25 }, (_, i) => {
  const b = el("button", "card"); b.append(el("span"));
  b.onclick = () => { if (editing) return openEditor(i); state.out[i] = !state.out[i]; changed() };
  $("board").append(b);
  return b;
});

function render() {
  const targets = new Set(clues[selected]?.targets.map(k => k.i));
  cards.forEach((b, i) => {
    const w = state.words[i] || "";
    b.firstChild.textContent = w || "?";
    b.style.setProperty("--n", Math.max(w.length, 4));
    b.dataset.c = state.colors[i] || "";
    b.classList.toggle("out", state.out[i]);
    b.classList.toggle("target", targets.has(i));
    b.setAttribute("aria-label", [w || t.unknownWord, t.names[state.colors[i]] ?? t.unknownColor, state.out[i] && t.revealed, targets.has(i) && t.targeted].filter(Boolean).join(", "));
  });
  const press = (attr, value) => document.querySelectorAll(`[data-${attr}]`).forEach(b => b.setAttribute("aria-pressed", b.dataset[attr] === value));
  press("team", state.team); press("bold", state.bold); $("lang").value = state.lang;
  $("info").textContent = editing ? t.hintEdit : state.example ? t.example : t.hintReveal;
  const { counts, regular } = countColors(state.colors);
  $("counts").textContent = t.counts(counts) + (regular ? "" : t.irregular);
  $("counts").classList.toggle("warn", !regular);
  $("editBtn").setAttribute("aria-pressed", editing);
  $("moreBtn").hidden = clues.length < shown || shown >= 20;
  $("clues").replaceChildren(...clues.map((c, i) => {
    const d = el("button", "clue"), h = el("span", "head"), k = c.threat, near = k && k.s >= c.targets.at(-1).s - 6;
    d.setAttribute("aria-pressed", i === selected);
    h.append(el("span", "", c.clue), el("span", "", c.targets.length));
    d.append(h, el("span", "words", c.targets.map(x => `${x.word} ${Math.round(x.s)}`).join(", ")));
    d.append(el("span", "small" + (near ? " warn" : ""), k ? (near ? t.trapNear : t.trap)(k.word, Math.round(k.s), t.names[k.color]) : t.noTrap));
    d.onclick = () => { selected = i; render() };
    return d;
  }));
}

// ---------- Langue et base de mots ----------
async function setLang(lang) {
  state.lang = lang; t = texts(lang); lexicon = null;
  if (state.example) state.words = EXAMPLE_WORDS[lang].split(",");
  document.documentElement.lang = lang; document.title = t.title;
  document.querySelectorAll("[data-i18n]").forEach(n => n.textContent = t[n.dataset.i18n]);
  document.querySelectorAll("[data-i18n-label]").forEach(n => n.setAttribute("aria-label", t[n.dataset.i18nLabel]));
  changed();
  const get = async path => { const r = await fetch(path); if (!r.ok) throw new Error(path); return r };
  try {
    const [meta, buf] = await Promise.all([get(`/lex/${lang}.json`).then(r => r.json()), get(`/lex/${lang}.bin`).then(r => r.arrayBuffer())]);
    if (state.lang === lang) { lexicon = new Lexicon(meta, new Int8Array(buf)); solve(); keepOffline(lang) }
  } catch { if (state.lang === lang) say(t.loadFailed, true) }
}

// ---------- Photos ----------
async function openPhoto(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 2600 / Math.max(bmp.width, bmp.height));
  const c = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k)), g = c.getContext("2d");
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return g.getImageData(0, 0, c.width, c.height);
}
function leaveExample() {
  if (!state.example) return;
  state = { lang: state.lang, team: state.team, bold: state.bold, words: Array(25).fill(""), colors: Array(25).fill(""), out: Array(25).fill(false) };
}
function bindPhoto(input, label, title, read) {
  input.onchange = async () => {
    const file = input.files[0]; input.value = "";
    if (!file) return;
    let photo;
    try { photo = await openPhoto(file) } catch { return say(t.badPhoto, true) }
    $("frameTitle").textContent = t[title];
    const quad = await framePhoto($("framer"), photo);
    if (!quad) return;
    document.querySelectorAll(".photo input").forEach(i => i.disabled = true);
    try { await read(photo, quad); label.querySelector("span").textContent = t.photoDone }
    catch (e) { console.error(e); say(t.readFailed, true) }
    finally { document.querySelectorAll(".photo input").forEach(i => i.disabled = false); $("bar").hidden = true }
  };
}
bindPhoto($("inWords"), $("lblWords"), "frameWords", async (photo, quad) => {
  if (!lexicon) throw new Error("lexicon not loaded");
  say(t.reading); $("bar").value = 0; $("bar").hidden = false;
  $("bar").scrollIntoView({ block: "center" });
  const read = await readWords(photo, quad, state.lang, lexicon, p => { $("bar").value = p });
  leaveExample();
  // Même partie rephotographiée : une carte recouverte garde son mot et passe en « révélée ».
  const same = read.filter((w, i) => w && norm(w) === norm(state.words[i])).length >= 5;
  state.out = read.map((w, i) => !w || (same && state.out[i]));
  state.words = read.map((w, i) => w || (same ? state.words[i] : ""));
  changed();
  const missing = read.filter(w => !w).length;
  if (missing) say(t.missing(missing), true);
});
bindPhoto($("inKey"), $("lblKey"), "frameKey", async (photo, quad) => {
  const { colors, sure } = readColors(photo, quad);
  leaveExample(); state.colors = colors; changed();
  if (!sure) say(t.unsure, true);
});

// ---------- Commandes ----------
document.querySelectorAll("[data-team]").forEach(b => b.onclick = () => { state.team = b.dataset.team; changed() });
document.querySelectorAll("[data-bold]").forEach(b => b.onclick = () => { state.bold = b.dataset.bold; changed() });
$("lang").onchange = e => setLang(e.target.value);
$("rotBtn").onclick = () => { state.colors = rotate(state.colors); changed() };
$("editBtn").onclick = () => { editing = !editing; render() };
$("moreBtn").onclick = () => { shown += 4; solve() };

let editIndex = 0;
function openEditor(i) {
  editIndex = i; $("dWord").value = state.words[i];
  document.querySelectorAll("[name=col]").forEach(r => r.checked = r.value === state.colors[i]);
  $("dlg").returnValue = ""; $("dlg").showModal();
}
$("dlg").onclose = () => {
  if ($("dlg").returnValue !== "ok") return;
  const word = $("dWord").value.trim().toUpperCase();
  if (word && !state.words[editIndex]) state.out[editIndex] = false;
  state.words[editIndex] = word;
  state.colors[editIndex] = document.querySelector("[name=col]:checked")?.value ?? "";
  delete state.example;
  changed();
};

// ---------- Installation ----------
let installer = null;
const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
$("installHelp").hidden = !!installed;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installer = e; $("installBtn").hidden = false; $("installHelp").hidden = true });
$("installBtn").onclick = () => { installer?.prompt(); $("installBtn").hidden = true };
navigator.serviceWorker?.register("/sw.js").catch(() => {});
async function keepOffline(lang) {
  const loaded = performance.getEntriesByType("resource").map(r => r.name);
  const sw = await navigator.serviceWorker?.ready;
  sw?.active?.postMessage({ keep: [...loaded, ...readerFiles(lang)] });
}

setLang(state.lang);
