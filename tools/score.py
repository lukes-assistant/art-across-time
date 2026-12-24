"""Turn the hand-set percentile ranks in data/ranks.tsv into distribution values in data/curated.json.
The distribution shapes are choices; change them here and run again without changing any rank."""
import json, math, bisect
ALPHA, RATIO = 1.16, 10   # bounded Pareto: tail index, and upper bound / lower bound

def pareto(p):            # 0..1
    x = (1 - p * (1 - RATIO ** -ALPHA)) ** (-1 / ALPHA)
    return (x - 1) / (RATIO - 1)

def double_pareto(p):     # -1..1, symmetric about 0
    return math.copysign(pareto(abs(2 * p - 1)), p - 0.5)

def quantile(pdf):        # inverse CDF of a density truncated to -1..1
    xs = [-1 + i / 2000 for i in range(4001)]
    cdf, total = [], 0.0
    for x in xs:
        total += pdf(x); cdf.append(total)
    def q(p):
        if p <= 0: return -1.0
        if p >= 1: return 1.0
        return xs[bisect.bisect_left(cdf, p * total)]
    return q

phi = lambda z: math.exp(-z * z / 2)
Phi = lambda z: (1 + math.erf(z / math.sqrt(2))) / 2
gaussian = quantile(lambda x: phi(3 * x))                                        # mean 0, sd 1/3
skewed = quantile(lambda x: phi((x + 0.3) / 0.45) * Phi(4 * (x + 0.3) / 0.45))   # skew-normal, shape 4

CRITERIA = [('originality', 'Originality', pareto), ('message', 'Communication of message', pareto),
    ('hype', 'Public consciousness or hype', pareto), ('impact', 'Impact on artists and culture', double_pareto),
    ('first_impression', 'First impression', skewed), ('lasting_impact', 'Lasting impact', gaussian),
    ('aesthetic', 'Aesthetic value', pareto), ('skill', 'Evident skill or effort', pareto),
    ('human_value', 'General value to humanity', pareto)]
PRESENT_DAY = 2016        # works from this year on have no known lasting impact

def main():
    ranks = {}
    for line in open('data/ranks.tsv'):
        if line.startswith(('#', 'id\t')): continue
        i, then, now = line.rstrip('\n').split('\t')
        ranks[i] = [[int(v) for v in s.split()] for s in (then, now)]
        assert all(len(s) == 9 and all(0 <= v <= 100 for v in s) for s in ranks[i]), i
    works = json.load(open('data/curated.json'))
    assert {w['id'] for w in works} == set(ranks), set(ranks) ^ {w['id'] for w in works}
    for w in works:
        w['scores'] = {}
        for n, (key, _, dist) in enumerate(CRITERIA):
            s = {}
            for when, r in zip(('then', 'now'), ranks[w['id']]):
                p = 50 if key == 'lasting_impact' and w['year'] >= PRESENT_DAY else r[n]
                s[when] = {'rank': p, 'score': round(dist(p / 100), 3) + 0.0}
            w['scores'][key] = s
    json.dump(works, open('data/curated.json', 'w'), ensure_ascii=False, indent=1)
    json.dump({'criteria': [{'key': k, 'label': l, 'distribution': d.__name__ if d in (pareto, double_pareto)
                             else ('gaussian' if d is gaussian else 'skewed_gaussian'),
                             'range': [0, 1] if d is pareto else [-1, 1]} for k, l, d in CRITERIA],
               'pareto': {'alpha': ALPHA, 'bound_ratio': RATIO}},
              open('data/criteria.json', 'w'), indent=1)
    print('scored', len(works))

if __name__ == '__main__': main()
