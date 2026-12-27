'use strict';
const NOW = new Date().getFullYear();
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };

const MEDIA = { all: 'All', painting: 'Painting', drawing: 'Drawing', print: 'Print', photograph: 'Photography',
  textile: 'Textile', relief: 'Relief and mosaic', manuscript: 'Manuscript' };

/* Sort a hand-written medium into one filter group. */
function group(m) {
  if (/relief|mosaic/i.test(m)) return 'relief';
  if (/manuscript/i.test(m)) return 'manuscript';
  if (/tapestry|embroid|textile|quilt/i.test(m)) return 'textile';
  if (/photo/i.test(m)) return 'photograph';
  if (/print|engraving|lithograph|digital/i.test(m)) return 'print';
  if (/^ink|drawing/i.test(m)) return 'drawing';
  return 'painting';
}

const fmt = y => y < -10000 ? `${(-y).toLocaleString('en')} BCE` : y < 0 ? `${-y} BCE` : y < 1000 ? `${y} CE` : String(y);

const CRITERIA = { originality: 'Originality', message: 'Communication of message', hype: 'Public consciousness or hype',
  impact: 'Impact on artists and culture', first_impression: 'First impression', lasting_impact: 'Lasting impact',
  aesthetic: 'Aesthetic value', skill: 'Evident skill or effort', human_value: 'General value to humanity' };
const SIGNED = new Set(['impact', 'first_impression', 'lasting_impact']);   // range -1 to 1; the others are 0 to 1
const SINGLE = new Set(['originality', 'lasting_impact', 'skill']);   // one score, with no period
const WHEN = { now: 'in 2026', then: 'at creation', change: 'change' };

/* The total adds all 15 scores, so it ignores the period choice. Its range is -5 to 15. */
const total = w => Math.round(Object.entries(w.scores).reduce((t, [k, v]) => t + (SINGLE.has(k) ? v : v.then + v.now), 0) * 100) / 100;
/* The sort key of each rank, with its name in the data and on the page. */
const RANKS = { rank: ['originality', 'Originality rank'], rank2: ['originality-2', 'Originality rank 2'] };
const noPeriod = key => key === 'total' || key in RANKS || SINGLE.has(key);
const FILTERS = { total: 'Total (sum of 15)', ...CRITERIA };

/* Sort and filter state. It lives in the address after "?", so a view can be shared. */
let view = { sort: 'total', when: 'now', asc: false, min: {} };
function value(w, key, when = view.when) {
  if (key === 'total') return total(w);
  if (key in RANKS) return -rankIn(w, lastYear(), key);   // rank 1 is the highest
  const v = w.scores[key];
  if (SINGLE.has(key)) return v;
  return when === 'change' ? Math.round((v.now - v.then) * 100) / 100 : v[when];
}
const changing = key => view.when === 'change' && !noPeriod(key);
const floor = key => key === 'total' ? -5 : changing(key) ? (SIGNED.has(key) ? -2 : -1) : (SIGNED.has(key) ? -1 : 0);
const ceiling = key => key === 'total' ? 15 : changing(key) && SIGNED.has(key) ? 2 : 1;
const signed = (v, key) => (changing(key) && v > 0 ? '+' : '') + v.toFixed(2);
const passes = w => Object.entries(view.min).every(([k, m]) => value(w, k) >= m);

function readView(query) {
  const p = new URLSearchParams(query);
  view = { sort: 'total', when: WHEN[p.get('when')] ? p.get('when') : 'now', asc: true, min: {} };
  if (FILTERS[p.get('sort')] || ['date', ...Object.keys(RANKS)].includes(p.get('sort'))) view.sort = p.get('sort');
  view.asc = p.has('dir') ? p.get('dir') === 'asc' : view.sort === 'date';
  for (const part of (p.get('min') || '').split(',')) {
    const [k, v] = part.split(':');
    if (FILTERS[k] && Number.isFinite(+v)) view.min[k] = +v;
  }
}
function viewQuery() {
  const p = [];
  if (view.sort !== 'total') p.push('sort=' + view.sort);
  if (view.when !== 'now') p.push('when=' + view.when);
  if (view.asc !== (view.sort === 'date')) p.push('dir=' + (view.asc ? 'asc' : 'desc'));
  const min = Object.entries(view.min).map(([k, v]) => `${k}:${v}`).join(',');
  if (min) p.push('min=' + min);
  return p.length ? '?' + p.join('&') : '';
}
/* Redraw in place: replaceState does not scroll or add a history entry per slider move. */
function refresh() {
  history.replaceState(null, '', hashFor(range, medium));
  drawControls();
  drawIndex();
}
function drawControls() {
  $('sort').value = view.sort; $('when').value = view.when;
  $('dir').textContent = view.sort === 'date' ? (view.asc ? 'Oldest first' : 'Newest first') : (view.asc ? 'Lowest first' : 'Highest first');
  for (const key of Object.keys(FILTERS)) {
    const input = $('min-' + key), on = key in view.min;
    input.min = floor(key); input.max = ceiling(key);
    input.value = on ? view.min[key] : floor(key);
    input.nextElementSibling.textContent = on ? '≥ ' + signed(view.min[key], key) : 'off';
    input.parentElement.classList.toggle('on', on);
  }
  $('when').parentElement.hidden = periodHidden();
  const n = Object.keys(view.min).length;
  $('clear').hidden = !n;
  $('filterbox').querySelector('summary').textContent = 'Filter by score' + (n ? ` (${n} on)` : '')
    // a filter on a two-score measure still uses the period, so name it while the list is hidden
    + (periodHidden() && !Object.keys(view.min).every(noPeriod) ? `, scores ${WHEN[view.when]}` : '');
}

/* The date order, the total and the single scores have no period, so the period list hides for them. */
const periodHidden = () => view.sort === 'date' || noPeriod(view.sort);

/* The 15 scores of one work, with the reason for each. */
function scoreTable(w) {
  const cell = (k, when) => {
    const v = when ? w.scores[k][when] : w.scores[k], low = SIGNED.has(k) ? -1 : 0;
    const bar = el('i', { className: 'meter' }, el('i'));
    bar.firstChild.style.width = (v - low) / (1 - low) * 100 + '%';
    return el('div', { className: 'score' }, el('small', { textContent: when === 'now' ? 'In 2026' : when || k === 'originality' ? 'At creation' : 'One score' }),
      el('b', { textContent: v.toFixed(2) }), bar, el('p', { textContent: when ? w.why[k][when] : w.why[k] }));
  };
  const ranks = Object.entries(RANKS).filter(([key]) => placeOf(w, key)).map(([key, [data, label]]) => el('div', { className: 'score' },
    el('small', { textContent: `${label} among the ${tableOf(NOTCHES[LAST], key).length} works` }),
    el('b', { textContent: rankIn(w, NOTCHES[LAST], key) }), el('p', { textContent: w.rank[data].why }),
    el('p', {}, el('small', { textContent: `When it was new: rank ${rankIn(w, w.year, key)} of ${tableOf(w.year, key).length}.` }))));
  return el('div', { className: 'scores' },
    el('p', { className: 'total' }, el('b', { textContent: `Total: ${total(w).toFixed(2)}` }), ' The sum of the 15 scores, from −5 to 15.'), ...Object.entries(CRITERIA).map(([k, label]) =>
    el('section', {}, el('h3', {}, label, el('small', { textContent: SIGNED.has(k) ? '−1 to 1' : '0 to 1' })),
      ...(SINGLE.has(k) ? [cell(k), ...(k === 'originality' ? ranks : [])] : [cell(k, 'then'), cell(k, 'now')]))));
}

/* The date control has 21 fixed notches, so 20 ranges with nearly the same number of works in each.
   tools/ranges.py computed these years from the works. A range starts at its notch and ends before the next one. */
const NOTCHES = [-65800, -575, 715, 1416, 1600, 1857, 1907, 1915, 1925, 1935, 1946, 1962, 1977, 1979, 1984, 1987, 1990, 1995, 2001, 2010, 2023];
const LAST = NOTCHES.length - 1;
const endYear = n => n === LAST ? NOTCHES[LAST] : NOTCHES[n] - 1;
const rangeName = (a, b) => `${fmt(NOTCHES[a])} to ${fmt(endYear(b))}`;
const segment = year => Math.max(0, NOTCHES.slice(0, LAST).findLastIndex(y => y <= year));

let works = [], medium = 'all', range = null;   // range is [first notch, last notch], or null for all years
const inRange = (w, r = range) => !r || (segment(w.year) >= r[0] && segment(w.year) < r[1]);
/* The rank of a work in the table of a past year: the same order without the newer works. */
const lastYear = () => range ? endYear(range[1]) : NOTCHES[LAST];
const placeOf = (w, key) => w.rank?.[RANKS[key][0]]?.place;
const tableOf = (year, key) => works.filter(w => w.year <= year && placeOf(w, key));
const rankIn = (w, year, key) => placeOf(w, key) ? tableOf(year, key).filter(o => placeOf(o, key) <= placeOf(w, key)).length : Infinity;

const inMedium = w => medium === 'all' || group(w.medium) === medium;

function show(item) {
  /* A new element each time, so the last work never shows. The small image, already loaded for the card, holds the place until the large one arrives. */
  const img = el('img', { id: 'vimg', alt: item.title, hidden: !item.full });
  const fit = pic => { img.style.width = `min(100%, 70vh * ${pic.naturalWidth / pic.naturalHeight})`; img.style.width = `min(100%, 70dvh * ${pic.naturalWidth / pic.naturalHeight})`; };
  $('vimg').replaceWith(img);
  if (item.full) {
    const large = new Image();
    img.onload = () => { img.hidden = false; if (!img.dataset.large) fit(img); };
    large.onload = () => { img.hidden = false; img.dataset.large = 1; img.src = large.src; fit(large); img.style.maxWidth = `min(100%, ${large.naturalWidth}px)`; };
    img.onerror = large.onerror = () => { img.hidden = !img.dataset.large && !(img.complete && img.naturalWidth); };
    if (item.thumb) img.src = item.thumb;
    large.src = item.full;
  }
  const t = $('vtext');
  t.replaceChildren(
    el('h2', { textContent: item.title }),
    el('p', { className: 'meta', textContent: [item.maker, item.date, item.place, item.medium, item.genre].filter(Boolean).join(' · ') }),
    item.note ? el('p', { textContent: item.note }) : null,
    el('p', { className: 'actions' },
      item.link ? el('a', { href: item.link, target: '_blank', rel: 'noopener', textContent: 'Read about this work ↗' }) : null,
      el('button', { textContent: 'Works from the same period', onclick: () => { $('view').close(); const n = segment(item.year); go([n, n + 1]); } })),
    el('p', { className: 'rights' }, item.thumb ? 'Image: ' : 'No image. ',
      el('a', { href: item.file_page || item.link || '#', target: '_blank', rel: 'noopener',
        textContent: [item.credit, item.license, item.rights].filter(Boolean).join(' · ') || 'source' })),
    scoreTable(item));
  $('view').showModal();
  $('view').scrollTop = 0;
}

function card(item, badge) {
  const pic = item.thumb
    ? el('img', { src: item.thumb, alt: item.title, loading: 'lazy' })
    : el('span', { className: 'none', textContent: item.title });
  // An image can be a local file or any web address. A busy host can refuse a burst of requests,
  // so an index work tries again: large image, then both once more. After that it shows its title.
  if (item.thumb) {
    const next = [[item.full || item.thumb, 1500], [item.thumb, 4000], [item.full || item.thumb, 9000]];
    pic.onerror = () => {
      if (!next.length) return pic.replaceWith(el('span', { className: 'none', textContent: item.title }));
      const [src, wait] = next.shift();
      setTimeout(() => { pic.removeAttribute('src'); pic.src = src; }, wait * (1 + Math.random()));
    };
  }
  return el('button', { className: 'card', onclick: () => show(item) },
    el('span', { className: 'pic' }, pic),
    el('span', { className: 'cap' }, el('b', { textContent: item.title }),
      el('span', { textContent: [item.maker !== 'Unknown' && item.maker, item.date].filter(Boolean).join(', ') }),
      typeof badge === 'string' ? el('em', { textContent: badge }) : null));
}

function drawIndex() {
  const list = works.filter(w => inRange(w) && inMedium(w) && passes(w));
  const dir = view.asc ? 1 : -1;
  const out = [];
  if (view.sort === 'date') {
    list.sort((x, y) => dir * (x.year - y.year));
    const order = [...Array(LAST).keys()];
    if (!view.asc) order.reverse();
    for (const n of order) {
      const part = list.filter(w => segment(w.year) === n);
      if (part.length) out.push(el('h2', {}, rangeName(n, n + 1), el('small', { textContent: `${part.length} works` })),
        el('div', { className: 'grid' }, ...part.map(w => card(w))));
    }
  } else if (list.length) {
    const ranked = view.sort in RANKS, label = ranked ? RANKS[view.sort][1] : FILTERS[view.sort];
    const values = new Map(list.map(w => [w, value(w, view.sort)]));
    list.sort((x, y) => dir * (values.get(x) - values.get(y)) || x.year - y.year);
    out.push(el('h2', {}, label, el('small', { textContent: ranked ? `among the ${tableOf(lastYear(), view.sort).length} works up to ${fmt(lastYear())}` : view.sort === 'total' ? 'both periods' : view.sort === 'originality' ? WHEN.then : SINGLE.has(view.sort) ? 'one score' : WHEN[view.when] })),
      el('div', { className: 'grid' }, ...list.map(w => card(w, ranked ? `Rank ${-values.get(w)}` : signed(values.get(w), view.sort)))));
  }
  if (!list.length) out.push(el('p', { className: 'status', textContent: 'No work matches these filters.' }));
  $('index').replaceChildren(...out);
  $('count').textContent = `${list.length} of ${works.length} works`;
}

/* Addresses: "#/", "#/years/1600/1945", then a medium and the sort query. The years snap to the notches. */
function render() {
  const [path, query] = location.hash.split('?');
  readView(query);
  const [, a, b, m] = path.match(/^#\/(?:years\/(-?\d+)\/(-?\d+)|all)(?:\/(\w+))?/) || [];
  range = a === undefined ? null : tidy([segment(Math.min(a, b)), segment(Math.max(a, b)) + 1]);
  medium = MEDIA[m] ? m : 'all';
  [$('from').value, $('to').value] = range || [0, LAST];
  drawHandles();
  for (const c of $('media').children) c.setAttribute('aria-pressed', c.dataset.m === medium);
  drawControls(); drawIndex();
}

const hashFor = (r, m) => (r === null ? (m === 'all' ? '#/' : `#/all/${m}`) : `#/years/${NOTCHES[r[0]]}/${endYear(r[1])}` + (m === 'all' ? '' : `/${m}`)) + viewQuery();
function go(r, m = medium) {
  location.hash = hashFor(r && tidy(r), m);
  window.scrollTo({ top: 0 });
}

/* The full timeline is the same as no range. */
const tidy = r => r[0] === 0 && r[1] === LAST ? null : r;
const place = n => `calc(11px + (100% - 22px) * ${n / LAST})`;   // the centre of a handle at notch n
function drawHandles() {
  const a = +$('from').value, b = +$('to').value;
  $('years').textContent = rangeName(a, b);
  $('fill').style.left = place(a); $('fill').style.width = `calc((100% - 22px) * ${(b - a) / LAST})`;
  $('from').setAttribute('aria-valuetext', fmt(NOTCHES[a])); $('to').setAttribute('aria-valuetext', fmt(endYear(b)));
  $('allYears').hidden = !tidy([a, b]);
}
/* The handles stay at least one notch apart. */
function moveHandle(id, n) {
  $(id).value = id === 'from' ? Math.min(n, $('to').value - 1) : Math.max(n, +$('from').value + 1);
  drawHandles();
}
const useHandles = () => go([+$('from').value, +$('to').value]);
for (const id of ['from', 'to']) {
  $(id).min = 0; $(id).max = LAST;
  $(id).oninput = () => moveHandle(id, +$(id).value);
  $(id).onchange = useHandles;
}
$('range').onclick = e => {   // a click on the track moves the nearest handle to the nearest notch
  if (e.target.tagName === 'INPUT') return;
  const box = $('range').getBoundingClientRect(), pos = (e.clientX - box.left - 11) / (box.width - 22) * LAST;
  moveHandle(Math.abs(pos - $('from').value) <= Math.abs(pos - $('to').value) ? 'from' : 'to', Math.max(0, Math.min(LAST, Math.round(pos))));
  useHandles();
};
$('allYears').onclick = () => go(null);
NOTCHES.forEach((y, n) => {
  const mark = el('i'), name = el('span', { textContent: fmt(y) });
  mark.style.left = name.style.left = place(n);
  $('fill').after(mark); $('ticks').append(name);
});

$('media').append(...Object.entries(MEDIA).map(([k, v]) => {
  const b = el('button', { textContent: v, onclick: () => go(range, k) }); b.dataset.m = k; return b;
}));
$('sort').append(...Object.entries({ date: 'Date', total: FILTERS.total, ...Object.fromEntries(Object.entries(RANKS).map(([key, [, label]]) => [key, label])), ...CRITERIA })
  .map(([value, textContent]) => el('option', { value, textContent })));
$('sort').onchange = e => { view.sort = e.target.value; view.asc = view.sort === 'date'; refresh(); };
$('when').onchange = e => {
  if ((view.when === 'change') !== (e.target.value === 'change'))   // the scales differ, except for scores with no period
    view.min = Object.fromEntries(Object.entries(view.min).filter(([key]) => noPeriod(key)));
  view.when = e.target.value; refresh();
};
$('dir').onclick = () => { view.asc = !view.asc; refresh(); };
$('clear').onclick = () => { view.min = {}; refresh(); };
$('filters').append(...Object.entries(FILTERS).map(([key, label]) => {
  const input = el('input', { id: 'min-' + key, type: 'range', step: 0.05 });
  input.oninput = () => {
    if (+input.value <= floor(key)) delete view.min[key]; else view.min[key] = +input.value;
    refresh();
  };
  return el('label', {}, el('span', { textContent: label }), input, el('output'));
}));
$('close').onclick = () => $('view').close();
$('view').onclick = e => { if (e.target === $('view')) $('view').close(); };
window.onhashchange = render;

fetch('data/curated.json?v=15').then(r => r.json())
  .then(j => { works = j.filter(w => w.scores); render(); })   // only scored works appear
  .catch(() => { $('index').textContent = 'The index did not load.'; });
