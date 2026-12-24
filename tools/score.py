"""Copy the hand-set scores in data/scores.tsv into data/curated.json. It does not transform any value."""
import csv, json
SIGNED = {'impact', 'first_impression', 'lasting_impact'}

def main():
    rows = list(csv.DictReader((l for l in open('data/scores.tsv') if not l.startswith('#')), delimiter='\t'))
    scores = {r.pop('id'): r for r in rows}
    works = json.load(open('data/curated.json'))
    assert {w['id'] for w in works} == set(scores), set(scores) ^ {w['id'] for w in works}
    for w in works:
        out = {}
        for column, value in scores[w['id']].items():
            key, when = column.rsplit('_', 1)
            v = float(value)
            assert (-1 if key in SIGNED else 0) <= v <= 1, (w['id'], column, v)
            out.setdefault(key, {})[when] = v
        w['scores'] = out
    json.dump(works, open('data/curated.json', 'w'), ensure_ascii=False, indent=1)
    print('scored', len(works))

if __name__ == '__main__': main()
