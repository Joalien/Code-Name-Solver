import { norm } from "../core/rules.js";

// Vrai si une seule lettre sépare a et b (remplacée, ajoutée ou oubliée).
export function oneOff(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  let j = 0; while (j < Math.min(a.length, b.length) - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  return Math.max(a.length, b.length) - i - j <= 1;
}

export const isWord = (text, lexicon) => norm(text).length >= 3 && lexicon.find(text.replace(/[^\p{L}\s'-]/gu, "").trim()) >= 0;

// Deux lettres sont presque toujours un fragment de mot, sauf ces cartes-là.
const SHORT = new Set(["AS", "OR", "OS", "IF"]);

// Retient, parmi les lignes lues sur une carte, le mot le plus crédible au regard du dictionnaire.
export function snap(lines, lexicon) {
  let best = null;
  const offer = (word, score) => { if (!best || score > best.score) best = { word: word.toUpperCase(), score } };
  for (const { text, confidence } of lines) {
    const raw = text.trim().replace(/[^\p{L}\s'-]/gu, "").replace(/\s+/g, " ").trim(), n = norm(raw);
    if (n.length < 3 && !SHORT.has(n)) continue;
    const id = lexicon.find(raw);
    if (id >= 0) offer(norm(lexicon.words[id]) === n ? lexicon.words[id] : raw, confidence + (n.length === 2 ? -25 : Math.min(20, n.length * 3)));
    else {
      const near = n.length >= 5 && confidence > 30 ? lexicon.words.find(w => oneOff(norm(w), n)) : null;
      if (near) offer(near, confidence); else if (n.length >= 4 && confidence > 60) offer(raw, confidence - 25);
    }
  }
  return best?.score >= 35 ? best : null;
}
