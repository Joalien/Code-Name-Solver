import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BOLD, countColors, isLegal, rateClue, rotate } from "../public/core/rules.js";
import { Lexicon } from "../public/core/lexicon.js";
import { DRAWABLE, drawBoard } from "../public/core/draw.js";
import { classifyColors } from "../public/vision/colors.js";
import { findLattice } from "../public/vision/lattice.js";
import { squareToQuad } from "../public/vision/warp.js";
import { oneOff, snap } from "../public/vision/snap.js";
import { EXAMPLE_WORDS } from "../public/ui/texts.js";

const read = f => { const b = readFileSync("public/lex/12/" + f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length) };
const load = () => new Lexicon(JSON.parse(readFileSync("public/lex/12/mots.json")), new Int8Array(read("vecteurs.bin")), read("liens.bin"));
const colors = [..."NRBNBBRRNBRBBNBRBRNXNBRRN"];

test("un indice de la même famille qu'un mot du plateau est refusé", () => {
  assert.equal(isLegal("MONTAGNARD", ["MONTAGNE"]), false);
  assert.equal(isLegal("neigeux", ["NEIGE"]), false);
  assert.equal(isLegal("FRAISE", ["GLACE", "ORANGE"]), true);
});
test("quatre quarts de tour rendent la grille de départ", () => {
  assert.deepEqual(rotate(rotate(rotate(rotate(colors)))), colors);
  assert.equal(rotate([..."abcdefghijklmnopqrstuvwxy"])[0], "u");
});
test("un mot noir trop proche fait baisser le nombre annoncé", () => {
  const cards = ["B", "B", "X"].map((color, i) => ({ word: "m" + i, color, i }));
  assert.equal(rateClue(cards, [60, 40, 5], "B", BOLD.mid).targets.length, 2);
  assert.equal(rateClue(cards, [60, 40, 45], "B", BOLD.mid).targets.length, 1);
});
test("les couleurs se lisent sous une lumière chaude ou faible", () => {
  const base = { B: [40, 95, 170], R: [190, 60, 45], N: [215, 200, 165], X: [25, 25, 28] };
  for (const light of [[1, 1, 1], [1, .8, .55], [.5, .48, .5], [.8, .9, 1]]) {
    const r = classifyColors(colors.map((c, i) => base[c].map((v, k) => v * light[k] * (.85 + (i % 7) * .04))));
    assert.deepEqual(r.colors, colors); assert.ok(r.sure);
  }
});
test("le redressement passe par les quatre coins", () => {
  const q = [{ x: 10, y: 20 }, { x: 200, y: 5 }, { x: 220, y: 180 }, { x: 0, y: 150 }], at = squareToQuad(q);
  [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], i) => { const p = at(u, v); assert.ok(Math.hypot(p.x - q[i].x, p.y - q[i].y) < 1e-6) });
});
test("une lettre mal lue est rattrapée par le dictionnaire", () => {
  assert.ok(oneOff("CHATEAU", "CHATEAO")); assert.ok(!oneOff("LION", "LIENS"));
  const fr = load();
  assert.equal(snap([{ text: "CHÂTEAO", confidence: 70 }], fr).word, "CHÂTEAU");
  assert.equal(snap([{ text: "|| _", confidence: 90 }], fr), null);
});
test("la grille se retrouve malgré l'inclinaison, les trous et les intrus", () => {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const at = squareToQuad([{ x: 80, y: 120 }, { x: 900, y: 60 }, { x: 980, y: 700 }, { x: 30, y: 640 }]);
  for (let run = 0; run < 20; run++) {
    const cells = Array.from({ length: 25 }, (_, k) => { const p = at((k % 5 + .5) / 5, (Math.floor(k / 5) + .5) / 5); return { x: p.x + rnd() * 16 - 8, y: p.y + rnd() * 16 - 8, k } });
    const points = [...cells.filter(c => c.k % 6 !== run % 6), ...Array.from({ length: 12 }, () => ({ x: rnd() * 1000, y: rnd() * 800, weight: .2 }))];
    const grid = findLattice(points, 12);
    assert.ok(grid?.sure, "essai " + run);
    cells.forEach(({ x, y, k }) => { const q = grid.at(k % 5, Math.floor(k / 5)); assert.ok(Math.hypot(q.x - x, q.y - y) < 35, `essai ${run}, case ${k}`) });
  }
  assert.equal(findLattice(Array.from({ length: 30 }, () => ({ x: rnd() * 1000, y: rnd() * 800 })), 13), null);
});
test("le mode liste relie tous les mots et s'écarte des mots à éviter", () => {
  const fr = load(), link = ["neige", "montagne", "glace"].map(word => ({ word }));
  assert.ok(fr.link(link, 3).some(c => c.clue === "HIVER"));
  const kept = fr.link([...link, { word: "hiver", avoid: true }, { word: "volcan", avoid: true }], 4);
  assert.ok(kept.every(c => c.clue !== "HIVER" && c.targets.length === 3));
  assert.deepEqual(fr.link([{ word: "ski", avoid: true }], 4), []);
});
test("un mot se relie par n'importe lequel de ses sens, et par ses homophones", () => {
  const fr = load(), via = (word, clue) => { const row = fr.linksOf(fr.find(word)), n = fr.clues.indexOf(fr.find(clue)); return { s: row.score[n], sense: fr.linkAt(row, n) } };
  assert.ok(via("souris", "ordinateur").s > 45 && via("souris", "chat").s > 45);
  assert.ok(via("cellule", "prison").s > 60 && via("cellule", "biologie").s > 60);
  assert.equal(via("mer", "famille").sense.via, "mère");
  assert.ok(fr.link([{ word: "mer" }], 20).every(c => !["MAIRE", "MÈRE"].includes(c.clue)));
  fr.sounds = false; assert.ok(via("mer", "famille").s < 15);
});
test("les mots de mêmes lettres comptent, des deux côtés du lien", () => {
  const fr = load(), path = (word, clue) => { const row = fr.linksOf(fr.find(word)), n = fr.clues.indexOf(fr.find(clue)); return { s: row.score[n], ...fr.linkAt(row, n) } };
  const drill = path("forêt", "fraise");
  assert.equal(drill.via, "foret"); assert.ok(drill.s > 24);
  assert.equal(path("forêt", "outil").via, "foret"); assert.equal(path("pêche", "confession").via, "péché");
  assert.equal(path("forêt", "arbre").via, null);
  const drilled = fr.link([{ word: "forêt" }, { word: "fraise" }], 8).find(c => c.clue === "OUTIL");
  assert.equal(drilled.targets.find(k => k.word === "forêt").sense.via, "foret");
});
test("les associations de joueurs comblent ce que le calcul ignore", () => {
  const fr = load(), s = (word, clue) => fr.linksOf(fr.find(word)).score[fr.clues.indexOf(fr.find(clue))];
  for (const [word, clue] of [["fraise", "dentiste"], ["livre", "poids"], ["bar", "poisson"], ["mine", "crayon"], ["glace", "miroir"]]) assert.ok(s(word, clue) > 40, word + " / " + clue);
  assert.ok(s("avion", "fraise") < 10);
});
test("les liens de situation comblent ce que joueurs et calcul ignorent", () => {
  const fr = load(), at = (word, clue) => fr.linkAt(fr.linksOf(fr.find(word)), fr.clueAt.get(fr.find(clue)));
  for (const word of ["costume", "coiffeur", "cadre", "orange", "voiture"]) assert.ok(at(word, "entreprise").s >= 28, word);
  assert.equal(at("costume", "entreprise").players, 3);
  assert.ok(![...fr.expressions.values()].flat().some(([, , text]) => text === "aller à pas de poule"));
  assert.ok(at("citrouille", "cendrillon").s >= 28);
});
test("une paire exclue ne relie plus ses deux mots, sans toucher aux autres liens", () => {
  const fr = load(), s = (word, clue) => fr.linkAt(fr.linksOf(fr.find(word)), fr.clueAt.get(fr.find(clue))).s;
  for (const clue of ["armement", "casque"]) assert.ok(s("salade", clue) < 20, clue);
  assert.ok(s("salade", "tomate") > 50 && s("casque", "moto") > 50);
});
test("un lien jeté par le joueur disparaît dans les deux sens, et revient quand il le remet", () => {
  const fr = load(), s = (word, clue) => fr.linkAt(fr.linksOf(fr.find(word)), fr.clueAt.get(fr.find(clue))).s, before = s("neige", "hiver");
  fr.refuse([["neige", "hiver"], ["mot-disparu", "hiver"]]);
  assert.equal(s("neige", "hiver"), 0); assert.equal(s("hiver", "neige"), 0); assert.ok(s("neige", "ski") > 40);
  assert.ok(fr.link([{ word: "neige" }, { word: "glace" }], 8).every(c => c.clue !== "HIVER"));
  fr.refuse([]); assert.equal(s("neige", "hiver"), before);
});
test("les mots du jeu qui manquaient à la base sont reconnus, « œ » compris", () => {
  const fr = load();
  for (const w of ["ALIEN", "ASTÉRIX", "KIWI", "MOLIÈRE", "SEPT", "ŒIL", "CŒUR", "NŒUD", "BŒUF"]) assert.ok(fr.find(w) >= 0, w);
});
test("une expression relie ses deux mots, et rebondit surtout pour signaler un piège", () => {
  const fr = load(), at = (word, clue, wary) => fr.linkAt(fr.linksOf(fr.find(word)), fr.clues.indexOf(fr.find(clue)), wary);
  assert.ok(at("avocat", "diable").s > 40);
  assert.equal(at("masque", "hiver", true).via, "masque de ski");
  assert.ok(at("masque", "hiver", true).s > 20 && at("masque", "hiver", false).s < 20);
});
test("un lien peu évident s'explique par les mots communs", () => {
  const fr = load(), shared = fr.common(fr.find("lune"), fr.find("hiver"));
  console.log("lune / hiver :", shared.join(", "), "| lune / froid :", fr.common(fr.find("lune"), fr.find("froid")).join(", "));
  assert.ok(shared.length > 0 && !shared.includes("lune") && !shared.includes("hiver"));
});
test("un plateau au hasard respecte la carte-clé et ne tire que des mots connus", () => {
  const fr = load();
  assert.deepEqual(DRAWABLE.filter(w => fr.find(w) < 0), []);
  for (let run = 0; run < 30; run++) {
    const { words, colors } = drawBoard();
    assert.equal(new Set(words).size, 25); assert.ok(countColors(colors).regular);
  }
});
test("aucun plateau ne fait échouer la recherche, même avec des mots de cent expressions", () => {
  let seed = 9; const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, fr = load();
  for (const w of DRAWABLE) { const row = fr.linksOf(fr.find(w)); for (let n = 0; n < fr.clues.length; n += 90) assert.ok(fr.linkAt(row, n, true).s >= 0) }
  for (let run = 0; run < 10; run++) {
    const { words, colors } = drawBoard(random), cards = words.map((word, i) => ({ word, color: colors[i], i }));
    assert.ok(fr.solve(cards, words, "B", BOLD.mid, 3).length, words.join(" "));
  }
});
test("les mots en « œ » gardent leurs associations", () => {
  const fr = load();
  assert.ok(fr.linkAt(fr.linksOf(fr.find("montagne")), fr.clueAt.get(fr.find("oeuf"))).s > 35);
  console.log("montagne / oeuf :", fr.common(fr.find("montagne"), fr.find("oeuf")).join(", "));
});
test("le plateau d'exemple a de bons indices", () => {
  const fr = load(), words = EXAMPLE_WORDS, cards = words.map((word, i) => ({ word, color: colors[i], i })), clues = fr.solve(cards, words, "B", BOLD.mid, 6);
  console.log(clues.map(c => `${c.clue} ${c.targets.map(t => t.word)}`).join(" | "));
  assert.equal(clues.length, 6);
  for (const c of clues) assert.ok(isLegal(c.clue, words) && c.targets.every(t => t.color === "B"));
});
