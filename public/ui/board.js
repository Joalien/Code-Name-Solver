import { BOLD, countColors, norm, rotate } from "../core/rules.js";
import { drawBoard } from "../core/draw.js";
import { locateKey, readColors } from "../vision/colors.js";
import { splitQuad } from "../vision/warp.js";
import { readBoard, readWords } from "../vision/words.js";
import { $, clueCard, el, say, store } from "./common.js";
import { framePhoto } from "./framer.js";
import { EXAMPLE_WORDS, LANGS, texts } from "./i18n.js";

// Onglet Plateau : photos, 25 cartes, indices.
const KEY = "code-name-solver", REAL = "code-name-solver-real";
const example = lang => ({ example: true, lang, team: "B", bold: "mid", words: EXAMPLE_WORDS[lang].split(","), colors: [..."NRBNBBRRNBRBBNBRBRNXNBRRN"], out: Array(25).fill(false) });

const complete = s => LANGS.includes(s?.lang) && [s.words, s.colors, s.out].every(a => a?.length === 25);

const saved = store.read(KEY);
let state = complete(saved) ? saved : null, t = null, clues = [], selected = 0, shown = 4, editing = false, lexicon = null, lastPhoto = null;
export const savedLang = () => state?.lang;

const live = () => state.words.map((word, i) => ({ word, color: state.colors[i], i })).filter(k => k.word && !state.out[k.i]);
const tell = (text, warn) => say($("status"), text, warn);
function changed() {
  shown = 4; selected = 0;
  store.write(KEY, state);
  solve();
}

function solve() {
  const cards = live();
  clues = [];
  if (!lexicon) tell(t.loading);
  else if (!cards.length) tell(t.needWords, true);
  else if (cards.some(k => !k.color)) tell(t.needColors, true);
  else if (!cards.some(k => k.color === state.team)) tell(t.done, true);
  else {
    clues = lexicon.solve(cards, state.words.filter(Boolean), state.team, BOLD[state.bold], shown);
    const unknown = cards.filter(k => lexicon.find(k.word) < 0).map(k => k.word);
    if (unknown.length) tell(t.ignored(unknown.join(", ")), true);
    else tell(clues.length ? "" : t.none, true);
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
  press("team", state.team); press("bold", state.bold);
  $("info").textContent = editing ? t.hintEdit : state.example ? t.example : state.drawn ? t.drawn : t.hintReveal;
  $("backBtn").hidden = !state.drawn || !store.read(REAL);
  const { counts, regular } = countColors(state.colors);
  $("counts").textContent = t.counts(counts) + (regular ? "" : t.irregular);
  $("counts").classList.toggle("warn", !regular);
  $("editBtn").setAttribute("aria-pressed", editing);
  $("moreBtn").hidden = clues.length < shown || shown >= 20;
  $("clues").replaceChildren(...clues.map((c, i) => {
    const d = clueCard(c, state.lang, lexicon, i === selected, k => t.names[k.color]);
    d.onclick = () => { selected = i; render() };
    return d;
  }));
}

export function setBoardLang(lang) {
  state ??= example(lang);
  state.lang = lang; t = texts(lang); lexicon = null;
  if (state.example) state.words = EXAMPLE_WORDS[lang].split(",");
  changed();
}
export function setBoardLexicon(lex) { lexicon = lex; solve() }

// ---------- Photos ----------
async function openPhoto(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 2600 / Math.max(bmp.width, bmp.height));
  const c = new OffscreenCanvas(Math.round(bmp.width * k), Math.round(bmp.height * k)), g = c.getContext("2d");
  g.drawImage(bmp, 0, 0, c.width, c.height);
  return g.getImageData(0, 0, c.width, c.height);
}
function leaveExample() {
  if (!state.example && !state.drawn) return;
  store.write(REAL, null);
  state = { lang: state.lang, team: state.team, bold: state.bold, words: Array(25).fill(""), colors: Array(25).fill(""), out: Array(25).fill(false) };
}
const progress = p => { $("bar").hidden = p === null; if (p !== null) $("bar").value = p };

// Lit la photo sans rien demander. Si la grille reste introuvable, propose de la montrer à la main.
async function readPhoto(kind, photo, quad) {
  document.querySelectorAll(".photo input").forEach(i => i.disabled = true);
  lastPhoto = { kind, photo }; $("frameBtn").hidden = true;
  tell(kind.busy()); progress(0); $("bar").scrollIntoView({ block: "center" });
  await new Promise(r => setTimeout(r, 30));   // laisse l'écran se mettre à jour avant un calcul long
  try {
    const found = await kind.read(photo, quad && splitQuad(quad));
    if (found) { kind.apply(found); kind.label.querySelector("span").textContent = t.photoDone }
    else tell(kind.missing(), true);
    $("frameBtn").hidden = !!quad && !!found;
  } catch (e) { console.error(e); tell(t.readFailed, true) }
  finally { document.querySelectorAll(".photo input").forEach(i => i.disabled = false); progress(null) }
}
const words = {
  label: $("lblWords"), title: () => t.frameWords, busy: () => t.finding, missing: () => t.notFoundWords,
  read(photo, cells) {
    if (!lexicon) throw new Error("lexicon not loaded");
    const step = p => { tell(t.reading); progress(p) };
    return cells ? readWords(photo, cells, state.lang, lexicon, step) : readBoard(photo, state.lang, lexicon, step);
  },
  apply(read) {
    leaveExample();
    // Même partie rephotographiée : une carte recouverte garde son mot et passe en « révélée ».
    const same = read.filter((w, i) => w && norm(w) === norm(state.words[i])).length >= 5;
    state.out = read.map((w, i) => !w || (same && state.out[i]));
    state.words = read.map((w, i) => w || (same ? state.words[i] : ""));
    changed();
    const missing = read.filter(w => !w).length;
    if (missing) tell(t.missing(missing), true);
  },
};
const key = {
  label: $("lblKey"), title: () => t.frameKey, busy: () => t.finding, missing: () => t.notFoundKey,
  read(photo, cells) { cells ??= locateKey(photo); return cells && readColors(photo, cells) },
  apply({ colors, sure }) {
    leaveExample(); state.colors = colors; changed();
    if (!sure) tell(t.unsure, true);
  },
};
for (const [input, kind] of [[$("inWords"), words], [$("inKey"), key]]) input.onchange = async () => {
  const file = input.files[0]; input.value = "";
  if (!file) return;
  let photo;
  try { photo = await openPhoto(file) } catch { return tell(t.badPhoto, true) }
  readPhoto(kind, photo);
};
$("frameBtn").onclick = async () => {
  const { kind, photo } = lastPhoto;
  $("frameTitle").textContent = kind.title();
  const quad = await framePhoto($("framer"), photo);
  if (quad) readPhoto(kind, photo, quad);
};

// ---------- Commandes ----------
document.querySelectorAll("[data-team]").forEach(b => b.onclick = () => { state.team = b.dataset.team; changed() });
document.querySelectorAll("[data-bold]").forEach(b => b.onclick = () => { state.bold = b.dataset.bold; changed() });
$("rotBtn").onclick = () => { state.colors = rotate(state.colors); changed() };
$("editBtn").onclick = () => { editing = !editing; render() };
// Plateau au hasard, pour essayer. La vraie partie est mise de côté et se reprend quand on veut.
$("drawBtn").onclick = () => {
  if (!state.drawn && !state.example) store.write(REAL, state);
  state = { ...drawBoard(state.lang), lang: state.lang, team: state.team, bold: state.bold, out: Array(25).fill(false), drawn: true };
  document.querySelectorAll(".photo span").forEach(n => n.textContent = t[n.dataset.i18n]);
  $("frameBtn").hidden = true; editing = false; changed();
};
$("backBtn").onclick = () => {
  const real = store.read(REAL);
  store.write(REAL, null);
  if (!complete(real)) return render();
  state = { ...real, lang: state.lang }; changed();
};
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
