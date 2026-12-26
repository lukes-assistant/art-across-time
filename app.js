'use strict';
const NOW = new Date().getFullYear();
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };

const ERAS = [
  ['Deep time', -100000, -10000], ['Early societies', -10000, -1000], ['Antiquity', -1000, 500],
  ['Medieval worlds', 500, 1400], ['Renaissance and early modern', 1400, 1700], ['Eighteenth century', 1700, 1800],
  ['Nineteenth century', 1800, 1900], ['1900 to 1945', 1900, 1946], ['1946 to 1975', 1946, 1976], ['1976 to 1999', 1976, 2000], ['2000 to today', 2000, 3000]];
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

/* The timeline gives more room to recent centuries. Pairs are [slider position, year]. */
const SCALE = [[0, -68000], [110, -20000], [220, -3000], [330, -500], [430, 500], [540, 1300], [660, 1600], [770, 1800], [880, 1900], [1000, NOW]];
function interp(v, from, to) {
  let i = 1; while (i < SCALE.length - 1 && v > SCALE[i][from]) i++;
  const [p, q] = [SCALE[i - 1], SCALE[i]];
  return q[to] + (v - q[from]) / (q[from] - p[from]) * (q[to] - p[to]);
}
const toYear = pos => Math.round(interp(pos, 0, 1)) || 1;
const toPos = year => Math.max(0, Math.min(1000, interp(year, 1, 0)));
const span = y => y < -10000 ? 5000 : y < -1000 ? 500 : y < 500 ? 100 : y < 1400 ? 50 : y < 1850 ? 10 : 3;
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

let works = [], medium = 'all', range = null, run = 0, liveKey = '';   // range is [first year, last year], or null for all years
const inRange = w => !range || (w.year >= range[0] && w.year <= range[1]);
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
      item.year !== undefined && !Number.isNaN(item.year)
        ? el('button', { textContent: `More art from around ${fmt(item.year)}`, onclick: () => { $('view').close(); go(around(item.year)); } }) : null),
    el('p', { className: 'rights' }, item.thumb ? 'Image: ' : 'No image. ',
      el('a', { href: item.file_page || item.link || '#', target: '_blank', rel: 'noopener',
        textContent: [item.credit, item.license, item.rights].filter(Boolean).join(' · ') || 'source' })),
    item.scores ? scoreTable(item) : null);
  $('view').showModal();
  $('view').scrollTop = 0;
}

function card(item, badge) {
  const pic = item.thumb
    ? el('img', { src: item.thumb, alt: item.title, loading: 'lazy' })
    : el('span', { className: 'none', textContent: item.title });
  // An image can be a local file or any web address. A busy host can refuse a burst of requests,
  // so an index work tries again: large image, then both once more. After that it shows its title.
  if (item.thumb && item.scores) {
    const next = [[item.full || item.thumb, 1500], [item.thumb, 4000], [item.full || item.thumb, 9000]];
    pic.onerror = () => {
      if (!next.length) return pic.replaceWith(el('span', { className: 'none', textContent: item.title }));
      const [src, wait] = next.shift();
      setTimeout(() => { pic.removeAttribute('src'); pic.src = src; }, wait * (1 + Math.random()));
    };
  } else if (item.thumb) pic.onerror = () => pic.closest('.card').remove();
  return el('button', { className: 'card', onclick: () => show(item) },
    el('span', { className: 'pic' }, pic),
    el('span', { className: 'cap' }, el('b', { textContent: item.title }),
      el('span', { textContent: [item.maker !== 'Unknown' && item.maker, item.date].filter(Boolean).join(', ') }),
      typeof badge === 'string' ? el('em', { textContent: badge }) : null));
}

function drawIndex() {
  const list = works.filter(w => inRange(w) && inMedium(w) && passes(w));
  const dir = view.asc ? 1 : -1;
  const out = [], jump = [];
  if (view.sort === 'date') {
    const eras = ERAS.map((e, i) => [...e, i]);
    if (!view.asc) eras.reverse();
    eras.forEach(([name, a, b, i]) => {
      const era = list.filter(w => w.year >= a && w.year < b).sort((x, y) => dir * (x.year - y.year));
      if (!era.length) return;
      const h = el('h2', { id: 'era' + i }, name, el('small', { textContent: `${era.length} works` }));
      out.push(h, el('div', { className: 'grid' }, ...era.map(w => card(w))));
      jump.push(el('button', { textContent: name, onclick: () => h.scrollIntoView({ behavior: 'smooth' }) }));
    });
  } else if (list.length) {
    const label = FILTERS[view.sort];
    list.sort((x, y) => dir * (value(x, view.sort) - value(y, view.sort)) || x.year - y.year);
    out.push(el('h2', {}, label, el('small', { textContent: view.sort === 'total' ? 'both periods' : view.sort === 'originality' ? WHEN.then : SINGLE.has(view.sort) ? 'one score' : WHEN[view.when] })),
      el('div', { className: 'grid' }, ...list.map(w => card(w, signed(value(w, view.sort), view.sort)))));
  }
  if (!list.length) {
    out.push(el('p', { className: 'status', textContent: 'No work in the index matches these filters.' }));
    if (range) {
      const gap = w => Math.max(range[0] - w.year, w.year - range[1], 0);
      const near = works.filter(w => inMedium(w) && passes(w)).sort((x, y) => gap(x) - gap(y)).slice(0, 6).sort((x, y) => x.year - y.year);
      if (near.length) out.push(el('h2', { textContent: 'Nearest works outside the range' }), el('div', { className: 'grid' }, ...near.map(w => card(w))));
    }
  }
  if (range) jump.push(el('button', { textContent: 'More art ↓', onclick: () => $('live').scrollIntoView({ behavior: 'smooth' }) }));
  $('index').replaceChildren(...out);
  $('jump').replaceChildren(...jump);
  orderLive();
  $('count').textContent = `${list.length} of ${works.length} works`;
}

/* More art from the date range: all sources together in one list, in date order. The source of a work has no effect. */
const sameWork = x => `${x.title}`.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
function yearOf(x) {
  if (Number.isFinite(x.year)) return x.year;
  const text = String(x.date || ''), y = text.match(/\d{3,4}/), c = text.match(/(\d{1,2})(?:st|nd|rd|th)\s+century/i);
  const bc = /\bB\.?C/i.test(text) ? -1 : 1;
  if (y) return bc * y[0];
  if (c) return bc * (c[1] * 100 - 50);
  const inTitle = String(x.title).match(/\b1\d{3}\b|\b20\d\d\b/g)?.map(Number).find(n => n >= range[0] && n <= range[1]);
  if (inTitle) return inTitle;
  // No date: the sources only say that it fits the range, so its place in the list is arbitrary but fixed.
  let h = 0; for (const ch of sameWork(x)) h = (h * 31 + ch.codePointAt(0)) % 997;
  return range[0] + (range[1] - range[0]) * h / 997;
}
/* Date order, oldest first, unless the index shows the newest first. */
function orderLive() {
  const grid = $('live').querySelector('.grid');
  if (!grid) return;
  const dir = view.sort === 'date' && !view.asc ? -1 : 1;
  grid.append(...[...grid.children].sort((x, y) => dir * (x.dataset.year - y.dataset.year)));
}
function drawLive() {
  const id = ++run, [a, b] = range, seen = new Set(works.map(sameWork));
  const grid = el('div', { className: 'grid' }), status = el('p', { className: 'status' }), more = el('button', { textContent: 'More' });
  $('live').replaceChildren(el('h2', {}, 'More art from these years', el('small', { textContent: 'not scored' })), grid, status, more);
  let open = SOURCES.map(src => ({ src, page: 1 }));
  const load = async () => {
    status.textContent = 'Loading…'; more.hidden = true;
    let failed = 0;
    await Promise.all(open.map(async o => {
      try {
        const items = await o.src.search(a, b, medium, o.page);
        if (id !== run) return;
        o.page++; o.done = !items || !items.length;
        for (const x of items || []) {
          if (seen.has(sameWork(x))) continue;   // the index or another source already shows it
          seen.add(sameWork(x));
          const c = card(x); c.dataset.year = yearOf(x); grid.append(c);
        }
        orderLive();
      } catch (e) { failed++; }
    }));
    if (id !== run) return;
    open = open.filter(o => !o.done);
    status.textContent = grid.children.length ? '' : failed ? 'The extra works did not load.' : 'No more art for these years.';
    more.textContent = !grid.children.length && failed ? 'Try again' : 'More'; more.hidden = !open.length;
  };
  more.onclick = load;
  load();
}

const label = r => `${fmt(r[0])} to ${fmt(r[1])}`;
const around = y => [y - span(y), y + span(y)];

/* Put two years in order, inside the timeline. The full timeline is the same as no range. */
function tidy(a, b) {
  const clamp = y => Math.max(-68000, Math.min(NOW, y)) || 1;   // there is no year 0
  [a, b] = [clamp(Math.min(a, b)), clamp(Math.max(a, b))];
  return a === -68000 && b === NOW ? null : [a, b];
}

/* Addresses: "#/", "#/years/1600/1700", then a medium and the sort query. The older "#/year/1650" still works. */
function render() {
  const [path, query] = location.hash.split('?');
  readView(query);
  const [, one, a, b, m] = path.match(/^#\/(?:year\/(-?\d+)|years\/(-?\d+)\/(-?\d+)|all)(?:\/(\w+))?/) || [];
  range = one !== undefined ? tidy(...around(+one)) : a !== undefined ? tidy(+a, +b) : null;
  medium = MEDIA[m] ? m : 'all';
  drawTimeline();
  [...$('media').children].forEach(c => c.setAttribute('aria-pressed', c.dataset.m === medium));
  drawControls(); drawIndex();
  const key = range ? [...range, medium].join() : '';
  $('live').hidden = !range;
  if (key !== liveKey) {   // a new sort order does not need a new search
    liveKey = key; run++; clearTimeout(render.wait);
    $('live').replaceChildren();
    if (range) render.wait = setTimeout(drawLive, 400);   // arrow keys can change the range many times
  }
}

const hashFor = (r, m) => (r === null ? (m === 'all' ? '#/' : `#/all/${m}`) : `#/years/${r[0]}/${r[1]}` + (m === 'all' ? '' : `/${m}`)) + viewQuery();
function go(r, m = medium) {
  const hash = hashFor(r && tidy(...r), m);
  if (hash === (location.hash || '#/')) render(); else location.hash = hash;
  window.scrollTo({ top: 0 });
}

/* One control: the text box and the two handles always show the same range. A handle keeps its exact place when it already shows the right year. */
const FULL = [-68000, NOW];
const handles = () => [toYear(+$('from').value), toYear(+$('to').value)];
function drawTimeline() {
  const r = range || FULL;
  ['from', 'to'].forEach((id, i) => { if (toYear(+$(id).value) !== r[i]) $(id).value = toPos(r[i]); });
  $('allYears').hidden = !range;
  drawHandles();
}
function drawHandles() {
  const lo = +$('from').value, hi = +$('to').value, years = handles();
  $('yearInput').value = label(years); $('yearInput').setCustomValidity('');
  $('fill').style.left = `calc(11px + (100% - 22px) * ${lo / 1000})`; $('fill').style.width = `calc((100% - 22px) * ${(hi - lo) / 1000})`;
  $('from').style.zIndex = lo > 500 ? 2 : 1; $('to').style.zIndex = lo > 500 ? 1 : 2;   // so handles that meet can part again
  ['from', 'to'].forEach((id, i) => $(id).setAttribute('aria-valuetext', fmt(years[i])));
}

/* Accepts "1650", "-500", "500 BCE" and "40,000 bc". */
function parseYear(s) {
  const m = s.replace(/[,\s]/g, '').match(/^(-?)(\d+)(bce?|ce|ad)?$/i);
  if (!m) return null;
  return (m[1] || /^bc/i.test(m[3] || '') ? -1 : 1) * Number(m[2]);
}

$('media').append(...Object.entries(MEDIA).map(([k, v]) => {
  const b = el('button', { textContent: v, onclick: () => go(range, k) }); b.dataset.m = k; return b;
}));
/* Accepts one year, or two years with "to" or a dash. "500 to 300 BCE" puts both years BCE. */
function parseRange(s) {
  const parts = s.trim().split(/\s*(?:\bto\b|–|—)\s*|(?<=[\da-z])\s*-\s*(?=\d)/i);
  if (parts.length === 2 && /^[\d,\s]+$/.test(parts[0]) && /bce?$/i.test(parts[1].trim())) parts[0] += 'BCE';
  const years = parts.map(parseYear);
  if (years.includes(null) || years.length > 2) return null;
  return years.length === 1 ? around(years[0]) : years;
}
$('ticks').append(...[-68000, -3000, 500, 1600, 1900, NOW].map(y => {
  const s = el('span', { textContent: y === NOW ? 'Today' : fmt(y) }); s.style.left = `calc(11px + (100% - 22px) * ${toPos(y) / 1000})`; return s;
}));
for (const id of ['from', 'to']) {
  $(id).oninput = () => {
    const other = +$(id === 'from' ? 'to' : 'from').value;
    if (id === 'from' ? +$(id).value > other : +$(id).value < other) $(id).value = other;   // a handle stops at the other one
    drawHandles();
  };
  $(id).onchange = () => go(handles());
  $(id).onkeydown = e => {   // one year per key at least, so that a key always moves the range
    const move = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[e.key];
    if (!move) return;
    e.preventDefault();
    const i = id === 'from' ? 0 : 1, r = handles(), before = r[i];
    r[i] = toYear(Math.max(0, Math.min(1000, toPos(before) + move * 2)));
    if (r[i] === before) r[i] += Math.sign(move);
    r[i] = i ? Math.max(r[0], r[1]) : Math.min(r[0], r[1]);
    go(r);
  };
}
$('range').onclick = e => {
  if (e.target.tagName === 'INPUT') return;
  const box = $('range').getBoundingClientRect(), pos = Math.max(0, Math.min(1000, (e.clientX - box.left - 11) / (box.width - 22) * 1000));
  const near = Math.abs(pos - $('from').value) <= Math.abs(pos - $('to').value) ? 'from' : 'to';
  $(near).value = pos; go(handles());
};
$('allYears').onclick = () => go(null);
$('yearInput').oninput = () => $('yearInput').setCustomValidity('');
$('yearForm').onsubmit = e => e.preventDefault();   // Enter and leaving the box both fire "change"
$('yearInput').onchange = () => {
  const text = $('yearInput').value, r = text.trim() ? parseRange(text) : FULL;   // an empty box means all years
  if (r) return go(r);
  $('yearInput').setCustomValidity('Write a year or a range, such as 1650, 500 BCE or 1600 to 1700.');
  $('yearInput').reportValidity();
};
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

fetch('data/curated.json?v=11').then(r => r.json()).then(j => { works = j; render(); })
  .catch(() => { $('index').textContent = 'The index did not load.'; });
