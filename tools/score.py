"""Merge the hand-set scores (data/scores.tsv) and the hand-written reasons (data/why/*.txt) into data/curated.json."""
import csv, glob, json
KEYS = ['originality', 'message', 'hype', 'impact', 'first_impression', 'lasting_impact', 'aesthetic', 'skill', 'human_value']
SIGNED = {'impact', 'first_impression', 'lasting_impact'}
SINGLE = {'originality', 'lasting_impact', 'skill'}   # one score; the others have 'then' and 'now'

def main():
    works = json.load(open('data/curated.json'))
    rows = list(csv.DictReader((l for l in open('data/scores.tsv') if not l.startswith('#')), delimiter='\t'))
    scores = {r['id']: r for r in rows}
    why, current = {}, None
    for path in sorted(glob.glob('data/why/*.txt')):
        for line in open(path).read().splitlines():
            if line.startswith('@'): current = why[line[1:]] = []
            elif line: current.append(line.split('|'))
    assert {w['id'] for w in works} == set(scores) == set(why)
    for w in works:
        lines = why[w['id']]
        assert len(lines) == 9 and all(len(l) == (1 if k in SINGLE else 2) for k, l in zip(KEYS, lines)), w['id']
        w['scores'], w['why'] = {}, {}
        for key, pair in zip(KEYS, lines):
            whens = (None,) if key in SINGLE else ('then', 'now')
            for when, text in zip(whens, pair):
                v = float(scores[w['id']][f'{key}_{when}' if when else key])
                assert (-1 if key in SIGNED else 0) <= v <= 1, (w['id'], key, v)
                if when:
                    w['scores'].setdefault(key, {})[when] = v
                    w['why'].setdefault(key, {})[when] = text
                else:
                    w['scores'][key], w['why'][key] = v, text
    json.dump(works, open('data/curated.json', 'w'), ensure_ascii=False, indent=1)
    print('scored', len(works))

if __name__ == '__main__': main()
