# Art Across Time

A static site that browses two-dimensional and low-relief art by year.

- `data/curation.tsv` holds the 300 works. Each row was chosen by hand.
- `data/local.json` sets the image of a work by title. `thumb` and `full` can be a path in `img/` or any image address on the web. The page treats both the same way.
- The source column names the origin: `W:` English Wikipedia, `R:` another Wikipedia, `F:` Commons file, `V:` V&A, `A:` WikiArt, `M:` the MoMA open dataset.
- The site shows only these scored works. A work without scores does not appear.
- `tools/resolve.py` and `tools/thumbs.py` fetch the image and licence for each row. They do not select works.

## Scores

`methodology.html` explains the nine measures and draws their distributions.

The index page sorts and filters by these scores and by their total (the sum of all 15), and each work shows its scores and reasons. The address keeps the settings.

Each work has nine criteria. Six are scored "then" (against surviving art up to its creation) and "now" (in 2026). Originality (at creation), lasting impact and skill have one score each.

- `data/scores.tsv` holds the 15 scores of each work, set by hand. Edit this file to change an opinion.
- `data/why/*.txt` holds one line of justification for each score. Each work has nine lines, in the order of the criteria, as `then|now`. The originality, lasting impact and skill lines hold one text.
- `data/criteria.json` records the range of each criterion and the distribution that all art follows for it.
- `tools/score.py` copies the scores and lines into `data/curated.json` without a transformation.

The scores are opinions. Works from 2016 onward have a lasting impact of 0.

## Ranks

`data/rank/originality.tsv` holds the originality rank of each work, best first. The line order is the rank. Each line also names the two neighbours at the time of placement and gives the reason. `data/rank/originality-steps.jsonl` holds every answer of every agent.

- `python3 tools/rank_agents.py originality` places each work that has no rank yet, from the oldest to the newest. It starts one new, isolated agent for each work. The agent gets the ordered list of older works and the new work, and returns the updated list and the reason.
- `python3 tools/rank.py originality show 1900` shows the table at the end of 1900.
- `python3 tools/rank.py originality check` warns about drift to one end of the table. It does not change a place.
- An older work can be added later. No other line changes.
- Run `python3 tools/rank.py originality merge` last, because it copies the ranks into `data/curated.json`.

To add a work, add a row to `data/curation.tsv`, add its scores to `data/scores.tsv`, then run `tools/resolve.py` and `tools/thumbs.py` from the repository root.

After that, run `tools/ranges.py` and copy the line it prints into `app.js`, so the date notches fit the works again.

To test locally, run `python3 -m http.server` and open http://localhost:8000.

## Rights

Each image keeps the licence of its source. `data/curated.json` records the credit and licence.
The Liang Metanduno figure is CC BY-NC-ND 4.0, so it is for non-commercial use only.
Guernica, The Two Fridas, Autumn Rhythm and the Michelle Obama portrait are copyrighted. The repository copies their Wikipedia fair-use images. No free licence covers them on this site.
