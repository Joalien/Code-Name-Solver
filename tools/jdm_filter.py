"""Réduit la relation « r_associated » de JeuxDeMots (domaine public) aux mots de notre base.

curl -s https://www.jeuxdemots.org/JDM-LEXICALNET-FR/20260105-LEXICALNET-JEUXDEMOTS-R0.txt.zip | funzip | python3 tools/jdm_filter.py public/lex/10/mots.json > data/jdm/r0.tsv
"""
import html, html.entities, json, sys
words = json.load(open(sys.argv[1], encoding="utf-8"))["mots"]
def spellings(w):
    """JeuxDeMots distingue majuscules et ligature (cœur, coeur) : tout revient au même mot."""
    return {form(v) for v in (w, w.replace("oe", "œ")) for form in (str, str.capitalize, str.title, str.upper)}
known = {}
for w in words:
    for s in spellings(w):
        raw = "".join(f"&{html.entities.codepoint2name[ord(c)]};" if ord(c) in html.entities.codepoint2name and ord(c) > 127 else c for c in s).replace("'", "&#039;")
        for form in ({raw.encode()} | ({s.encode("latin-1")} if "œ" not in s.lower() else set())): known.setdefault(form, w)
best, read = {}, 0
for line in sys.stdin.buffer:
    read += 1
    p = line.split(b" ; ")
    if len(p) != 3: continue
    a = known.get(p[0].strip())
    if a is None: continue
    b = known.get(p[1].strip())
    if b is None or a == b: continue
    try: w = float(p[2])
    except ValueError: continue
    if w > best.get((a, b), 0): best[a, b] = w
for (a, b), w in best.items(): print(a, b, f"{w:g}", sep="\t")
print("lignes lues", read, "liens gardés", len(best), file=sys.stderr)
