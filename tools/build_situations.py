"""Ajoute à une base les liens écrits à la main (tools/situations.txt), retire les expressions de tools/exclusions.txt, et complète les mots du jeu qui manquaient.

python3 tools/build_situations.py data/nb_fr.txt data/lex/10 public/lex/11

La base d'arrivée est la copie de celle de départ : ni les vecteurs ni les associations de joueurs ne changent.
"""
import json, os, re, sys
from collections import Counter
import numpy as np
nb, source, out = sys.argv[1:]
here = os.path.dirname(os.path.abspath(__file__))
MISSING = ["alien", "astérix", "kiwi", "molière", "sept"]   # mots du jeu absents de la base
USEFUL = 3   # un mot absent cité par autant de lignes (cendrillon, titanic) devient un indice possible

base = json.load(open(f"{source}/mots.json", encoding="utf-8"))
words, dim = base["mots"], base["dim"]
vectors = np.fromfile(f"{source}/vecteurs.bin", np.int8).reshape(-1, dim)
links = open(f"{source}/liens.bin", "rb").read()
def lines(name): return [l.strip() for l in open(f"{here}/{name}", encoding="utf-8") if l.strip() and not l.startswith("#")]
count, cited = len(words), Counter(w for l in lines("situations.txt") for w in {x.strip() for x in re.split("[;,]", l.partition(":")[2])} if len(w) > 2)
ix = {w: i for i, w in enumerate(words)}
def find(w): return next((ix[x] for x in (w, w.replace("œ", "oe"), w[:-1] if w[-1] in "sx" else w) if x in ix), None)
new = MISSING + sorted(w for w, n in cited.items() if n >= USEFUL and find(w) is None and w not in MISSING)
found, wanted = {}, set(new)
with open(nb, encoding="utf-8") as f:
    for line in f:
        k, _, rest = line[6:].partition(" ")
        k = k.replace("_", " ")
        if k in wanted: found[k] = np.array(rest.split(), dtype=np.float32)
        if len(found) == len(new): break
new = [w for w in new if w in found]
if new:
    added = np.stack([np.round(found[w] / np.abs(found[w]).max() * 127) for w in new]).astype(np.int8)
    vectors = np.vstack([vectors[:count], added, vectors[count:]])   # les doubles sens restent après les mots
# Dans liens.bin, les indices passent avant les autres mots : les rangs de ces derniers glissent.
clues, total = base["indices"].count("1"), (len(links) - 2 * count) // 3
ranks = np.frombuffer(links, np.uint16, total, 2 * count).copy(); ranks[ranks >= clues] += len(new)
links = links[:2 * count] + bytes(2 * len(new)) + ranks.tobytes() + links[2 * count + 2 * total:]
words += new; base["indices"] += "1" * len(new)

ix = {w: i for i, w in enumerate(words)}
pairs, lost = {}, set()
for line in lines("situations.txt"):
    word, _, rest = line.partition(":")
    a = find(word.strip())
    if a is None: print("mot inconnu :", word); continue
    for level, part in enumerate(rest.split(";")):
        for w in filter(None, (x.strip() for x in part.split(","))):
            b = find(w)
            if b is None: lost.add(w)
            elif a != b and "1" in (base["indices"][a], base["indices"][b]): pairs[min(a, b), max(a, b)] = min(level, pairs.get((min(a, b), max(a, b)), 1))
base["situations"] = [[x for p, l in sorted(pairs.items()) if l == level for x in p] for level in (0, 1)]   # paires à plat : liens forts, puis moyens
gone = set(lines("exclusions.txt")); before = len(base["expressions"])
base["expressions"] = [e for e in base["expressions"] if e[3] not in gone]

os.makedirs(out, exist_ok=True)
vectors.tofile(f"{out}/vecteurs.bin"); open(f"{out}/liens.bin", "wb").write(links)
json.dump(base, open(f"{out}/mots.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("mots ajoutés :", new, "| liens :", [len(p) // 2 for p in base["situations"]], "| expressions retirées :", before - len(base["expressions"]))
print("absents de la base :", len(lost), "dont cités souvent :", [w for w in lost if cited[w] >= USEFUL])
