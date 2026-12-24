import { t } from "./texts.js";

export const $ = id => document.getElementById(id);
export const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n };
export const store = {
  read(key) { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } },
  write(key, value) { try { localStorage.setItem(key, JSON.stringify(value)) } catch {} },
};
export function say(node, text, warn) { node.hidden = !text; node.textContent = text || ""; node.classList.toggle("warn", !!warn) }

// Précise par où passe le lien : « SOURIS 52 (clavier) », « MER 45 (♪ mère) », « FORÊT 40 (foret ↔ fraiser) ».
function path(s) {
  const word = s?.via && (s.sound ? "♪ " : "") + s.via;
  return word || s?.clueVia ? ` (${[word, s.clueVia].filter(Boolean).join(" ↔ ")})` : "";
}
const link = k => `${k.word} ${Math.round(k.s)}${path(k.sense)}`;

// Dit pourquoi un mot et l'indice vont ensemble. Un lien faible ou calculé est complété par ce que les deux ont en commun.
function reason(k, clue, lexicon) {
  const { via, kind, partner, clueVia, players } = k.sense, parts = [];
  if (kind === "bounce") parts.push(t.why.bounce(via, partner, clue.clue));
  else if (kind !== "self") parts.push(t.why[kind](via));
  if (clueVia) parts.push(t.why.clueVia(clue.clue, clueVia));
  if (kind !== "bounce" && kind !== "expression") parts.push(!players ? t.why.computed : players === 3 ? t.why.situation : players === 2 ? t.why.both : k.s >= 55 ? t.why.often : k.s >= 35 ? t.why.some : t.why.few);
  if (kind === "self" && (players !== 1 || k.s < 55)) {
    const shared = lexicon.common(k.id, clue.id);
    if (shared.length) parts.push(t.why.common(shared.join(", ")));
  }
  return parts.map(p => p[0].toUpperCase() + p.slice(1) + ".").join(" ");
}

// Un indice proposé : le mot, le nombre, les mots visés et le piège. `threatName` nomme la couleur du piège.
// Choisi (`open`), il détaille la raison de chaque lien.
export function clueCard(clue, lexicon, open, threatName) {
  const d = el("button", "clue"), h = el("span", "head"), k = clue.threat, near = k && k.s >= clue.targets.at(-1).s - 6;
  h.append(el("span", "", clue.clue), el("span", "", clue.targets.length));
  d.setAttribute("aria-pressed", open);
  if (open) {
    const list = el("span", "whys");
    for (const x of k ? [...clue.targets, k] : clue.targets) {
      const line = el("span", "why" + (x === k ? " trap" : ""));
      line.append(el("b", "", `${x === k ? t.why.trap + " " : ""}${x.word} ${Math.round(x.s)}`), el("span", "", reason(x, clue, lexicon)));
      list.append(line);
    }
    d.append(h, list);
    return d;
  }
  d.append(h, el("span", "words", clue.targets.map(link).join(", ")));
  if (k || threatName) d.append(el("span", "small" + (near ? " warn" : ""), k ? (near ? t.trapNear : t.trap)(link(k), threatName?.(k) ?? t.names.R) : t.noTrap));
  return d;
}
