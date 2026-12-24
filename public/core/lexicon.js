import { norm, isLegal, rateClue, rateLink } from "./rules.js";

// Base de proximité : un vecteur par mot, comparé par cosinus (0 = sans rapport, 100 = identique).
export class Lexicon {
  constructor({ dim, mots, indices }, bytes) {
    this.dim = dim; this.words = mots; this.v = bytes; this.index = new Map();
    this.clues = mots.map((_, i) => i).filter(i => indices[i] === "1");
    this.len = mots.map((_, i) => { let t = 0; for (let k = i * dim; k < (i + 1) * dim; k++) t += bytes[k] ** 2; return Math.sqrt(t) });
    mots.forEach((w, i) => { for (const k of [w.toUpperCase(), norm(w)]) if (!this.index.has(k)) this.index.set(k, i) });
  }
  find(word) {
    const w = word.trim().toUpperCase(), n = norm(w);
    return [w, n, n.replace(/[SX]$/, ""), n.replace(/AUX$/, "AL")].map(k => this.index.get(k)).find(i => i !== undefined) ?? -1;
  }
  near(a, b) {
    let t = 0; const { dim, v } = this;
    for (let k = 0, x = a * dim, y = b * dim; k < dim; k++) t += v[x + k] * v[y + k];
    return Math.max(0, 100 * t / (this.len[a] * this.len[b]));
  }
  solve(cards, boardWords, team, style, count) {
    return this.rank(cards, boardWords, (known, scores) => rateClue(known, scores, team, style), count);
  }
  link(cards, count) {
    return this.rank(cards, cards.map(k => k.word), rateLink, count);
  }
  // Classe tous les indices possibles, en écartant ceux qui redisent un indice déjà retenu.
  rank(cards, forbidden, rate, count) {
    const known = cards.map(k => ({ ...k, id: this.find(k.word) })).filter(k => k.id >= 0);
    const rated = [];
    for (const i of this.clues) {
      const r = rate(known, known.map(k => this.near(i, k.id)));
      if (r) rated.push({ ...r, id: i, clue: this.words[i].toUpperCase() });
    }
    rated.sort((a, b) => b.value - a.value);
    const kept = [];
    for (const c of rated) {
      if (kept.length === count) break;
      if (isLegal(c.clue, forbidden) && !kept.some(k => this.near(k.id, c.id) > 65)) kept.push(c);
    }
    return kept;
  }
}
