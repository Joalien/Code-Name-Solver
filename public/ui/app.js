import { Lexicon } from "../core/lexicon.js";
import { READER_FILES } from "../vision/words.js";
import { setBoardLexicon } from "./board.js";
import { $, say, store } from "./common.js";
import { setCorrectionsLexicon } from "./corrections.js";
import { setListLexicon } from "./list.js";
import { t } from "./texts.js";

// ---------- Onglets ----------
const TAB = "code-name-solver-tab";
function openTab(name) {
  document.querySelectorAll("[data-tab]").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === name));
  document.querySelectorAll("[data-panel]").forEach(p => p.hidden = p.dataset.panel !== name);
  store.write(TAB, name); scrollTo(0, 0);
}
document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => openTab(b.dataset.tab));
openTab(store.read(TAB) === "list" ? "list" : "board");

// ---------- Homophones : un seul réglage pour les deux onglets ----------
const SOUNDS = "code-name-solver-sounds", boxes = document.querySelectorAll("[data-sounds]");
let lexicon = null, sounds = store.read(SOUNDS) !== false;
const refresh = () => { setBoardLexicon(lexicon); setListLexicon(lexicon) };
function setSounds(on) {
  sounds = on; store.write(SOUNDS, on); boxes.forEach(b => b.checked = on);
  if (lexicon) { lexicon.sounds = on; refresh() }
}
boxes.forEach(b => b.onchange = () => setSounds(b.checked));

// ---------- Textes et base de mots ----------
document.title = t.title;
document.querySelectorAll("[data-text]").forEach(n => n.textContent = t[n.dataset.text]);
document.querySelectorAll("[data-label]").forEach(n => n.setAttribute("aria-label", t[n.dataset.label]));

// La version est dans l'adresse : pendant une mise en ligne, un téléphone ne peut pas garder l'ancienne base sous le nouveau nom.
const LEX = "/lex/12/";
async function loadLexicon() {
  const get = async name => { const r = await fetch(LEX + name); if (!r.ok) throw new Error(name); return r };
  try {
    const [meta, vectors, links] = await Promise.all([get("mots.json").then(r => r.json()), ...["vecteurs.bin", "liens.bin"].map(f => get(f).then(r => r.arrayBuffer()))]);
    lexicon = new Lexicon(meta, new Int8Array(vectors), links);
    setCorrectionsLexicon(lexicon, refresh); setSounds(sounds); keepOffline();
  } catch (e) { console.error(e); for (const id of ["status", "listStatus"]) say($(id), t.loadFailed, true) }
}

// ---------- Mises à jour ----------
// À l'ouverture, l'app prend la dernière version si elle a du réseau. Restée ouverte, elle vérifie à chaque retour au premier plan.
let running = null;
const latest = () => fetch("/version.json", { cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null);
function showVersion() {
  $("version").hidden = !running;
  if (running) $("version").textContent = t.version(new Date(running.date).toLocaleString("fr", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })) + ` (${running.commit})`;
}
async function checkUpdate() {
  const found = await latest();
  if (!found) return;
  if (!running) { running = found; showVersion() }
  $("updateBtn").hidden = found.date === running.date;
}
$("updateBtn").onclick = () => location.reload();
document.addEventListener("visibilitychange", () => { if (!document.hidden) checkUpdate() });
addEventListener("online", checkUpdate);
setInterval(checkUpdate, 5 * 60 * 1000);

// ---------- Installation ----------
let installer = null;
const installed = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
$("install").hidden = !!installed;
addEventListener("beforeinstallprompt", e => { e.preventDefault(); installer = e; $("installBtn").hidden = false; $("installHelp").hidden = true });
addEventListener("appinstalled", () => { $("install").hidden = true });
$("installBtn").onclick = () => installer?.prompt();
navigator.serviceWorker?.register("/sw.js").catch(() => {});
async function keepOffline() {
  const loaded = performance.getEntriesByType("resource").map(r => r.name);
  const sw = await navigator.serviceWorker?.ready;
  sw?.active?.postMessage({ keep: [...loaded, ...READER_FILES] });
}

loadLexicon();
checkUpdate();
