"""Find an image and licence for each hand-picked row in data/curation.tsv.
The choice of works is manual. This script only fetches image metadata."""
import csv, json, unicodedata, re, time, html, urllib.parse, urllib.request
UA={'User-Agent':'art-across-time/1.0 (static art timeline build script)'}
def get(url):
    for i in range(8):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=60))
        except Exception as e:
            print('retry',e); time.sleep(int(getattr(e,'headers',{}).get('retry-after') or 0) or 20*(i+1))
    raise SystemExit('failed '+url)
def api(host,**p):
    p.update(format='json',formatversion=2)
    return get(f'https://{host}/w/api.php?'+urllib.parse.urlencode(p))
def chunks(l,n):
    for i in range(0,len(l),n): yield l[i:i+n]
rows=list(csv.DictReader(open('data/curation.tsv'),delimiter='\t',quoting=3))
titles=[r['source'][2:] for r in rows if r['source'].startswith('W:')]
import os
C='data/.pages.json'
pages=json.load(open(C)) if os.path.exists(C) else {}
for c in chunks([t for t in titles if t not in pages],40):
    cont={}; alias={t:t for t in c}
    while True:
        d=api('en.wikipedia.org',action='query',prop='pageimages',piprop='name',pilimit=50,pilicense='free',redirects=1,titles='|'.join(c),**cont)
        q=d['query']
        for k in ('normalized','redirects'):
            for m in q.get(k,[]):
                for t,v in alias.items():
                    if v==m['from']: alias[t]=m['to']
        by={p['title']:p for p in q['pages']}
        for t,v in alias.items():
            p=by.get(v,{})
            pages.setdefault(t,{'missing':p.get('missing',False),'article':v})
            if 'pageimage' in p: pages[t]['file']=p['pageimage']
        if 'continue' not in d: break
        cont=d['continue']
    time.sleep(8)
    json.dump(pages,open(C,'w'))
ov=json.load(open('data/overrides.json'))
files={}
for r in rows:
    s=r['source']
    if r['title'] in ov: f=ov[r['title']]
    elif s.startswith('F:'): f=s[2:]
    elif s.startswith('W:'): f=pages[s[2:]].get('file')
    else: f=None
    r['file']=f.replace('_',' ') if f else None
info={}
for c in chunks(sorted({r['file'] for r in rows if r['file']}),25):
    d=api('commons.wikimedia.org',action='query',prop='imageinfo',iiprop='url|extmetadata',iiurlwidth=500,titles='|'.join('File:'+f for f in c))
    norm={m['to']:m['from'] for m in d['query'].get('normalized',[])}
    for p in d['query']['pages']:
        if 'imageinfo' in p: info[norm.get(p['title'],p['title'])[5:]]=p['imageinfo'][0]
    time.sleep(8)
def clean(s): return ' '.join(html.unescape(re.sub('<[^>]+>','',s or '')).split())[:160]
out=[]
for i,r in enumerate(sorted(rows,key=lambda r:int(r['year']))):
    s=r['source']; o={k:r[k] for k in ('date','title','maker','place','medium','genre','note')}
    o['year']=int(r['year']); o['id']=re.sub('[^a-z0-9]+','-',unicodedata.normalize('NFKD',r['title']).encode('ascii','ignore').decode().lower()).strip('-')
    art=pages.get(s[2:]) if s.startswith('W:') else None
    if art and not art['missing']: o['link']='https://en.wikipedia.org/wiki/'+urllib.parse.quote(art['article'].replace(' ','_'))
    ii=info.get(r['file'] or '')
    if ii:
        m=ii['extmetadata']
        o.update(thumb=ii['thumburl'],full=re.sub(r'/500px-',"/1280px-",ii['thumburl']) if ii.get('width',9999)>1280 else ii['url'],
          file_page=ii['descriptionurl'],license=clean(m.get('LicenseShortName',{}).get('value')),credit=clean(m.get('Artist',{}).get('value')))
        o.setdefault('link',ii['descriptionurl'])
    print(f"{o['year']:>7} {r['title'][:40]:40} {'OK ' if ii else 'NOIMG'} {'' if not art or not art['missing'] else 'NOPAGE '}{r['file']}")
    if s.startswith('V:'):
        v=get('https://api.vam.ac.uk/v2/museumobject/'+s[2:])
        base=v['meta']['images']['_iiif_image']
        o.update(thumb=base+'full/500,/0/default.jpg',full=base+'full/!1600,1600/0/default.jpg',
          link='https://collections.vam.ac.uk/item/'+s[2:]+'/',file_page='https://collections.vam.ac.uk/item/'+s[2:]+'/',
          license='V&A terms of use',credit='Victoria and Albert Museum, London')
        ii=True
    o.update(json.load(open('data/local.json')).get(r['title'],{}))
    out.append(o)
json.dump(out,open('data/curated.json','w'),ensure_ascii=False,indent=1)
print(len(out),sum('thumb' in o for o in out))

import score
score.main()
