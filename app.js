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
  history.replaceState(null, '', hashFor(null, medium));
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

let works = [], medium = 'all', year = null, page = 1, run = 0;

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
        ? el('button', { textContent: `More art from around ${fmt(item.year)}`, onclick: () => { $('view').close(); go(item.year); } }) : null),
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
  const list = works.filter(w => (medium === 'all' || group(w.medium) === medium) && passes(w));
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
  if (!list.length) out.push(el('p', { className: 'status', textContent: 'No work matches these filters.' }));
  $('index').replaceChildren(...out);
  $('jump').replaceChildren(...jump);
  $('count').textContent = `${list.length} of ${works.length} works`;
}

/* One block per source; each fills in when its API answers. */
function drawYear() {
  const id = ++run, d = span(year), a = year - d, b = Math.min(NOW, year + d);
  const near = works.filter(w => medium === 'all' || group(w.medium) === medium)
    .sort((x, y) => Math.abs(x.year - year) - Math.abs(y.year - year)).slice(0, 6).sort((x, y) => x.year - y.year);
  const title = el('h2', {}, `${fmt(a)} to ${fmt(b)}`);
  const blocks = [title, el('h3', { textContent: 'Nearest works in the index' }), el('div', { className: 'grid' }, ...near.map(w => card(w)))];
  const loaders = SOURCES.map(src => {
    const grid = el('div', { className: 'grid' }), status = el('p', { className: 'status' });
    const more = el('button', { textContent: 'More', hidden: true });
    let p = 1;
    const block = el('div', {}, el('h3', { textContent: src.name }), grid, status, more);
    blocks.push(block);
    const load = async () => {
      status.textContent = 'Loading…'; more.hidden = true;
      try {
        const items = await src.search(a, b, medium, p);
        if (id !== run) return;
        if (items === null) { block.remove(); return; }
        grid.append(...items.map(x => card(x)));
        status.textContent = grid.children.length ? '' : 'No results for this period.';
        more.hidden = !items.length;
        p++;
      } catch (e) {
        if (id !== run) return;
        status.textContent = `This source did not answer (${e.message}).`;
        more.textContent = 'Try again'; more.hidden = false;
      }
    };
    more.onclick = () => { more.textContent = 'More'; load(); };
    return load;
  });
  $('live').replaceChildren(...blocks);
  loaders.forEach(load => load());
}

function render() {
  const [path, query] = location.hash.split('?');
  readView(query);
  const [, y, m] = path.match(/^#\/(?:year\/(-?\d+)|all)(?:\/(\w+))?/) || [];
  year = y === undefined ? null : Math.max(-68000, Math.min(NOW, Number(y)));
  medium = MEDIA[m] ? m : 'all';
  $('index').hidden = $('jump').hidden = $('tools').hidden = year !== null;
  $('live').hidden = year === null;
  $('yearLabel').textContent = year === null ? 'All years' : fmt(year);
  $('slider').value = year === null ? 1000 : toPos(year);
  [...$('media').children].forEach(c => c.setAttribute('aria-pressed', c.dataset.m === medium));
  if (year === null) { run++; drawControls(); drawIndex(); } else drawYear();
}

const hashFor = (y, m) => (y === null ? (m === 'all' ? '#/' : `#/all/${m}`) : `#/year/${y}` + (m === 'all' ? '' : `/${m}`)) + viewQuery();
function go(y, m = medium) { location.hash = hashFor(y, m); window.scrollTo({ top: 0 }); }

function step(dir) {
  const from = year ?? NOW;
  go(Math.max(-68000, Math.min(NOW, from + dir * (2 * span(from) + 1))));
}

/* Accepts "1650", "-500", "500 BCE" and "40,000 bc". */
function parseYear(s) {
  const m = s.replace(/[,\s]/g, '').match(/^(-?)(\d+)(bce?|ce|ad)?$/i);
  if (!m) return null;
  return (m[1] || /^bc/i.test(m[3] || '') ? -1 : 1) * Number(m[2]);
}

$('media').append(...Object.entries(MEDIA).map(([k, v]) => {
  const b = el('button', { textContent: v, onclick: () => go(year, k) }); b.dataset.m = k; return b;
}));
$('ticks').append(...[-68000, -3000, 500, 1600, 1900, NOW].map(y => {
  const s = el('span', { textContent: y === NOW ? 'Today' : fmt(y) }); s.style.left = toPos(y) / 10 + '%'; return s;
}));
$('slider').oninput = e => { $('yearLabel').textContent = fmt(toYear(+e.target.value)); };
$('slider').onchange = e => go(toYear(+e.target.value));
$('prev').onclick = () => step(-1);
$('next').onclick = () => step(1);
$('yearForm').onsubmit = e => {
  e.preventDefault();
  const y = parseYear($('yearInput').value);
  if (y !== null) go(y);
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

fetch('data/curated.json?v=10').then(r => r.json()).then(j => { works = j; render(); })
  .catch(() => { $('index').textContent = 'The index did not load.'; });
