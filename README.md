# Code Name Solver

Propose des indices à un maître-espion de Codenames à partir de deux photos : les 25 mots et la carte-clé.
Site statique installable sur téléphone (PWA). Tout se calcule sur l'appareil ; aucune photo n'est envoyée.
Compagnon non officiel, sans lien avec l'éditeur du jeu.

## Organisation

- `public/core/` : règles, note d'un indice, base de proximité, sens multiples d'un mot, mots de mêmes lettres (forêt, foret) et homophones. Ne connaît ni l'affichage, ni les photos.
- `public/vision/` : recherche de la grille 5×5 (`lattice.js`), redressement, couleurs, lecture des mots (Tesseract).
- `public/ui/` : onglets Plateau et Liste, cadrage de secours, textes.
- `public/lex/<version>/` : la base de mots, produite par `tools/build_lex.py` `tools/build_links.py` et `tools/build_situations.py`. Toute nouvelle base prend un nouveau numéro (`LEX` dans `public/ui/app.js`).
- `public/sw.js` : fonctionnement hors ligne. Changer `HEAVY` quand `lex/` ou `vendor/` change.

## Commandes

```
npm install
npm test                          # règles, couleurs, dictionnaires
node tools/photo_test.mjs <dir>   # photos de synthèse dans un vrai navigateur
node tools/refuse_test.mjs        # jeter un lien, l'annuler, le remettre
node tools/real_test.mjs <dir>    # vraies photos, à garder dans data/ (hors Git)
npm run dev
npm run deploy                    # à la main ; sinon, chaque push sur main déploie (.github/workflows/deploy.yml)
```

## Refaire une base de mots

Mettre dans `data/` (hors Git) les lignes `/c/fr/` de
[numberbatch-19.08.txt.gz](https://conceptnet.s3.amazonaws.com/downloads/2019/numberbatch/numberbatch-19.08.txt.gz) et `Lexique383.tsv`,
puis lancer `tools/build_lex.py`. Ajouter ensuite les associations de joueurs de [JeuxDeMots](https://www.jeuxdemots.org/jdm-about.php) :
`tools/jdm_filter.py`, puis `tools/build_links.py`, qui y joint les expressions (« masque de ski »).
Enfin, `tools/build_situations.py` ajoute les liens écrits à la main (`tools/situations.txt` : COSTUME et ENTREPRISE) et retire les expressions et les paires de mots de `tools/exclusions.txt`.
L'en-tête de chaque script donne la commande.

## Licences des données

JeuxDeMots, LIRMM (domaine public, CC0), ConceptNet Numberbatch (CC BY-SA 4.0, donc aussi les fichiers de `public/lex/`), Lexique 3 (CC BY-SA 4.0), Tesseract (Apache 2.0).
