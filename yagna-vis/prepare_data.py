"""Download hourly GOES-18 cloud cover for May–September 2025.
Install: python3 -m pip install numpy xarray h5netcdf h5py s3fs global-land-mask
Run: python3 prepare_data.py [YYYY-MM-DD YYYY-MM-DD]
Outputs coastal_cloud_hourly.json; cache is separate from the old event cache.
All hours are Pacific local time. Missing scans are retried on subsequent runs.
"""
import sys, re, json, math, threading, datetime as dt
from concurrent.futures import ThreadPoolExecutor
from zoneinfo import ZoneInfo

import numpy as np

# ------------------------------------------------------------------ settings
START, END = dt.date(2025, 6, 1), dt.date(2025, 6, 30)
HOURS = tuple(range(24))
RADIUS_KM = 25                      # "nearby" = land pixels within this distance of the city
BUCKET, PRODUCT = "noaa-goes18", "ABI-L2-ACMC"
OUT, CACHE = "coastal_cloud_hourly.json", "goes_hourly_cache_v1.jsonl"
WORKERS = 2

# Major coastal California cities, north to south (name, lat, lon). Add or remove freely.
CITIES = [
    ("Crescent City", 41.756, -124.202),
    ("Eureka", 40.802, -124.164),
    ("Fort Bragg", 39.446, -123.805),
    ("Point Arena", 38.909, -123.693),
    ("Bodega Bay", 38.333, -123.048),
    ("San Francisco", 37.774, -122.419),
    ("Santa Cruz", 36.974, -122.030),
    ("Monterey", 36.600, -121.895),
    ("Morro Bay", 35.366, -120.851),
    ("Santa Barbara", 34.421, -119.698),
    ("Santa Monica", 34.019, -118.491),
    ("Laguna Beach", 33.542, -117.785),
    ("San Diego", 32.716, -117.161),
]

# ------------------------------------------------- GOES-R fixed-grid geometry
# (GOES-R Product User Guide, vol. 3). Angles in radians; GOES-18 sits at 137 W.
REQ, RPOL = 6378137.0, 6356752.31414
H = 35786023.0 + REQ
LON0 = math.radians(-137.0)
E2 = (REQ**2 - RPOL**2) / REQ**2


def latlon_to_xy(lat, lon):
    """Geodetic lat/lon (degrees) -> fixed-grid scan angles x, y (radians)."""
    phi, lam = np.radians(lat), np.radians(lon)
    phi_c = np.arctan((RPOL**2 / REQ**2) * np.tan(phi))
    rc = RPOL / np.sqrt(1 - E2 * np.cos(phi_c) ** 2)
    sx = H - rc * np.cos(phi_c) * np.cos(lam - LON0)
    sy = -rc * np.cos(phi_c) * np.sin(lam - LON0)
    sz = rc * np.sin(phi_c)
    return np.arcsin(-sy / np.sqrt(sx**2 + sy**2 + sz**2)), np.arctan(sz / sx)


def xy_to_latlon(x, y):
    """Fixed-grid scan angles (radians) -> lat/lon (degrees). NaN where the pixel misses Earth."""
    a = np.sin(x) ** 2 + np.cos(x) ** 2 * (np.cos(y) ** 2 + (REQ**2 / RPOL**2) * np.sin(y) ** 2)
    b = -2 * H * np.cos(x) * np.cos(y)
    c = H**2 - REQ**2
    with np.errstate(invalid="ignore"):
        rs = (-b - np.sqrt(b**2 - 4 * a * c)) / (2 * a)
    sx, sy, sz = rs * np.cos(x) * np.cos(y), -rs * np.sin(x), rs * np.cos(x) * np.sin(y)
    lat = np.degrees(np.arctan((REQ**2 / RPOL**2) * sz / np.sqrt((H - sx) ** 2 + sy**2)))
    lon = np.degrees(LON0 - np.arctan(sy / (H - sx)))
    return lat, lon


def haversine_km(lat1, lon1, lat2, lon2):
    p1, p2 = np.radians(lat1), np.radians(lat2)
    a = np.sin((p2 - p1) / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(np.radians(lon2 - lon1) / 2) ** 2
    return 2 * 6371.0 * np.arcsin(np.sqrt(a))


# ------------------------------------------------------------ sunrise / sunset
def sun_times(date, lat, lon):
    """NOAA solar-position algorithm. Returns (sunrise, sunset) as tz-aware UTC datetimes."""
    jd = date.toordinal() + 1721424.5 + 0.5            # noon UT of that date
    T = (jd - 2451545.0) / 36525.0
    L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360
    M = 357.52911 + T * (35999.05029 - 0.0001537 * T)
    e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T)
    Mr = math.radians(M)
    C = (math.sin(Mr) * (1.914602 - T * (0.004817 + 0.000014 * T))
         + math.sin(2 * Mr) * (0.019993 - 0.000101 * T) + math.sin(3 * Mr) * 0.000289)
    om = 125.04 - 1934.136 * T
    lam = L0 + C - 0.00569 - 0.00478 * math.sin(math.radians(om))
    eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60
    eps = math.radians(eps0 + 0.00256 * math.cos(math.radians(om)))
    decl = math.asin(math.sin(eps) * math.sin(math.radians(lam)))
    y = math.tan(eps / 2) ** 2
    L0r = math.radians(L0)
    eqt = 4 * math.degrees(y * math.sin(2 * L0r) - 2 * e * math.sin(Mr)
                           + 4 * e * y * math.sin(Mr) * math.cos(2 * L0r)
                           - 0.5 * y * y * math.sin(4 * L0r) - 1.25 * e * e * math.sin(2 * Mr))
    la = math.radians(lat)
    cosha = math.cos(math.radians(90.833)) / (math.cos(la) * math.cos(decl)) - math.tan(la) * math.tan(decl)
    if abs(cosha) > 1:
        return None, None
    ha = math.degrees(math.acos(cosha))
    noon = 720 - 4 * lon - eqt                          # minutes after 00:00 UT
    base = dt.datetime(date.year, date.month, date.day, tzinfo=dt.timezone.utc)
    return base + dt.timedelta(minutes=noon - 4 * ha), base + dt.timedelta(minutes=noon + 4 * ha)


_S_RE = re.compile(r"_s(\d{4})(\d{3})(\d{2})(\d{2})")


def key_start(key):
    """Scan start time (UTC) parsed from a GOES file name."""
    y, doy, hh, mm = (int(g) for g in _S_RE.search(key).groups())
    return dt.datetime(y, 1, 1, tzinfo=dt.timezone.utc) + dt.timedelta(days=doy - 1, hours=hh, minutes=mm)


def list_scans(fs, t0, t1, memo):
    """All scan keys (with start times) in the UTC hours that span t0..t1."""
    out, t = [], t0.replace(minute=0, second=0, microsecond=0)
    while t <= t1:
        prefix = f"{BUCKET}/{PRODUCT}/{t:%Y}/{t.timetuple().tm_yday:03d}/{t:%H}/"
        if prefix not in memo:
            try:
                memo[prefix] = [(k, key_start(k)) for k in sorted(fs.ls(prefix)) if k.endswith(".nc")]
            except FileNotFoundError:
                memo[prefix] = []
        out += memo[prefix]
        t += dt.timedelta(hours=1)
    return out


def nearest_scan(scans, t):
    return min(scans, key=lambda ks: abs((ks[1] - t).total_seconds()))[0] if scans else None


# ------------------------------------------------------------- pixel masks
def build_masks(xs, ys):
    """For each city, the (row, col) indices of land pixels within RADIUS_KM, on this grid."""
    from global_land_mask import globe
    masks, WIN = {}, 40
    for name, lat, lon in CITIES:
        xc, yc = latlon_to_xy(lat, lon)
        ix, iy = int(np.argmin(np.abs(xs - xc))), int(np.argmin(np.abs(ys - yc)))
        r0, r1 = max(iy - WIN, 0), min(iy + WIN + 1, len(ys))
        c0, c1 = max(ix - WIN, 0), min(ix + WIN + 1, len(xs))
        X, Y = np.meshgrid(xs[c0:c1], ys[r0:r1])
        la, lo = xy_to_latlon(X, Y)
        ok = np.isfinite(la) & (haversine_km(lat, lon, la, lo) <= RADIUS_KM)
        ok &= globe.is_land(np.nan_to_num(la), np.nan_to_num(lo))
        rr, cc = np.nonzero(ok)
        masks[name] = (rr + r0, cc + c0)
        flag = "  <-- few pixels, consider a larger RADIUS_KM or moving the point inland" if len(rr) < 5 else ""
        print(f"  {name:18s} {len(rr):4d} land pixels{flag}")
    return masks


# ----------------------------------------------------------------- one scan
def cloud_pct(fs, key, masks, cities):
    import xarray as xr
    with fs.open(key) as f, xr.open_dataset(f, engine="h5netcdf") as ds:
        if "BCM" in ds:                                   # binary cloud mask: 1 = cloudy
            cloudy = ds["BCM"].values.astype("float32")
        else:                                             # 4-level mask: 2,3 = (probably) cloudy
            acm = ds["ACM"].values.astype("float32")
            cloudy = np.where(np.isnan(acm), np.nan, (acm >= 2).astype("float32"))
    out = {}
    for name in cities:
        rr, cc = masks[name]
        v = cloudy[rr, cc]
        v = v[np.isfinite(v) & ((v == 0) | (v == 1))]
        out[name] = round(float(v.mean() * 100), 1) if v.size else None
    return out


# -------------------------------------------------------------------- main
def local_hhmm(t_utc):
    return t_utc.astimezone(ZoneInfo("America/Los_Angeles")).strftime("%H:%M")


def run_job(fs, memo, masks, date, hour):
    target = dt.datetime.combine(date, dt.time(hour), tzinfo=ZoneInfo("America/Los_Angeles")).astimezone(dt.timezone.utc)
    pad = dt.timedelta(minutes=10)
    scans = list_scans(fs, target - pad, target + pad, memo)
    key = nearest_scan(scans, target)
    if key is None or abs((key_start(key) - target).total_seconds()) > 600:
        raise RuntimeError("No scan within 10 minutes")
    return cloud_pct(fs, key, masks, [n for n, _, _ in CITIES])


def main():
    global START, END
    if len(sys.argv) == 3:
        START, END = (dt.date.fromisoformat(a) for a in sys.argv[1:3])
    import s3fs, xarray as xr
    fs = s3fs.S3FileSystem(anon=True)

    days = [START + dt.timedelta(n) for n in range((END - START).days + 1)]
    jobs = [(d, ev) for d in days for ev in HOURS]

    done = {}
    try:
        for line in open(CACHE):
            r = json.loads(line)
            if START.isoformat() <= r["date"] <= END.isoformat() and all(n in r["values"] for n, _, _ in CITIES):
                done[(r["date"], r["hour"])] = r["values"]
    except FileNotFoundError:
        pass
    todo = [j for j in jobs if (j[0].isoformat(), j[1]) not in done]
    print(f"{len(jobs)} day-hours needed, {len(todo)} to download")
    if not todo:
        return write(days, done)

    # build pixel masks from any scan (the CONUS grid never changes)
    memo = {}
    t0 = dt.datetime.combine(todo[0][0], dt.time(12), tzinfo=dt.timezone.utc)
    first = list_scans(fs, t0, t0, memo)[0][0]
    with fs.open(first) as f, xr.open_dataset(f, engine="h5netcdf") as ds:
        xs, ys = ds["x"].values, ds["y"].values
    print("Pixel masks:")
    masks = build_masks(xs, ys)

    lock = threading.Lock()
    cache = open(CACHE, "a")

    def work(job):
        d, ev = job
        try:
            vals = run_job(fs, {}, masks, d, ev)
        except Exception as e:                            # network hiccup: leave for the next run
            print("  failed", d, ev, repr(e)[:90])
            return
        with lock:
            done[(d.isoformat(), ev)] = vals
            cache.write(json.dumps({"date": d.isoformat(), "hour": ev, "values": vals}) + "\n")
            cache.flush()
            if len(done) % 20 == 0:
                print(f"  {len(done)}/{len(jobs)}")

    with ThreadPoolExecutor(WORKERS) as ex:
        list(ex.map(work, todo))
    write(days, done)


def write(days, done):
    rows = []
    for name, lat, _ in CITIES:
        for d in days:
            for ev in HOURS:
                v = (done.get((d.isoformat(), ev)) or {}).get(name)
                rows.append({"city": name, "lat": lat, "date": d.isoformat(), "hour": ev, "pct": v})
    with open(OUT, "w") as f:
        json.dump(rows, f, separators=(",", ":"))
    missing = sum(1 for d in days for ev in HOURS if (d.isoformat(), ev) not in done)
    print(f"Wrote {len(rows)} rows to {OUT}" + (f" ({missing} day-hours still missing; rerun to retry)" if missing else ""))


if __name__ == "__main__":
    main()
