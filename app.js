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
const noPeriod = key => key === 'total' || SINGLE.has(key);
const FILTERS = { total: 'Total (sum of 15)', ...CRITERIA };

/* Sort and filter state. It lives in the address after "?", so a view can be shared. */
let view = { sort: 'total', when: 'now', asc: false, min: {} };
function value(w, key, when = view.when) {
  if (key === 'total') return total(w);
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
  if (FILTERS[p.get('sort')] || p.get('sort') === 'date') view.sort = p.get('sort');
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
  return el('div', { className: 'scores' },
    el('p', { className: 'total' }, el('b', { textContent: `Total: ${total(w).toFixed(2)}` }), ' The sum of the 15 scores, from −5 to 15.'), ...Object.entries(CRITERIA).map(([k, label]) =>
    el('section', {}, el('h3', {}, label, el('small', { textContent: SIGNED.has(k) ? '−1 to 1' : '0 to 1' })),
      ...(SINGLE.has(k) ? [cell(k)] : [cell(k, 'then'), cell(k, 'now')]))));
}

let works = [], ranges = [], medium = 'all', range = null;   // range is an index into ranges, or null for all years
const inRange = w => range === null || ranges[range].includes(w);

/* Ten date ranges with an equal number of works each. They come from the works, so they move when works are added. */
const RANGES = 10;
function partition() {
  const all = [...works].sort((x, y) => x.year - y.year), cut = i => Math.round(i * all.length / RANGES);
  ranges = Array.from({ length: RANGES }, (_, i) => all.slice(cut(i), cut(i + 1)));
}
const rangeName = i => `${fmt(ranges[i][0].year)} to ${fmt(ranges[i].at(-1).year)}`;
const inMedium = w => medium === 'all' || group(w.medium) === medium;

function show(item) {
  const img = $('vimg');
  img.hidden = !item.full; if (item.full) {
    img.onerror = () => { img.onerror = () => { img.hidden = true; }; img.src = item.thumb; };
    img.src = item.full; img.alt = item.title;
  }
  const t = $('vtext');
  t.replaceChildren(
    el('h2', { textContent: item.title }),
    el('p', { className: 'meta', textContent: [item.maker, item.date, item.place, item.medium, item.genre].filter(Boolean).join(' · ') }),
    item.note ? el('p', { textContent: item.note }) : null,
    el('p', { className: 'actions' },
      item.link ? el('a', { href: item.link, target: '_blank', rel: 'noopener', textContent: 'Read about this work ↗' }) : null,
      el('button', { textContent: 'Works from the same period', onclick: () => { $('view').close(); go(ranges.findIndex(r => r.includes(item))); } })),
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
    const order = ranges.map((works, i) => [works, i]);
    if (!view.asc) order.reverse();
    for (const [works, i] of order) {
      const part = works.filter(w => list.includes(w));
      if (!view.asc) part.reverse();
      if (part.length) out.push(el('h2', {}, rangeName(i), el('small', { textContent: `${part.length} works` })),
        el('div', { className: 'grid' }, ...part.map(w => card(w))));
    }
  } else if (list.length) {
    const label = FILTERS[view.sort];
    list.sort((x, y) => dir * (value(x, view.sort) - value(y, view.sort)) || x.year - y.year);
    out.push(el('h2', {}, label, el('small', { textContent: view.sort === 'total' ? 'both periods' : view.sort === 'originality' ? WHEN.then : SINGLE.has(view.sort) ? 'one score' : WHEN[view.when] })),
      el('div', { className: 'grid' }, ...list.map(w => card(w, signed(value(w, view.sort), view.sort)))));
  }
  if (!list.length) out.push(el('p', { className: 'status', textContent: 'No work matches these filters.' }));
  $('index').replaceChildren(...out);
  $('count').textContent = `${list.length} of ${works.length} works`;
}

/* Addresses: "#/", "#/range/4", then a medium and the sort query. */
function render() {
  const [path, query] = location.hash.split('?');
  readView(query);
  const [, n, m] = path.match(/^#\/(?:range\/(\d+)|all)(?:\/(\w+))?/) || [];
  range = ranges[n - 1] ? n - 1 : null;
  medium = MEDIA[m] ? m : 'all';
  for (const c of $('ranges').children) c.setAttribute('aria-pressed', c.dataset.r === String(range));
  for (const c of $('media').children) c.setAttribute('aria-pressed', c.dataset.m === medium);
  drawControls(); drawIndex();
}

const hashFor = (r, m) => (r === null ? (m === 'all' ? '#/' : `#/all/${m}`) : `#/range/${r + 1}` + (m === 'all' ? '' : `/${m}`)) + viewQuery();
function go(r, m = medium) {
  location.hash = hashFor(r, m);
  window.scrollTo({ top: 0 });
}

function drawRanges() {
  $('ranges').replaceChildren(...[null, ...ranges.keys()].map(i => {
    const b = el('button', { textContent: i === null ? 'All years' : rangeName(i), onclick: () => go(i) }); b.dataset.r = i; return b;
  }));
}
$('media').append(...Object.entries(MEDIA).map(([k, v]) => {
  const b = el('button', { textContent: v, onclick: () => go(range, k) }); b.dataset.m = k; return b;
}));
$('sort').append(...Object.entries({ date: 'Date', total: FILTERS.total, ...CRITERIA })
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

fetch('data/curated.json?v=11').then(r => r.json())
  .then(j => { works = j.filter(w => w.scores); partition(); drawRanges(); render(); $('ranges').querySelector('[aria-pressed=true]').scrollIntoView({ block: 'nearest', inline: 'center' }); })   // only scored works appear
  .catch(() => { $('index').textContent = 'The index did not load.'; });
