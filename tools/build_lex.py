"""Construit data/lex/<version>/mots.json (vocabulaire) et vecteurs.bin (int8, 300 dim). À compléter par build_links.py, puis build_situations.py.

python3 tools/build_lex.py data/nb_fr.txt data/lexique.tsv data/lex/10
"""
import csv, json, sys, unicodedata
import numpy as np
nb, lexique, out = sys.argv[1:]
CLUE_FREQ, WORD_FREQ, MAX = 2.0, 0.15, 30000   # fréquences par million de mots
PROPER = """égypte amérique europe afrique asie océanie australie allemagne france angleterre espagne italie grèce portugal suisse belgique russie chine japon inde brésil mexique canada argentine pérou turquie maroc algérie tunisie irlande écosse islande norvège suède finlande danemark pologne autriche hongrie israël iran irak cuba jamaïque madagascar corse bretagne normandie paris londres berlin rome moscou pékin tokyo new_york washington venise athènes madrid barcelone lisbonne vienne amsterdam bruxelles genève marseille lyon hollywood broadway las_vegas himalaya alpes pyrénées everest atlantique pacifique méditerranée antarctique arctique atlantide amazonie sahara sibérie loch_ness noël père_noël halloween pâques vénus mars jupiter saturne neptune pluton mercure uranus zeus hercule ulysse achille cupidon napoléon césar cléopâtre jésus dieu bouddha moïse shakespeare mozart beethoven einstein dracula frankenstein batman superman tarzan pinocchio robin_des_bois sherlock_holmes ninja viking olympe babylone hiroshima tour_eiffel table_ronde""".split()
BLOCK = set("""pute putain salope connard con conne connasse merde bite couille cul enculé nègre négro pédé bordel chiotte chier foutre baiser nichon chatte branler pédale gouine youpin bougnoule bicot viol violeur pédophile sodomie pénis vagin sperme sexe porno""".split())

def vocabulary(lexique):
    freq, clue = {}, set()
    with open(lexique, encoding="utf-8") as f:
        for r in csv.DictReader(f, delimiter="\t"):
            # Lexique range « princesse » sous « prince » : un nom au singulier compte comme un mot à part entière.
            lemma, noun = r["islem"] == "1", r["cgram"] == "NOM" and r["nombre"] != "p"
            if r["cgram"] not in ("NOM", "ADJ", "VER") or not (lemma or noun): continue
            cols = ("freqlemfilms2", "freqlemlivres") if lemma else ("freqfilms2", "freqlivres")
            w = r["ortho"].lower(); q = sum(float(r[c]) for c in cols) / 2
            if len(w) < 2: continue
            freq[w] = max(freq.get(w, 0), q)
            if r["cgram"] in ("NOM", "ADJ") and q >= CLUE_FREQ and len(w) >= 3 and w not in BLOCK and w.isalpha(): clue.add(w)
    return freq, clue

def homophones(lexique, known, freq):
    """Mots qui se prononcent pareil sans s'écrire pareil (mer, mère, maire)."""
    sound = {}
    with open(lexique, encoding="utf-8") as f:
        for r in csv.DictReader(f, delimiter="\t"):
            w = r["ortho"].lower()
            if w in known and freq.get(w, 0) >= 3 and r["cgram"] in ("NOM", "ADJ") and r["nombre"] != "p" and w not in BLOCK: sound.setdefault(r["phon"], set()).add(w)
    pairs = {}
    for group in sound.values():
        for w in group:
            if len(group) > 1: pairs.setdefault(w, set()).update(group - {w})
    return {w: sorted(o, key=lambda x: -freq[x])[:4] for w, o in pairs.items()}

def bare(w): return "".join(c for c in unicodedata.normalize("NFD", w) if not unicodedata.combining(c))

def doubles(lexique, known):
    """Autres mots écrits avec les mêmes lettres : accents près (forêt, foret), ou forme d'un verbe (fraise, fraiser)."""
    nouns, forms, spelled = set(), {}, {}
    with open(lexique, encoding="utf-8") as f:
        for r in csv.DictReader(f, delimiter="\t"):
            w, q = r["ortho"].lower(), float(r["freqlemfilms2"]) + float(r["freqlemlivres"])
            if q < 1.5 or w not in known or r["lemme"] not in known: continue
            if r["cgram"] in ("NOM", "ADJ") and r["nombre"] != "p": nouns.add(w); spelled.setdefault(bare(w), set()).add(w)
            if r["cgram"] == "VER" and r["lemme"] != w: forms.setdefault(w, set()).add(r["lemme"])
    return {w: (sorted(spelled[bare(w)] - {w}), sorted(forms.get(w, ()))) for w in sorted(nouns)}

def double_senses(pairs, order, M):
    """Un vecteur par double sens, tiré vers les voisins qui lui sont propres. Écarte ceux qui veulent dire la même chose."""
    ix, rows, vectors = {w: i for i, w in enumerate(order)}, [], []
    for w, (accents, verbs) in pairs.items():
        own = M[ix[w]]
        for d in dict.fromkeys(accents + verbs):
            v = M[ix[d]]
            if d in BLOCK or v @ own > .7: continue
            # « fermé » n'apporte rien quand « fermer » est déjà là.
            if d in accents and any(M[ix[x]] @ v > .6 for x in verbs): continue
            kin = [d] + [d[:-2] + e for e in ("eur", "euse", "age") if d in verbs and d.endswith("er") and d[:-2] + e in ix]
            v = M[[ix[k] for k in kin]].mean(0); v /= np.linalg.norm(v)
            s, t = M @ v, M @ own
            near = [i for i in np.argsort(-s)[:40] if s[i] > .35 and s[i] > t[i] + .1 and i != ix[w]][:10]
            if near: v = v + M[near].mean(0); v /= np.linalg.norm(v)
            rows.append([ix[w], d]); vectors.append(v)
    return rows, np.array(vectors)

freq, clue = vocabulary(lexique)
words = [w for w, q in sorted(freq.items(), key=lambda x: -x[1]) if q >= WORD_FREQ]
want = set(words) | {w.replace(" ", "_") for w in words} | set(PROPER)
vec = {}
with open(nb, encoding="utf-8") as f:
    for line in f:
        k, _, rest = line[6:].partition(" ")
        if k in want: vec[k.replace("_", " ")] = np.array(rest.split(), dtype=np.float32)
clue |= {p for p in PROPER if "_" not in p}
order = [p.replace("_", " ") for p in PROPER if p.replace("_", " ") in vec]
order += [w for w in words if w in vec and w not in set(order)]
order = order[:MAX]
print("manquants (noms propres):", [p for p in PROPER if p.replace("_", " ") not in vec])
print("mots:", len(order), "indices:", sum(w in clue for w in order))
M = np.stack([vec[w] for w in order]); M /= np.linalg.norm(M, axis=1, keepdims=True)
pack = lambda V: np.round(V / np.abs(V).max(axis=1, keepdims=True) * 127).astype(np.int8)
pairs = doubles(lexique, set(order))
rows, extra = double_senses(pairs, order, M)
same = homophones(lexique, set(order), freq)
written = {}
for i, d in rows: written.setdefault(order[i], set()).add(d)
same = {w: kept for w, o in same.items() if (kept := [x for x in o if x not in written.get(w, ())])}
print("doubles sens:", len(rows), "homophones:", len(same))
np.vstack([pack(M), pack(extra)]).tofile(f"{out}/vecteurs.bin")   # les doubles sens suivent les mots
json.dump({"dim": M.shape[1], "homophones": same, "doubles": rows, "mots": order, "indices": "".join("1" if w in clue else "0" for w in order)}, open(f"{out}/mots.json", "w"), ensure_ascii=False, separators=(",", ":"))
