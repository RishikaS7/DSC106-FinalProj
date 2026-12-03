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

// Gray = no sun yet. Sunny areas deepen from light yellow to golden orange
// according to how long sunlight has been present.
const SUN_START = [255, 225, 138];
const SUN_END = [225, 139, 43];
const NO_SUN = [181, 189, 201];
const NO_DATA = [238, 240, 244];

const PLAY_RATE = 0.75;                                   // hours of morning per second while playing (6 AM to noon takes 8 s)
const TIME_STEP = 0.25;                                   // slider step: 15 minutes

const ICON_PLAY = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>';
const ICON_PAUSE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z" fill="currentColor"/></svg>';
const ICON_CAL = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>';
const ICON_PREV = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 6l-6 6 6 6"/></svg>';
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
  const state = { mode: 'avg', thr: 0.5, day: opts.startDay ?? 13, t: hMax, hover: null, hoverCity: null, selectedCity: null, playing: false };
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
      <div class="fs-canvas-wrap"><canvas class="fs-data"></canvas><canvas class="fs-hover"></canvas><div class="fs-tip" hidden></div></div>`;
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

    // Draw the California outline and the exact city measurement boxes from Part 1.
    const staticLayer = document.createElement('canvas'); staticLayer.width = canvas.width; staticLayer.height = canvas.height;
    {
      const sctx = staticLayer.getContext('2d'); sctx.scale(dpr, dpr);
      if (opts.basemap) {
        sctx.beginPath(); d3.geoPath(projection, sctx)(opts.basemap);
        sctx.strokeStyle = 'rgba(16,20,32,.85)'; sctx.lineWidth = 1.1; sctx.stroke();
      }
    }

    const fieldCanvas = document.createElement('canvas'); fieldCanvas.width = fw; fieldCanvas.height = fh;
    const fctx = fieldCanvas.getContext('2d');
    const imgData = fctx.createImageData(fw, fh);

    const pn = {
      view, W, H, fw, fh, n, projection, canvas, ctx, hover, hctx, i0, j0, tx, ty, ok, land,
      cityCells: Object.fromEntries(COASTAL_PLACES.map(p => [p.name, Int32Array.from(cityCells[p.name])])),
      cityBounds, staticLayer, fieldCanvas, fctx, imgData, px32: new Uint32Array(imgData.data.buffer),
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
        const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
        const dist = Math.hypot(x - cx, y - cy);
        if (dist < best) { best = dist; nearest = place.name; }
      }
      if (nearest && best < 24) selectCity(nearest);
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
    const { rs, thr } = currentFields(pn);
    const { n, vals, ok } = pn;
    for (let k = 0; k < n; k++) {
      if (!ok[k]) { vals[k] = NaN; continue; }
      const v = firstSun(rs, thr, k);
      vals[k] = v;
    }

    colorize(pn);
    renderCityChart(pn);
  }

  // Time slider moved: map pixels and city shares update from the same first-sun estimates.
  function colorize(pn) {
    const { raw, thr } = currentFields(pn);
    const { n, vals, px32, ok } = pn, t = state.t + 1e-9;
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
    pn.fctx.putImageData(pn.imgData, 0, 0);

    paintPanel(pn);

  }
  function colorizeAll() {
    panels.forEach(colorize);
    if (state.hover) showTipAtHover();
  }

  // Repaints the map layer: colors, hour lines already reached, cached coastline.
  function paintPanel(pn) {
    const { ctx, W, H, fw, fh } = pn;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(pn.fieldCanvas, 0, 0, fw, fh, 0, 0, fw * S, fh * S);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(pn.staticLayer, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // City selection and pointer hover share a transparent overlay. The cloud
  // raster itself is not redrawn when someone explores the comparison chart.
  function drawRing(h) {
    const pn = panels[0], hctx = pn.hctx;
    hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hctx.clearRect(0, 0, pn.W, pn.H);
    const active = state.hoverCity || state.selectedCity;
    // Numbered markers connect the geographic overview to the ranked city plot.
    COASTAL_PLACES.forEach((place, index) => {
      const b = pn.cityBounds[place.name];
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      const isActive = active === place.name;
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
      hctx.fillStyle = 'rgba(111, 75, 145, .14)';
      hctx.fillRect(b.x0 - 3, b.y0 - 3, b.x1 - b.x0 + 6, b.y1 - b.y0 + 6);
      hctx.setLineDash([5, 3]);
      hctx.strokeStyle = '#6f4b91'; hctx.lineWidth = 2.5;
      hctx.strokeRect(b.x0 - 3, b.y0 - 3, b.x1 - b.x0 + 6, b.y1 - b.y0 + 6);
      hctx.setLineDash([]);
      const index = COASTAL_PLACES.findIndex(p => p.name === active);
      const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
      hctx.beginPath(); hctx.arc(cx, cy, 9, 0, Math.PI * 2);
      hctx.fillStyle = '#6f4b91'; hctx.fill(); hctx.strokeStyle = '#fff'; hctx.lineWidth = 2; hctx.stroke();
      hctx.fillStyle = '#fff'; hctx.font = '700 8px system-ui, sans-serif';
      hctx.textAlign = 'center'; hctx.textBaseline = 'middle'; hctx.fillText(String(index + 1), cx, cy + .3);
    }
    if (h && h.pn === pn) {
      hctx.beginPath(); hctx.arc(h.x, h.y, 6, 0, Math.PI * 2);
      hctx.strokeStyle = '#fff'; hctx.lineWidth = 3.5; hctx.stroke();
      hctx.strokeStyle = '#101420'; hctx.lineWidth = 1.5; hctx.stroke();
    }
  }
  function highlightCity(city) {
    state.hoverCity = city;
    drawRing(state.hover && state.hover.pn === panels[0] ? state.hover : null);
  }
  function selectCity(city) {
    state.selectedCity = state.selectedCity === city ? null : city;
    state.hoverCity = null;
    drawRing(state.hover && state.hover.pn === panels[0] ? state.hover : null);
    renderCityChart(panels[0]);
  }
  function showTip(pn, k, cx, cy) {
    const v = pn.vals[k], t = state.t + 1e-9;
    pn.tip.hidden = false;
    const status = v !== v
      ? 'No usable satellite data'
      : v === Infinity
        ? 'No first sun detected by noon'
        : v <= t
          ? `Estimated first sun: ${fmtCityTime(v, hMin)} · ${fmtDur((t - v) * 60)} elapsed`
          : `Estimated first sun: ${fmtCityTime(v, hMin)}`;
    pn.tip.textContent = status + (pn.land[k] ? '' : ' · open water');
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
    showTip(h.pn, h.k, h.x * (h.pn.canvas.clientWidth / h.pn.W), h.y * (h.pn.canvas.clientHeight / h.pn.H));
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
        const x = p.cx * (pn.W / p.rw), y = p.cy * (pn.H / p.rh);
        const k = Math.floor(y / S) * pn.fw + Math.floor(x / S);
        if (!(k >= 0 && k < pn.n) || !pn.ok[k]) continue;
        const changed = !state.hover || state.hover.pn !== pn || state.hover.k !== k;
        state.hover = { pn, k, x, y };
        drawRing(state.hover); showTip(pn, k, p.cx, p.cy);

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
    for (const pn of panels) pn.dayR = resampleAll(dayField, pn);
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

  drawLegend();
  panels.forEach(renderPanel);
  writeTakeaway();
  drawRing(null);
  refreshControls(); setPlayIcon();

  return {
    showDay(d) { goDay(d); },
    setTime,
  };
}