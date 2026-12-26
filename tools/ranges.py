"""Compute the notches of the date control: whole years that split the works into 20 ranges of nearly equal size.
Run this after you add works, then copy the printed line into app.js."""
import json
years = sorted(w['year'] for w in json.load(open('data/curated.json')))
starts = sorted(set(years))
notches = [years[0]] + [min(starts, key=lambda y: abs(sum(x < y for x in years) - i * len(years) / 20)) for i in range(1, 20)] + [years[-1]]
print(f'const NOTCHES = {notches};')
ends = notches[1:-1] + [years[-1] + 1]
print('works in each range:', [sum(a <= y < b for y in years) for a, b in zip(notches, ends)])
