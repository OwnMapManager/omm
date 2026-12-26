# v1.67 (pkt 617): szlaki, rzeki i wysokości do mapy offline OMM → plik <województwo>-tur.pmtiles.
#
#   tur.py obiekty  polska-tur.osm.pbf  wys60.tif  obiekty.pkl            – szlaki i rzeki całej Polski (długość, podejścia, profil)
#   tur.py wojew    obiekty.pkl  wys30.tif  granica.json  wynik.pmtiles   – wycinek dla województwa
#
# Plik ma układ PMTiles v3 (jeden katalog), ale treść własną; numery wpisów (czyta je app/omm.html, „tur”):
#   numer kafla z9 / z12        – JSON (gzip): szlaki {o: {id: [rodzaj, kolor, nazwa, numer]}, t: [[[id…], [x, y, dx, dy…]]…], w: [[id, nazwa]…],
#                                 z12 od v1.69 także p: [[x, y, {t: rodzaj, n: nazwa, h: godziny, f: telefon, w: strona, c: miejsca, l: noclegi}]…] – miejsca}
#   1e13 + numer kafla z8/10/12 – wysokości 264×264 (4 px zapasu z każdej strony), co 0,5 m, różnice, dwie płaszczyzny bajtów, gzip
#   2e13 + id                   – obiekt (JSON, gzip): szlak albo rzeka z całym przebiegiem i profilem
#   3e13 + 0…3                  – spis nazwanych miejsc do szukania, dopisuje go scripts/nazwy.py (v1.71)
# Dane: OpenStreetMap (ODbL), wysokości GEDTM30 v1.2 (OpenLandMap / OpenGeoHub, CC BY 4.0) – teren bez drzew i budynków.
import collections, gzip, heapq, json, math, pickle, re, struct, sys
import numpy as np

KOL = {'red', 'blue', 'green', 'yellow', 'black', 'orange', 'purple', 'violet', 'brown', 'white', 'pink'}
ROD = {'hiking': 'p', 'foot': 'p', 'walking': 'p', 'bicycle': 'r', 'mtb': 'r'}
RZ = 10 ** 12  # rzeki: RZ + id
R_Z = 6371008.8
MIEJSCA = ('amenity', 'shop', 'tourism', 'historic', 'leisure', 'healthcare')


def miejsce(t):
    """godziny, telefon, strona i liczba miejsc z opisu w OpenStreetMap; None = nie ma czego pokazać"""
    k = next((q for q in MIEJSCA if q in t), None)
    if not k:
        return None
    o = {}
    h = (t.get('opening_hours') or '').strip()
    if 1 < len(h) <= 200:
        o['h'] = h
    f = re.sub(r'[^0-9+ ();-]', '', t.get('phone') or t.get('contact:phone') or t.get('contact:mobile') or '').split(';')[0].strip()
    if 7 <= len(re.sub(r'\D', '', f)) <= 15:
        o['f'] = f[:24]
    w = (t.get('website') or t.get('contact:website') or t.get('url') or '').split(';')[0].strip()
    if re.fullmatch(r'https?://[^\s"\'<>]{4,150}', w):
        o['w'] = w
    for a, b in (('c', 'capacity'), ('l', 'beds')):
        if re.fullmatch(r'[1-9]\d{0,4}', (t.get(b) or '').strip()):
            o[a] = int(t.get(b))
    if 'l' not in o and 'c' in o and t.get('tourism') in ('alpine_hut', 'wilderness_hut', 'hotel', 'hostel', 'guest_house', 'motel', 'chalet', 'apartment'):
        o['l'] = o.pop('c')
    if not o:
        return None
    o['t'] = (t.get(k) or '')[:24]
    if t.get('name'):
        o['n'] = t.get('name')[:80]
    return o


def dist(a, b):
    k = math.cos(math.radians((a[1] + b[1]) / 2))
    return math.hypot((a[0] - b[0]) * k, a[1] - b[1]) * math.pi / 180 * R_Z


def dl(L):
    return sum(dist(a, b) for a, b in zip(L, L[1:]))


def kolor(t):
    k = (t.get('osmc:symbol') or '').lower().split(':')
    if k[0] in KOL:
        return k[0]
    for q in k[2:4]:
        m = re.match(r'([a-z]+)_', q)
        if m and m.group(1) in KOL:
            return m.group(1)
    q = (t.get('colour') or t.get('color') or '').lower()
    return q if q in KOL or re.fullmatch(r'#[0-9a-f]{6}', q) else ''


class Wys:
    """wysokości z pliku GeoTIFF (stopnie), próbkowanie dwuliniowe"""

    def __init__(s, f):
        import rasterio
        d = rasterio.open(f)
        a = d.read(1).astype('f4')
        sk = 1.0
        if d.nodata is not None:
            a[a == np.float32(d.nodata)] = np.nan
        a[np.abs(a) > 9000] = np.nan
        s.a, s.t, s.b = a * sk, d.transform, d.bounds
        d.close()

    def __call__(s, P):
        P = np.asarray(P, 'f8')
        x = (P[:, 0] - s.t.c) / s.t.a - .5
        y = (P[:, 1] - s.t.f) / s.t.e - .5
        H, W = s.a.shape
        i = np.clip(np.floor(x).astype(int), 0, W - 2)
        j = np.clip(np.floor(y).astype(int), 0, H - 2)
        u, v = np.clip(x - i, 0, 1), np.clip(y - j, 0, 1)
        a = s.a
        r = a[j, i] * (1 - u) * (1 - v) + a[j, i + 1] * u * (1 - v) + a[j + 1, i] * (1 - u) * v + a[j + 1, i + 1] * u * v
        r[(x < -1) | (y < -1) | (x > W) | (y > H)] = np.nan
        return r


def zloz(W):
    """kawałki dróg → jak najdłuższe ciągi [[punkty]…]; najpierw kolejność z relacji, potem dopasowanie końców"""
    out = []
    for w in W:
        w = list(w)
        if out:
            p = out[-1]
            if p[-1] == w[0]:
                p.extend(w[1:]); continue
            if p[-1] == w[-1]:
                p.extend(w[-2::-1]); continue
            if out[-1][0] in (w[0], w[-1]) and len(p) and p.jed:
                p.reverse()
                p.extend(w[1:] if p[-1] == w[0] else w[-2::-1]); p.jed = False; continue
        q = Ciag(w)
        out.append(q)
    # sklejanie rozrzuconych kawałków: najbliższe końce
    L = [list(q) for q in out]
    if len(L) > 12:  # kolejność w relacji do niczego – najpierw sklej to, co się styka
        from shapely.geometry import MultiLineString
        from shapely.ops import linemerge
        m = linemerge(MultiLineString(L))
        L = [list(q.coords) for q in (m.geoms if m.geom_type == 'MultiLineString' else [m])]
        if len(L) > 300:
            return L
    if 1 < len(L):
        best = [L.pop(0)]
        while L:
            c = None
            for i, q in enumerate(L):
                for rev in (0, 1):
                    a = q[::-1] if rev else q
                    for front in (0, 1):
                        d = dist(best[0][0], a[-1]) if front else dist(best[-1][-1], a[0])
                        if c is None or d < c[0]:
                            c = (d, i, a, front)
                    if c[0] == 0:
                        break
                if c[0] == 0:
                    break
            d, i, a, front = c
            L.pop(i)
            if d < 1:
                if front:
                    best[0] = a[:-1] + best[0]
                else:
                    best[-1] = best[-1] + a[1:]
            elif front:
                best.insert(0, a)
            else:
                best.append(a)
        L = best
    return L


class Ciag(list):
    jed = True


def uprosc(L, tol):
    from shapely.geometry import LineString
    if len(L) < 3:
        return L
    k = math.cos(math.radians(L[0][1]))
    q = LineString([(x * k, y) for x, y in L]).simplify(tol / 111320, preserve_topology=False)
    return [(x / k, y) for x, y in q.coords]


def koduj(L):
    """[[lon, lat]…] → liczby 1e5, różnicowo"""
    o, a, b = [], 0, 0
    for x, y in L:
        X, Y = round(y * 1e5), round(x * 1e5)
        o += [X - a, Y - b]
        a, b = X, Y
    return o


def profil(P, wys):
    """łączny przebieg [[…]…] → (wysokości co równy krok, podejścia, zejścia)"""
    d, pt, s = [], [], 0.0
    for L in P:
        for i, q in enumerate(L):
            if i:
                s += dist(L[i - 1], q)
            d.append(s); pt.append(q)
    if s < 50:
        return None
    n = int(max(20, min(4000, s / 30)))
    t = np.linspace(0, s, n)
    pt = np.array(pt)
    e = wys(np.column_stack([np.interp(t, d, pt[:, 0]), np.interp(t, d, pt[:, 1])]))
    ok = ~np.isnan(e)
    if ok.mean() < .6:
        return None
    e = np.interp(t, t[ok], e[ok])
    k = np.array([1, 4, 6, 4, 1]) / 16
    e = np.convolve(np.pad(e, 2, 'edge'), k, 'valid')
    up = dn = 0.0
    ref = e[0]
    for v in e:
        if abs(v - ref) >= 4:  # drobne falowanie modelu terenu to nie podejście
            if v > ref:
                up += v - ref
            else:
                dn += ref - v
            ref = v
    m = int(max(20, min(160, s / 60)))
    return [int(round(v)) for v in np.interp(np.linspace(0, s, m), t, e)], int(round(up)), int(round(dn))


def bez(s):
    s = s.lower().translate(str.maketrans('ąćęłńóśźż', 'acelnoszz'))
    return [w for w in re.split(r'[^a-z0-9]+', s) if len(w) > 3]


def obiekty(pbf, tif, wyn):
    import osmium
    rel, wrel, wany = [], [], set()
    MIE = collections.defaultdict(list)
    POI = []

    class A(osmium.SimpleHandler):
        def node(s, n):
            nm = n.tags.get('name')
            if nm and ('place' in n.tags or 'natural' in n.tags or 'railway' in n.tags or n.tags.get('tourism') == 'alpine_hut'):
                for w in bez(nm):
                    MIE[w[:6]].append((n.location.lon, n.location.lat))
            m = miejsce(n.tags) if len(n.tags) > 1 else None
            if m:
                POI.append((n.location.lon, n.location.lat, m))

        def relation(s, r):
            t = r.tags
            if t.get('type') == 'route' and t.get('route') in ROD:
                if t.get('state') in ('proposed', 'disused') or t.get('abandoned') or t.get('disused') == 'yes':
                    return
                m = [x.ref for x in r.members if x.type == 'w' and x.role not in ('alternative', 'alternate', 'excursion', 'approach', 'connection', 'link', 'backward')]
                if m:
                    rel.append((r.id, dict(t), m)); wany.update(m)
            elif t.get('type') == 'waterway' and t.get('name'):
                m = [x.ref for x in r.members if x.type == 'w' and x.role in ('', 'main_stream')]
                if m:
                    wrel.append((r.id, dict(t), m)); wany.update(m)

    A().apply_file(pbf)
    G, RW = {}, []

    class B(osmium.SimpleHandler):
        def way(s, w):
            m = miejsce(w.tags) if len(w.tags) > 1 else None
            if m:
                q = [(n.lon, n.lat) for n in w.nodes if n.location.valid()]
                if q:
                    a, b = zip(*q)
                    POI.append(((min(a) + max(a)) / 2, (min(b) + max(b)) / 2, m))
            rz = w.tags.get('waterway') in ('river', 'stream', 'canal') and w.tags.get('name')
            if w.id not in wany and not rz:
                return
            P = [(round(n.lon, 7), round(n.lat, 7)) for n in w.nodes if n.location.valid()]
            if len(P) > 1:
                G[w.id] = P
                if rz:
                    RW.append((w.id, w.tags.get('waterway'), w.tags.get('name')))

    B().apply_file(pbf, locations=True)
    print('szlaki', len(rel), 'rzeki-relacje', len(wrel), 'drogi', len(G), 'odcinki rzek', len(RW), 'miejsca z opisem', len(POI), flush=True)
    wys = Wys(tif)
    OB, SEG = {}, collections.defaultdict(set)
    for i, t, m in rel:
        W = [G[x] for x in dict.fromkeys(m) if x in G]
        if not W:
            continue
        P = zloz(W)
        km = sum(map(dl, P))
        if km < 100:
            continue
        nm = (t.get('name') or '').strip()
        a, b = (t.get('from') or '').strip(), (t.get('to') or '').strip()
        if not (a and b):
            q = re.split(r'\s+(?:-|–|—|->|→|=>)\s+', re.sub(r'\s*\([^)]*\)\s*$', '', re.sub(r'^([^:]{3,40}:|\[[^\]]*\])\s*', '', nm)))
            a, b = (q[0].strip(), q[-1].strip()) if len(q) > 1 else ('', '')
            if any(re.search(r'\b(część|part|etap|odcinek|szlak|szlakiem|trasa|ścieżka|route|euroroute|droga|pętla)\b|["„”]', x, re.I) or not (x[:1].isupper() or x[:1].isdigit()) for x in (a, b)):
                a, b = '', ''  # to nie są nazwy miejsc
        if a and b and a != b:
            # czy przebieg zaczyna się przy „skąd”? (nazwy miejscowości, szczytów i stacji przy końcach)
            def bl(txt, p):
                d = [dist(p, q) for w in bez(txt)[:2] for q in MIE.get(w[:6], ())]
                return min(d, default=1e9)
            s, e = P[0][0], P[-1][-1]
            pr, od = min(bl(a, s), 9e3) + min(bl(b, e), 9e3), min(bl(a, e), 9e3) + min(bl(b, s), 9e3)
            if od + 800 < pr:
                P = [L[::-1] for L in P[::-1]]
        r = ROD[t['route']]
        o = {'i': i, 'r': r, 'c': kolor(t), 'n': nm[:120], 'a': a[:60], 'b': b[:60], 'o': (t.get('ref') or '')[:14], 's': (t.get('network') or '')[:4], 'm': round(km)}
        pf = profil(P, wys)
        if pf:
            o['e'], o['u'], o['d'] = pf
        o['P'] = P
        OB[i] = o
        for x in dict.fromkeys(m):
            if x in G:
                SEG[x].add(i)
    # rzeki: relacja albo połączone odcinki o tej samej nazwie; długość = najdłuższa droga wodą (bez odnóg)
    def rzeka(ident, nm, kl, ways):
        g = collections.defaultdict(dict)
        for w in ways:
            L = G[w]
            a, b, d = L[0], L[-1], dl(L)
            if d < g[a].get(b, (1e12,))[0]:
                g[a][b] = (d, w, 0); g[b][a] = (d, w, 1)
        def dal(s):
            D, prev, Q = {s: 0.0}, {}, [(0.0, s)]
            while Q:
                d, u = heapq.heappop(Q)
                if d > D[u]:
                    continue
                for v, (k, w, r) in g[u].items():
                    if d + k < D.get(v, 1e15):
                        D[v] = d + k; prev[v] = (u, w, r); heapq.heappush(Q, (d + k, v))
            e = max(D, key=D.get)
            return e, D, prev
        zost = set(g)
        czesci = []
        while zost:
            s = next(iter(zost))
            e, D, _ = dal(s)
            zost -= set(D)
            e2, D2, prev = dal(e)
            P, u = [], e2
            while u != e:
                v, w, r = prev[u]
                L = G[w][::-1] if r else G[w]
                P = list(L[:-1]) + P if P else list(L)
                u = v
            if P:
                czesci.append((D2[e2], P))
        if not czesci:
            return
        czesci.sort(key=lambda q: -q[0])
        P = [q[1] for q in czesci if q[0] > 60] or [czesci[0][1]]
        # środek rzeki przecięty brakiem danych: kawałki po kolei
        P = zloz(P) if len(P) < 60 else P
        km = sum(map(dl, P))
        if km < 300:
            return
        h = wys([P[0][0], P[-1][-1]])
        o = {'i': RZ + ident, 'r': 'w', 'n': nm[:80], 'k': kl, 'm': round(km), 'P': P}
        if not np.isnan(h).any():
            if h[1] > h[0]:
                o['P'] = [L[::-1] for L in P[::-1]]; h = h[::-1]
            o['h'] = [int(round(float(h[0]))), int(round(float(h[1])))]
        OB[o['i']] = o
    zaj = set()
    for i, t, m in wrel:
        W = [x for x in dict.fromkeys(m) if x in G]
        if W:
            rzeka(i, t['name'], 'river' if t.get('waterway') != 'stream' else 'stream', W); zaj.update(W)
    grup = collections.defaultdict(list)
    for i, k, n in RW:
        if i not in zaj:
            grup[n].append((i, k))
    for n, L in grup.items():
        kon = collections.defaultdict(list)
        for i, k in L:
            for p in G[i]:
                kon[p].append(i)
        ks, wid = dict(L), set()
        for i, k in L:
            if i in wid:
                continue
            st, C = [i], []
            wid.add(i)
            while st:
                u = st.pop(); C.append(u)
                for p in G[u]:
                    for v in kon[p]:
                        if v not in wid:
                            wid.add(v); st.append(v)
            rzeka(10 ** 11 * 5 + min(C), n, max(set(ks[c] for c in C), key=[ks[c] for c in C].count), C)
    # odcinki o tym samym zestawie szlaków sklejone w dłuższe linie
    from shapely.geometry import LineString, MultiLineString
    from shapely.ops import linemerge
    gr = collections.defaultdict(list)
    for w, s in SEG.items():
        gr[tuple(sorted(s))].append(G[w])
    LIN = []
    for k, L in gr.items():
        m = linemerge(MultiLineString(L)) if len(L) > 1 else LineString(L[0])
        for q in (m.geoms if m.geom_type == 'MultiLineString' else [m]):
            c = list(q.coords)
            LIN.append((k, c if c[0] <= c[-1] else c[::-1]))
    pickle.dump((OB, LIN, POI), open(wyn, 'wb'))
    sz = [o for o in OB.values() if o['r'] != 'w']
    print('obiekty', len(OB), 'szlaki', len(sz), 'z profilem', sum('e' in o for o in sz), 'skąd-dokąd', sum(bool(o['a']) for o in sz), 'linie', len(LIN))
    for n in ('Żylica', 'Bzura', 'Skawa', 'Warta', 'Wisła', 'Pilica'):
        print(n, sorted((round(o['m'] / 1000, 1), len(o['P']), o.get('h')) for o in OB.values() if o['r'] == 'w' and o['n'] == n)[-3:])
    for o in sorted(sz, key=lambda o: -o['m'])[:6] + [o for o in sz if 'Skrzyczne' in o['n']][:8]:
        print(o['i'], o['r'], o['c'], o['n'], '|', o['a'], '→', o['b'], round(o['m'] / 1000, 1), len(o['P']), o.get('u'), o.get('d'), o.get('e', [0])[0], o.get('e', [0])[-1])


def pmid(z, x, y):
    d = sum(4 ** i for i in range(z))
    s = 1 << (z - 1)
    r = 0
    while s:
        rx, ry = int(bool(x & s)), int(bool(y & s))
        r += s * s * ((3 * rx) ^ ry)
        if not ry:
            if rx:
                x, y = s - 1 - x, s - 1 - y
            x, y = y, x
        s >>= 1
    return d + r


def mx(lon):
    return (lon + 180) / 360


def my(lat):
    return (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2


def gz(b):
    return gzip.compress(b, 9, mtime=0)


def wojew(pkl, tif, gran, wyn):
    from shapely.geometry import LineString, Polygon, box
    from shapely.prepared import prep
    OB, LIN, POI = pickle.load(open(pkl, 'rb'))
    g = json.load(open(gran))
    W = prep(Polygon([(mx(a), my(b)) for a, b in g]).buffer(2e-6))
    xs, ys = [mx(a) for a, b in g], [my(b) for a, b in g]
    B = (min(xs), min(ys), max(xs), max(ys))
    wpis = {}
    uz = set()
    ile = collections.Counter()
    PL = [(k, LineString([(mx(a), my(b)) for a, b in c])) for k, c in LIN]
    PL = [q for q in PL if q[1].intersects(box(*B)) and W.intersects(q[1])]
    RZEKI = []
    for o in OB.values():
        if o['r'] == 'w':
            L = [LineString([(mx(a), my(b)) for a, b in q]) for q in o['P']]
            L = [q for q in L if W.intersects(q)]
            if L:
                RZEKI.append((o['i'], o['n'], L)); uz.add(o['i'])
    for z, tol in ((9, 60), (12, 2.5)):
        n = 1 << z
        K = collections.defaultdict(lambda: {'o': {}, 't': [], 'w': []})
        for ids, L in PL:
            if z == 9 and all(OB[i]['r'] == 'r' and OB[i]['s'] not in ('icn', 'ncn', 'rcn') for i in ids if i in OB):
                continue
            L = L.simplify(tol / 40075016 / .64, preserve_topology=False)
            if L.length == 0:
                continue
            ii = [i for i in ids if i in OB]
            if not ii:
                continue
            uz.update(ii)
            a, b, c, d = L.bounds
            for x in range(int(a * n), int(c * n) + 1):
                for y in range(int(b * n), int(d * n) + 1):
                    m = .012
                    q = L.intersection(box((x - m) / n, (y - m) / n, (x + 1 + m) / n, (y + 1 + m) / n)) if (c - a) * n > 0 else L
                    for h in (q.geoms if hasattr(q, 'geoms') else [q]):
                        if h.geom_type != 'LineString' or h.is_empty:
                            continue
                        o, px, py = [], 0, 0
                        for u, v in h.coords:
                            u, v = round((u * n - x) * 8192), round((v * n - y) * 8192)
                            if o and u == px and v == py:
                                continue
                            o += [u - px, v - py] if o else [u, v]
                            px, py = u, v
                        if len(o) < 4:
                            continue
                        T = K[x, y]
                        T['t'].append([ii, o])
                        for i in ii:
                            q0 = OB[i]
                            T['o'][i] = [q0['r'], q0['c'], q0['n'] if z == 12 else '', q0['o']]
        if z == 12:
            for i, nm, L in RZEKI:
                S = set()
                for q in L:
                    c = q.coords
                    for (a, b), (e, f) in zip(c, c[1:]):
                        st = max(1, int(max(abs(e - a), abs(f - b)) * n * 4))
                        for k in range(st + 1):
                            S.add((int((a + (e - a) * k / st) * n), int((b + (f - b) * k / st) * n)))
                for x, y in S:
                    K[x, y]['w'].append([i, nm])
            for lo, la, m in POI:
                a, b = mx(lo) * n, my(la) * n
                if B[0] * n - 1 <= a <= B[2] * n + 1 and B[1] * n - 1 <= b <= B[3] * n + 1:
                    T = K[int(a), int(b)]
                    T.setdefault('p', []).append([round((a - int(a)) * 8192), round((b - int(b)) * 8192), m])
                    ile['ile miejsc'] += 1
        for (x, y), T in K.items():
            if W.intersects(box(x / n, y / n, (x + 1) / n, (y + 1) / n)):
                if not T['w']:
                    del T['w']
                b = gz(json.dumps(T, separators=(',', ':'), ensure_ascii=False).encode())
                wpis[pmid(z, x, y)] = b
                ile['kafle z%d' % z] += len(b)
    for i in uz:
        o = dict(OB[i])
        P = o.pop('P')
        o['g'] = [koduj(uprosc(L, 4 if o['r'] != 'w' else (8 if o['m'] < 60000 else 25))) for L in P]
        b = gz(json.dumps({k: v for k, v in o.items() if v not in ('', None)}, separators=(',', ':'), ensure_ascii=False).encode())
        wpis[2 * 10 ** 13 + i] = b
        ile['rzeki' if o['r'] == 'w' else 'szlaki'] += len(b)
        ile['ile ' + ('rzek' if o['r'] == 'w' else 'szlaków')] += 1
    # wysokości
    import rasterio
    from rasterio.warp import Resampling, reproject
    from scipy.ndimage import distance_transform_edt, gaussian_filter
    R = 6378137 * math.pi
    with rasterio.open(tif) as d:
        A = d.read(1).astype('f4')
        A[np.abs(A) > 9000] = np.nan
        tr, crs = d.transform, d.crs
    for z in (12, 10, 8):
        n = 1 << z
        x0, x1, y0, y1 = int(B[0] * n), int(B[2] * n), int(B[1] * n), int(B[3] * n)
        r = 2 * R / n / 256
        w, h = (x1 - x0 + 1) * 256 + 16, (y1 - y0 + 1) * 256 + 16
        D = np.full((h, w), np.nan, 'f4')
        reproject(A, D, src_transform=tr, src_crs=crs, dst_transform=rasterio.transform.from_origin(-R + x0 * 256 * r - 8 * r, R - y0 * 256 * r + 8 * r, r, r),
                  dst_crs='EPSG:3857', resampling=Resampling.cubic_spline if z == 12 else Resampling.average, src_nodata=np.nan, dst_nodata=np.nan)
        zl = np.isnan(D)
        if zl.any():  # poza danymi – najbliższa znana wysokość (bez progu w cieniowaniu na skraju)
            ix = distance_transform_edt(zl, return_distances=False, return_indices=True)
            D = D[ix[0], ix[1]]
            del ix
        D = gaussian_filter(D, 1.0 if z == 12 else .7)
        Q = np.clip(np.round((D + 200) * 2), 0, 65535).astype('i4')
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                if not W.intersects(box(x / n, y / n, (x + 1) / n, (y + 1) / n)):
                    continue
                a, b = (y - y0) * 256 + 4, (x - x0) * 256 + 4
                q = Q[a:a + 264, b:b + 264]
                p = np.zeros((265, 265), 'i4'); p[1:, 1:] = q
                e = p[1:, 1:] - p[:-1, 1:] - p[1:, :-1] + p[:-1, :-1]
                e = np.where(e >= 0, e * 2, -e * 2 - 1).astype('u4')
                e3 = [(e >> s & 255).astype('u1').tobytes() for s in (0, 8, 16)]
                b_ = gz(b''.join(e3))
                wpis[10 ** 13 + pmid(z, x, y)] = b_
                ile['wysokości z%d' % z] += len(b_)
    # zapis
    ks = sorted(wpis)
    out, o, e = bytearray(), 0, []
    for k in ks:
        e.append((k, len(wpis[k]), o)); o += len(wpis[k])
    def vi(v):
        r = bytearray()
        while v > 127:
            r.append(v & 127 | 128); v >>= 7
        r.append(v)
        return r
    out += vi(len(e))
    p = 0
    for k, l, o in e:
        out += vi(k - p); p = k
    for _ in e:
        out += vi(1)
    for k, l, o in e:
        out += vi(l)
    for i, (k, l, o) in enumerate(e):
        out += vi(0 if i else o + 1)
    root = gz(bytes(out))
    meta = gz(json.dumps({'name': 'OMM szlaki i teren', 'attribution': '© OpenStreetMap contributors (ODbL) · GEDTM30, OpenLandMap (CC BY 4.0)'}).encode())
    lon = lambda v: v * 360 - 180
    lat = lambda v: math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * v))))
    H = bytearray(127)
    H[0:8] = b'PMTiles\x03'
    dl_ = sum(len(v) for v in wpis.values())
    for i, v in enumerate((127, len(root), 127 + len(root), len(meta), 0, 0, 127 + len(root) + len(meta), dl_, len(e), len(e), len(e))):
        struct.pack_into('<Q', H, 8 + 8 * i, v)
    H[96:102] = bytes((1, 2, 2, 0, 8, 12))
    for i, v in enumerate((lon(B[0]), lat(B[3]), lon(B[2]), lat(B[1]))):
        struct.pack_into('<i', H, 102 + 4 * i, round(v * 1e7))
    with open(wyn, 'wb') as f:
        f.write(H); f.write(root); f.write(meta)
        for k in ks:
            f.write(wpis[k])
    print(wyn, 'wpisów', len(e), 'katalog', len(root), 'razem MB', round((127 + len(root) + len(meta) + dl_) / 1e6, 1), {k: (round(v / 1e6, 2) if 'ile' not in k else v) for k, v in ile.items()})


{'obiekty': obiekty, 'wojew': wojew}[sys.argv[1]](*sys.argv[2:])
