// One continuous view of the coastal study region. The city boxes below use
// the exact Part 1 measurement bounds; inland locations are intentionally omitted.
const VIEWS = [
  {
    id: 'coast', name: 'California coast',
    lat: [32.43, 38.04], lon: [-122.96, -117.04]
  },
];

const COASTAL_PLACES = [
  { name: 'San Francisco', lat: [37.60, 37.90], lon: [-122.55, -122.35] },
  { name: 'Santa Cruz', lat: [36.94, 37.02], lon: [-122.10, -121.92] },
  { name: 'Monterey', lat: [36.54, 36.66], lon: [-121.96, -121.78] },
  { name: 'San Luis Obispo', lat: [35.22, 35.33], lon: [-120.72, -120.60] },
  { name: 'Santa Barbara', lat: [34.39, 34.46], lon: [-119.86, -119.64] },
  { name: 'Oxnard', lat: [34.14, 34.28], lon: [-119.26, -119.10] },
  { name: 'Santa Monica', lat: [33.98, 34.06], lon: [-118.52, -118.40] },
  { name: 'Long Beach', lat: [33.75, 33.85], lon: [-118.22, -118.08] },
  { name: 'Huntington Beach', lat: [33.63, 33.72], lon: [-118.04, -117.92] },
  { name: 'Oceanside', lat: [33.16, 33.26], lon: [-117.40, -117.28] },
  { name: 'San Diego', lat: [32.65, 33.00], lon: [-117.30, -117.10] },
];

// Well-known spots shown as labeled dots once the map is zoomed in. [name, lat, lon] (approximate).
// Hovering one shows the estimated first sun for the map cell it sits in.
const LOCAL_SPOTS = {
  'San Francisco': [['Golden Gate Bridge', 37.8199, -122.4783], ['Ocean Beach', 37.7594, -122.5107], ['Ferry Building', 37.7955, -122.3937], ['Mission District', 37.7599, -122.4148], ['SFO', 37.6213, -122.3790]],
  'Santa Cruz': [['Natural Bridges', 36.9500, -122.0570], ['Downtown', 36.9741, -122.0308], ['Wharf', 36.9573, -122.0177], ['UC Santa Cruz', 36.9916, -122.0583], ['Capitola', 36.9752, -121.9533]],
  'Monterey': [['Pacific Grove', 36.6270, -121.9170], ['Cannery Row', 36.6165, -121.9019], ['Carmel-by-the-Sea', 36.5552, -121.9233], ['Seaside', 36.6111, -121.8516], ['Monterey Airport', 36.5870, -121.8429]],
  'San Luis Obispo': [['Downtown SLO', 35.2828, -120.6596], ['Cal Poly', 35.3050, -120.6625], ['SLO Airport', 35.2368, -120.6424]],
  'Santa Barbara': [['Stearns Wharf', 34.4084, -119.6853], ['State Street', 34.4208, -119.6982], ['Old Mission', 34.4381, -119.7133], ['UC Santa Barbara', 34.4140, -119.8489], ['Goleta', 34.4358, -119.8276]],
  'Oxnard': [['Channel Islands Harbor', 34.1625, -119.2292], ['Downtown Oxnard', 34.1975, -119.1771], ['Port Hueneme', 34.1478, -119.1951], ['Oxnard Airport', 34.2008, -119.2072]],
  'Santa Monica': [['Santa Monica Pier', 34.0094, -118.4973], ['Venice Beach', 33.9850, -118.4695], ['Marina del Rey', 33.9803, -118.4517], ['Santa Monica Airport', 34.0158, -118.4513], ['Pacific Palisades', 34.0480, -118.5255]],
  'Long Beach': [['Downtown', 33.7683, -118.1956], ['Queen Mary', 33.7525, -118.1903], ['Belmont Shore', 33.7587, -118.1327], ['Long Beach Airport', 33.8177, -118.1516], ['Signal Hill', 33.8044, -118.1679]],
  'Huntington Beach': [['HB Pier', 33.6559, -118.0010], ['Bolsa Chica', 33.6900, -118.0400], ['Central Park', 33.7035, -117.9760], ['Fountain Valley', 33.7092, -117.9537]],
  'Oceanside': [['Oceanside Pier', 33.1937, -117.3835], ['Oceanside Harbor', 33.2073, -117.3948], ['Mission San Luis Rey', 33.2311, -117.3200]],
  'San Diego': [['Downtown', 32.7157, -117.1611], ['Coronado', 32.6859, -117.1831], ['Ocean Beach', 32.7492, -117.2504], ['Mission Beach', 32.7700, -117.2530], ['La Jolla Cove', 32.8504, -117.2713], ['UC San Diego', 32.8801, -117.2340], ['Balboa Park', 32.7341, -117.1446], ['San Diego Airport', 32.7338, -117.1933]],
};

// Gray = no sun yet. Sunny areas deepen from light yellow to golden orange
// according to how long sunlight has been present.
const SUN_START = [255, 225, 138];
const SUN_END = [225, 139, 43];
const NO_SUN = [181, 189, 201];
const NO_DATA = [238, 240, 244];

const PLAY_RATE = 0.75;                                   // hours of morning per second while playing (6 AM to noon takes 8 s)
const TIME_STEP = 0.25;                                   // slider step: 15 minutes

// City zoom: how tight to go, and how long the fly-in takes (ms, clamped between the two).
const MIN_ZOOM = 4, MAX_ZOOM = 12;
const DETAIL_S = 2;                                       // screen px per cell in the sharp zoomed layer
const CITY_PAD = 2.4;                                     // the city box fills about 1/2.4 of the view
const ZOOM_MS = [900, 1700];

const ICON_PLAY = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg>';
const ICON_CAL = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
const ICON_PREV = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 6l-6 6 6 6"/></svg>';
const ICON_BACK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 6l-6 6 6 6"/></svg>';
const ICON_NEXT = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg>';

function fmtTime(h) {
  const m = Math.round((h * 60) / 5) * 5;
  const hh = Math.floor(m / 60), mm = m % 60;
  return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`;
}
const fmtHour = h => `${((h + 11) % 12) + 1} ${h < 12 ? 'AM' : 'PM'}`;
const fmtDay = d => `June ${d + 1}`;
function fmtDur(min) {
  const m = Math.round(min / 5) * 5;
  if (m < 60) return `${m} minutes`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} hr ${r} min` : `${h} hr`;
}
function fmtCityTime(h, firstHour = 6) {
  if (Number.isFinite(h) && h <= firstHour + 1e-9) return `By ${fmtTime(firstHour)}`;
  if (Number.isFinite(h)) return fmtTime(h);
  return h === Infinity ? 'Not by noon' : 'No data';
}

export function initFirstSun(root, data, opts = {}) {
  const { grid, hours, nDays, getFrame } = data;
  const nH = hours.length, nPix = grid.nLat * grid.nLon;
  const california = opts.basemap?.features?.find(f => f.properties?.name === 'California' || Number(f.id) === 6);
  const sunriseHour = opts.sunriseHour ?? 6;
  const sunriseIdx = Math.max(0, hours.findIndex(h => h >= sunriseHour));
  const hMin = hours[sunriseIdx], hMax = hours[nH - 1];
  const S = opts.resolution ?? 2;                         // screen px per field cell (smaller = sharper, slower)
  const playRate = opts.playRate ?? PLAY_RATE;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);

  // ---------- June-average cloud chance per pixel per hour ----------
  const avg = hours.map(() => new Float32Array(nPix));
  const cnt = hours.map(() => new Uint8Array(nPix));
  for (let d = 0; d < nDays; d++) {
    for (let h = 0; h < nH; h++) {
      const f = getFrame(d, h);
      for (let p = 0; p < nPix; p++) { const v = f[p]; if (v !== 255) { avg[h][p] += v; cnt[h][p]++; } }
    }
  }
  for (let h = 0; h < nH; h++) for (let p = 0; p < nPix; p++) avg[h][p] = cnt[h][p] ? avg[h][p] / cnt[h][p] : NaN;

  // ---------- color lookup (packed RGBA so a pixel is one 32-bit write) ----------
  const pack = c => ((255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0;
  const C_NO_SUN = pack(NO_SUN), C_NO_DATA = pack(NO_DATA);

  // ---------- state ----------
  // t = the time of morning shown by the slider (hours, e.g. 9.5 = 9:30 AM). It starts at noon so the
  // first thing a reader sees is the finished map.
  const state = { mode: 'avg', thr: 0.5, day: opts.startDay ?? 13, t: hMax, hover: null, hoverCity: null, selectedCity: null, zoomCity: null, animating: false, playing: false };
  let dayField = null;                                    // raw satellite frames for the chosen day
  let playRaf = 0;

  // ---------- DOM ----------
  root.classList.add('fs-root');
  root.innerHTML = `
    <p class="fs-howto">
  <strong>Follow the first sun:</strong>
  Move the slider to follow the first sun along the coast.
</p><div class="fs-controls">
      <div class="fs-slider-label">Explore the morning</div>
      <div class="fs-player">
        <button type="button" class="fs-play" aria-label="Play the morning from sunrise to noon"></button>
        <output class="fs-readout" aria-live="off"></output>
        <input type="range" class="fs-scrub" min="${hMin}" max="${hMax}" step="${TIME_STEP}" value="${hMax}" aria-label="Selected time of morning; move forward to see which coastal areas have crossed the cloud-cover threshold">
      </div>
      <div class="fs-row">
        <div class="fs-seg" role="radiogroup" aria-label="Which mornings to show">
          <label><input type="radio" name="fs-mode" value="avg" checked><span>June average</span></label>
          <label><input type="radio" name="fs-mode" value="day"><span>Single day</span></label>
        </div>
        <div class="fs-datepick">
          <button type="button" class="fs-step fs-prev" aria-label="Previous day">${ICON_PREV}</button>
          <label class="fs-pick-main">${ICON_CAL}<span class="fs-pick-text">Pick a date</span>
            <input type="date" class="fs-date" aria-label="Pick a date in June">
          </label>
          <button type="button" class="fs-step fs-next" aria-label="Next day">${ICON_NEXT}</button>
        </div>
      </div>
    </div>
    <p class="fs-takeaway" aria-live="polite"></p>
    <div class="fs-layout">
      <div class="fs-map-column">
        <div class="fs-maps"></div>
        <div class="fs-legend"></div>

      </div>
      
<aside class="fs-inset-column">
  <div class="fs-inset-head">
  Which cities see the sun first?
</div>

<p class="fs-hint">
  Cities are ranked by when they typically see the first sun.
  Select a city to explore its results.
</p>

<div class="fs-city-chart"></div>

<div class="fs-city-summary" aria-live="polite">
  Select a city to see when the sun appeared.
</div>
</aside>

    </div>
    <p class="fs-note">First sun is estimated at 50% cloud cover or less. June averages exclude days without a city median by noon.</p>`;

  // Keep the comparison aligned with the map, even with older site CSS.
  const layoutStyle = document.createElement('style');
  layoutStyle.textContent = `.fs-root .fs-layout {align-items:start !important;} .fs-root .fs-inset-column {align-self:start !important; margin-top:0 !important; padding-top:0 !important;} .fs-root .fs-city-chart svg {width:100%;max-width:none;height:auto;display:block;} .fs-root .fs-city-row {cursor:pointer;} .fs-root .fs-city-row-bg {pointer-events:all;}`;
  root.prepend(layoutStyle);
  const mapsEl = root.querySelector('.fs-maps');
  const rootW = root.clientWidth || 940;
  // One continuous regional map, paired with a compact ranked city comparison.
  const W = Math.max(300, Math.min(660, Math.floor(rootW * 0.68)));

  const MAP_H = Math.max(...VIEWS.map(view => {
    const corners = {
      type: 'MultiPoint',
      coordinates: [
        [view.lon[0], view.lat[0]],
        [view.lon[1], view.lat[0]],
        [view.lon[1], view.lat[1]],
        [view.lon[0], view.lat[1]]
      ]
    };
    const projection = d3.geoMercator().fitWidth(W, corners);
    const bounds = d3.geoPath(projection).bounds(corners);
    return Math.ceil(bounds[1][1] - bounds[0][1]);
  }));

  const panels = VIEWS.map(v => buildPanel(v, W, MAP_H));
  setDay(state.day);

  // ---------- panel construction ----------
  function buildPanel(view, W, H) {
    const corners = {
      type: 'MultiPoint', coordinates: [
        [view.lon[0], view.lat[0]], [view.lon[1], view.lat[0]], [view.lon[1], view.lat[1]], [view.lon[0], view.lat[1]]]
    };

    const projection = d3.geoMercator().fitWidth(W, corners);

    // Center the projected geographic extent inside the shared canvas.
    const bounds = d3.geoPath(projection).bounds(corners);
    const mapHeight = bounds[1][1] - bounds[0][1];
    const [translateX, translateY] = projection.translate();

    projection.translate([
      translateX,
      translateY + (H - mapHeight) / 2 - bounds[0][1]
    ]);

    const fw = Math.ceil(W / S), fh = Math.ceil(H / S), n = fw * fh;

    const fig = document.createElement('figure');
    fig.className = 'fs-panel';
    fig.innerHTML = `
      <figcaption><span class="fs-city">${view.name}</span><span class="fs-sub"></span></figcaption>
      <div class="fs-canvas-wrap"><canvas class="fs-data"></canvas><canvas class="fs-hover"></canvas><button type="button" class="fs-reset" hidden>${ICON_BACK}<span>All of California</span></button><div class="fs-tip" hidden></div></div>`;
    mapsEl.appendChild(fig);
    const canvas = fig.querySelector('.fs-data'), hover = fig.querySelector('.fs-hover');
    for (const c of [canvas, hover]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); c.style.aspectRatio = `${W} / ${H}`; }
    const ctx = canvas.getContext('2d'), hctx = hover.getContext('2d');

    // land mask (rasterize basemap, sample)
    let landData = null;
    if (opts.basemap) {
      const off = document.createElement('canvas'); off.width = W; off.height = H;
      const octx = off.getContext('2d');
      octx.fillStyle = '#000'; octx.beginPath(); d3.geoPath(projection, octx)(opts.basemap); octx.fill();
      landData = octx.getImageData(0, 0, W, H).data;
    }
    const isLand = (x, y) => {
      if (!landData) return 1;
      const xi = Math.min(W - 1, Math.max(0, Math.round(x))), yi = Math.min(H - 1, Math.max(0, Math.round(y)));
      return landData[(yi * W + xi) * 4 + 3] > 0 ? 1 : 0;
    };

    // per field-cell sampling info
    const i0 = new Int32Array(n), j0 = new Int32Array(n), tx = new Float32Array(n), ty = new Float32Array(n);
    const ok = new Uint8Array(n), land = new Uint8Array(n);
    const cityBounds = {};
    // Use the California polygon directly for city statistics. The earlier
    // screen-space alpha-mask test could miss narrow coastal boxes entirely.
    for (const place of COASTAL_PLACES) {
      const [x0, y1] = projection([place.lon[0], place.lat[1]]);
      const [x1, y0] = projection([place.lon[1], place.lat[0]]);
      cityBounds[place.name] = { x0, y0, x1, y1 };
    }
    // City statistics use the original satellite grid, not screen-resolution
    // map pixels. This avoids empty boxes caused by tiny city areas falling
    // between rendered map-pixel centers.
    const cityCells = Object.fromEntries(COASTAL_PLACES.map(p => [p.name, []]));
    for (let iy = 0; iy < grid.nLat; iy++) {
      const lat = grid.lat0 + (iy + 0.5) * grid.dlat;
      for (let ix = 0; ix < grid.nLon; ix++) {
        const lon = grid.lon0 + (ix + 0.5) * grid.dlon;
        const isCaliforniaLand = !california || d3.geoContains(california, [lon, lat]);
        if (!isCaliforniaLand) continue;
        const cell = iy * grid.nLon + ix;
        for (const place of COASTAL_PLACES) {
          if (lon >= place.lon[0] && lon <= place.lon[1] && lat >= place.lat[0] && lat <= place.lat[1]) {
            cityCells[place.name].push(cell);
          }
        }
      }
    }
    for (let sy = 0; sy < fh; sy++) for (let sx = 0; sx < fw; sx++) {
      const k = sy * fw + sx, x = (sx + 0.5) * S, y = (sy + 0.5) * S;
      const [lon, lat] = projection.invert([x, y]);
      const gx = (lon - grid.lon0) / grid.dlon - 0.5, gy = (lat - grid.lat0) / grid.dlat - 0.5;
      const ii = Math.floor(gy), jj = Math.floor(gx);
      if (ii < 0 || jj < 0 || ii >= grid.nLat - 1 || jj >= grid.nLon - 1) continue;
      i0[k] = ii; j0[k] = jj; tx[k] = gx - jj; ty[k] = gy - ii; ok[k] = 1;
      land[k] = isLand(x, y);
      // Do not add screen-resolution map pixels to cityCells here. The city
      // statistics below index the original satellite grid, so mixing these
      // two index spaces can count unrelated cells and inflate every share.
    }

    // The California outline is kept as a vector path so it stays crisp while zooming.
    const coastPath = opts.basemap ? new Path2D(d3.geoPath(projection)(opts.basemap) || '') : null;

    const fieldCanvas = document.createElement('canvas'); fieldCanvas.width = fw; fieldCanvas.height = fh;
    const fctx = fieldCanvas.getContext('2d');
    const imgData = fctx.createImageData(fw, fh);

    const pn = {
      view, W, H, fw, fh, n, projection, canvas, ctx, hover, hctx, i0, j0, tx, ty, ok, land,
      cityCells: Object.fromEntries(COASTAL_PLACES.map(p => [p.name, Int32Array.from(cityCells[p.name])])),
      cityBounds, coastPath, view: { cx: W / 2, cy: H / 2, z: 1 }, fieldCanvas, fctx, imgData, px32: new Uint32Array(imgData.data.buffer),
      vals: new Float32Array(n), cityTimes: {},
      tip: fig.querySelector('.fs-tip'), avgR: null, dayR: null,
    };
    pn.avgR = resampleAll(avg, pn);                      // June-average fields on this map's grid (computed once)

    // pointer events: coalesced to one update per frame
    let pending = null;
    hover.addEventListener('pointermove', ev => {
      const r = hover.getBoundingClientRect();
      pending = { pn, cx: ev.clientX - r.left, cy: ev.clientY - r.top, rw: r.width, rh: r.height };
      scheduleHover();
    });
    hover.addEventListener('pointerleave', () => { pending = null; state.hover = null; pn.tip.hidden = true; drawRing(null); });
    hover.addEventListener('click', ev => {
      const r = hover.getBoundingClientRect();
      const x = (ev.clientX - r.left) * (pn.W / r.width);
      const y = (ev.clientY - r.top) * (pn.H / r.height);
      let nearest = null, best = Infinity;
      for (const place of COASTAL_PLACES) {
        const b = pn.cityBounds[place.name];
        const [cx, cy] = toScreen(pn, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
        const dist = Math.hypot(x - cx, y - cy);
        if (dist < best) { best = dist; nearest = place.name; }
      }
      if (nearest && best < 24) zoomToCity(nearest);
    });
    pn.takePending = () => { const p = pending; pending = null; return p; };
    return pn;
  }

  // ---------- sampling & first-sun calculation ----------
  // Bilinear-resample one satellite field onto a panel's cell grid. Done once per field (not per
  // slider tick), so changing the cutoff only has to scan 12 numbers per cell.
  function resample(field, pn) {
    const { n, i0, j0, tx, ty, ok } = pn, nl = grid.nLon, out = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      if (!ok[k]) { out[k] = NaN; continue; }
      const p = i0[k] * nl + j0[k], a = tx[k], b = ty[k];
      const w00 = (1 - a) * (1 - b), w10 = a * (1 - b), w01 = (1 - a) * b, w11 = a * b;
      const v00 = field[p], v10 = field[p + 1], v01 = field[p + nl], v11 = field[p + nl + 1];
      let s = 0, ws = 0;
      if (v00 === v00) { s += v00 * w00; ws += w00; }
      if (v10 === v10) { s += v10 * w10; ws += w10; }
      if (v01 === v01) { s += v01 * w01; ws += w01; }
      if (v11 === v11) { s += v11 * w11; ws += w11; }
      out[k] = ws > 0.25 ? s / ws : NaN;
    }
    return out;
  }
  function resampleAll(fields, pn) { return fields.map(f => resample(f, pn)); }

  // First time (in fractional hours) the cloud chance drops to the threshold, or NaN if it never does.
  function firstSun(rs, thr, k) {
    let prev = NaN, prevH = -1, hasData = false;
    for (let h = sunriseIdx; h < nH; h++) {
      const v = rs[h][k];
      if (v === v) hasData = true;
      if (v === v && v <= thr) {
        if (h === sunriseIdx || prev !== prev) return hours[h];
        const t = (prev - thr) / (prev - v);
        return hours[prevH] + t * (hours[h] - hours[prevH]);
      }
      if (v === v) { prev = v; prevH = h; }
    }
    return hasData ? Infinity : NaN;
  }

  // Cache each coastal cell's first threshold-crossing time separately for every
  // June day. The city comparison summarizes the median crossing time for each day.
  const juneCityFirstCrossings = Object.fromEntries(
    COASTAL_PLACES.map(place => [place.name, []])
  );
  for (let d = 0; d < nDays; d++) {
    const dailyFields = hours.map(h => {
      const frame = getFrame(d, hours.indexOf(h));
      const field = new Float32Array(nPix);
      for (let p = 0; p < nPix; p++) field[p] = frame[p] === 255 ? NaN : frame[p];
      return field;
    });
    for (const place of COASTAL_PLACES) {
      const cells = panels[0].cityCells[place.name];
      const crossings = new Float32Array(cells.length);
      for (let i = 0; i < cells.length; i++) crossings[i] = firstSun(dailyFields, 0.5, cells[i]);
      juneCityFirstCrossings[place.name].push(crossings);
    }
  }

  // A city's daily "first sun" is the median first-crossing time across its
  // valid coastal grid cells. The June summary averages those daily medians.
  // Infinity is retained: it means at least half the valid cells had not
  // crossed the threshold by the final scan, so it must not be averaged away.
  function medianCrossing(crossings) {
    const values = Array.from(crossings).filter(v => !Number.isNaN(v)).sort((a, b) => a - b);
    if (!values.length) return NaN;
    const mid = Math.floor(values.length / 2);
    if (values.length % 2) return values[mid];
    const a = values[mid - 1], b = values[mid];
    return Number.isFinite(a) && Number.isFinite(b) ? (a + b) / 2 : Infinity;
  }

  const dailyCityMedianTimes = Object.fromEntries(
    COASTAL_PLACES.map(place => [
      place.name,
      juneCityFirstCrossings[place.name].map(medianCrossing)
    ])
  );

  function getCityTiming(city) {
    const daily = dailyCityMedianTimes[city] || [];
    if (state.mode === 'day') {
      return {
        time: daily[state.day] ?? NaN, observedDays: Number.isFinite(daily[state.day]) ? 1 : 0,
        afterNoonDays: daily[state.day] === Infinity ? 1 : 0, noDataDays: Number.isNaN(daily[state.day]) ? 1 : 0
      };
    }
    const observed = daily.filter(Number.isFinite);
    const afterNoonDays = daily.filter(v => v === Infinity).length;
    return {
      time: observed.length ? observed.reduce((sum, v) => sum + v, 0) / observed.length
        : (afterNoonDays ? Infinity : NaN),
      observedDays: observed.length,
      afterNoonDays,
      noDataDays: daily.filter(v => Number.isNaN(v)).length
    };
  }


  // ---------- which fields to use ----------
  const currentFields = pn => state.mode === 'avg' ? { rs: pn.avgR, raw: avg, thr: state.thr } : { rs: pn.dayR, raw: dayField, thr: 0.5 };

  // ---------- render ----------
  // Data changed (mode or day): recompute each map cell's estimated first-sun time.
  function renderPanel(pn) {
    computeVals(pn);
    if (pn.detail) computeVals(pn.detail);
    colorize(pn);
    renderCityChart(pn);
  }

  // First-sun time for every cell of a layer (the base map, or the sharp layer built after a zoom).
  function computeVals(layer) {
    const { rs, thr } = currentFields(layer);
    const { n, vals, ok } = layer;
    for (let k = 0; k < n; k++) vals[k] = ok[k] ? firstSun(rs, thr, k) : NaN;
  }

  // Time slider moved: recolor the layer(s) and repaint.
  function colorize(pn) {
    paintField(pn);
    if (pn.detail) paintField(pn.detail);
    paintPanel(pn);
  }
  function paintField(layer) {
    const { n, vals, px32, ok } = layer, t = state.t + 1e-9;
    for (let k = 0; k < n; k++) {
      if (!ok[k]) { px32[k] = C_NO_DATA; continue; }
      const v = vals[k];
      if (v !== v) {
        px32[k] = C_NO_DATA;
      } else if (v > t) {
        px32[k] = C_NO_SUN;
      } else {
        // Color encodes elapsed time since threshold crossing, not cloud amount.
        const progress = Math.max(0, Math.min(1, (t - v) / 6));
        const r = Math.round(SUN_START[0] + (SUN_END[0] - SUN_START[0]) * progress);
        const g = Math.round(SUN_START[1] + (SUN_END[1] - SUN_START[1]) * progress);
        const b = Math.round(SUN_START[2] + (SUN_END[2] - SUN_START[2]) * progress);
        px32[k] = (255 << 24 | b << 16 | g << 8 | r) >>> 0;
      }
    }
    layer.fctx.putImageData(layer.imgData, 0, 0);
  }
  function colorizeAll() {
    panels.forEach(colorize);
    if (state.hover) showTipAtHover();
  }

  // ---------- view transform (zoom) ----------
  // view = { cx, cy, z }: the map point at the center of the canvas and the zoom factor.
  function viewXf(pn) {
    const { cx, cy, z } = pn.view;
    return { z, tx: pn.W / 2 - z * cx, ty: pn.H / 2 - z * cy };
  }
  function toScreen(pn, x, y) { const v = viewXf(pn); return [x * v.z + v.tx, y * v.z + v.ty]; }
  function toMap(pn, x, y) { const v = viewXf(pn); return [(x - v.tx) / v.z, (y - v.ty) / v.z]; }

  // Repaints the map: colors (base layer, or the sharp layer once a zoom has settled), then vectors.
  function paintPanel(pn) {
    const { ctx, W, H, fw, fh } = pn;
    const { z, tx, ty } = viewXf(pn), det = pn.detail;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    if (!det || det.alpha < 1) {
      ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * tx, dpr * ty);
      ctx.drawImage(pn.fieldCanvas, 0, 0, fw, fh, 0, 0, fw * S, fh * S);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    if (det && det.alpha > 0) {                          // built for exactly this view, so no transform
      ctx.globalAlpha = det.alpha;
      ctx.drawImage(det.fieldCanvas, 0, 0, det.fw, det.fh, 0, 0, det.fw * det.Sd, det.fh * det.Sd);
      ctx.globalAlpha = 1;
    }
    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * tx, dpr * ty);
    const cd = pn.coastDetail, f = Math.max(0, Math.min(1, (z - 1.6) / 1.4));   // 0 at full view, 1 once zoomed
    ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(16,20,32,.85)';
    if (cd && f > 0) {                                   // gently tint open water so land reads as land
      ctx.globalAlpha = 0.7 * f; ctx.fillStyle = '#bcd6ea'; ctx.fill(cd.water, 'evenodd');
    }
    if (pn.coastPath && (!cd || f < 1)) {                // overview outline fades out as the detailed one fades in
      ctx.globalAlpha = cd ? 1 - f : 1; ctx.lineWidth = 1.1 / z; ctx.stroke(pn.coastPath);
    }
    if (cd && f > 0) {
      ctx.globalAlpha = f; ctx.lineWidth = 1.3 / z; ctx.stroke(cd.coast);
      ctx.setLineDash([7 / z, 4 / z]); ctx.lineWidth = 1 / z; ctx.stroke(cd.border); ctx.setLineDash([]);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ---------- sharper data layer + finer coastline for the zoomed view ----------
  // The base layer is sampled at 2 px per cell for the whole state, so zooming in only magnifies it.
  // Once a zoom settles, rebuild the cells for just this view (same bilinear sampling, same first-sun
  // rule) so the sun boundary is a crisp edge instead of a smear.
  function makeSampler(projection, W, H, Sd) {
    const fw = Math.ceil(W / Sd), fh = Math.ceil(H / Sd), n = fw * fh;
    const i0 = new Int32Array(n), j0 = new Int32Array(n), tx = new Float32Array(n), ty = new Float32Array(n), ok = new Uint8Array(n);
    for (let sy = 0; sy < fh; sy++) for (let sx = 0; sx < fw; sx++) {
      const k = sy * fw + sx;
      const [lon, lat] = projection.invert([(sx + 0.5) * Sd, (sy + 0.5) * Sd]);
      const gx = (lon - grid.lon0) / grid.dlon - 0.5, gy = (lat - grid.lat0) / grid.dlat - 0.5;
      const ii = Math.floor(gy), jj = Math.floor(gx);
      if (ii < 0 || jj < 0 || ii >= grid.nLat - 1 || jj >= grid.nLon - 1) continue;
      i0[k] = ii; j0[k] = jj; tx[k] = gx - jj; ty[k] = gy - ii; ok[k] = 1;
    }
    return { fw, fh, n, i0, j0, tx, ty, ok };
  }
  function buildDetail(pn) {
    const base = pn.projection, { z, tx, ty } = viewXf(pn), [bx, by] = base.translate();
    // Same Mercator, scaled and shifted to match what is on screen right now.
    const proj = d3.geoMercator().center(base.center()).rotate(base.rotate())
      .scale(base.scale() * z).translate([bx * z + tx, by * z + ty]);
    const samp = makeSampler(proj, pn.W, pn.H, DETAIL_S);
    const c = document.createElement('canvas'); c.width = samp.fw; c.height = samp.fh;
    const fctx = c.getContext('2d'), imgData = fctx.createImageData(samp.fw, samp.fh);
    const det = {
      ...samp, Sd: DETAIL_S, fieldCanvas: c, fctx, imgData, px32: new Uint32Array(imgData.data.buffer),
      vals: new Float32Array(samp.n), avgR: resampleAll(avg, samp), dayR: dayField ? resampleAll(dayField, samp) : null, alpha: 0,
    };
    computeVals(det); paintField(det);
    return det;
  }
  function addDetail(pn) {
    if (!state.zoomCity) return;
    const det = pn.detail = buildDetail(pn);
    const t0 = performance.now(), dur = reduceMotion ? 0 : 350;
    const fade = now => {
      if (pn.detail !== det) return;                      // a new flight started; drop this layer
      det.alpha = dur ? Math.min(1, (now - t0) / dur) : 1;
      paintPanel(pn);
      if (det.alpha < 1) requestAnimationFrame(fade);
    };
    requestAnimationFrame(fade);
  }

  // Finer coastline (land polygons, shoreline, Mexico border) supplied by the page; see opts.coastDetail.
  function setCoastDetail(pn, geo) {
    const path = (rings, closed) => {
      const p = new Path2D();
      for (const ring of rings) {
        ring.forEach((c, i) => { const [x, y] = pn.projection(c); if (i) p.lineTo(x, y); else p.moveTo(x, y); });
        if (closed) p.closePath();
      }
      return p;
    };
    const land = path(geo.land.coordinates.flat(), true);
    const water = new Path2D(); water.rect(-5000, -5000, 10000, 10000); water.addPath(land);
    pn.coastDetail = {
      water, coast: path(geo.coast.coordinates, false), border: path([geo.border.coordinates], false),
    };
    paintPanel(pn);
  }

  // City selection and pointer hover share a transparent overlay. The cloud
  // raster itself is not redrawn when someone explores the comparison chart.
  function drawRing(h) {
    const pn = panels[0], hctx = pn.hctx, v = viewXf(pn);
    const sp = (x, y) => [x * v.z + v.tx, y * v.z + v.ty];
    hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hctx.clearRect(0, 0, pn.W, pn.H);
    const active = state.hoverCity || state.selectedCity;
    const zoomedIn = v.z > 2;
    // Numbered markers connect the geographic overview to the ranked city plot.
    COASTAL_PLACES.forEach((place, index) => {
      const b = pn.cityBounds[place.name];
      const [cx, cy] = sp((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
      if (cx < -12 || cx > pn.W + 12 || cy < -12 || cy > pn.H + 12) return;
      const isActive = active === place.name;
      if (zoomedIn && state.zoomCity === place.name) return;   // the outline and label replace the dot
      hctx.beginPath(); hctx.arc(cx, cy, isActive ? 9 : 7, 0, Math.PI * 2);
      hctx.fillStyle = isActive ? '#6f4b91' : '#fff'; hctx.fill();
      hctx.strokeStyle = isActive ? '#fff' : '#34404a'; hctx.lineWidth = isActive ? 2 : 1.5; hctx.stroke();
      hctx.fillStyle = isActive ? '#fff' : '#26323b';
      hctx.font = '700 8px system-ui, sans-serif';
      hctx.textAlign = 'center'; hctx.textBaseline = 'middle';
      hctx.fillText(String(index + 1), cx, cy + .3);
    });
    if (active && pn.cityBounds[active]) {
      const b = pn.cityBounds[active];
      const [ax, ay] = sp(b.x0, b.y0), [bx, by] = sp(b.x1, b.y1);
      const rx = Math.min(ax, bx) - 3, ry = Math.min(ay, by) - 3;
      const rw = Math.abs(bx - ax) + 6, rh = Math.abs(by - ay) + 6;
      hctx.fillStyle = 'rgba(111, 75, 145, .14)';
      hctx.fillRect(rx, ry, rw, rh);
      hctx.setLineDash([5, 3]);
      hctx.strokeStyle = '#6f4b91'; hctx.lineWidth = 2.5;
      hctx.strokeRect(rx, ry, rw, rh);
      hctx.setLineDash([]);
      if (zoomedIn && state.zoomCity === active) {              // name tag on the measurement box
        const label = `${COASTAL_PLACES.findIndex(p => p.name === active) + 1}. ${active}`;
        hctx.font = '700 12px system-ui, sans-serif';
        const tw = hctx.measureText(label).width + 16;
        const lx = Math.max(4, Math.min(rx, pn.W - tw - 4));
        const ly = ry - 26 < 4 ? ry + 4 : ry - 26;
        hctx.fillStyle = '#6f4b91'; hctx.fillRect(lx, ly, tw, 22);
        hctx.fillStyle = '#fff'; hctx.textAlign = 'left'; hctx.textBaseline = 'middle';
        hctx.fillText(label, lx + 8, ly + 11.5);
      }
    }
    drawSpots(hctx, pn, sp, v);
    if (h && h.pn === pn) {
      hctx.beginPath(); hctx.arc(h.x, h.y, 6, 0, Math.PI * 2);
      hctx.strokeStyle = '#fff'; hctx.lineWidth = 3.5; hctx.stroke();
      hctx.strokeStyle = '#101420'; hctx.lineWidth = 1.5; hctx.stroke();
    }
  }
  // Labeled neighborhood / landmark dots, fading in as the map zooms. Labels that would collide are skipped
  // (the zoomed city's own spots win), but the dot stays hoverable.
  const spotAlpha = z => Math.max(0, Math.min(1, (z - 2.5) / 1.5));
  function spotList(pn) {
    return pn.spots || (pn.spots = Object.entries(LOCAL_SPOTS).flatMap(([city, list]) =>
      list.map(([name, lat, lon]) => { const [x, y] = pn.projection([lon, lat]); return { city, name, x, y }; })));
  }
  function drawSpots(hctx, pn, sp, v) {
    const a = spotAlpha(v.z); if (a <= 0) return;
    hctx.save(); hctx.globalAlpha = a;
    hctx.font = '600 11px system-ui, sans-serif'; hctx.textBaseline = 'middle'; hctx.lineJoin = 'round';
    const placed = [];
    const list = spotList(pn).slice().sort((p, q) => (q.city === state.zoomCity) - (p.city === state.zoomCity));
    for (const s of list) {
      const [x, y] = sp(s.x, s.y);
      if (x < 8 || x > pn.W - 8 || y < 8 || y > pn.H - 8) continue;
      const tw = hctx.measureText(s.name).width;
      const onRight = x + 10 + tw < pn.W - 4;
      const box = onRight ? [x + 6, y - 8, tw + 6, 16] : [x - 12 - tw, y - 8, tw + 6, 16];
      const clash = placed.some(r => box[0] < r[0] + r[2] && box[0] + box[2] > r[0] && box[1] < r[1] + r[3] && box[1] + box[3] > r[1]);
      hctx.beginPath(); hctx.arc(x, y, 3.5, 0, Math.PI * 2);
      hctx.fillStyle = '#26323b'; hctx.fill(); hctx.strokeStyle = '#fff'; hctx.lineWidth = 1.5; hctx.stroke();
      if (clash) continue;
      placed.push(box);
      hctx.textAlign = onRight ? 'left' : 'right';
      const tx0 = onRight ? x + 9 : x - 9;
      hctx.strokeStyle = 'rgba(255,255,255,.92)'; hctx.lineWidth = 3.5; hctx.strokeText(s.name, tx0, y + .5);
      hctx.fillStyle = '#26323b'; hctx.fillText(s.name, tx0, y + .5);
    }
    hctx.restore();
  }
  function spotAt(pn, sx, sy) {
    if (spotAlpha(pn.view.z) < 0.6) return null;
    let best = null, bd = 10;
    for (const s of spotList(pn)) {
      const [x, y] = toScreen(pn, s.x, s.y), d = Math.hypot(sx - x, sy - y);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  }
  function highlightCity(city) {
    state.hoverCity = city;
    drawRing(state.hover && state.hover.pn === panels[0] ? state.hover : null);
  }

  // Chart rows: select / deselect a city. If the map is already zoomed, it follows the selection.
  function selectCity(city) {
    if (state.zoomCity) {
      if (state.selectedCity === city) resetZoom(); else zoomToCity(city);
      return;
    }
    state.selectedCity = state.selectedCity === city ? null : city;
    state.hoverCity = null;
    drawRing(state.hover && state.hover.pn === panels[0] ? state.hover : null);
    renderCityChart(panels[0]);
  }

  // ---------- smooth zoom ----------
  // d3.interpolateZoom glides along a "fly" path: when the target is far away it pulls back a little
  // before zooming in, which reads as one continuous camera move.
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let zoomRaf = 0;
  function flyTo(target, onDone) {
    const pn = panels[0], v = pn.view;
    cancelAnimationFrame(zoomRaf);
    pn.detail = null;
    const interp = d3.interpolateZoom([v.cx, v.cy, pn.W / v.z], [target.cx, target.cy, pn.W / target.z]);
    const dur = reduceMotion ? 0 : Math.max(ZOOM_MS[0], Math.min(ZOOM_MS[1], interp.duration));
    const t0 = performance.now();
    state.animating = true;
    const step = now => {
      const p = dur ? Math.min(1, (now - t0) / dur) : 1;
      const [cx, cy, w] = interp(d3.easeCubicInOut(p));
      v.cx = cx; v.cy = cy; v.z = pn.W / w;
      paintPanel(pn); drawRing(null);
      if (p < 1) zoomRaf = requestAnimationFrame(step);
      else { state.animating = false; onDone?.(); }
    };
    zoomRaf = requestAnimationFrame(step);
  }
  function clearHover() {
    state.hover = null;
    for (const pn of panels) pn.tip.hidden = true;
  }
  function updateZoomUI() {
    const pn = panels[0], fig = pn.canvas.closest('.fs-panel');
    fig.querySelector('.fs-reset').hidden = !state.zoomCity;
    fig.querySelector('.fs-city').textContent = state.zoomCity || pn.view0Name;
    fig.querySelector('.fs-sub').textContent = state.zoomCity ? 'Dashed box = measurement area' : '';
  }
  function zoomToCity(city) {
    const pn = panels[0], b = pn.cityBounds[city];
    if (!b || (state.zoomCity === city && state.selectedCity === city)) return;
    const bw = Math.abs(b.x1 - b.x0), bh = Math.abs(b.y1 - b.y0);
    const z = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, pn.W / (bw * CITY_PAD), pn.H / (bh * CITY_PAD)));
    state.zoomCity = city; state.selectedCity = city; state.hoverCity = null;
    clearHover(); updateZoomUI(); renderCityChart(pn);
    flyTo({ cx: (b.x0 + b.x1) / 2, cy: (b.y0 + b.y1) / 2, z }, () => addDetail(pn));
  }
  function resetZoom() {
    if (!state.zoomCity) return;
    const pn = panels[0];
    state.zoomCity = null; state.hoverCity = null;
    clearHover(); updateZoomUI();
    flyTo({ cx: pn.W / 2, cy: pn.H / 2, z: 1 });
  }

  function showTip(pn, k, cx, cy, label) {
    const v = pn.vals[k], t = state.t + 1e-9;
    pn.tip.hidden = false;
    const status = v !== v
      ? 'No usable satellite data'
      : v === Infinity
        ? 'No first sun detected by noon'
        : v <= t
          ? `Estimated first sun: ${fmtCityTime(v, hMin)} · ${fmtDur((t - v) * 60)} elapsed`
          : `Estimated first sun: ${fmtCityTime(v, hMin)}`;
    pn.tip.textContent = (label ? `${label} · ` : '') + status + (pn.land[k] ? '' : ' · open water');
    const wrap = pn.tip.parentElement;
    const tipW = Math.min(250, wrap.clientWidth - 12);
    pn.tip.style.maxWidth = `${tipW}px`;
    pn.tip.style.whiteSpace = 'normal';
    const tipH = pn.tip.offsetHeight || 48;
    const placeLeft = cx > wrap.clientWidth * 0.58;
    const placeAbove = cy > wrap.clientHeight * 0.52;
    let left = placeLeft ? cx - tipW - 14 : cx + 14;
    let top = placeAbove ? cy - tipH - 14 : cy + 14;
    left = Math.max(6, Math.min(left, wrap.clientWidth - tipW - 6));
    top = Math.max(6, Math.min(top, wrap.clientHeight - tipH - 6));
    pn.tip.style.left = `${left}px`;
    pn.tip.style.top = `${top}px`;
  }
  function showTipAtHover() {                                   // refresh the tooltip text when time or data changes under a still pointer
    const h = state.hover; if (!h) return;
    showTip(h.pn, h.k, h.x * (h.pn.canvas.clientWidth / h.pn.W), h.y * (h.pn.canvas.clientHeight / h.pn.H), h.spot?.name);
  }

  function drawLegend() {
    const el = root.querySelector('.fs-legend');
    el.innerHTML = `
      <div class="fs-legend-title">What the map colors mean</div>
      <div class="fs-keys">
        <span class="fs-key-item"><i class="fs-sw" style="background:rgb(${NO_SUN})"></i><span><strong>Gray:</strong> not yet at 50% cloud cover or less</span></span>
        <span class="fs-key-item"><i class="fs-sw fs-sun-gradient"></i><span><strong>Yellow → orange:</strong> more recent → earlier first sun</span></span>
        <span class="fs-key-item"><i class="fs-sw" style="background:rgb(${NO_DATA})"></i><span><strong>Very light gray:</strong> no usable data</span></span>
      </div>
      <span class="fs-key-item"><i class="fs-city-dot-key"></i><span>coastal location marker</span></span>
      <p class="fs-legend-explain">Colors indicate time since clearing, not sunshine intensity.</p>`;
  }

  // ---------- takeaway and ranked first-clearing-time comparison ----------
  function writeTakeaway() {
    const el = root.querySelector('.fs-takeaway');
    const values = COASTAL_PLACES.map((place, index) => ({
      name: place.name, index: index + 1, ...getCityTiming(place.name)
    })).filter(d => Number.isFinite(d.time)).sort((a, b) => a.time - b.time);
    if (!values.length) {
      el.textContent = 'No estimated first sun by noon for these locations.';
      return;
    }
    const early = values[0], late = values[values.length - 1];
    const gap = fmtDur((late.time - early.time) * 60);
    const when = state.mode === 'avg' ? 'Across June' : `On ${fmtDay(state.day)}`;
    const earliest = values
      .filter(d => fmtTime(d.time) === fmtTime(early.time))
      .map(d => d.name)
      .join(' and ');

    const earlyTime = Number.isFinite(early.time) && fmtTime(early.time) === fmtTime(hMin) ? `by ${fmtTime(hMin)}` : `around ${fmtTime(early.time)}`;
    const tied = fmtTime(early.time) === fmtTime(late.time);
    el.textContent = `${when}, ${earliest} ${state.mode === 'avg' ? 'typically saw' : 'saw'} the first sun ${earlyTime}${tied ? '' : `, about ${gap} before ${late.name}`}.`;
  }


  function renderCityChart(pn) {
    const host = root.querySelector('.fs-city-chart');
    const summary = root.querySelector('.fs-city-summary');

    if (!host) return;

    const data = COASTAL_PLACES.map((place, index) => ({
      name: place.name,
      index: index + 1,
      ...getCityTiming(place.name)
    })).sort((a, b) => {
      const av = Number.isFinite(a.time) ? a.time : Infinity;
      const bv = Number.isFinite(b.time) ? b.time : Infinity;

      return av - bv || a.name.localeCompare(b.name);
    });

    // The comparison depends on the date and mode,
    // not the map's animation time.
    const signature = [
      state.mode,
      state.day,
      state.selectedCity || '',
      ...data.map(d => `${d.name}:${d.time}`)
    ].join('|');

    if (pn.chartSignature === signature) return;
    pn.chartSignature = signature;

    const width = 560;
    const margin = {
      top: 36,
      right: 112,
      bottom: 42,
      left: 180
    };

    const rowH = 42;
    const height =
      margin.top + data.length * rowH + margin.bottom;

    const finiteTimes = data
      .filter(d => Number.isFinite(d.time))
      .map(d => d.time);

    // Use a tighter time scale when the results are
    // clustered, while keeping 6 AM as the baseline.
    const latest = finiteTimes.length
      ? Math.max(...finiteTimes)
      : hMax;

    const axisMax = Math.min(
      hMax,
      Math.max(hMin + 1, Math.ceil(latest * 2) / 2)
    );

    const x = d3.scaleLinear()
      .domain([hMin, axisMax])
      .range([margin.left, width - margin.right]);

    const svg = d3.select(host)
      .html('')
      .append('svg')
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('role', 'group')
      .attr(
        'aria-label',
        'Ranked coastal cities by time of first sun'
      );

    // Column headings
    svg.append('text')
      .attr('x', 8)
      .attr('y', 15)
      .attr('fill', '#666')
      .attr('font-size', 11)
      .attr('font-weight', 600)
      .text('LOCATION');

    svg.append('text')
      .attr('x', width - margin.right + 8)
      .attr('y', 15)
      .attr('fill', '#666')
      .attr('font-size', 11)
      .attr('font-weight', 600)
      .text('FIRST SUN');

    const tickStep = axisMax - hMin <= 2 ? 0.5 : 1;

    const ticks = d3.range(
      hMin,
      axisMax + 0.001,
      tickStep
    );

    // Light vertical gridlines
    svg.append('g')
      .selectAll('line')
      .data(ticks)
      .join('line')
      .attr('x1', d => x(d))
      .attr('x2', d => x(d))
      .attr('y1', margin.top)
      .attr('y2', margin.top + data.length * rowH)
      .attr('stroke', '#e5e3de')
      .attr('stroke-dasharray', '2 4');

    const rows = svg.selectAll('g.fs-city-row')
      .data(data, d => d.name)
      .join('g')
      .attr('class', 'fs-city-row')
      .attr(
        'transform',
        (d, i) => `translate(0,${margin.top + i * rowH})`
      )
      .attr('tabindex', 0)
      .attr('role', 'button')
      .attr(
        'aria-pressed',
        d => String(state.selectedCity === d.name)
      )
      .attr(
        'aria-label',
        d => `Select ${d.name}`
      )
      .on('mouseenter', (event, d) => {
        highlightCity(d.name);
      })
      .on('mouseleave', () => {
        highlightCity(null);
      })
      .on('focus', (event, d) => {
        highlightCity(d.name);
      })
      .on('blur', () => {
        highlightCity(null);
      })
      .on('click', (event, d) => {
        selectCity(d.name);
      })
      .on('keydown', (event, d) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          selectCity(d.name);
        }
      });

    rows.append('rect')
      .attr('class', 'fs-city-row-bg')
      .attr('x', 0)
      .attr('y', 2)
      .attr('width', width)
      .attr('height', rowH - 4)
      .attr('rx', 5)
      .attr('fill', d =>
        state.selectedCity === d.name
          ? '#eee8f4'
          : 'transparent'
      );

    // City numbers match the markers on the map.
    rows.append('text')
      .attr('class', 'fs-city-label')
      .attr('x', 8)
      .attr('y', rowH / 2 + 5)
      .attr('text-anchor', 'start')
      .text(d => `${d.index}. ${d.name}`);

    // Horizontal guides
    rows.append('line')
      .attr('x1', x(hMin))
      .attr('x2', x(axisMax))
      .attr('y1', rowH / 2)
      .attr('y2', rowH / 2)
      .attr('stroke', '#e6e3de')
      .attr('stroke-width', 1);

    // Time-position dots
    rows.filter(d => Number.isFinite(d.time))
      .append('circle')
      .attr('cx', d => x(d.time))
      .attr('cy', rowH / 2)
      .attr('r', d =>
        state.selectedCity === d.name ? 7 : 5.5
      )
      .attr('fill', d =>
        state.selectedCity === d.name
          ? '#6f4b91'
          : '#d18a32'
      )
      .attr('stroke', '#fff')
      .attr('stroke-width', 1.5);

    // Exact clearing times
    rows.append('text')
      .attr('class', 'fs-city-time')
      .attr('x', width - margin.right + 8)
      .attr('y', rowH / 2 + 1)
      .text(d =>
        Number.isFinite(d.time)
          ? fmtTime(d.time)
          : d.time === Infinity
            ? 'Not by noon'
            : 'No data'
      );

    if (state.mode === 'avg') {
      rows.append('text')
        .attr('class', 'fs-city-count')
        .attr('x', width - margin.right + 8)
        .attr('y', rowH / 2 + 14)
        .text(d => `${d.observedDays}/${nDays} by noon`);
    }

    const axis = d3.axisBottom(x)
      .tickValues(ticks)
      .tickFormat(d => fmtTime(d))
      .tickSize(4);

    svg.append('g')
      .attr('class', 'fs-city-axis')
      .attr(
        'transform',
        `translate(0,${margin.top + data.length * rowH})`
      )
      .call(axis);

    svg.append('text')
      .attr('class', 'fs-city-axis-title')
      .attr(
        'x',
        (margin.left + width - margin.right) / 2
      )
      .attr('y', height - 4)
      .attr('text-anchor', 'middle')
      .text('Time of first sun');

    // Useful city information without a second map.
    if (summary) {
      const selected = data.find(
        d => d.name === state.selectedCity
      );

      if (!selected) {
        summary.textContent =
          'Select a city to see when the sun appeared.';
      } else {
        const time = Number.isFinite(selected.time)
          ? fmtTime(selected.time)
          : selected.time === Infinity
            ? 'Did not clear by noon'
            : 'Insufficient data';

        const coverage = state.mode === 'avg'
          ? `First sun by noon on ${selected.observedDays} of ${nDays} days; ${selected.afterNoonDays} not by noon, ${selected.noDataDays} without data.`
          : 'Estimated time of first sun on this day.';

        summary.innerHTML = `
        <strong>${selected.name} · ${time}</strong>
        ${coverage}
      `;
      }
    }
  }

  // ---------- update loops (each coalesced to at most once per animation frame) ----------
  let queued = false;
  function recompute() {                                      // data changed
    if (queued) return; queued = true;
    requestAnimationFrame(() => {
      queued = false;
      panels.forEach(renderPanel);
      writeTakeaway();
      if (state.hover) showTipAtHover();
    });
  }

  let hoverQueued = false;
  function scheduleHover() {
    if (hoverQueued) return; hoverQueued = true;
    requestAnimationFrame(() => {
      hoverQueued = false;
      for (const pn of panels) {
        const p = pn.takePending(); if (!p) continue;
        if (state.animating) continue;
        const x = p.cx * (pn.W / p.rw), y = p.cy * (pn.H / p.rh);
        const [mx, my] = toMap(pn, x, y);                  // screen point -> map point under the zoom
        const spot = spotAt(pn, x, y);                      // snap to a labeled spot when the pointer is on one
        const [qx, qy] = spot ? [spot.x, spot.y] : [mx, my];
        const col = Math.floor(qx / S), row = Math.floor(qy / S);
        if (col < 0 || row < 0 || col >= pn.fw || row >= pn.fh) continue;
        const k = row * pn.fw + col;
        if (!pn.ok[k]) continue;
        const changed = !state.hover || state.hover.pn !== pn || state.hover.k !== k;
        const [hx, hy] = spot ? toScreen(pn, spot.x, spot.y) : [x, y];
        state.hover = { pn, k, x: hx, y: hy, spot };
        drawRing(state.hover); showTip(pn, k, hx * (p.rw / pn.W), hy * (p.rh / pn.H), spot?.name);

      }
    });
  }

  // ---------- day data ----------
  function setDay(day) {
    dayField = hours.map((_, h) => {
      const f = getFrame(day, h), o = new Float32Array(nPix);
      for (let p = 0; p < nPix; p++) o[p] = f[p] === 255 ? NaN : f[p];
      return o;
    });
    for (const pn of panels) {
      pn.dayR = resampleAll(dayField, pn);
      if (pn.detail) pn.detail.dayR = resampleAll(dayField, pn.detail);
    }
  }
  // day changes re-decode 12 satellite frames, so quick clicks only do the work for the latest day
  let dayQueued = false;
  function scheduleDay() {
    if (dayQueued) return; dayQueued = true;
    requestAnimationFrame(() => {
      dayQueued = false;
      setDay(state.day); opts.onDayChange?.(state.day); recompute();
    });
  }

  // ---------- controls ----------
  const el = {
    play: root.querySelector('.fs-play'), readout: root.querySelector('.fs-readout'),
    scrub: root.querySelector('.fs-scrub'),
    prev: root.querySelector('.fs-prev'), next: root.querySelector('.fs-next'),
    pickMain: root.querySelector('.fs-pick-main'), pickText: root.querySelector('.fs-pick-text'),
    date: root.querySelector('.fs-date'),
  };
  const year = data.meta?.year ?? 2025, month = String(data.meta?.month ?? 6).padStart(2, '0');
  const dateStr = d => `${year}-${month}-${String(d + 1).padStart(2, '0')}`;
  const pickerDate = d => new Intl.DateTimeFormat('en-US', {
    weekday: 'short', month: 'short', day: 'numeric'
  }).format(new Date(Number(year), Number(month) - 1, d + 1));
  el.date.min = dateStr(0); el.date.max = dateStr(nDays - 1);

  // Updates everything that shows the current values (cheap, safe to call every frame).
  function refreshControls() {
    const isDay = state.mode === 'day';
    el.readout.textContent = fmtTime(state.t);
    el.scrub.style.setProperty('--fill', (((state.t - hMin) / (hMax - hMin)) * 100) + '%');
    el.pickText.textContent = isDay ? pickerDate(state.day) : 'Pick a date';
    el.pickMain.classList.toggle('is-set', isDay);
    el.date.value = dateStr(state.day);
    el.prev.disabled = isDay && state.day <= 0;
    el.next.disabled = isDay && state.day >= nDays - 1;
    root.querySelector(`input[name="fs-mode"][value="${state.mode}"]`).checked = true;
  }
  function setPlayIcon() {
    el.play.innerHTML = state.playing ? ICON_PAUSE : ICON_PLAY;
    el.play.setAttribute('aria-label', state.playing ? 'Pause' : 'Play the morning from sunrise to noon');
  }

  function setTime(t) {
    state.t = Math.max(hMin, Math.min(hMax, t));
    el.scrub.value = state.t;
    refreshControls(); colorizeAll();
  }
  function stopPlay() {
    state.playing = false; cancelAnimationFrame(playRaf); setPlayIcon();
  }
  function startPlay() {
    state.playing = true; setPlayIcon();
    if (state.t >= hMax - 1e-6) setTime(hMin);                 // replay from sunrise
    let last = null;
    const step = now => {
      if (!state.playing) return;
      if (last === null) last = now;
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      setTime(state.t + dt * playRate);
      if (state.t >= hMax - 1e-6) { stopPlay(); return; }      // stops at noon with the finished map
      playRaf = requestAnimationFrame(step);
    };
    playRaf = requestAnimationFrame(step);
  }
  function goDay(d) {                                         // jump to a day (switches to Single day mode)
    state.day = Math.max(0, Math.min(nDays - 1, d)); state.mode = 'day';
    refreshControls(); scheduleDay();
  }

  el.play.addEventListener('click', () => { state.playing ? stopPlay() : startPlay(); });
  el.scrub.addEventListener('input', () => { stopPlay(); setTime(+el.scrub.value); });
  root.querySelectorAll('input[name="fs-mode"]').forEach(r => r.addEventListener('change', e => {
    state.mode = e.target.value; refreshControls(); recompute();
  }));
  el.prev.addEventListener('click', () => goDay(state.day - 1));
  el.next.addEventListener('click', () => goDay(state.day + 1));
  el.date.addEventListener('click', () => { try { el.date.showPicker?.(); } catch (e) { /* older browsers open it natively */ } });
  el.date.addEventListener('change', () => {
    const d = parseInt(el.date.value.slice(8, 10), 10) - 1;
    if (Number.isFinite(d)) goDay(d);
  });

  panels[0].view0Name = VIEWS[0].name;
  panels[0].canvas.closest('.fs-panel').querySelector('.fs-reset').addEventListener('click', resetZoom);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && state.zoomCity) resetZoom(); });

  // Finer coastline. By default this looks for first-sun-coast.json in the same folder as this file, so
  // nothing needs to be passed in. To override: opts.coastDetail (parsed JSON) or opts.coastDetailUrl.
  let coastUrl = opts.coastDetailUrl;
  if (!coastUrl) { try { coastUrl = new URL('first-sun-coast.json', import.meta.url).href; } catch (e) { /* not an ES module */ } }
  if (opts.coastDetail) setCoastDetail(panels[0], opts.coastDetail);
  else if (coastUrl) {
    fetch(coastUrl).then(r => { if (!r.ok) throw new Error(`${r.status} for ${coastUrl}`); return r.json(); }).then(g => setCoastDetail(panels[0], g))
      .catch(err => console.warn('First-sun: could not load the detailed coastline; using the overview outline.', err));
  }

  drawLegend();
  panels.forEach(renderPanel);
  writeTakeaway();
  drawRing(null);
  refreshControls(); setPlayIcon();

  return {
    showDay(d) { goDay(d); },
    setTime,
    zoomToCity,
    resetZoom,
  };
}