"""Walkable street graph of central Bhopal for the "Walk home at night" game (js/walk-data.js).
OpenStreetMap roads from the Atlas extract (7 Dec 2026), split at junctions; largest connected
part only. Coordinates in 2 m units from the top-left corner; lengths in metres."""
import json, sys, math
from collections import defaultdict
import geopandas as gpd
from pyproj import Transformer
from shapely.geometry import LineString, MultiLineString
OUT, G = sys.argv[1], sys.argv[2]   # output .js file, OpenStreetMap extract (.gpkg, EPSG:32643)
t = Transformer.from_crs(4326, 32643, always_xy=True)
X0, Y0 = t.transform(77.372, 23.212); X1, Y1 = t.transform(77.448, 23.268)
U = 2.0
# 0 main road, 1 connecting road, 2 lane or back street
CLS = {'trunk': 0, 'primary': 0, 'secondary': 0, 'trunk_link': 0, 'primary_link': 0, 'secondary_link': 0,
       'tertiary': 1, 'tertiary_link': 1, 'unclassified': 1,
       'residential': 2, 'living_street': 2, 'service': 2, 'footway': 2, 'path': 2, 'pedestrian': 2, 'steps': 2, 'track': 2, 'cycleway': 2}
r = gpd.read_file(G, layer='roads', bbox=(X0, Y0, X1, Y1))
r = r[r.highway.isin(CLS)]
ways = []
for g, h, nm in zip(r.geometry, r.highway, r.name):
    for p in (g.geoms if isinstance(g, MultiLineString) else [g]):
        if isinstance(p, LineString) and len(p.coords) > 1:
            ways.append(([(round(x, 2), round(y, 2)) for x, y, *_ in p.coords], CLS[h], nm if isinstance(nm, str) else ''))
use = defaultdict(int)
for cs, _, _ in ways:
    for i, c in enumerate(cs): use[c] += 2 if i in (0, len(cs) - 1) else 1
inside = lambda c: X0 <= c[0] <= X1 and Y0 <= c[1] <= Y1
nid, nodes, edges = {}, [], []
def node(c):
    if c not in nid: nid[c] = len(nodes); nodes.append(c)
    return nid[c]
for cs, k, nm in ways:
    seg = [cs[0]]
    for c in cs[1:]:
        seg.append(c)
        if use[c] >= 2 or c == cs[-1]:
            if all(inside(q) for q in (seg[0], seg[-1])):
                L = sum(math.dist(seg[i], seg[i + 1]) for i in range(len(seg) - 1))
                if L > 0.5: edges.append([node(seg[0]), node(seg[-1]), k, L, seg, nm])
            seg = [c]
# largest connected component
adj = defaultdict(list)
for i, e in enumerate(edges): adj[e[0]].append(i); adj[e[1]].append(i)
seen, best = set(), []
for s0 in range(len(nodes)):
    if s0 in seen or s0 not in adj: continue
    comp, st = [], [s0]; seen.add(s0)
    while st:
        v = st.pop(); comp.append(v)
        for ei in adj[v]:
            e = edges[ei]; w = e[1] if e[0] == v else e[0]
            if w not in seen: seen.add(w); st.append(w)
    if len(comp) > len(best): best = comp
keep = set(best)
edges = [e for e in edges if e[0] in keep]
remap, N = {}, []
def q(c): return round((c[0] - X0) / U), round((Y1 - c[1]) / U)
for e in edges:
    for j in (0, 1):
        if e[j] not in remap: remap[e[j]] = len(N); N.append(q(nodes[e[j]]))
names, nix = [], {}
E = []
for a, b, k, L, seg, nm in edges:
    geo = LineString(seg).simplify(2.5).coords[1:-1]
    flat = []
    for c in geo: flat += list(q(c))
    ni = -1
    if nm and k <= 1:
        ni = nix.setdefault(nm, len(names))
        if ni == len(names): names.append(nm)
    E.append([remap[a], remap[b], k, round(L), ni] + flat)
# water for context
w = gpd.read_file(G, layer='water_areas', bbox=(X0, Y0, X1, Y1)).clip((X0, Y0, X1, Y1))
water = []
for g in w.geometry:
    for p in (g.geoms if g.geom_type == 'MultiPolygon' else [g]):
        if p.geom_type != 'Polygon' or p.area < 3000: continue
        s = p.simplify(6); ring = []
        for c in s.exterior.coords: ring += list(q(c))
        water.append(ring)
# parks and other green areas (OSM green_areas), for greenery along the walk
gr = gpd.read_file(G, layer='green_areas', bbox=(X0, Y0, X1, Y1)).clip((X0, Y0, X1, Y1))
green = []
for g in gr.geometry:
    for p in (g.geoms if g.geom_type == 'MultiPolygon' else [g]):
        if p.geom_type != 'Polygon' or p.area < 1500: continue
        s = p.simplify(4); ring = []
        for c in s.exterior.coords: ring += list(q(c))
        if len(ring) >= 6: green.append(ring)
# landmarks: positions from OSM features of these names (facilities, buildings, transport)
to_utm = Transformer.from_crs(4326, 32643, always_xy=True)
LM = [('Taj-ul-Masajid', 'mosque', 77.3928, 23.2629), ('Moti Masjid', 'mosque', 77.3994, 23.2556), ('Jama Masjid', 'mosque', 77.4020, 23.2587),
      ('Birla Mandir', 'temple', 77.4086, 23.2383), ('State Museum', 'museum', 77.3855, 23.2356), ('Manav Sangrahalaya', 'museum', 77.3749, 23.2401),
      ('Vidhan Bhavan', 'dome', 77.4134, 23.2404), ('Lal Parade Ground', 'ground', 77.4135, 23.2456), ('DB City Mall', 'mall', 77.4299, 23.2326),
      ('Bhopal Junction', 'station', 77.4134, 23.2663), ('Rani Kamlapati station', 'station', 77.4397, 23.2214)]
marks = [list(q(to_utm.transform(lon, lat))) + [kind, name] for name, kind, lon, lat in LM]
# lake names, placed inside the part of each lake on the map
from shapely.geometry import box
lakes = []
for nm in ('Upper Lake', 'Lower Lake'):
    row = w[w['name'] == nm]
    if len(row):
        part = row.geometry.iloc[0].intersection(box(X0, Y0, X1, Y1))
        if not part.is_empty: pt = part.representative_point(); lakes.append(list(q((pt.x, pt.y))) + [nm])
# preset walks, from Atlas place points and OSM transit stops
tp = gpd.read_file(G, layer='transport_points', bbox=(X0, Y0, X1, Y1))
def stop(name):
    m = tp[tp.name == name].geometry.iloc[0]; return q((m.x, m.y))
P = {'New Market': q((745605, 2571592)), 'Kotra': q((745191, 2569724)), 'Arera Colony': q((748610, 2570049)),
     'Char Imli': q((747769, 2570102)), 'Board Office Chauraha bus stop': stop('Board Office Chauraha'),
     'Rani Kamlapati station': stop('Rani Kamlapati'), 'T T Nagar': q((745619, 2570867)), 'Shyamla Hills': q((744555, 2572011)),
     'Harshwardhan Nagar': q((746169, 2570305)), 'Panchsheel Nagar': q((746369, 2570415)), 'Roshanpura': q((745770, 2571977)),
     'Kasturba Nagar': q((749585, 2571702)), 'Habibganj': q((750081, 2570092)), 'Jumerati': q((745742, 2574635)),
     'Azad Market': q((745769, 2574319)), 'Ibrahimpura': q((745766, 2574053)), 'Zababit Lines': q((746901, 2573633)),
     'Bhopal Junction': stop('Bhopal Junction'), 'M P Nagar': q((748915, 2571456)), 'Sanjay Complex': q((745792, 2570347))}
walks = [['Rani Kamlapati station', 'Char Imli'], ['Roshanpura', 'Panchsheel Nagar'], ['New Market', 'Kotra']]
data = {'w': round((X1 - X0) / U), 'h': round((Y1 - Y0) / U), 'u': U, 'n': [v for c in N for v in c], 'e': E, 'names': names,
        'water': water, 'green': green, 'marks': marks, 'lakes': lakes, 'places': P, 'walks': walks}
js = ('/* Walkable streets of central Bhopal for the "Walk home at night" game: OpenStreetMap (ODbL), extract of 7 Dec 2026, '
      'split at junctions. Built by tools/build_walk.py; do not edit by hand. */\nwindow.WALK=' + json.dumps(data, separators=(',', ':'), ensure_ascii=False) + ';\n')
open(OUT, 'w', encoding='utf-8').write(js)
km = [0, 0, 0]
for e in E: km[e[2]] += e[3] / 1000
print('nodes', len(N), 'edges', len(E), 'km by class', [round(x) for x in km], 'names', len(names), 'water', len(water), 'green', len(green), 'marks', len(marks), 'lakes', lakes, 'bytes', len(js.encode()))
print('places', P)
