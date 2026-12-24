"""Copy each thumbnail into img/ so the index does not depend on hotlinks."""
import json,os,time,urllib.request
d=json.load(open('data/curated.json'))
for o in d:
    if 'thumb' not in o or o['thumb'].startswith('img/'): continue
    path=f"img/{o['id']}.jpg"
    if not os.path.exists(path):
        for i in range(8):
            try:
                b=urllib.request.urlopen(urllib.request.Request(o['thumb'],headers={'User-Agent':'art-across-time/1.0 (static art timeline build script)'}),timeout=60).read()
                open(path,'wb').write(b); break
            except Exception as e:
                print(o['id'],e,flush=True); time.sleep(int(getattr(e,'headers',{}).get('retry-after') or 15)+5)
        time.sleep(1.5)
    if os.path.exists(path): o['thumb']=path
json.dump(d,open('data/curated.json','w'),ensure_ascii=False,indent=1)
print(sum(o.get('thumb','').startswith('img/') for o in d))
