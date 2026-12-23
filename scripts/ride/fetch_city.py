"""Download the open map data for one city. Usage: python fetch_city.py casablanca"""
import json, sys, time, pathlib, requests, duckdb
here = pathlib.Path(__file__).parent
cfg = json.loads((here / f"cities/{sys.argv[1]}.json").read_text())
out = here / "raw" / cfg["id"]; out.mkdir(parents=True, exist_ok=True)
s, w, n, e = cfg["bbox"]
kinds = ["highway", "building", "building:part", "railway", "natural", "landuse", "leisure", "amenity",
         "man_made", "barrier", "place", "water", "waterway", "tourism", "historic", "shop", "office"]
q = f"[out:json][timeout:170][bbox:{s},{w},{n},{e}];(" + "".join(f'nwr["{k}"];' for k in kinds) + ");out geom;"
if not (out / "osm.json").exists():
    for wait in (20, 40, 80, 160, 0):
        r = requests.post("https://overpass-api.de/api/interpreter", data={"data": q}, timeout=200,
                          headers={"User-Agent": "city-bike-build/1.0"})
        if r.ok and len(r.content) > 1e5:
            (out / "osm.json").write_bytes(r.content); break
        print("map server busy, waiting", wait); time.sleep(wait)
    else:
        sys.exit("map server stayed busy")
R = "s3://overturemaps-us-west-2/release/2026-12-16.0"
c = duckdb.connect()
c.execute("install httpfs;load httpfs;install spatial;load spatial;set s3_region='us-west-2'")
W = f"bbox.xmin>{w} and bbox.xmax<{e} and bbox.ymin>{s} and bbox.ymax<{n}"
c.execute(f"""copy (select id,height,num_floors,class,subtype,facade_color,roof_shape,sources[1].dataset ds,
  names.primary nm,ST_AsGeoJSON(geometry) g from read_parquet('{R}/theme=buildings/type=building/*',hive_partitioning=1)
  where {W}) to '{out}/ov_buildings.json' (format json,array true)""")
c.execute(f"""copy (select id,taxonomy.primary cat,confidence,ST_X(geometry) x,ST_Y(geometry) y
  from read_parquet('{R}/theme=places/type=place/*',hive_partitioning=1) where {W})
  to '{out}/ov_places.json' (format json,array true)""")
