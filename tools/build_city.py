"""Bhopal street network for the site's map band: OSM roads, lakes and parks, simplified,
quantised to 4 m and delta-encoded into js/city-data.js (window.CITY). Also a street-bearing
rose (length-weighted, 36 bins, both directions)."""
import json, math, sys
import numpy as np, geopandas as gpd
from pyproj import Transformer
from shapely.geometry import LineString, MultiLineString, Polygon, MultiPolygon
OUT, G = sys.argv[1], sys.argv[2]   # output .js file, OpenStreetMap extract (.gpkg, EPSG:32643)
t = Transformer.from_crs(4326, 32643, always_xy=True)
X0, Y0 = t.transform(77.25, 23.17); X1, Y1 = t.transform(77.52, 23.31)
U = 4.0  # metres per unit
W, H = round((X1 - X0) / U), round((Y1 - Y0) / U)
def q(x, y): return round((x - X0) / U), round((Y1 - y) / U)
def enc(coords):
    pts = [q(x, y) for x, y in coords]
    out, px, py = [], 0, 0
    for i, (x, y) in enumerate(pts):
        if i and x == px and y == py: continue
        out += [x - px, y - py] if out else [x, y]; px, py = x, y
    return out
bb = (X0, Y0, X1, Y1)
r = gpd.read_file(G, layer='roads', bbox=bb)
keep = {'motorway':0,'trunk':0,'primary':0,'secondary':1,'tertiary':2,'unclassified':3,'residential':3,'living_street':3,
        'motorway_link':0,'trunk_link':0,'primary_link':0,'secondary_link':1,'tertiary_link':2}
r = r[r.highway.isin(keep)].copy(); r['c'] = r.highway.map(keep)
r = r.clip(bb)
names, nidx, roads = [], {}, []
bins = np.zeros(36)
km = 0.0
for g, c, nm in zip(r.geometry, r.c, r.name):
    parts = g.geoms if isinstance(g, MultiLineString) else [g]
    for p in parts:
        if not isinstance(p, LineString) or p.length < 12: continue
        km += p.length / 1000
        a = np.asarray(p.coords)[:, :2]
        d = np.diff(a, axis=0); L = np.hypot(d[:, 0], d[:, 1]); b = (np.degrees(np.arctan2(d[:, 0], d[:, 1])) % 180)
        for bi, li in zip(b, L): bins[int(bi // 5) % 36] += li  # 5-degree bins over 0-180
        s = p.simplify(6 if c == 3 else 3)
        e = enc(s.coords)
        if len(e) < 4: continue
        k = -1
        if isinstance(nm, str) and nm.strip() and c <= 2:
            nm = nm.strip(); k = nidx.setdefault(nm, len(names))
            if k == len(names): names.append(nm)
        roads.append([int(c), k] + e)
roads.sort(key=lambda z: -z[0])  # draw minor roads first
def polys(layer, tol, minarea):
    g = gpd.read_file(G, layer=layer, bbox=bb).clip(bb)
    out = []
    for geom in g.geometry:
        for p in (geom.geoms if isinstance(geom, MultiPolygon) else [geom] if isinstance(geom, Polygon) else []):
            if p.area < minarea: continue
            s = p.simplify(tol)
            if s.is_empty or not isinstance(s, Polygon): continue
            e = enc(s.exterior.coords)
            if len(e) >= 6: out.append(e)
    return out
water = polys('water_areas', 8, 4000); green = polys('green_areas', 8, 6000)
rose = np.concatenate([bins, bins]); rose = (rose / rose.max()).round(3).tolist()  # 72 x 5 deg, 0..360
pins = {'market': (739014, 2575829, 'Bairagarh'), 'trees': (745605, 2571592, 'New Market'), 'flyover': (748915, 2571456, 'M P Nagar')}
P = {k: list(q(x, y)) + [n] for k, (x, y, n) in pins.items()}
city = {'w': W, 'h': H, 'u': U, 'roads': roads, 'names': names, 'water': water, 'green': green, 'rose': rose, 'pins': P,
        'km': round(km), 'src': 'OpenStreetMap contributors, extract of 7 Dec 2026'}
js = '/* Bhopal streets, lakes and parks from OpenStreetMap (ODbL), extract of 7 Dec 2026. Built by build_city.py; do not edit by hand. */\nwindow.CITY=' + json.dumps(city, separators=(',', ':'), ensure_ascii=False) + ';\n'
open(OUT, 'w', encoding='utf-8').write(js)
print('size', W, H, 'roads', len(roads), 'names', len(names), 'water', len(water), 'green', len(green), 'km', round(km), 'bytes', len(js.encode()))
print('pins', P); print('top bearings', sorted(range(36), key=lambda i: -bins[i])[:4])
