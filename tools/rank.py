"""Rank tables, one per criterion. data/rank/<criterion>.tsv holds one line per work, best first:
    id <tab> the work directly above when it was placed <tab> the work directly below <tab> the reason <tab> the works it was compared with
The line order is the rank. The table of any past year is the same list without the newer works.

    python3 tools/rank.py originality next                          show the oldest unplaced work and the table of older works
    python3 tools/rank.py originality place ID RANK COMPARED REASON  save one work, then show the next one
    python3 tools/rank.py originality show [year]                   print the table, as it was at the end of a year
    python3 tools/rank.py originality check                         report the sanity figures
    python3 tools/rank.py originality merge                         copy the ranks and reasons into data/curated.json

"place" takes one work only, and only the oldest unplaced one. RANK is its new rank. COMPARED lists the current ranks of the works
it was compared with, such as 3,7,8. The list must hold both new neighbours, and at least three works when the table has three.

If old and new works were placed at random, each place would be equally likely. "check" gives a warning, and never rejects a place, when
the last 30 places average outside 30% to 70% of the table (0% is the top), or when more than 7 of them are in the best tenth."""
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
        assert {r[0] for r in rows} == set(ids)
        data = json.load(open('data/curated.json')); place = {r[0]: (i, r[3]) for i, r in enumerate(rows, 1)}
        for w in data: w.setdefault('rank', {})[key] = dict(zip(('place', 'why'), place[w['id']]))
        json.dump(data, open('data/curated.json', 'w'), ensure_ascii=False, indent=1); print('ranked', len(data))
    elif action == 'next': show_next(rows)
    elif action == 'place':
        w, rank, compared, reason = rest; order = [r[0] for r in rows]; at = int(rank) - 1
        if w != next(i for i in ids if i not in order): sys.exit('not the oldest unplaced work')
        if not 0 <= at <= len(rows): sys.exit('no such rank')
        seen = {int(x) for x in compared.split(',') if x}
        need = {x for x in (at, at + 1) if 1 <= x <= len(rows)}
        if not need <= seen or len(seen) < min(3, len(rows)) or not all(1 <= x <= len(rows) for x in seen): sys.exit(f'compare with {sorted(need)} and at least three works')
        if not reason.endswith('.') or len(reason.split()) < 8: sys.exit('write a full reason')
        if any(r[3] == reason for r in rows): sys.exit('this reason is already used')
        rows.insert(at, [w, order[at - 1] if at else '', order[at] if at < len(order) else '', reason, ','.join(order[x - 1] for x in sorted(seen))])
        open(path, 'w').write(''.join('\t'.join(r) + '\n' for r in rows)); show_next(rows)

def show_next(rows):
    done = {r[0] for r in rows}; w = next((x for x in works if x['id'] not in done), None)
    print('; '.join(f"{i} {by[r[0]]['title'][:34]}" for i, r in enumerate(rows, 1)) or 'empty table')
    if w: print(f"NEXT {len(rows) + 1}/300: {w['id']} | {w['title']} | {w['maker']} | {w['date']} | {w['place']} | {w['medium']} | {w['genre']}")
    else: print('ALL PLACED')
if __name__ == '__main__': main()
