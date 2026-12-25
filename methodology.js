/* Nine distribution graphs. Each curve is a definition for all art; it is not fitted to data. */
'use strict';
const phi = z => Math.exp(-z * z / 2);
const erf = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x));
  const y = 1 - t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
  return x < 0 ? -y : y; };
const SHAPES = {
  pareto: { name: 'Pareto', min: 0, pdf: x => (x + 0.1) ** -2.16,
    how: 'Most art scores near 0. Very little art scores near 1.' },
  double: { name: 'Double Pareto', min: -1, pdf: x => (Math.abs(x) + 0.1) ** -2.16,
    how: 'Most art is near 0. A few works have a large good or bad effect.' },
  centred: { name: 'Symmetrical Gaussian around 0.25', min: -1, pdf: x => phi((x - 0.25) / 0.3),
    how: 'Most first reactions are a mild liking. Stronger and weaker reactions are equally common.' },
  gaussian: { name: 'Symmetrical Gaussian', min: -1, pdf: x => phi(3 * x),
    how: 'Most art is near 0. Good and bad effects are equally rare.' }
};
const MEASURES = [
  ['Originality', 'pareto', 'How new the idea or form was at the time of creation. It has one score.'],
  ['Communication of message', 'pareto', 'How clearly the work says something to a viewer.'],
  ['Public consciousness or hype', 'pareto', 'How much people know and talk about the work.'],
  ['Impact on artists and culture', 'double', 'How much the work changes other art and thought. Below 0 means harm.'],
  ['First impression', 'centred', 'The reaction at first sight. Below 0 means that the work repels.'],
  ['Lasting impact', 'gaussian', 'How far the effect has continued from creation to 2026. It has one score. Works from 2016 onward score 0.'],
  ['Aesthetic value', 'pareto', 'How beautiful the work is. It also reflects how often people copy it.'],
  ['Evident skill or effort', 'pareto', 'How much visible skill or labour inspires awe, given the tools of the time. It has one score, against all surviving art.'],
  ['General value to humanity', 'pareto', 'Value to all people, beyond one culture, faith or specialist group.']
];

const W = 340, H = 170, L = 14, R = 14, T = 8, B = 36, N = 400;
const svg = (tag, attrs = {}, text) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
};
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

function chart(title, shape, meaning) {
  const s = SHAPES[shape], step = (1 - s.min) / N;
  const xs = Array.from({ length: N + 1 }, (_, i) => s.min + i * step);
  const ys = xs.map(s.pdf), top = Math.max(...ys);
  // share of all art below each score (trapezoid rule)
  const cum = [0];
  for (let i = 1; i <= N; i++) cum.push(cum[i - 1] + (ys[i - 1] + ys[i]) / 2);
  const below = i => cum[i] / cum[N];
  const at = share => xs[cum.findIndex(c => c >= share * cum[N])];

  const px = x => L + (x - s.min) / (1 - s.min) * (W - L - R), py = y => T + (1 - y / top) * (H - T - B);
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', tabindex: 0,
    'aria-label': `${title}: ${s.name} distribution of scores from ${s.min} to 1. ${s.how}` });
  const line = xs.map((x, i) => `${i ? 'L' : 'M'}${px(x).toFixed(1)} ${py(ys[i]).toFixed(1)}`).join('');
  root.append(svg('path', { class: 'area', d: `${line}L${px(1)} ${py(0)}L${px(s.min)} ${py(0)}Z` }),
    svg('path', { class: 'curve', d: line }), svg('line', { class: 'axis', x1: L, x2: W - R, y1: py(0), y2: py(0) }));
  for (const t of s.min < 0 ? [-1, -0.5, 0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1])
    root.append(svg('line', { class: 'axis', x1: px(t), x2: px(t), y1: py(0), y2: py(0) + 4 }),
      svg('text', { x: px(t), y: py(0) + 16, 'text-anchor': 'middle' }, String(t)));
  root.append(svg('text', { x: W / 2, y: H - 4, 'text-anchor': 'middle' }, 'Score'));

  const cross = svg('line', { class: 'cross', y1: T, y2: py(0), visibility: 'hidden' });
  const dot = svg('circle', { class: 'dot', r: 4, visibility: 'hidden' });
  root.append(cross, dot);
  const rest = 'Point at the graph to read a score.';
  const readout = el('p', { className: 'readout', textContent: rest });
  let index = null;
  const show = i => {
    index = i = Math.max(0, Math.min(N, i));
    cross.setAttribute('x1', px(xs[i])); cross.setAttribute('x2', px(xs[i]));
    dot.setAttribute('cx', px(xs[i])); dot.setAttribute('cy', py(ys[i]));
    cross.setAttribute('visibility', 'visible'); dot.setAttribute('visibility', 'visible');
    const pct = below(i) * 100;
    readout.textContent = `Score ${xs[i].toFixed(2)}: ${pct.toFixed(pct > 99 || pct < 1 ? 1 : 0)}% of art scores lower.`;
  };
  const hide = () => { index = null; cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); readout.textContent = rest; };
  root.onpointermove = root.onpointerdown = e => {
    const box = root.getBoundingClientRect(), x = (e.clientX - box.left) / box.width * W;
    show(Math.round((x - L) / (W - L - R) * N));
  };
  root.onpointerleave = e => { if (e.pointerType === 'mouse') hide(); };
  root.onblur = hide;
  root.onkeydown = e => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) { e.preventDefault(); show((index ?? N / 2) + d * (e.shiftKey ? 20 : 4)); }
  };

  const facts = [['Half of all art scores below', 0.5], ['1 in 10 works scores above', 0.9], ['1 in 100 works scores above', 0.99]];
  return el('section', {},
    el('h3', { textContent: title }),
    el('p', { textContent: meaning }),
    el('p', { className: 'shape' }, el('b', { textContent: s.name }), ` from ${s.min < 0 ? '−1' : '0'} to 1. ${s.how}`),
    root, readout,
    el('table', {}, ...facts.map(([label, share]) =>
      el('tr', {}, el('th', { textContent: label }), el('td', { textContent: (at(share) + 0).toFixed(2).replace('-0.00', '0.00') })))));
}

document.getElementById('charts').append(...MEASURES.map(m => chart(...m)));
