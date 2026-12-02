"""
Build natalie-vis/data/firstsun.{json,bin} from the GOES-18 Clear Sky Mask cube
(rishika-vis/data/ca_cloud_june2025.nc), on the grid first-sun.js expects.

Frame order: day-major, then hour. Hours are LOCAL PDT 1 AM .. noon.
The .nc timestamps are UTC, so PDT hour h on June d = UTC hour h+7 on June d.
Encoding: 2 bits per cell, 4 cells per byte, low bits first; 0 clear, 1 cloudy, 3 missing.
Cell (i, j) is centered at lat0 + (i + 0.5) * dlat, lon0 + (j + 0.5) * dlon.
Run from the repo root:  python3 natalie-vis/prepare_firstsun.py
"""
import json
import numpy as np
import pandas as pd
import xarray as xr
from scipy.spatial import cKDTree

GRID = {"lat0": 32.4, "lon0": -123.0, "dlat": 0.03, "dlon": 0.03, "nLat": 190, "nLon": 214}
HOURS = list(range(1, 13))           # PDT
N_DAYS = 30

ds = xr.open_dataset("rishika-vis/data/ca_cloud_june2025.nc")
lat, lon = ds.lat.values, ds.lon.values
times = pd.to_datetime(ds.time.values).round("h")
t_index = {t: k for k, t in enumerate(times)}

glat = GRID["lat0"] + (np.arange(GRID["nLat"]) + 0.5) * GRID["dlat"]
glon = GRID["lon0"] + (np.arange(GRID["nLon"]) + 0.5) * GRID["dlon"]
LON, LAT = np.meshgrid(glon, glat)

k = np.cos(np.deg2rad(35.5))         # scale lon so distances are roughly km
tree = cKDTree(np.column_stack([lat.ravel(), lon.ravel() * k]))
dist, idx = tree.query(np.column_stack([LAT.ravel(), LON.ravel() * k]))
outside = dist > 0.05                # no native pixel nearby -> missing

n_pix = GRID["nLat"] * GRID["nLon"]
bytes_per_frame = (n_pix + 3) // 4
out = bytearray()
for d in range(1, N_DAYS + 1):
    for h in HOURS:
        utc = pd.Timestamp(2025, 6, d, h) + pd.Timedelta(hours=7)
        if utc in t_index:
            v = ds.cloudy.values[t_index[utc]].ravel()[idx]
            codes = np.where(np.isnan(v) | outside, 3, (v > 0.5).astype(np.uint8)).astype(np.uint8)
        else:
            codes = np.full(n_pix, 3, np.uint8)
        codes = np.concatenate([codes, np.full(bytes_per_frame * 4 - n_pix, 3, np.uint8)]).reshape(-1, 4)
        out += (codes[:, 0] | codes[:, 1] << 2 | codes[:, 2] << 4 | codes[:, 3] << 6).astype(np.uint8).tobytes()

open("natalie-vis/data/firstsun.bin", "wb").write(out)
json.dump({
    "grid": GRID, "hours": HOURS, "nDays": N_DAYS, "year": 2025, "month": 6,
    "bytesPerFrame": bytes_per_frame,
    "encoding": "2 bits per cell, 4 cells per byte, low bits first; 0 clear, 1 cloudy, 3 missing",
    "source": "NOAA GOES-18 ABI-L2-ACMC, one scan per hour, nearest-neighbour regrid; hours are PDT (UTC-7)",
}, open("natalie-vis/data/firstsun.json", "w"))
print(len(out) / 1e6, "MB")
