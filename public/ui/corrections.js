import { $, el, store } from "./common.js";
import { t } from "./texts.js";

// Liens que le joueur a jetés : gardés sur le téléphone, ignorés aussitôt par les deux onglets.
const KEY = "code-name-solver-refused";
const saved = store.read(KEY);
let refused = Array.isArray(saved) ? saved : [], lexicon = null, refresh = () => {}, timer = 0;

const same = ([a, b], [c, d]) => (a === c && b === d) || (a === d && b === c);
const pairText = pair => pair.join(" / ");

function apply() {
  store.write(KEY, refused);
  lexicon?.refuse(refused);
  render(); refresh();
}
function restore(pair) { refused = refused.filter(p => !same(p, pair)); $("toast").hidden = true; apply() }

export function refuseLink(word, clue) {
  const pair = [word, clue];
  if (!refused.some(p => same(p, pair))) refused.push(pair);
  apply();
  $("toastText").textContent = t.refused(word, clue); $("toast").hidden = false;
  $("undoBtn").onclick = () => restore(pair);
  clearTimeout(timer); timer = setTimeout(() => { $("toast").hidden = true }, 7000);
}

function render() {
  $("refused").hidden = !refused.length;
  $("refusedTitle").textContent = t.refusedTitle(refused.length);
  $("refusedList").replaceChildren(...refused.map(pair => {
    const line = el("li", "", pairText(pair)), back = el("button", "", t.restore);
    back.setAttribute("aria-label", t.restoreLink(...pair)); back.onclick = () => restore(pair);
    line.append(back);
    return line;
  }));
}

// Même écriture que tools/exclusions.txt, pour les ajouter à la base de tout le monde.
$("sendBtn").onclick = async () => {
  const text = refused.map(pairText).join("\n");
  try {
    if (navigator.share) return await navigator.share({ text });
    await navigator.clipboard.writeText(text); $("sendBtn").textContent = t.copied;
    setTimeout(() => { $("sendBtn").textContent = t.send }, 2500);
  } catch (e) { if (e.name !== "AbortError") console.error(e) }
};

render();
export function setCorrectionsLexicon(lex, onChange) { lexicon = lex; refresh = onChange; lexicon.refuse(refused) }
