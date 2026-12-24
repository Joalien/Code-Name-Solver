import { Lexicon } from "../core/lexicon.js";
import { readerFiles } from "../vision/words.js";
import { savedLang, setBoardLang, setBoardLexicon } from "./board.js";
import { $, say, store } from "./common.js";
import { texts } from "./i18n.js";
import { setListLang, setListLexicon } from "./list.js";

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
function setSounds(on) {
  sounds = on; store.write(SOUNDS, on); boxes.forEach(b => b.checked = on);
  if (lexicon) { lexicon.sounds = on; setBoardLexicon(lexicon); setListLexicon(lexicon) }
}
boxes.forEach(b => b.onchange = () => setSounds(b.checked));

// ---------- Langue et base de mots ----------
// La version est dans l'adresse : pendant une mise en ligne, un téléphone ne peut pas garder l'ancienne base sous le nouveau nom.
const LEX = "/lex/8";
let current = null;
async function setLang(lang) {
  current = lang; lexicon = null;
  const t = texts(lang);
  document.documentElement.lang = lang; document.title = t.title; $("lang").value = lang;
  document.querySelectorAll("[data-i18n]").forEach(n => n.textContent = t[n.dataset.i18n]);
  document.querySelectorAll("[data-i18n-label]").forEach(n => n.setAttribute("aria-label", t[n.dataset.i18nLabel]));
  setBoardLang(lang); setListLang(lang); showVersion();
  const get = async path => { const r = await fetch(path); if (!r.ok) throw new Error(path); return r };
  try {
    const bytes = name => get(`${LEX}/${lang}${name}.bin`).then(r => r.arrayBuffer());
    const [meta, buf] = await Promise.all([get(`${LEX}/${lang}.json`).then(r => r.json()), bytes("")]);
    const links = meta.links ? await bytes(".links") : null;
    if (current !== lang) return;
    lexicon = new Lexicon(meta, new Int8Array(buf), links);
    setSounds(sounds); keepOffline(lang);
  } catch (e) { console.error(e); if (current === lang) for (const id of ["status", "listStatus"]) say($(id), t.loadFailed, true) }
}
$("lang").onchange = e => setLang(e.target.value);

// ---------- Mises à jour ----------
// À l'ouverture, l'app prend la dernière version si elle a du réseau. Restée ouverte, elle vérifie à chaque retour au premier plan.
let running = null;
const latest = () => fetch("/version.json", { cache: "no-store" }).then(r => r.ok ? r.json() : null).catch(() => null);
function showVersion() {
  $("version").hidden = !running;
  if (running) $("version").textContent = texts(current).version(new Date(running.date).toLocaleString(current, { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })) + ` (${running.commit})`;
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
async function keepOffline(lang) {
  const loaded = performance.getEntriesByType("resource").map(r => r.name);
  const sw = await navigator.serviceWorker?.ready;
  sw?.active?.postMessage({ keep: [...loaded, ...readerFiles(lang)] });
}

setLang(savedLang() ?? (navigator.language?.startsWith("fr") ? "fr" : "en"));
checkUpdate();
