// Règles du jeu et note d'un indice : ni affichage, ni langue, ni photo.
// Couleurs : B bleu, R rouge, N neutre, X assassin.
export const norm = s => String(s ?? "").replace(/œ/gi, "oe").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const rotate = colors => colors.map((_, i) => colors[(4 - i % 5) * 5 + Math.floor(i / 5)]);

const DANGER = { X: 3, enemy: 1, N: .4 };
// Style de jeu : poids du risque et proximité minimale d'un mot visé.
export const BOLD = { low: { risk: 1.8, min: 36 }, mid: { risk: 1, min: 28 }, high: { risk: .5, min: 20 } };
const SOFT = 5;   // écart de proximité en dessous duquel deux mots se confondent


// Refuse un mot du plateau, un mot qui le contient ou un mot de la même racine.
export function isLegal(clue, words) {
  const c = norm(clue);
  return !words.some(w => {
    const n = norm(w), short = Math.min(n.length, c.length);
    let p = 0; while (p < short && n[p] === c[p]) p++;
    return n === c || (p >= 3 && p >= short * .75) || (short >= 4 && (n.includes(c) || c.includes(n)));
  });
}

// Choisit le nombre à annoncer : gain des mots visés moins le risque que chaque mauvais mot passe devant.
export function rateClue(cards, scores, team, style) {
  const all = cards.map((k, j) => ({ ...k, s: scores[j] }));
  const mine = all.filter(k => k.color === team).sort((a, b) => b.s - a.s);
  const bad = all.filter(k => k.color !== team).sort((a, b) => b.s - a.s);
  let best = null, gain = 0;
  for (let n = 1; n <= mine.length && mine[n - 1].s >= style.min; n++) {
    const last = mine[n - 1].s;
    gain += Math.min(1, last / 45);
    const risk = style.risk * bad.reduce((t, k) => t + (DANGER[k.color] ?? DANGER.enemy) / (1 + Math.exp((last - k.s) / SOFT)), 0);
    if (!best || gain - risk > best.value) best = { value: gain - risk, targets: mine.slice(0, n), threat: bad[0] ?? null };
  }
  return best;
}

// Mode liste : l'indice doit relier tous les mots voulus, le moins bien relié compte double, et rester loin des mots à éviter.
export function rateLink(cards, scores) {
  const all = cards.map((k, j) => ({ ...k, s: scores[j] }));
  const targets = all.filter(k => !k.avoid).sort((a, b) => b.s - a.s), bad = all.filter(k => k.avoid).sort((a, b) => b.s - a.s);
  if (!targets.length) return null;
  const least = targets.at(-1).s, mean = targets.reduce((t, k) => t + Math.min(70, k.s), 0) / targets.length;
  const risk = bad.reduce((t, k) => t + 1.5 * Math.max(0, k.s - least + 12), 0);
  return mean < 12 ? null : { value: mean + 2 * Math.min(45, least) - risk, targets, threat: bad[0] ?? null };
}

export function countColors(colors) {
  const n = c => colors.filter(x => x === c).length;
  const counts = { B: n("B"), R: n("R"), N: n("N"), X: n("X") };
  return { counts, regular: counts.X === 1 && counts.N === 7 && Math.abs(counts.B - counts.R) === 1 };
}
