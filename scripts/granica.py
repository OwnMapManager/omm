# v165: granica województwa z pliku .poly (Geofabrik) → [[długość, szerokość]…] uproszczone do ok. 200 m.
# Aplikacja pozna po niej, które kafle na skraju mapy są niepełne (mapa-offline.yml, omFull w app/omm.html).
import json, math, sys
rings, cur = [], None
for ln in open(sys.argv[1], encoding='utf8').read().split('\n')[1:]:
    t = ln.split()
    if len(t) == 2:
        try:
            cur.append((float(t[0]), float(t[1])))
        except (ValueError, AttributeError):
            sys.exit('zły plik .poly')
    elif t and t[0] == 'END':
        if cur:
            rings.append(cur)
        cur = None
    elif t:
        cur = []
r = max(rings, key=len)
k = math.cos(math.radians(r[0][1]))
P = [(x * k * 111320, y * 111320) for x, y in r]
def d(p, a, b):
    vx, vy = b[0] - a[0], b[1] - a[1]
    L = vx * vx + vy * vy
    t = max(0, min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / L)) if L else 0
    return math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy)
keep, st = {0, len(P) // 2, len(P) - 1}, [(0, len(P) // 2), (len(P) // 2, len(P) - 1)]
while st:
    a, b = st.pop()
    m, i = max(((d(P[i], P[a], P[b]), i) for i in range(a + 1, b)), default=(0, 0))
    if m > 200:
        keep.add(i)
        st += [(a, i), (i, b)]
o = [[round(r[i][0], 4), round(r[i][1], 4)] for i in sorted(keep)]
assert 10 < len(o) < 5000, len(o)
print(json.dumps(o, separators=(',', ':')))
