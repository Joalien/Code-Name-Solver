"""Construit public/lex/<langue>.json (vocabulaire) et .bin (vecteurs int8, 300 dim).

python3 tools/build_lex.py fr data/nb_fr.txt data/lexique.tsv public/lex
python3 tools/build_lex.py en data/nb_en.txt data/en_50k.txt data/wn/dict public/lex
"""
import csv, json, re, sys
import numpy as np
lang, nb, *lists, out = sys.argv[1:]
CLUE_FREQ, WORD_FREQ, MAX = 2.0, 0.15, 30000   # fréquences par million de mots
PROPER = {"fr": """égypte amérique europe afrique asie océanie australie allemagne france angleterre espagne italie grèce portugal suisse belgique russie chine japon inde brésil mexique canada argentine pérou turquie maroc algérie tunisie irlande écosse islande norvège suède finlande danemark pologne autriche hongrie israël iran irak cuba jamaïque madagascar corse bretagne normandie paris londres berlin rome moscou pékin tokyo new_york washington venise athènes madrid barcelone lisbonne vienne amsterdam bruxelles genève marseille lyon hollywood broadway las_vegas himalaya alpes pyrénées everest atlantique pacifique méditerranée antarctique arctique atlantide amazonie sahara sibérie loch_ness noël père_noël halloween pâques vénus mars jupiter saturne neptune pluton mercure uranus zeus hercule ulysse achille cupidon napoléon césar cléopâtre jésus dieu bouddha moïse shakespeare mozart beethoven einstein dracula frankenstein batman superman tarzan pinocchio robin_des_bois sherlock_holmes ninja viking olympe babylone hiroshima tour_eiffel table_ronde""".split(), "en": """egypt america europe africa asia australia germany france england spain italy greece portugal switzerland belgium russia china japan india brazil mexico canada argentina peru turkey morocco ireland scotland iceland norway sweden finland denmark poland austria hungary israel iran iraq cuba jamaica madagascar texas california florida hawaii alaska paris london berlin rome moscow beijing tokyo new_york washington venice athens madrid barcelona lisbon vienna amsterdam brussels geneva hollywood broadway las_vegas himalayas alps everest atlantic pacific mediterranean antarctica arctic atlantis amazon sahara siberia loch_ness christmas santa_claus halloween easter venus mars jupiter saturn neptune pluto mercury uranus zeus hercules ulysses achilles cupid napoleon caesar cleopatra jesus god buddha moses shakespeare mozart beethoven einstein dracula frankenstein batman superman tarzan pinocchio robin_hood sherlock_holmes ninja viking olympus babylon hiroshima eiffel_tower ice_cream scuba_diver""".split()}[lang]
BLOCK = set("""pute putain salope connard con conne connasse merde bite couille cul enculé nègre négro pédé bordel chiotte chier foutre baiser nichon chatte branler pédale gouine youpin bougnoule bicot viol violeur pédophile sodomie pénis vagin sperme sexe porno
fuck fucker motherfucker shit bullshit bitch cunt cock dick pussy asshole ass whore slut bastard faggot fag nigger nigga negro tits boob boobs penis vagina sperm porn rape rapist pedophile dildo jap chink kike spic""".split())

def french(lexique):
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

def english(counts, wordnet):
    """Le mot compte comme nom ou adjectif si c'est son emploi le plus courant d'après WordNet."""
    use, total, freq, clue = {}, 0, {}, set()
    for pos in ("noun", "verb", "adj", "adv"):
        with open(f"{wordnet}/index.{pos}", encoding="utf-8") as f:
            for line in f:
                if not line.startswith(" "): use.setdefault(line.split(" ")[0], {}).setdefault(pos, 0)
    with open(f"{wordnet}/index.sense", encoding="utf-8") as f:
        for line in f:
            key, _, _, tags = line.split(); w, kind = key.split("%")
            pos = {"1": "noun", "2": "verb", "3": "adj", "4": "adv", "5": "adj"}[kind[0]]
            if w in use and pos in use[w]: use[w][pos] += int(tags)
    rows = [l.split() for l in open(counts, encoding="utf-8")]
    total = sum(int(n) for _, n in rows)
    for rank, (w, n) in enumerate(rows):
        if w not in use or not w.isalpha(): continue
        freq[w] = q = int(n) * 1e6 / total
        u = use[w]; named = u.get("noun", 0) + u.get("adj", 0)
        if rank >= 150 and "noun" in u and q >= CLUE_FREQ and len(w) >= 3 and w not in BLOCK and named >= u.get("verb", 0) + u.get("adv", 0): clue.add(w)
    return freq, clue

freq, clue = {"fr": french, "en": english}[lang](*lists)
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
Q = np.round(M / np.abs(M).max(axis=1, keepdims=True) * 127).astype(np.int8)
QN = Q / np.linalg.norm(Q, axis=1, keepdims=True)
print("erreur max d'arrondi:", np.abs((QN[:300] @ QN[:300].T) - (M[:300] @ M[:300].T)).max())
Q.tofile(f"{out}/{lang}.bin")
json.dump({"dim": M.shape[1], "mots": order, "indices": "".join("1" if w in clue else "0" for w in order)}, open(f"{out}/{lang}.json", "w"), ensure_ascii=False, separators=(",", ":"))
