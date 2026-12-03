/* Marcus-only city bounds and calculations, copied from Part 1 definitions.
 * Requires the page's existing D3 and topojson-client scripts. */
(() => {
  const base = new URL('../rishika-vis/data/', document.currentScript.src);
  const places = [
        { name: "San Francisco", box: [37.60, 37.90, -122.55, -122.35] },
        { name: "San Jose", inland: true, box: [37.25, 37.40, -121.98, -121.80] },
        { name: "Santa Cruz", box: [36.94, 37.02, -122.10, -121.92] },
        { name: "Fresno", inland: true, box: [36.68, 36.85, -119.88, -119.68] },
        { name: "Monterey", box: [36.54, 36.66, -121.96, -121.78] },
        { name: "San Luis Obispo", box: [35.22, 35.33, -120.72, -120.60] },
        { name: "Santa Barbara", box: [34.39, 34.46, -119.86, -119.64] },
        { name: "Oxnard", box: [34.14, 34.28, -119.26, -119.10] },
        { name: "Santa Monica", box: [33.98, 34.06, -118.52, -118.40] },
        { name: "Riverside", inland: true, box: [33.88, 34.02, -117.48, -117.30] },
        { name: "Long Beach", box: [33.75, 33.85, -118.22, -118.08] },
        { name: "Huntington Beach", box: [33.63, 33.72, -118.04, -117.92] },
        { name: "Temecula", inland: true, box: [33.44, 33.56, -117.22, -117.08] },
        { name: "Oceanside", box: [33.16, 33.26, -117.40, -117.28] },
        { name: "San Diego", box: [32.65, 33.00, -117.30, -117.10] },
      ];

  function cellsInBox(meta, california, place) {
    const [latMin, latMax, lonMin, lonMax] = place.box;
    const cells = [];
    for (let r = 0; r < meta.rows; r++) for (let c = 0; c < meta.cols; c++) {
      const lat = meta.lat0 - r * meta.step, lon = meta.lon0 + c * meta.step;
      if (lat >= latMin && lat <= latMax && lon >= lonMin && lon <= lonMax &&
          d3.geoContains(california, [lon, lat])) cells.push(r * meta.cols + c);
    }
    return cells;
  }

  function percentage(values) {
    return !values.length || values.some(v => !Number.isFinite(v)) ? null : 100 * d3.mean(values);
  }

  let pending;
  function load() {
    // The browser also caches these same resources when Part 1 loads them.
    if (!pending) pending = Promise.all([
      fetch(new URL('cloud_meta.json', base)).then(readJSON),
      fetch(new URL('cloud_frames.bin', base)).then(r => {
        if (!r.ok) throw Error(`Cloud grid: HTTP ${r.status}`);
        return r.arrayBuffer();
      }),
      fetch('https://cdn.jsdelivr.net/npm/us-atlas@3.0.1/states-10m.json').then(readJSON),
    ]).then(([meta, buffer, us]) => {
      const bits = new Uint8Array(buffer);
      if (bits.length !== meta.timesUTC.length * meta.bytesPerFrame ||
          meta.bytesPerFrame < Math.ceil(meta.rows * meta.cols / 8)) throw Error('Incomplete cloud grid');
      const california = topojson.feature(us, us.objects.states).features.find(f => f.id === '06');
      if (!california) throw Error('California land boundary is missing');
      const regions = new Map(places.map(p => [p.name, cellsInBox(meta, california, p)]));
      for (const [name, cells] of regions) if (!cells.length) throw Error(`No land cells for ${name}`);
      const frames = new Map();
      meta.timesUTC.forEach((stamp, index) => {
        const utc = new Date(stamp);
        // For 6 AM–noon PDT, UTC is 13:00–19:00 on the same calendar day.
        if (utc.getUTCFullYear() !== 2025 || utc.getUTCMonth() !== 5) return;
        const hour = utc.getUTCHours() - 7;
        if (hour < 6 || hour > 12) return;
        const key = `${stamp.slice(0, 10)}|${hour}`;
        if (frames.has(key)) throw Error(`Duplicate cloud scan: ${key}`);
        frames.set(key, index);
      });
      const dates = Array.from({length: 30}, (_, i) => `2025-06-${String(i + 1).padStart(2, '0')}`);
      const cache = new Map();
      function coverage(city, date, hour) {
        const cells = regions.get(city), fi = frames.get(`${date}|${hour}`);
        if (!cells || fi == null) return null;
        const key = `${city}|${date}|${hour}`;
        if (!cache.has(key)) {
          const offset = fi * meta.bytesPerFrame;
          cache.set(key, percentage(cells.map(p => (bits[offset + (p >> 3)] >> (p & 7)) & 1)));
        }
        return cache.get(key);
      }
      return {places, dates, coverage, regions};
    });
    return pending;
  }
  function readJSON(response) {
    if (!response.ok) throw Error(`Cloud metadata or land boundary: HTTP ${response.status}`);
    return response.json();
  }
  window.MarcusCloudData = {places, cellsInBox, percentage, load};
})();
