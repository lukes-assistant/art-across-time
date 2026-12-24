'use strict';
const NOW = new Date().getFullYear();
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(Boolean)); return e; };

const ERAS = [
  ['Deep time', -100000, -10000], ['Early societies', -10000, -1000], ['Antiquity', -1000, 500],
  ['Medieval worlds', 500, 1400], ['Renaissance and early modern', 1400, 1700], ['Eighteenth century', 1700, 1800],
  ['Nineteenth century', 1800, 1900], ['1900 to 1945', 1900, 1946], ['1946 to today', 1946, 3000]];
const MEDIA = { all: 'All', painting: 'Painting', drawing: 'Drawing', print: 'Print', photograph: 'Photography',
  textile: 'Textile', relief: 'Relief and mosaic', manuscript: 'Manuscript' };

/* Sort a hand-written medium into one filter group. */
function group(m) {
  if (/relief|mosaic/i.test(m)) return 'relief';
  if (/manuscript/i.test(m)) return 'manuscript';
  if (/tapestry|embroid|textile|quilt/i.test(m)) return 'textile';
  if (/photo/i.test(m)) return 'photograph';
  if (/print|engraving|lithograph/i.test(m)) return 'print';
  if (/^ink/i.test(m)) return 'drawing';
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

let works = [], medium = 'all', year = null, page = 1, run = 0;

function show(item) {
  const img = $('vimg');
  img.hidden = !item.full; if (item.full) { img.src = item.full; img.alt = item.title; }
  const t = $('vtext');
  t.replaceChildren(
    el('h2', { textContent: item.title }),
    el('p', { className: 'meta', textContent: [item.maker, item.date, item.place, item.medium, item.genre].filter(Boolean).join(' · ') }),
    item.note ? el('p', { textContent: item.note }) : null,
    el('p', { className: 'actions' },
      item.link ? el('a', { href: item.link, target: '_blank', rel: 'noopener', textContent: 'Read about this work ↗' }) : null,
      item.year !== undefined && !Number.isNaN(item.year)
        ? el('button', { textContent: `More art from around ${fmt(item.year)}`, onclick: () => { $('view').close(); go(item.year); } }) : null),
    el('p', { className: 'rights' }, item.thumb ? 'Image: ' : 'No freely licensed image. ',
      el('a', { href: item.file_page || item.link || '#', target: '_blank', rel: 'noopener',
        textContent: [item.credit, item.license, item.rights].filter(Boolean).join(' · ') || 'source' })));
  $('view').showModal();
}

function card(item) {
  const pic = item.thumb
    ? el('img', { src: item.thumb, alt: item.title, loading: 'lazy' })
    : el('span', { className: 'none', textContent: item.title });
  if (item.thumb) pic.onerror = () => pic.closest('.card').remove();
  return el('button', { className: 'card', onclick: () => show(item) },
    el('span', { className: 'pic' }, pic),
    el('span', { className: 'cap' }, el('b', { textContent: item.title }),
      el('span', { textContent: [item.maker !== 'Unknown' && item.maker, item.date].filter(Boolean).join(', ') })));
}

function drawIndex() {
  const list = works.filter(w => medium === 'all' || group(w.medium) === medium);
  const out = [], jump = [];
  ERAS.forEach(([name, a, b], i) => {
    const era = list.filter(w => w.year >= a && w.year < b);
    if (!era.length) return;
    const h = el('h2', { id: 'era' + i }, name, el('small', { textContent: `${era.length} works` }));
    out.push(h, el('div', { className: 'grid' }, ...era.map(card)));
    jump.push(el('button', { textContent: name, onclick: () => h.scrollIntoView({ behavior: 'smooth' }) }));
  });
  $('index').replaceChildren(...out);
  $('jump').replaceChildren(...jump);
}

/* One block per source; each fills in when its API answers. */
function drawYear() {
  const id = ++run, d = span(year), a = year - d, b = Math.min(NOW, year + d);
  const near = works.filter(w => medium === 'all' || group(w.medium) === medium)
    .sort((x, y) => Math.abs(x.year - year) - Math.abs(y.year - year)).slice(0, 6).sort((x, y) => x.year - y.year);
  const title = el('h2', {}, `${fmt(a)} to ${fmt(b)}`);
  const blocks = [title, el('h3', { textContent: 'Nearest works in the 100' }), el('div', { className: 'grid' }, ...near.map(card))];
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
        grid.append(...items.map(card));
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
  const [, y, m] = location.hash.match(/^#\/(?:year\/(-?\d+)|all)(?:\/(\w+))?/) || [];
  year = y === undefined ? null : Math.max(-68000, Math.min(NOW, Number(y)));
  medium = MEDIA[m] ? m : 'all';
  $('index').hidden = $('jump').hidden = year !== null;
  $('live').hidden = year === null;
  $('yearLabel').textContent = year === null ? 'All years' : fmt(year);
  $('slider').value = year === null ? 1000 : toPos(year);
  [...$('media').children].forEach(c => c.setAttribute('aria-pressed', c.dataset.m === medium));
  if (year === null) { run++; drawIndex(); } else drawYear();
}

const hashFor = (y, m) => y === null ? (m === 'all' ? '#/' : `#/all/${m}`) : `#/year/${y}` + (m === 'all' ? '' : `/${m}`);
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
$('close').onclick = () => $('view').close();
$('view').onclick = e => { if (e.target === $('view')) $('view').close(); };
window.onhashchange = render;

fetch('data/curated.json').then(r => r.json()).then(j => { works = j; render(); })
  .catch(() => { $('index').textContent = 'The index did not load.'; });
