# Daily city comparison

Open the repository root with a local HTTP server, then visit `index.html#part-3`
or `marcus-vis/index.html`. For example, run `python3 -m http.server 8000` from
the repository root. Existing D3, TopoJSON and US Atlas CDN dependencies require
internet access on the first load.

## Inputs and independent calculations

`city-cloud-data.js` is used only by Marcus’s section. It copies the 15 city
boxes and calculation method from Rishika’s Part 1 without modifying or being
called by her code. It reads the existing data files; no new satellite data is
used. If Part 1 changes its city boxes later, review this copy for consistency.

- Source files: `rishika-vis/data/cloud_meta.json` and `cloud_frames.bin`.
- Geography: cell centers inside each latitude/longitude box **and** California's
  polygon from the existing US Atlas 10m state boundaries.
- Cloud coverage: 100 times the unweighted mean of those cells' binary cloud
  flags. No display smoothing is applied to percentages.
- Each packed frame uses the metadata's `bytesPerFrame` stride and least
  significant bit first, exactly as in Part 1.
- For the displayed 6 AM–noon PDT window, use UTC hours 13–19 on the same date.
  PDT is UTC−7 throughout June 2025. The metadata supplies actual scan timestamps;
  the controls label the nominal hour, not an exact measurement at minute zero.
- June 1–30 always remain present. Missing frames or invalid region results
  return `null`. An incomplete pair displays ×, contributes neither a count nor
  an average, and is never treated as a zero difference. A genuine tie has a dot.
- The difference is the **orange/right city minus blue/left city**, in percentage
  points. Counts and averages are recalculated from the same valid daily pairs.
- A tolerance of 1e-9 percentage points handles floating-point ties.

These are city-region comparisons, not municipal-boundary statistics. Box sizes
and the number of land cells differ. The binary grid is inherited from the team's
processing; its per-pixel source quality flags are not available in the packed
file. This chart cannot independently validate satellite retrieval quality,
identify marine-layer clouds, establish causation, or generalize to all cities.

## Why the default numbers changed

The old daily chart used `coastal_cloud_june2025.json`. It does not exactly agree
with Part 1's current regridded, land-masked binary data. To make all 15 cities
comparable, this chart now calculates all city values from Part 1's grid, rather
than mixing the old two-city JSON with newly calculated city values.

The current grid gives the following noon SF/SD comparison:

- SF cloudier: 13 days; SD cloudier: 12 days; tied: 5 days.
- Average coverage: SF 18.3333%; SD 21.3527% (18.3% and 21.4% displayed).

The section’s explanation updates with the selected pair/hour. The shared
closing takeaway is owned by the team and has been restored unchanged from
GitHub. It still uses older figures from the two-city JSON; coordinate any
correction with its author rather than editing it as part of Marcus’s section.

## Interactions and verification

- Coastal cities appear first; four inland cities are grouped as optional context.
- The two selectors cannot retain the same city. Selected city values and marks
  remain fully readable, including when an inland city is chosen.
- Hour and city changes update counts, averages, bar directions, legend,
  accessible descriptions, and the compact legend.
- Changing either city or hour pauses playback. Playback stops at noon.
- Bars transition for 350 ms; reduced-motion preferences disable interpolation.
- All rows support mouse, touch and keyboard inspection. At narrow widths the
  chart scrolls horizontally rather than shrinking labels into unreadable text.

Before applying this revision, a temporary Node/jsdom check exercised all 1,470
distinct ordered city-pair/hour states, both page entry points, same-city
prevention, missing-pair exclusion, reduced motion, and play/pause controls.
All 3,150 city/day/hour values were independently compared against the original
Part 1 grid and land-mask loops. Syntax checks also passed. Browser visual QA
was unavailable in the editing session; inspect the responsive layout in a browser.
