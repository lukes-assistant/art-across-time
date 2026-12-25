"""Merge the hand-set scores (data/scores.tsv) and the hand-written reasons (data/why/*.txt) into data/curated.json."""
import csv, glob, json
KEYS = ['originality', 'message', 'hype', 'impact', 'first_impression', 'lasting_impact', 'aesthetic', 'skill', 'human_value']
SIGNED = {'impact', 'first_impression', 'lasting_impact'}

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
        assert len(lines) == 9 and all(len(l) == 2 for l in lines), w['id']
        w['scores'], w['why'] = {}, {}
        for key, pair in zip(KEYS, lines):
            for when, text in zip(('then', 'now'), pair):
                v = float(scores[w['id']][f'{key}_{when}'])
                assert (-1 if key in SIGNED else 0) <= v <= 1, (w['id'], key, v)
                w['scores'].setdefault(key, {})[when] = v
                w['why'].setdefault(key, {})[when] = text
    json.dump(works, open('data/curated.json', 'w'), ensure_ascii=False, indent=1)
    print('scored', len(works))

if __name__ == '__main__': main()
