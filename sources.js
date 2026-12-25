/* Seven live art APIs. Each adapter takes (from, to, medium, page) and returns
   a list of {title, maker, date, year, thumb, full, link, rights}. None needs a key. */
'use strict';
const PAGE = 12;

async function getJSON(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(65000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
const qs = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')).toString();

const SOURCES = [
  {
    name: 'Art Institute of Chicago',
    types: { all: ['Painting', 'Drawing and Watercolor', 'Print', 'Photograph', 'Textile', 'Graphic Design', 'Miniature Painting'],
      painting: ['Painting', 'Miniature Painting'], drawing: ['Drawing and Watercolor', 'Architectural Drawing'],
      print: ['Print', 'Graphic Design'], photograph: ['Photograph'], textile: ['Textile'] },
    async search(a, b, m, page) {
      if (!this.types[m]) return null;
      const params = { query: { bool: { filter: [
          { range: { date_start: { lte: b } } }, { range: { date_end: { gte: a } } },
          { exists: { field: 'image_id' } }, { terms: { 'artwork_type_title.keyword': this.types[m] } }] } },
        fields: 'id,title,artist_title,date_display,date_start,image_id,is_public_domain', limit: PAGE, page };
      const j = await getJSON('https://api.artic.edu/api/v1/artworks/search?params=' + encodeURIComponent(JSON.stringify(params)));
      const img = (id, w) => `${j.config.iiif_url}/${id}/full/${w},/0/default.jpg`;
      return j.data.map(x => ({ title: x.title, maker: x.artist_title, date: x.date_display, year: x.date_start,
        thumb: img(x.image_id, 400), full: img(x.image_id, 843), link: 'https://www.artic.edu/artworks/' + x.id,
        rights: x.is_public_domain ? 'Public domain' : 'Rights reserved; see the museum page' }));
    }
  },
  {
    name: 'The Metropolitan Museum of Art',
    types: { all: ['Paintings', 'Drawings', 'Prints', 'Photographs'], painting: ['Paintings'], drawing: ['Drawings'], print: ['Prints'],
      photograph: ['Photographs'], textile: ['Textiles'], relief: ['Reliefs'], manuscript: ['Manuscripts'] },
    async search(a, b, m, page) {
      if (!this.types[m]) return null;
      const base = 'https://collectionapi.metmuseum.org/public/collection/';
      const n = Math.ceil(PAGE / this.types[m].length);
      const lists = await Promise.all(this.types[m].map(t => getJSON(base + 'v1.1/search?' + qs({ q: '*', dateBegin: a, dateEnd: b,
        hasImages: true, medium: t, offset: (page - 1) * n, limit: n }))));
      const ids = lists.flatMap(j => j.objectIDs || []);
      const objs = await Promise.allSettled(ids.map(id => getJSON(base + 'v1/objects/' + id)));
      return objs.filter(o => o.status === 'fulfilled' && o.value.primaryImageSmall).map(({ value: x }) => ({
        title: x.title, maker: x.artistDisplayName || x.culture, date: x.objectDate, year: x.objectBeginDate,
        thumb: x.primaryImageSmall, full: x.primaryImageSmall, link: x.objectURL,
        rights: x.isPublicDomain ? 'Public domain (CC0)' : x.rightsAndReproduction }));
    }
  },
  {
    name: 'Cleveland Museum of Art',
    types: { all: '', painting: 'Painting', drawing: 'Drawing', print: 'Print', photograph: 'Photograph',
      textile: 'Textile', manuscript: 'Manuscript', relief: 'Mosaic' },
    async search(a, b, m, page) {
      if (!(m in this.types)) return null;
      const limit = m === 'all' ? 60 : PAGE;
      const j = await getJSON('https://openaccess-api.clevelandart.org/api/artworks/?' + qs({
        created_after: a - 1, created_before: b + 1, has_image: 1, type: this.types[m], limit, skip: (page - 1) * limit }));
      const flat = /Painting|Drawing|Print|Photograph|Textile|Manuscript|Mosaic|Miniature/;
      return j.data.filter(x => x.images?.web && (m !== 'all' || flat.test(x.type))).slice(0, PAGE).map(x => ({
        title: x.title, maker: x.creators?.[0]?.description || x.culture?.[0], date: x.creation_date,
        year: x.creation_date_earliest, thumb: x.images.web.url, full: x.images.print?.url || x.images.web.url,
        link: x.url, rights: x.share_license_status === 'CC0' ? 'CC0' : x.share_license_status }));
    }
  },
  {
    name: 'Victoria and Albert Museum',
    types: { all: ['painting', 'drawing', 'print', 'photograph'], painting: ['painting'], drawing: ['drawing'], print: ['print'],
      photograph: ['photograph'], textile: ['textile'], relief: ['relief'], manuscript: ['manuscript'] },
    async search(a, b, m, page) {
      if (!this.types[m]) return null;
      const p = new URLSearchParams({ year_made_from: a, year_made_to: b, images_exist: 1, page_size: PAGE, page });
      this.types[m].forEach(t => p.append('q_object_type', t));
      const j = await getJSON('https://api.vam.ac.uk/v2/objects/search?' + p);
      return j.records.filter(x => x._images?._iiif_image_base_url).map(x => ({
        title: x._primaryTitle || x.objectType, maker: x._primaryMaker?.name, date: x._primaryDate,
        thumb: x._images._iiif_image_base_url + 'full/400,/0/default.jpg',
        full: x._images._iiif_image_base_url + 'full/!1600,1600/0/default.jpg',
        link: 'https://collections.vam.ac.uk/item/' + x.systemNumber + '/', rights: '© Victoria and Albert Museum; see terms' }));
    }
  },
  {
    name: 'Library of Congress',
    types: { all: '', drawing: 'drawing', print: 'print', photograph: 'photo' },
    async search(a, b, m, page) {
      if (!(m in this.types) || b < 1000) return null;
      a = Math.max(a, 1000);
      const j = await getJSON('https://www.loc.gov/photos/?' + qs({ dates: `${a}/${b}`, q: this.types[m],
        fa: 'online-format:image', fo: 'json', c: PAGE, sp: page }));
      return j.results.filter(x => x.image_url?.length && !x.image_url[0].includes('/static/')).map(x => {
        const u = x.image_url.map(s => s.startsWith('//') ? 'https:' + s : s);
        return { title: x.title, maker: x.contributor?.[0], date: (x.date || '').slice(0, 4), year: parseInt(x.date, 10),
          thumb: u[Math.min(1, u.length - 1)], full: u[u.length - 1], link: x.id, rights: 'See the Library of Congress rights note' };
      });
    }
  },
  {
    name: 'Wikidata and Wikimedia Commons',
    note: (a, b) => b > 1206 && b - a > 5 ? 'In a long range, each page shows one part of the period.' : '',
    types: { all: 'Q3305213 Q93184 Q11060274 Q22669139 Q133067 Q22669857 Q219423 Q125191 Q28823',
      painting: 'Q3305213 Q22669857 Q219423 Q184296', drawing: 'Q93184', print: 'Q11060274 Q11835431 Q18219090', photograph: 'Q125191',
      textile: 'Q184296 Q28966302', relief: 'Q245117 Q133067', manuscript: 'Q48498 Q8362' },
    async search(a, b, m, page) {
      if (!this.types[m]) return null;
      const d = y => `"${y < 0 ? '-' : ''}${String(Math.abs(y)).padStart(4, '0')}-01-01T00:00:00Z"^^xsd:dateTime`;
      // A long recent range is too slow for one query, so each page takes a different part of it.
      const parts = a <= 1200 ? [[a, Math.min(b, 1200)]] : [], lo = Math.max(a, 1201);
      if (b >= lo) parts.push(...(b - lo <= 5 ? [[lo, b]] : [.5, .25, .75, .1, .9, .4, .6].map(f => {
        const y = Math.round(lo + (b - lo) * f); return [Math.max(lo, y - 2), Math.min(b, y + 2)]; })));
      const offset = Math.floor((page - 1) / parts.length) * PAGE;
      [a, b] = parts[(page - 1) % parts.length];
      const q = `SELECT ?item ?itemLabel ?pic ?date ?maker WHERE {
        { SELECT ?item (SAMPLE(?img) AS ?pic) (MIN(?d) AS ?date) (MAX(?sl) AS ?n) WHERE {
            ?item wdt:P571 ?d. hint:Prior hint:rangeSafe true. FILTER(?d >= ${d(a)} && ?d < ${d(b + 1)})
            ?item wdt:P31 ?t. VALUES ?t { ${this.types[m].split(' ').map(x => 'wd:' + x).join(' ')} }
            ?item wikibase:sitelinks ?sl. FILTER(?sl > 1) ?item wdt:P18 ?img.
            hint:SubQuery hint:optimizer "None".
          } GROUP BY ?item ORDER BY DESC(?n) LIMIT ${PAGE} OFFSET ${offset} }
        OPTIONAL { ?item wdt:P170 ?c. ?c rdfs:label ?maker. FILTER(LANG(?maker) = "en") }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". }
      } ORDER BY DESC(?n)`;
      const j = await getJSON('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(q));
      const seen = new Set();
      return j.results.bindings.filter(x => !seen.has(x.item.value) && seen.add(x.item.value)).map(x => {
        const file = x.pic.value.replace('http:', 'https:'), y = parseInt(x.date.value, 10);
        return { title: x.itemLabel.value, maker: x.maker?.value, year: y, date: y < 0 ? `${-y} BCE` : String(y),
          thumb: file + '?width=500', full: file + '?width=1280', link: x.item.value.replace('http:', 'https:'),
          rights: 'See the file page on Wikimedia Commons' };
      });
    }
  },
  {
    name: 'Wellcome Collection',
    types: { all: true },
    async search(a, b, m, page) {
      if (!this.types[m] || b < 1000) return null;
      a = Math.max(a, 1000);
      const j = await getJSON('https://api.wellcomecollection.org/catalogue/v2/images?' + qs({
        'source.production.dates.from': `${a}-01-01`, 'source.production.dates.to': `${b}-12-31`,
        include: 'source.contributors', pageSize: PAGE, page }));
      return j.results.map(x => {
        const loc = x.thumbnail || x.locations[0], base = loc.url.replace('/info.json', '');
        return { title: x.source.title, maker: x.source.contributors?.[0]?.agent.label,
          thumb: base + '/full/!400,400/0/default.jpg', full: base + '/full/!1200,1200/0/default.jpg',
          link: 'https://wellcomecollection.org/works/' + x.source.id, rights: loc.license?.label };
      });
    }
  }
];
