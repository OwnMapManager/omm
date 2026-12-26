# v1.71 (pkt 625): spis nazwanych miejsc do szukania bez internetu → dopisany do pliku <województwo>-tur.pmtiles.
#
#   nazwy.py  <województwo>.pmtiles  <województwo>-tur.pmtiles     (tylko biblioteka standardowa)
#
# Źródło: te same kafle z14, które rysuje OMM (warstwy poi, mountain_peak, place, water_name, park), więc spis zna dokładnie
# to, co widać na mapie. Cztery wpisy (gzip) o numerach 3e13 + k:
#   0 – JSON {v: 1, n: ile miejsc, k: [„warstwa/klasa/podklasa”…]}
#   1 – nazwy po jednej w wierszu (pusta = miejsce bez nazwy, znane z rodzaju)
#   2 – rodzaj każdego miejsca (uint16, numer w k)
#   3 – położenie: szerokości, potem długości (int32, 1e5 stopnia, różnice między kolejnymi miejscami)
# Miejsca ułożone kaflami, żeby różnice były małe. Dane: © OpenStreetMap contributors (ODbL).
import array, collections, gzip, json, math, struct, sys

BEZ_NAZWY = {'parcel_locker', 'shelter', 'toilets', 'spring', 'drinking_water', 'water_point', 'atm', 'pharmacy', 'fuel', 'viewpoint', 'playground', 'picnic_site',
             'charging_station', 'wayside_shrine', 'wayside_cross', 'chapel', 'camp_site', 'observation', 'post_box', 'alpine_hut', 'wilderness_hut'}
WARSTWY = {'poi', 'mountain_peak', 'place', 'water_name', 'park'}


def vi(b, p):
    r = s = 0
    while True:
        c = b[p]; p += 1
        r |= (c & 127) << s
        if c < 128:
            return r, p
        s += 7


def pola(b, p, k):
    while p < k:
        t, p = vi(b, p)
        f, w = t >> 3, t & 7
        if w == 0:
            v, p = vi(b, p); yield f, v, 0
        elif w == 2:
            l, p = vi(b, p); yield f, p, p + l; p += l
        elif w == 1:
            yield f, p, p + 8; p += 8
        elif w == 5:
            yield f, p, p + 4; p += 4
        else:
            raise ValueError('mvt')


def katalog(b):
    n, p = vi(b, 0)
    K = [[], [], [], []]
    for q in K:
        for _ in range(n):
            v, p = vi(b, p); q.append(v)
    o, i = [], 0
    for j in range(n):
        i += K[0][j]
        off = K[3][j] - 1 if K[3][j] else o[-1][2] + o[-1][3]
        o.append((i, K[1][j], off, K[2][j]))
    return o


def otworz(f):
    u = open(f, 'rb').read()
    assert u[:8] == b'PMTiles\x03', f
    q = lambda o: struct.unpack_from('<Q', u, o)[0]
    return u, {'root': (q(8), q(16)), 'meta': (q(24), q(32)), 'leaf': q(40), 'data': q(56)}


def kafle(u, h):
    # wszystkie kafle z14 (numer, bajty)
    od = sum(4 ** i for i in range(14))
    gz = lambda a, l: gzip.decompress(u[a:a + l])
    st = [katalog(gz(*h['root']))]
    while st:
        for i, run, off, l in st.pop():
            if run == 0:
                st.append(katalog(gz(h['leaf'] + off, l)))
            else:
                for k in range(run):
                    if i + k >= od:
                        yield i + k - od, u[h['data'] + off:h['data'] + off + l]


def xy(d, z=14):
    x = y = 0
    s = 1
    while s < 1 << z:
        rx = 1 & (d // 2)
        ry = 1 & (d ^ rx)
        if ry == 0:
            if rx:
                x, y = s - 1 - x, s - 1 - y
            x, y = y, x
        x += s * rx; y += s * ry
        d //= 4; s *= 2
    return x, y


def cechy(b):
    for f, a, k in pola(b, 0, len(b)):
        if f != 3:
            continue
        nm, ext, K, V, F = '', 4096, [], [], []
        for g, c, d in pola(b, a, k):
            if g == 1:
                nm = b[c:d].decode()
                if nm not in WARSTWY:
                    break
            elif g == 2:
                F.append((c, d))
            elif g == 3:
                K.append(b[c:d].decode())
            elif g == 4:
                v = None
                for e, i, j in pola(b, c, d):
                    v = b[i:j].decode() if e == 1 else i if e in (4, 5, 7) else None
                V.append(v)
            elif g == 5:
                ext = c
        if nm not in WARSTWY:
            continue
        for c, d in F:
            T, G, ty = [], [], 0
            for g, i, j in pola(b, c, d):
                if g == 3:
                    ty = i
                elif g in (2, 4):
                    q = T if g == 2 else G
                    while i < j:
                        v, i = vi(b, i); q.append(v)
            t = {K[T[i]]: V[T[i + 1]] for i in range(0, len(T) - 1, 2)}
            zz = lambda n: (n >> 1) ^ -(n & 1)
            if ty == 1:
                x, y = zz(G[1]), zz(G[2])
            else:  # obszar albo linia: środek pierwszego ciągu
                x = y = i = 0
                P = []
                while i < len(G):
                    c0 = G[i]; i += 1
                    if c0 & 7 == 1 and P:
                        break
                    if c0 & 7 in (1, 2):
                        for _ in range(c0 >> 3):
                            x += zz(G[i]); y += zz(G[i + 1]); i += 2
                            P.append((x, y))
                x, y = (min(p[0] for p in P) + max(p[0] for p in P)) / 2, (min(p[1] for p in P) + max(p[1] for p in P)) / 2
            yield nm, t, x / ext, y / ext, ty


def main(baza, tur):
    u, h = otworz(baza)
    n = 1 << 14
    out, byl, ile = [], collections.defaultdict(list), collections.Counter()
    for d, b in kafle(u, h):
        X, Y = xy(d)
        for w, t, x, y, ty in cechy(gzip.decompress(b)):
            if ty == 1 and not (0 <= x < 1 and 0 <= y < 1):  # zapas kafla – miejsce należy do sąsiada
                continue
            nm = ' '.join(str(t.get('name:pl') or t.get('name') or '').split())[:90]
            kl, pk = str(t.get('class') or ''), str(t.get('subclass') or '')
            if not nm and not (w == 'poi' and pk in BEZ_NAZWY):
                continue
            lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (Y + y) / n))))
            lon = (X + x) / n * 360 - 180
            k = w + '/' + kl + ('/' + pk if pk and pk != kl else '')
            # to samo miejsce w kilku kaflach albo jako punkt i obszar
            r = .025 if w in ('park', 'water_name') else .0006
            q = byl[nm, w]
            if nm and any(abs(a - lat) < r and abs(c - lon) < 1.6 * r and (w != 'poi' or e == k) for a, c, e in q):
                continue
            q.append((lat, lon, k))
            out.append((d, nm, k, lat, lon)); ile[k.rsplit('/', 1)[0] if w == 'poi' else w] += 1
    out.sort(key=lambda q: (q[0], q[1]))
    R = [k for k, _ in collections.Counter(q[2] for q in out).most_common()]
    nr = {k: i for i, k in enumerate(R)}
    def roz(L):
        o, p = array.array('i'), 0
        for v in L:
            v = round(v * 1e5); o.append(v - p); p = v
        return o.tobytes()
    gz = lambda b: gzip.compress(b, 9, mtime=0)
    assert sys.byteorder == 'little'
    nowe = {30000000000000 + i: gz(b) for i, b in enumerate((
        json.dumps({'v': 1, 'n': len(out), 'k': R}, ensure_ascii=False, separators=(',', ':')).encode(),
        '\n'.join(q[1] for q in out).encode(), array.array('H', (nr[q[2]] for q in out)).tobytes(), roz([q[3] for q in out]) + roz([q[4] for q in out])))}
    # dopisanie do pliku „tur” (stare wpisy spisu – zastąpione)
    t, g = otworz(tur)
    E = [e for e in katalog(gzip.decompress(t[g['root'][0]:sum(g['root'])])) if e[0] < 30000000000000]
    dane = [t[g['data'] + e[2]:g['data'] + e[2] + e[3]] for e in E] + list(nowe.values())
    ids = [e[0] for e in E] + list(nowe)
    def wi(v):
        r = bytearray()
        while v > 127:
            r.append(v & 127 | 128); v >>= 7
        r.append(v)
        return r
    k = bytearray(wi(len(ids)))
    p = 0
    for i in ids:
        k += wi(i - p); p = i
    k += b'\x01' * len(ids)
    for q in dane:
        k += wi(len(q))
    k += b'\x01' + b'\x00' * (len(ids) - 1)
    root, meta = gz(bytes(k)), t[g['meta'][0]:sum(g['meta'])]
    H = bytearray(t[:127])
    for i, v in enumerate((127, len(root), 127 + len(root), len(meta), 0, 0, 127 + len(root) + len(meta), sum(map(len, dane)), len(ids), len(ids), len(ids))):
        struct.pack_into('<Q', H, 8 + 8 * i, v)
    with open(tur, 'wb') as f:
        f.write(H); f.write(root); f.write(meta)
        for q in dane:
            f.write(q)
    print(tur, 'miejsc', len(out), 'bez nazwy', sum(not q[1] for q in out), 'rodzajów', len(R), 'KB', [len(v) // 1000 for v in nowe.values()], ile.most_common(40))


main(*sys.argv[1:3])
