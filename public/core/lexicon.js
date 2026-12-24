import { norm, isLegal, rateClue, rateLink } from "./rules.js";

const SENSE = .75, SOUND = .6, DOUBLE = .9, VERB = .7;      // part gardée quand le lien passe par un autre sens, un homophone, un mot écrit pareil aux accents près, une forme de verbe
const ALONE = .85, AGREE = .15;       // part gardée d'un lien calculé que les joueurs n'ont pas donné ; renfort quand ils sont d'accord
const BRIDGE = .42;                    // part transmise par une expression (MASQUE → « masque de ski » → HIVER)
const HOPE = .6;                       // un tel rebond suffit à faire un piège, mais ne compte qu'en partie pour un mot visé
const SITUATION = [55, 40];               // force des liens écrits à la main : forts, puis moyens
const MANY = 65536;                    // plus que le nombre de sens d'un mot : EAU figure dans des centaines d'expressions
const CIRCLE = 45, TIE = .33;       // voisins examinés pour séparer les sens, et proximité qui les réunit

// Base de proximité : un vecteur par mot, comparé par cosinus (0 = sans rapport, 100 = identique).
export class Lexicon {
  constructor({ dim, mots, indices, homophones, doubles, expressions, vagues, situations }, bytes, links) {
    this.dim = dim; this.words = mots; this.homophones = homophones; this.vague = new Set(vagues); this.index = new Map(); this.links = new Map(); this.meanings = new Map(); this.sounds = true; this.refused = new Map();
    this.v = new Float32Array(bytes.length);
    for (let i = 0; i < bytes.length / dim; i++) {
      let t = 0; for (let k = i * dim; k < (i + 1) * dim; k++) t += bytes[k] ** 2;
      t = Math.sqrt(t); for (let k = i * dim; k < (i + 1) * dim; k++) this.v[k] = bytes[k] / t;
    }
    // Mots de mêmes lettres (FORÊT : foret ; FRAISE : fraiser). Leurs vecteurs suivent ceux des mots.
    this.exact = new Map(mots.map((w, i) => [w, i])); this.doubles = new Map();
    doubles.forEach(([i, via], n) => this.doubles.set(i, [...this.doubles.get(i) ?? [], { vector: this.vector(mots.length + n), ...(norm(via) === norm(mots[i]) ? { share: DOUBLE, kind: "spelling" } : { share: VERB, kind: "verb" }), via, id: this.exact.get(via) }]));
    this.clues = mots.map((_, i) => i).filter(i => indices[i] === "1");
    this.others = mots.map((_, i) => i).filter(i => indices[i] !== "1");
    this.clueAt = new Map(this.clues.map((i, n) => [i, n]));
    this.expressions = new Map();
    for (const [a, b, force, text] of expressions) for (const [x, y] of [[a, b], [b, a]]) {
      if (!this.expressions.has(x)) this.expressions.set(x, []);
      this.expressions.get(x).push([y, force, text]);
    }
    // Liens de situation (COSTUME : entreprise), que ni les joueurs ni le calcul ne donnent : paires de mots à plat.
    this.situations = new Map();
    situations.forEach((pairs, level) => { for (let j = 0; j < pairs.length; j += 2) for (const [x, y] of [[pairs[j], pairs[j + 1]], [pairs[j + 1], pairs[j]]]) {
      if (!this.clueAt.has(y)) continue;
      if (!this.situations.has(x)) this.situations.set(x, []);
      this.situations.get(x).push([this.clueAt.get(y), SITUATION[level]]);
    } });
    this.readPlayed(links);
    mots.forEach((w, i) => { for (const k of [w.toUpperCase(), norm(w)]) if (!this.index.has(k)) this.index.set(k, i) });
  }
  find(word) {
    const w = word.trim().toUpperCase(), n = norm(w);
    return [w, n, n.replace(/[SX]$/, ""), n.replace(/AUX$/, "AL")].map(k => this.index.get(k)).find(i => i !== undefined) ?? -1;
  }
  // Associations données par des joueurs (JeuxDeMots) ; format décrit dans tools/build_links.py.
  readPlayed(buffer) {
    const n = this.words.length, sizes = new Uint16Array(buffer, 0, n), total = sizes.reduce((t, x) => t + x, 0);
    const clue = new Uint16Array(buffer, 2 * n, total), force = new Uint8Array(buffer, 2 * n + 2 * total, total);
    let at = 0;
    this.played = Array.from(sizes, size => { const row = { clue: clue.subarray(at, at + size), force: force.subarray(at, at + size) }; at += size; return row });
  }
  // Parcourt les indices liés à un mot ; les rangs suivants sont des mots qui ne servent qu'à expliquer.
  eachClue(id, visit) {
    const { clue, force } = this.played[id];
    for (let j = 0; j < clue.length; j++) if (clue[j] < this.clues.length) visit(clue[j], force[j]);
  }
  vector(i) { return this.v.subarray(i * this.dim, (i + 1) * this.dim) }
  near(a, b) { return Math.max(0, 100 * dot(this.vector(a), this.vector(b))) }

  // Les sens d'un mot : lui-même, puis chaque groupe de voisins qui ne se ressemblent pas entre eux
  // (SOURIS : le rongeur, le clavier), puis les mots de mêmes lettres, ceux qui se prononcent pareil
  // (MER : mère, maire), et enfin les expressions où il figure (MASQUE : masque de ski).
  senses(id) {
    if (this.meanings.has(id)) return this.meanings.get(id);
    const self = this.vector(id), word = this.words[id], list = [{ vector: self, share: 1, via: null, kind: "self", id }];
    const circle = this.words.map((w, i) => ({ i, s: i === id ? 0 : dot(self, this.vector(i)) })).filter(k => k.s > .3)
      .sort((a, b) => b.s - a.s).filter(k => isLegal(this.words[k.i], [word])).slice(0, CIRCLE);
    const groups = [];
    for (const k of circle) {
      const v = this.vector(k.i), best = groups.map(g => ({ g, s: dot(v, unit(g.sum)) })).sort((a, b) => b.s - a.s)[0];
      if (best?.s > TIE) { best.g.sum.forEach((x, d) => best.g.sum[d] = x + v[d]); best.g.of.push(k.i) }
      else groups.push({ sum: Float32Array.from(v), of: [k.i] });
    }
    if (groups.length > 1) for (const g of groups) if (g.of.length >= 2) list.push({ vector: unit(g.sum), share: SENSE, via: this.words[g.of[0]], kind: "sense" });
    list.push(...this.doubles.get(id) ?? []);
    for (const w of this.homophones[word] ?? []) { const i = this.exact.get(w); list.push({ vector: this.vector(i), share: SOUND, via: w, kind: "sound", sound: true, id: i }) }
    for (const [i, force, text] of this.expressions.get(id) ?? []) list.push({ id: i, share: BRIDGE, via: text, kind: "expression", force });
    this.meanings.set(id, list);
    return list;
  }

  // Proximité d'un mot du plateau avec chaque indice possible, par son meilleur sens. Calculée une fois par mot.
  linksOf(id) {
    const key = id + (this.sounds ? "♪" : "");
    let row = this.links.get(key);
    if (!row) {
      const senses = this.senses(id).filter(s => this.sounds || !s.sound), score = new Float32Array(this.clues.length), via = new Uint32Array(this.clues.length);
      this.clues.forEach((c, n) => {
        [{ vector: this.vector(c), share: 1 }, ...this.doubles.get(c) ?? []].forEach((v, m) => senses.forEach((s, k) => {
          if (!s.vector) return;
          const x = 100 * s.share * v.share * dot(s.vector, v.vector);
          if (x > score[n]) { score[n] = x; via[n] = m * MANY + k }
        }));
      });
      const byPlayers = this.addPlayed(senses, score, via);
      this.links.set(key, row = { id, senses, score, via, byPlayers, bounce: this.bouncesOf(senses, score.length) });
    }
    return row;
  }

  // Ce que disent les joueurs, ou un lien écrit à la main, l'emporte sur le calcul ; quand les deux sont d'accord, le lien se renforce.
  addPlayed(senses, score, via) {
    const force = new Float32Array(score.length), by = new Uint16Array(score.length), byPlayers = new Uint8Array(score.length), from = new Uint8Array(score.length);
    const offer = (n, x, k, origin = 1) => { if (x > force[n]) { force[n] = x; by[n] = k; from[n] = origin } };
    senses.forEach(({ id, share, force: own }, k) => {
      if (id === undefined) return;
      if (!own) {
        this.eachClue(id, (n, x) => offer(n, share * x, k));
        for (const [n, x] of this.situations.get(id) ?? []) offer(n, share * x, k, 3);
      }
      else if (this.clueAt.has(id)) offer(this.clueAt.get(id), own, k);
    });
    for (let n = 0; n < score.length; n++) {
      const computed = ALONE * score[n], agree = AGREE * Math.min(force[n], computed);
      if (force[n] > computed) { via[n] = by[n]; byPlayers[n] = from[n] } else if (from[n] === 1) byPlayers[n] = 2;   // 1 : donné par les joueurs ; 2 : aussi, mais plus faible que le calcul ; 3 : écrit à la main
      score[n] = Math.min(100, Math.max(force[n], computed) + agree);
    }
    return byPlayers;
  }
  // Liens en deux temps, par l'autre mot d'une expression : { force, via } pour chaque indice possible.
  bouncesOf(senses, size) {
    const force = new Float32Array(size), via = new Uint16Array(size);
    senses.forEach(({ id, share, force: own }, k) => {
      if (!own || this.vague.has(id)) return;
      this.eachClue(id, (n, own) => { const x = share * own; if (x > force[n]) { force[n] = x; via[n] = k } });
    });
    return { force, via };
  }

  // Paires de mots que le joueur ne veut plus voir reliées, dans un sens comme dans l'autre.
  refuse(pairs) {
    this.refused = new Map();
    for (const [a, b] of pairs.map(p => p.map(w => this.exact.get(w)))) for (const [x, y] of [[a, b], [b, a]]) {
      if (x === undefined || !this.clueAt.has(y)) continue;
      this.refused.set(x, (this.refused.get(x) ?? new Set()).add(this.clueAt.get(y)));
    }
  }

  // Lien d'un mot du plateau avec le n-ième indice : sa force `s`, et par quoi il passe (`via` et `kind` côté mot, `clueVia` côté indice).
  // `wary` : le mot est à éviter, un simple rebond compte alors en entier.
  linkAt(row, n, wary) {
    if (this.refused.get(row.id)?.has(n)) return { s: 0, via: null, kind: "self", players: 0, clueVia: null };
    const bounce = row.bounce.force[n] * (wary ? 1 : HOPE);
    if (bounce > row.score[n]) { const { via, id } = row.senses[row.bounce.via[n]]; return { s: bounce, via, kind: "bounce", partner: this.words[id], clueVia: null, players: 1 } }
    const { via, sound, kind } = row.senses[row.via[n] % MANY], m = Math.floor(row.via[n] / MANY);
    return { s: row.score[n], via, sound, kind, players: row.byPlayers[n], clueVia: m ? this.doubles.get(this.clues[n])[m - 1].via : null };
  }

  // Mots liés à la fois à `a` et à `b`, pour expliquer un lien peu évident.
  common(a, b, count = 3) {
    const both = [];
    const near = new Map(); this.played[a].clue.forEach((n, j) => near.set(n, this.played[a].force[j]));
    this.played[b].clue.forEach((n, j) => { if (near.has(n)) both.push([this.clues[n] ?? this.others[n - this.clues.length], Math.min(near.get(n), this.played[b].force[j])]) });
    const kept = [];
    for (const [i] of both.filter(([i]) => !this.vague.has(i)).sort((x, y) => y[1] - x[1])) {
      if (kept.length === count) break;
      if (isLegal(this.words[i], [this.words[a], this.words[b], ...kept])) kept.push(this.words[i]);
    }
    return kept;
  }

  solve(cards, boardWords, team, style, count) {
    return this.rank(cards, boardWords, (known, scores) => rateClue(known, scores, team, style), k => k.color !== team, count);
  }
  link(cards, count) {
    return this.rank(cards, cards.map(k => k.word), rateLink, k => k.avoid, count);
  }
  // Classe tous les indices possibles, en écartant ceux qui redisent un indice déjà retenu.
  rank(cards, boardWords, rate, isBad, count) {
    const known = cards.map(k => ({ ...k, id: this.find(k.word) })).filter(k => k.id >= 0), rows = known.map(k => this.linksOf(k.id));
    // Dire à voix haute un homophone d'un mot du plateau reviendrait à dire ce mot.
    const forbidden = [...boardWords, ...known.flatMap(k => [...this.homophones[this.words[k.id]] ?? [], ...(this.doubles.get(k.id) ?? []).map(d => d.via)])];
    const rated = [];
    this.clues.forEach((id, n) => {
      const links = rows.map((row, j) => this.linkAt(row, n, isBad(known[j])));
      const r = rate(known.map((k, j) => ({ ...k, sense: links[j] })), links.map(l => l.s));
      if (r) rated.push({ ...r, id, clue: this.words[id].toUpperCase() });
    });
    rated.sort((a, b) => b.value - a.value);
    const kept = [];
    for (const c of rated) {
      if (kept.length === count) break;
      if (isLegal(c.clue, [...forbidden, ...kept.map(k => k.clue)]) && !kept.some(k => this.near(k.id, c.id) > 65)) kept.push(c);
    }
    return kept;
  }
}

function dot(a, b) { let t = 0; for (let k = 0; k < a.length; k++) t += a[k] * b[k]; return t }
function unit(v) { const n = Math.sqrt(dot(v, v)); return v.map(x => x / n) }
