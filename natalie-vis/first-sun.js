// first-sun.js (v4)  ·  "When does the coast finally see the sun?"
// Requires d3 v7 loaded globally. Styles live in first-sun.css.
//
//   initFirstSun(rootElement, data, { basemap })
//   data     = { grid, hours, nDays, getFrame, meta }   (see first-sun-data.js)
//   basemap  = GeoJSON FeatureCollection of US states (topojson.feature(us, us.objects.states))
//
// How the map works: for every screen pixel we interpolate the satellite grid smoothly and find the
// time the sun first breaks through (cloud chance drops below the fixed 50% cutoff).
//
// Controls (same layout as the Part 1 map):
//   - play button, compact time readout and slider (6 AM to noon). Spots turn yellow once the sun
//     reaches them; the rest stay gray. Play sweeps the morning.
//   - "June average / Single day" toggle and a date picker with previous / next arrows.
//   - the cloud-chance cutoff is fixed at 50% to keep the interface focused.
//
// Performance: satellite fields are resampled onto each map's pixel grid once. Moving the time slider
// only recolors cached values. The coastline is cached, and hovering paints a tiny overlay canvas.

const VIEWS = [
  {
    id: 'sf', name: 'San Francisco', lat: [37.48, 38.00], lon: [-122.72, -122.18],
    box: { lat: [37.60, 37.90], lon: [-122.55, -122.35] }
  },
  {
    id: 'sd', name: 'San Diego', lat: [32.55, 33.10], lon: [-117.48, -116.92],
    box: { lat: [32.65, 33.00], lon: [-117.30, -117.10] }
  },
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

export function initFirstSun(root, data, opts = {}) {
  const { grid, hours, nDays, getFrame } = data;
  const nH = hours.length, nPix = grid.nLat * grid.nLon;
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
  const state = { mode: 'avg', thr: 0.5, day: opts.startDay ?? 13, t: hMax, hover: null, playing: false };
  let dayField = null;                                    // raw satellite frames for the chosen day
  let playRaf = 0;

  // ---------- DOM ----------
  root.classList.add('fs-root');
  root.innerHTML = `
    <div class="fs-controls">
      <div class="fs-player">
        <button type="button" class="fs-play" aria-label="Play the morning from sunrise to noon"></button>
        <output class="fs-readout" aria-live="off"></output>
        <input type="range" class="fs-scrub" min="${hMin}" max="${hMax}" step="${TIME_STEP}" value="${hMax}" aria-label="Time of morning">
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
    <div class="fs-maps"></div>
    <div class="fs-legend"></div>
    <p class="fs-note">Hours before sunrise (about 5:45 AM) are left out because the satellite is less reliable in the dark. The map is smoothed between satellite pixels (about 3 km each) for readability.</p>`;

  const mapsEl = root.querySelector('.fs-maps');
  const rootW = root.clientWidth || 940;
  // Two equal-width, equal-height city maps sit side by side.
  const W = Math.max(150, Math.min(680, Math.floor((rootW - 24) / 2)));

  // Use the taller projected city extent as the shared canvas height.
  // Each city's map is vertically centered within this common canvas.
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
      <figcaption>
        <span class="fs-city">${view.name}</span>
        <span class="fs-big">–</span>
        <span class="fs-sub">typical first sun on the coast</span>
        <span class="fs-now"></span>
      </figcaption>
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
    const [bx0, by1] = projection([view.box.lon[0], view.box.lat[0]]);
    const [bx1, by0] = projection([view.box.lon[1], view.box.lat[1]]);
    const boxCells = [];
    for (let sy = 0; sy < fh; sy++) for (let sx = 0; sx < fw; sx++) {
      const k = sy * fw + sx, x = (sx + 0.5) * S, y = (sy + 0.5) * S;
      const [lon, lat] = projection.invert([x, y]);
      const gx = (lon - grid.lon0) / grid.dlon - 0.5, gy = (lat - grid.lat0) / grid.dlat - 0.5;
      const ii = Math.floor(gy), jj = Math.floor(gx);
      if (ii < 0 || jj < 0 || ii >= grid.nLat - 1 || jj >= grid.nLon - 1) continue;
      i0[k] = ii; j0[k] = jj; tx[k] = gx - jj; ty[k] = gy - ii; ok[k] = 1;
      land[k] = isLand(x, y);
      if (land[k] && x >= bx0 && x <= bx1 && y >= by0 && y <= by1) boxCells.push(k);
    }

    // static overlay (coastline + measurement box): drawn once, then copied onto the map on every repaint
    const staticLayer = document.createElement('canvas'); staticLayer.width = canvas.width; staticLayer.height = canvas.height;
    {
      const sctx = staticLayer.getContext('2d'); sctx.scale(dpr, dpr);
      if (opts.basemap) {
        sctx.beginPath(); d3.geoPath(projection, sctx)(opts.basemap);
        sctx.strokeStyle = 'rgba(16,20,32,.85)'; sctx.lineWidth = 1.1; sctx.stroke();
      }
      sctx.setLineDash([5, 3]); sctx.strokeStyle = '#101420'; sctx.lineWidth = 1.4;
      sctx.strokeRect(bx0, by0, bx1 - bx0, by1 - by0);
    }

    const fieldCanvas = document.createElement('canvas'); fieldCanvas.width = fw; fieldCanvas.height = fh;
    const fctx = fieldCanvas.getContext('2d');
    const imgData = fctx.createImageData(fw, fh);

    const pn = {
      view, W, H, fw, fh, n, projection, canvas, ctx, hover, hctx, i0, j0, tx, ty, ok, land,
      boxCells: Int32Array.from(boxCells), staticLayer, fieldCanvas, fctx, imgData, px32: new Uint32Array(imgData.data.buffer),
      vals: new Float32Array(n),
      big: fig.querySelector('.fs-big'), sub: fig.querySelector('.fs-sub'), now: fig.querySelector('.fs-now'),
      tip: fig.querySelector('.fs-tip'), median: NaN, avgR: null, dayR: null,
    };
    pn.avgR = resampleAll(avg, pn);                      // June-average fields on this map's grid (computed once)

    // pointer events: coalesced to one update per frame
    let pending = null;
    hover.addEventListener('pointermove', ev => {
      const r = hover.getBoundingClientRect();
      pending = { pn, cx: ev.clientX - r.left, cy: ev.clientY - r.top, rw: r.width, rh: r.height };
      scheduleHover();
    });
    hover.addEventListener('pointerleave', () => { pending = null; state.hover = null; pn.tip.hidden = true; pn.hctx.clearRect(0, 0, pn.hover.width, pn.hover.height); });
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
    let prev = NaN, prevH = -1;
    for (let h = sunriseIdx; h < nH; h++) {
      const v = rs[h][k];
      if (v === v && v <= thr) {
        if (h === sunriseIdx || prev !== prev) return hours[h];
        const t = (prev - thr) / (prev - v);
        return hours[prevH] + t * (hours[h] - hours[prevH]);
      }
      if (v === v) { prev = v; prevH = h; }
    }
    return NaN;
  }

  // ---------- which fields to use ----------
  const currentFields = pn => state.mode === 'avg' ? { rs: pn.avgR, thr: state.thr } : { rs: pn.dayR, thr: 0.5 };

  // ---------- render ----------
  // Data changed (mode, day or cutoff): recompute every spot's first-sun time, the hour lines and the medians.
  function renderPanel(pn) {
    const { rs, thr } = currentFields(pn);
    const { n, vals, ok, boxCells } = pn;
    for (let k = 0; k < n; k++) {
      if (!ok[k]) { vals[k] = NaN; continue; }
      const v = firstSun(rs, thr, k);
      vals[k] = v;
    }

    // median first-sun time over the coastal-land box
    const bv = new Float64Array(boxCells.length);
    for (let i = 0; i < boxCells.length; i++) { const v = vals[boxCells[i]]; bv[i] = v === v ? v : Infinity; }
    bv.sort();
    pn.median = bv.length ? d3.quantileSorted(bv, 0.5) : NaN;
    pn.sub.textContent = state.mode === 'day' ? `first sun on the coast, ${fmtDay(state.day)}` : 'typical first sun on the coast';
    pn.big.textContent = pn.median !== pn.median ? '–' : (pn.median === Infinity ? 'after noon' : fmtTime(pn.median));
    colorize(pn);
  }

  // Time slider moved: spots without sun stay gray; sunny spots deepen in color with time since first sun.
  function colorize(pn) {
    const { n, vals, px32, ok, land, boxCells } = pn, t = state.t + 1e-9;
    for (let k = 0; k < n; k++) {
      if (!ok[k]) { px32[k] = C_NO_DATA; continue; }
      const v = vals[k];

      if (v !== v || v > t) {
        px32[k] = C_NO_SUN;
      } else {
        // Darken gradually over the six-hour animation window.
        const progress = Math.max(0, Math.min(1, (t - v) / 6));
        const r = Math.round(SUN_START[0] + (SUN_END[0] - SUN_START[0]) * progress);
        const g = Math.round(SUN_START[1] + (SUN_END[1] - SUN_START[1]) * progress);
        const b = Math.round(SUN_START[2] + (SUN_END[2] - SUN_START[2]) * progress);
        px32[k] = (255 << 24 | b << 16 | g << 8 | r) >>> 0;
      }
    }
    pn.fctx.putImageData(pn.imgData, 0, 0);
    let sun = 0;
    for (let i = 0; i < boxCells.length; i++) { const v = vals[boxCells[i]]; if (v === v && v <= t) sun++; }
    pn.now.textContent = boxCells.length ? `At ${fmtTime(state.t)}, ${Math.round((100 * sun) / boxCells.length)}% of this coast has sun.` : '';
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

  // Hover ring lives on its own transparent canvas, so moving the mouse never repaints the map.
  function drawRing(h) {
    const { hctx } = h.pn;
    hctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    hctx.clearRect(0, 0, h.pn.W, h.pn.H);
    hctx.beginPath(); hctx.arc(h.x, h.y, 6, 0, Math.PI * 2);
    hctx.strokeStyle = '#fff'; hctx.lineWidth = 3.5; hctx.stroke();
    hctx.strokeStyle = '#101420'; hctx.lineWidth = 1.5; hctx.stroke();
  }

  function showTip(pn, k, cx, cy) {
    const v = pn.vals[k], t = state.t + 1e-9;
    pn.tip.hidden = false;
    pn.tip.textContent = (v !== v ? 'No sun by noon' : (v <= t ? `Sun since ${fmtTime(v)}` : `Sun arrives ${fmtTime(v)}`)) + (pn.land[k] ? '' : ' · open water');
    pn.tip.style.left = Math.min(cx + 14, pn.canvas.clientWidth - 150) + 'px';
    pn.tip.style.top = Math.max(0, cy - 34) + 'px';
  }
  function showTipAtHover() {                                   // refresh the tooltip text when time or data changes under a still pointer
    const h = state.hover; if (!h) return;
    showTip(h.pn, h.k, h.x * (h.pn.canvas.clientWidth / h.pn.W), h.y * (h.pn.canvas.clientHeight / h.pn.H));
  }

  function drawLegend() {
    const el = root.querySelector('.fs-legend');
    el.innerHTML = `
      <div class="fs-keys">
        <span class="fs-key-item"><i class="fs-sw" style="background:rgb(${NO_SUN})"></i>no sun yet</span>
        <span class="fs-key-item"><i class="fs-sw fs-sun-gradient"></i>newly sunny → longer in sunlight</span>
        <span class="fs-key-item"><i class="fs-dash"></i>coast used for the time above</span>
      </div>`;
  }

  // ---------- takeaway sentence built from the numbers ----------
  function writeTakeaway() {
    const el = root.querySelector('.fs-takeaway');
    const [a, b] = panels;
    if (a.median !== a.median || b.median !== b.median) { el.textContent = ''; return; }
    const when = state.mode === 'avg' ? 'On a typical June morning' : `On ${fmtDay(state.day)}`;
    if (a.median === Infinity && b.median === Infinity) { el.textContent = `${when}, neither coast has cleared by noon.`; return; }
    if (a.median === Infinity || b.median === Infinity) {
      const [stuck, clear] = a.median === Infinity ? [a, b] : [b, a];
      el.textContent = `${when}, ${stuck.view.name}'s coast is still mostly cloudy at noon, while ${clear.view.name}'s sees the sun by ${fmtTime(clear.median)}.`;
      return;
    }
    const diff = (b.median - a.median) * 60;
    if (Math.abs(diff) < 10) { el.textContent = `${when}, the two coasts see the sun at about the same time, around ${fmtTime((a.median + b.median) / 2)}.`; return; }
    const [early, late] = diff > 0 ? [a, b] : [b, a];
    el.textContent = `${when}, ${late.view.name}'s coast sees the sun about ${fmtDur(Math.abs(diff))} later than ${early.view.name}'s (${fmtTime(late.median)} versus ${fmtTime(early.median)}).`;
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
  refreshControls(); setPlayIcon();

  return {
    showDay(d) { goDay(d); },
    setTime,
  };
}