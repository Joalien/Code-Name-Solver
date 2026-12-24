import { texts } from "./i18n.js";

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

// Un indice proposé : le mot, le nombre, les mots visés et le piège. `threatName` nomme la couleur du piège.
export function clueCard(clue, lang, threatName) {
  const t = texts(lang), d = el("button", "clue"), h = el("span", "head"), k = clue.threat, near = k && k.s >= clue.targets.at(-1).s - 6;
  h.append(el("span", "", clue.clue), el("span", "", clue.targets.length));
  d.append(h, el("span", "words", clue.targets.map(link).join(", ")));
  if (k || threatName) d.append(el("span", "small" + (near ? " warn" : ""), k ? (near ? t.trapNear : t.trap)(link(k), threatName?.(k) ?? t.names.R) : t.noTrap));
  return d;
}
