"""Ajoute à la base française les associations de JeuxDeMots (public/lex/<version>/fr.links.bin) et ses expressions.

python3 tools/build_links.py data/jdm/r0.tsv data/jdm/r11.tsv public/lex/7

r11.tsv : la relation « r_locution » (…-LEXICALNET-JEUXDEMOTS-R11.txt.zip), convertie en UTF-8.

Le fichier suit l'ordre des mots : nombre de liens de chaque mot (uint16), puis les indices liés (uint16), puis leur force sur 100 (uint8).
"""
import html, json, math, re, sys
import numpy as np
links, locutions, folder = sys.argv[1:]
base = json.load(open(f"{folder}/fr.json", encoding="utf-8"))
words = base["mots"]; ix = {w: i for i, w in enumerate(words)}
clues = {i: n for n, i in enumerate(i for i, c in enumerate(base["indices"]) if c == "1")}
MOST, LEAST = 400, 15
weight = {}
with open(links, encoding="utf-8") as f:
    for line in f:
        a, b, w = line.rstrip("\n").split("\t")
        if a in ix and b in ix:
            for k in ((ix[a], ix[b]), (ix[b], ix[a])): weight[k] = max(weight.get(k, 0), float(w))
degree = np.zeros(len(words))
for (_, b), w in weight.items(): degree[b] += w >= 25
rows = [[] for _ in words]
for (a, b), w in weight.items():
    if b not in clues or w < 10: continue
    # Échelle : 30 → 24, 100 → 43, 400 → 65, 1000 → 80. Un mot lié à tout (zoologie, animal, faire) n'indique plus grand-chose.
    s = 15.9 * math.log(w) - 29.7 - 7 * math.log2(max(1, degree[b] / 400))
    if s >= LEAST: rows[a].append((min(95, round(s)), clues[b]))
rows = [sorted(r, reverse=True)[:MOST] for r in rows]
with open(f"{folder}/fr.links.bin", "wb") as f:
    f.write(np.array([len(r) for r in rows], np.uint16).tobytes())
    f.write(np.array([c for r in rows for _, c in r], np.uint16).tobytes())
    f.write(np.array([s for r in rows for s, _ in r], np.uint8).tobytes())

# Expressions : MASQUE et SKI se rejoignent par « masque de ski ». On garde celles qui unissent deux mots de la base, sans plus.
SMALL = set("""de du des d l le la les un une à au aux en et sur sous dans par pour avec sans son sa ses mon ma mes ton ta notre votre leur ce cette
être avoir faire se s qui que ne pas plus très tout toute tous petit petite grand grande gros grosse bon bonne mauvais nouveau nouvelle vieux vieille premier première""".split())
# Expressions déplacées dans un jeu de société, repérées par le début d'un de leurs mots.
CRUDE = re.compile(r"(?<![a-zà-ÿ])(prostitu|put(e|ain)|fille en carte|femme en carte|bordel|cul(?![a-zà-ÿ])|couill|bite|chatte|baise|sexe|sexuel|porn|viol(?!on|et|en)|nègre|pédé|pénis|vagin|sperme|merde|chi(er|otte)|pisse|suce|branl|nichon|salope|con(ne|nard|nasse)?(?![a-zà-ÿ]))")
KEPT, STRONG = 50, 45
def known(t):
    return next((ix[x] for x in (t, t[:-1] if t[-1] in "sx" else t, t[:-3] + "al" if t.endswith("aux") else t) if x in ix), None)
met = {}
with open(locutions, encoding="utf-8", errors="replace") as f:
    for line in f:
        p = line.rstrip("\n").split(" ; ")
        if len(p) != 3: continue
        try: w = float(p[2])
        except ValueError: continue
        text = html.unescape(p[1]).strip()
        if w < STRONG or not text[:1].islower() or len(text) > 32 or not re.fullmatch(r"[a-zà-ÿœæ' -]+", text): continue
        if CRUDE.search(text): continue
        parts = [t for t in re.split(r"[ '-]+", text) if t and t not in SMALL]
        if len(parts) != 2: continue
        a, b = map(known, parts)
        if a is None or b is None or a == b: continue
        for x, y in ((a, b), (b, a)):
            if w > met.setdefault(x, {}).get(y, (0, ""))[0]: met[x][y] = (w, text)
usual = set(clues) | {i for i in range(len(words)) if i < 12000}
kept = {}
for x, found in met.items():
    if x not in usual: continue
    for w, y, t in sorted(((w, y, t) for y, (w, t) in found.items() if degree[y] < 1500), reverse=True)[:KEPT]:
        # Force du lien entre les deux mots, sur la même échelle que les associations. Un mot trop répandu (eau) ne fait pas rebondir vers ses propres liens.
        # Une expression dont personne n'associe les deux mots est sans doute obscure (« bande mère »), sauf si elle est très citée (« avocat du diable »).
        share = 1 if w >= 180 or weight.get((x, y), 0) >= 20 else .65
        kept[min(x, y), max(x, y)] = [min(x, y), max(x, y), min(70, round(share * (15.9 * math.log(w) - 33))), t]
base["expressions"] = list(kept.values())
base["vagues"] = [int(i) for i in np.nonzero(degree > 450)[0]]
print("expressions :", len(kept), "mots vagues :", len(base["vagues"]))
base["links"] = True
json.dump(base, open(f"{folder}/fr.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("liens :", sum(map(len, rows)), "mots sans lien :", sum(not r for r in rows))
top = sorted(((degree[i], words[i]) for i in clues), reverse=True)[:40]; print("mots passe-partout :", [w for _, w in top])
