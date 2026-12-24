# Art Across Time

A static site that browses two-dimensional and low-relief art by year.

- `data/curation.tsv` holds the 100 works. Each row was chosen by hand.
- `sources.js` queries seven APIs live: Art Institute of Chicago, The Met, Cleveland Museum of Art, V&A, Library of Congress, Wikidata, Wellcome Collection.
- `tools/resolve.py` and `tools/thumbs.py` fetch the image and licence for each row. They do not select works.

## Scores

Each work has nine criteria, scored "then" (against surviving art up to its creation) and "now" (in 2026).

- `data/ranks.tsv` holds the percentile ranks, set by hand. Edit this file to change an opinion.
- `tools/score.py` converts each rank into a value on the distribution of its criterion, and writes `data/curated.json`.
- `data/criteria.json` records the distributions and ranges.

The scores are opinions, not measurements. Works from 2016 onward have a lasting impact of 0.

To add a work, add a row to `data/curation.tsv`, add its ranks to `data/ranks.tsv`, then run `tools/resolve.py` and `tools/thumbs.py` from the repository root.

To test locally, run `python3 -m http.server` and open http://localhost:8000.

## Rights

Each image keeps the licence of its source. `data/curated.json` records the credit and licence.
The Liang Metanduno figure is CC BY-NC-ND 4.0, so it is for non-commercial use only.
Guernica, The Two Fridas, Autumn Rhythm and the Michelle Obama portrait are copyrighted. The repository copies their Wikipedia fair-use images. No free licence covers them on this site.
Las Etnias has no image, so the site shows a text card.
