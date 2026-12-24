# Szlaki turystyczne z danych OSM: relacje route=hiking/foot/bicycle/mtb/horse/ski → odcinki dróg z listą szlaków.
# użycie: szlaki.py wejście.osm.pbf wyjście.geojsonl
import json, re, sys
import osmium
KOL = {'red', 'blue', 'green', 'yellow', 'black', 'orange', 'purple', 'violet', 'brown', 'white', 'pink'}
ROD = {'hiking': 'p', 'foot': 'p', 'bicycle': 'r', 'mtb': 'r', 'horse': 'k', 'ski': 'n'}
W = {}
class Rel(osmium.SimpleHandler):
    def __init__(s):
        super().__init__(); s.n = 0
    def relation(s, r):
        t = r.tags
        if t.get('type') != 'route' or t.get('route') not in ROD: return
        if t.get('state') in ('proposed', 'disused') or 'abandoned' in t: return
        k = (t.get('osmc:symbol') or '').split(':')
        c = k[0].lower() if k[0].lower() in KOL else ''
        if len(k) > 2 and not c:
            m = re.match(r'([a-z]+)_', k[2]); c = m.group(1) if m and m.group(1) in KOL else ''
        if not c:
            q = (t.get('colour') or t.get('color') or '').lower(); c = q if re.fullmatch(r'#[0-9a-f]{6}', q) or q in KOL else ''
        s.n += 1
        d = {'r': ROD[t['route']], 'c': c, 'n': (t.get('name') or '')[:90], 'o': (t.get('ref') or '')[:14], 'w': (t.get('network') or '')[:4]}
        for m in r.members:
            if m.type == 'w': W.setdefault(m.ref, []).append(d)
class Way(osmium.SimpleHandler):
    def __init__(s, f):
        super().__init__(); s.f = f; s.n = 0
    def way(s, w):
        L = W.get(w.id)
        if not L: return
        P = [[round(n.lon, 6), round(n.lat, 6)] for n in w.nodes if n.location.valid()]
        if len(P) < 2: return
        g = lambda k: sorted({x['c'] or '?' for x in L if x['r'] == k})
        pr = {k: ','.join(g(k)) for k in 'prkn' if g(k)}
        pr['nz'] = ' / '.join(dict.fromkeys(x['n'] for x in L if x['n']))[:160]
        pr['ro'] = ','.join(dict.fromkeys(x['o'] for x in L if x['r'] == 'r' and x['o']))[:30]
        s.f.write(json.dumps({'type': 'Feature', 'properties': pr, 'geometry': {'type': 'LineString', 'coordinates': P}}, ensure_ascii=False) + '\n'); s.n += 1
a = Rel(); a.apply_file(sys.argv[1])
with open(sys.argv[2], 'w', encoding='utf8') as f:
    b = Way(f); b.apply_file(sys.argv[1], locations=True)
print('relacje', a.n, 'odcinki', b.n)
