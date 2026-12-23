import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BOLD, isLegal, rateClue, rotate } from "../public/core/rules.js";
import { Lexicon } from "../public/core/lexicon.js";
import { classifyColors } from "../public/vision/colors.js";
import { squareToQuad } from "../public/vision/warp.js";
import { oneOff, snap } from "../public/vision/snap.js";
import { EXAMPLE_WORDS, LANGS, texts } from "../public/ui/i18n.js";

const load = l => { const b = readFileSync(`public/lex/${l}.bin`); return new Lexicon(JSON.parse(readFileSync(`public/lex/${l}.json`)), new Int8Array(b.buffer, b.byteOffset, b.length)) };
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
  const fr = load("fr");
  assert.equal(snap([{ text: "CHÂTEAO", confidence: 70 }], fr).word, "CHÂTEAU");
  assert.equal(snap([{ text: "|| _", confidence: 90 }], fr), null);
});
test("toutes les langues ont les mêmes textes et un exemple résolu", () => {
  for (const l of LANGS) {
    assert.deepEqual(Object.keys(texts(l)).sort(), Object.keys(texts("fr")).sort());
    const lex = load(l), words = EXAMPLE_WORDS[l].split(","), cards = words.map((word, i) => ({ word, color: colors[i], i }));
    assert.deepEqual(words.filter(w => lex.find(w) < 0), []);
    const clues = lex.solve(cards, words, "B", BOLD.mid, 6);
    console.log(l, clues.map(c => `${c.clue} ${c.targets.map(t => t.word)}`).join(" | "));
    assert.equal(clues.length, 6);
    for (const c of clues) assert.ok(isLegal(c.clue, words) && c.targets.every(t => t.color === "B"));
  }
});
