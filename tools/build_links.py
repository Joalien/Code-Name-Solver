"""Ajoute à la base française les associations de JeuxDeMots : public/lex/<version>/fr.links.bin.

python3 tools/build_links.py data/jdm/r0.tsv public/lex/5

Le fichier suit l'ordre des mots : nombre de liens de chaque mot (uint16), puis les indices liés (uint16), puis leur force sur 100 (uint8).
"""
import json, math, sys
import numpy as np
links, folder = sys.argv[1:]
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
base["links"] = True
json.dump(base, open(f"{folder}/fr.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("liens :", sum(map(len, rows)), "mots sans lien :", sum(not r for r in rows))
top = sorted(((degree[i], words[i]) for i in clues), reverse=True)[:40]; print("mots passe-partout :", [w for _, w in top])
