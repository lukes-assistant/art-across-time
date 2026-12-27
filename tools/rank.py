"""Rank tables, one per criterion. data/rank/<criterion>.tsv holds one line per work, best first:
    id <tab> the work directly above when it was placed <tab> the work directly below <tab> the reason
The line order is the rank. The table of any past year is the same list without the newer works.

    python3 tools/rank.py originality show [year]     print the table, as it was at the end of a year
    python3 tools/rank.py originality add batch.txt   place works; each line is  number|above|below|reason
    python3 tools/rank.py originality move batch.txt  correct a place; same lines
    python3 tools/rank.py originality check           report the sanity figures
    python3 tools/rank.py originality merge           copy the ranks and reasons into data/curated.json

Numbers are places in date order; 0 is the top and - is the bottom. "add" accepts or rejects a whole batch.
If old and new works were placed at random, each place would be equally likely. So at any time:
  - the last 30 places must average between 30% and 70% of the table (0% is the top),
  - at most 7 of the last 30 can land in the best tenth (3 is normal),
  - a new number one must name the work it beats, and new number ones must stay rare (about 6 in 300)."""
import json, math, os, sys
WINDOW = 30
works = sorted(json.load(open('data/curated.json')), key=lambda w: w['year'])   # stable for works of one year
ids = [w['id'] for w in works]; number = {w: i + 1 for i, w in enumerate(ids)}; by = dict(zip(ids, works))

def load(path):
    return [l.rstrip('\n').split('\t') for l in open(path)] if os.path.exists(path) else []

def history(rows):
    """Replay: the place of each work in the table of its own time."""
    out = []
    for w in sorted((r[0] for r in rows), key=number.get):
        older = [r[0] for r in rows if number[r[0]] <= number[w]]
        out.append((w, older.index(w) + 1, len(older)))
    return out

def problems(rows):
    h, bad = history(rows), []
    share = lambda x: (x[1] - 0.5) / x[2]
    for end in range(2 * WINDOW, len(h) + 1):
        part = h[end - WINDOW:end]; mean = sum(map(share, part)) / WINDOW; top = sum(share(x) <= 0.1 for x in part)
        if not 0.3 <= mean <= 0.7: bad.append(f'works {end - WINDOW + 1} to {end}: average place {mean:.0%}')
        if top > 7: bad.append(f'works {end - WINDOW + 1} to {end}: {top} in the best tenth')
    firsts = [w for w, place, _ in h if place == 1]
    if len(firsts) > 2 * sum(1 / i for i in range(1, len(h) + 1)): bad.append(f'{len(firsts)} new number ones')
    return bad

def report(rows):
    h = history(rows)
    for i in range(0, len(h), WINDOW):
        part = h[i:i + WINDOW]
        print(f'works {i + 1}-{i + len(part)}: average place {sum((p - .5) / n for _, p, n in part) / len(part):.0%}, best tenth {sum((p - .5) / n <= .1 for _, p, n in part)}')
    print('number ones in turn:', [by[w]['title'] for w, p, _ in h if p == 1])

def main():
    key, action, *rest = sys.argv[1:]; path = f'data/rank/{key}.tsv'; rows = load(path)
    if action == 'show':
        rows = [r for r in rows if not rest or by[r[0]]['year'] <= int(rest[0])]
        print('; '.join(f"{i}. [{number[r[0]]}] {by[r[0]]['title'][:28]}" for i, r in enumerate(rows, 1)))
    elif action == 'check':
        report(rows); print(*(problems(rows) or ['no problems']), sep='\n')
    elif action == 'merge':
        assert {r[0] for r in rows} == set(ids) and not problems(rows)
        data = json.load(open('data/curated.json')); place = {r[0]: (i, r[3]) for i, r in enumerate(rows, 1)}
        for w in data: w.setdefault('rank', {})[key] = dict(zip(('place', 'why'), place[w['id']]))
        json.dump(data, open('data/curated.json', 'w'), ensure_ascii=False, indent=1); print('ranked', len(data))
    else:
        for line in filter(None, open(rest[0]).read().split('\n')):
            n, above, below, reason = line.split('|'); w = ids[int(n) - 1]
            if action == 'move': rows = [r for r in rows if r[0] != w]
            order = [r[0] for r in rows]
            if w in order: sys.exit(f'{n} is already placed')
            if action == 'add' and w != next(i for i in ids if i not in order): sys.exit(f'{n} is out of date order')   # oldest unplaced work first
            above, below = (None if a in '0-' else ids[int(a) - 1] for a in (above, below))
            at = order.index(above) + 1 if above else 0
            real = order[at] if at < len(order) else None
            if real != below: sys.exit(f'{n}: the work below {above and number[above]} is {real and number[real]}, not {below and number[below]}')
            if not reason.endswith('.') or len(reason.split()) < 8: sys.exit(f'{n}: write a full reason')
            if at == 0 and below and by[below]['title'].split(',')[0] not in reason: sys.exit(f'{n}: name the work that loses first place')
            rows.insert(at, [w, above or '', below or '', reason])
        bad = problems(rows)
        if bad: report(rows); sys.exit('rejected\n' + '\n'.join(bad))
        open(path, 'w').write(''.join('\t'.join(r) + '\n' for r in rows)); report(rows)
if __name__ == '__main__': main()
