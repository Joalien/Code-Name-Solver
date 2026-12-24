import { norm } from "../core/rules.js";
import { $, clueCard, el, say, store } from "./common.js";
import { texts } from "./i18n.js";

// Onglet Liste : quelques mots écrits à la main, à relier (bleu) ou à éviter (rouge).
const KEY = "code-name-solver-list", WEAK = 20;
const saved = store.read(KEY);
let words = Array.isArray(saved) ? saved : [], lang = null, t = null, lexicon = null, shown = 4, selected = 0;

function changed() { shown = 4; selected = 0; store.write(KEY, words); render() }

function render() {
  $("chips").replaceChildren(...words.map((k, i) => {
    const chip = el("div", "chip"), flip = el("button", "", k.word), drop = el("button", "", "×");
    chip.dataset.c = k.avoid ? "R" : "B";
    flip.title = t.swap; flip.setAttribute("aria-label", `${k.word}, ${k.avoid ? t.avoid : t.link}. ${t.swap}`);
    flip.onclick = () => { k.avoid = !k.avoid; changed() };
    drop.setAttribute("aria-label", t.remove(k.word)); drop.onclick = () => { words.splice(i, 1); changed() };
    chip.append(flip, drop);
    return chip;
  }));
  $("clearBtn").hidden = !words.length;
  const status = $("listStatus"), unknown = lexicon ? words.filter(k => lexicon.find(k.word) < 0) : [];
  const ready = lexicon && words.some(k => !k.avoid && !unknown.includes(k)), clues = ready ? lexicon.link(words, shown) : [];
  if (!lexicon) say(status, t.loading);
  else if (unknown.length) say(status, t.ignored(unknown.map(k => k.word).join(", ")), true);
  else if (!ready) say(status, t.listEmpty);
  else if (!clues.length) say(status, t.listNone, true);
  else say(status, clues[0].targets.at(-1).s < WEAK ? t.listWeak : "", true);
  $("listClues").replaceChildren(...clues.map((c, i) => { const d = clueCard(c, lang, lexicon, i === selected); d.onclick = () => { selected = i; render() }; return d }));
  $("listMore").hidden = clues.length < shown || shown >= 20;
}

$("listForm").onsubmit = e => {
  e.preventDefault();
  const avoid = e.submitter?.value === "avoid";
  for (const word of $("listWord").value.split(/[,;\n]/).map(w => w.trim().toUpperCase()).filter(w => norm(w))) {
    const known = words.find(k => norm(k.word) === norm(word));
    if (known) known.avoid = avoid; else words.push({ word, avoid });
  }
  $("listWord").value = ""; $("listWord").focus(); changed();
};
$("clearBtn").onclick = () => { words = []; changed() };
$("listMore").onclick = () => { shown += 4; render() };

export function setListLang(l) { lang = l; t = texts(l); lexicon = null; $("listWord").placeholder = t.listWord; render() }
export function setListLexicon(lex) { lexicon = lex; render() }
