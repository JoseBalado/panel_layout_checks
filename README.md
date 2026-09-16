# Panel layout checks

## What this tool does

This tool renders the real Kempower Angular panel with controlled MQTT input and captures screenshots for layout testing. It replaces the other charger applications with reproducible scenarios, allowing panel states to be checked without starting the full charger stack.

For each synthetic capture, it loads a recorded panel-state fixture, publishes the required MQTT configuration and connector state, opens the panel in its official screenshot mode, selects the configured language through the real UI, and saves a 1024 x 600 screenshot.

The tool captures known panel states and automatically reports text clipping and suspicious text/icon intersections.

## Running the tool

The MQTT broker and panel-ui must already be running. From this project, start panel-ui in a separate terminal:

```bash
npm run panel:start
```

This script runs `npm start` in `../charger-node-mono/projects/services/panel`, which starts the Angular development server on port 4200.

Wait for Angular to report that the development server is ready, or confirm that `http://localhost:4200` loads, before starting a capture. The screenshot command checks this first and exits immediately without publishing MQTT data when panel-ui is unavailable. MQTT publications time out after five seconds instead of waiting indefinitely.

From this project, capture the Phase 3 or Phase 4 scenario with:

```bash
npm run screenshot:single-charging
npm run screenshot:reference-charging
```

Run the first automated layout analysis with:

```bash
npm run screenshot:reference-charging -- --language hu --analyze
```

This preserves the clean screenshot and additionally writes:

```text
output/reports/reference-charging-hu.json
output/screenshots/reference-charging-hu-annotated.png
```

Run all four scenarios in all five configured languages with:

```bash
npm run analyze:matrix
```

The matrix runs sequentially and stops on the first failed capture. Inspect its 20 planned combinations without opening Chromium or publishing MQTT with:

```bash
npm run analyze:matrix -- --dry-run
```

## How Puppeteer is used

Puppeteer is a Node.js module and a direct development dependency of this project. It is not embedded in the Angular panel or required by the deployed panel application. The panel runs normally, while `src/screenshot.js` uses Puppeteer to launch a separate Chromium browser and control it like an automated user.

For each synthetic capture, the tool:

1. Checks that panel-ui is reachable.
2. Publishes the scenario's retained and transient MQTT messages.
3. Launches headless Chromium through Puppeteer.
4. Opens the running panel at `http://localhost:4200?screenShotMode=true`.
5. Sets the browser viewport to the panel resolution of 1024 x 600.
6. Waits until the expected Angular component and state are visible.
7. Uses the real panel controls to select the requested language when necessary.
8. Captures the rendered page as a PNG and closes the browser.

Chromium, rather than Puppeteer itself, loads and executes the real Angular application. Puppeteer controls the browser, queries the resulting DOM, dispatches UI events, waits for visible state, and takes the screenshot. The panel does not need to know that Puppeteer is controlling it.

There are two communication mechanisms because they serve different purposes. MQTT supplies the charger state that panel-ui renders. Puppeteer controls the Chromium browser that displays that state. In simplified sequence:

```text
1. panel_layout_checks publishes scenario data over MQTT.
2. panel_layout_checks calls Puppeteer.
3. Puppeteer launches a new headless Chromium process.
4. Puppeteer tells Chromium to open
	http://localhost:4200?screenShotMode=true.
5. Chromium requests panel-ui from the already-running web server.
6. Chromium renders panel-ui using the scenario state.
7. Puppeteer tells Chromium to capture the rendered page.
8. Puppeteer writes the screenshot to output/screenshots/.
```

The process relationship is:

```text
panel_layout_checks
|
|-- publishes scenario --MQTT--> panel-ui state
|
`-- calls Puppeteer
		  |
		  `-- launches and controls Chromium
						  |
						  `-- opens already-running panel-ui over HTTP
```

The first step prepares what the panel should display. The remaining steps open that prepared panel in a browser and capture the result. panel-ui does not launch Chromium; it must already be running and available over HTTP.

## Relationship to `panel-screenshot`

`charger-node-mono` already contains a separate Puppeteer-based tool at `projects/tools/panel-screenshot`. Puppeteer is a dependency of that tool, not a general runtime dependency of `charger-node-mono` or panel-ui.

The existing `panel-screenshot` tool can:

- Record panel MQTT state into JSON fixtures.
- Replay recorded state through MQTT.
- Open panel-ui in `screenShotMode=true` at 1024 x 600.
- Capture PNG screenshots.
- Query selected DOM elements and save layout information such as coordinates, dimensions, font family, and font size.

That implementation provides two particularly useful, proven building blocks for this project:

- Its recorded fixtures represent panel states that have already been captured from the real system and can be replayed reproducibly.
- The panel's existing `screenShotMode=true` path is the established way to feed replayed state into the real UI for screenshot generation.

This project overlaps with `panel-screenshot` in launching Puppeteer, publishing MQTT state, and capturing the panel. It remains separate because its intended scope is broader: scenario transformation, multiple languages and station configurations, synthetic-to-full-stack comparison, generic clipping and overlap detection, annotated screenshots, and machine-readable reports. Extending the existing tool for all of this would require substantial restructuring inside `charger-node-mono`.

For now, the projects are independent Puppeteer consumers. This project should continue to reuse the proven fixtures and `screenShotMode` behavior and should study the existing DOM-measurement logic before implementing automatic layout checks. Once the approach is stable, shared functionality or consolidation can be considered to reduce duplication.

## What was done

Four scenarios are implemented:

### `single-ready`

- Uses the recorded `dual_ready.json` fixture.
- Reduces the system structure and routing to satellite 1, connector 2.
- Renders one ready CCS connector in Hungarian.
- Run with `npm run screenshot:minimal`.
- Writes `output/screenshots/minimal-single-ready-hu.png`.

### `dual-charging`

- Uses the complete recorded `dual_charging.json` fixture.
- Normalizes the old fixture to the current dual-stack metadata.
- Renders unnamed connector 1 ready and connector 2 charging at 38 kW and 19 percent SoC.
- Renders Hungarian status labels. The instruction remains English because the fixture playlist contains only an English translation.
- Run with `npm run screenshot:dual-charging`.
- Writes `output/screenshots/minimal-dual-charging-hu.png`.

### `single-charging`

- Uses the validated `dual_charging.json` fixture normalization.
- Keeps only satellite 1, connector 2 in the system structure, routing, and transient state publications.
- Run with `npm run screenshot:single-charging`.
- Writes `output/screenshots/minimal-single-charging-hu.png` after panel-ui is available and the rendered layout is verified.

### `reference-charging`

- Derives the reference state from the verified `single-charging` scenario.
- Renders 21 percent SoC, 7.2 kW, 0.73 kWh, 400 V, vehicle limitation, mobile QR, simulation mode, and the stop action.
- Reproduces the reference header with pricing enabled, EUR currency, and the long connector label.
- Validates that the QR SVG occupies 119 x 119 pixels. Its encoded content and module pattern are intentionally ignored because they do not affect the layout check.
- Run with `npm run screenshot:reference-charging`.
- Writes `output/screenshots/minimal-reference-charging-hu.png`.

The old charging fixture needed compatibility adjustments for the current panel and dual-stack configuration:

- The scenario supplies `session.active = true` because the fixture has `session.isCharging = true`, while the current panel requires both values.
- The scenario adds `hu` to `AvailableUiLanguages`, then Puppeteer selects `Magyar` through the panel language menu.
- It replaces the old `A` and `B` connector names with the current empty connector 1 name and connector 2 name `2`.
- It replaces the old CHAdeMO/CCS combination with two CCS2 connectors.
- It supplies the current 40 kW connector capacities and dual product code `T500P40CC5CS`.
- It updates the charging value from the old fixture's 36 kW to the current stack's stable 38 kW while preserving 19 percent SoC.

The old ready fixture also contains display metadata from a different station configuration. The live single-connector stack uses connector name `2`, 40 kW power values, product code `T500P40C5CS`, and a `40 kW` screenshot-mode supplementary note. The `single-ready` scenario overrides only these values while preserving the recorded fixture.

The implementation also:

- Enables the panel's supported `screenShotMode=true` data path.
- Replays transient connector state while the panel is open so component lifecycle changes do not lose it.
- Waits for scenario-specific visible content before capturing.
- Keeps full-stack capture non-invasive: it publishes no synthetic MQTT and does not change the language.
- Runs the configured scenario/language matrix sequentially and stops on the first failed capture.
- Validates all four scenarios through `npm run check`.

## Phases

### Phase 0: validate the lightweight approach - complete

- Compare the synthetic `single-ready` capture with an equivalent full-stack ready state.
- Explain all meaningful visual differences before treating the scenario as equivalent.
- The initial comparison found matching geometry but different fixture-driven labels: `B` instead of `2`, and `20 - 40 kW` instead of `40 kW`.
- After normalizing the old fixture metadata to the live configuration, the synthetic and full-stack PNG files were byte-for-byte identical.

### Phase 1: establish the charging baseline - complete

- Added `single-ready` and `dual-charging` from recorded fixtures.
- Rendered the expected ready and charging states in Hungarian.
- Traced the visible charging values and labels to fixture data.
- Kept both scenarios reproducible through the real panel.

### Phase 2: compare charging with the full stack - complete

- Completed the equivalent single-ready full-stack comparison.
- Reproduced the dual state with connector 1 ready and connector 2 charging at 19 percent SoC.
- The current 63 A stack stabilizes at 38 kW while retaining its 40 kW connector capacity; forcing 36 kW by reducing the station input limit also reduced the displayed connector capacity, so 38 kW is the valid current baseline.
- Added scenario-specific visible-text readiness so a screenshot cannot be taken during charging power ramp-up.
- Captured the full-stack state without synthetic MQTT publication.
- After normalizing old fixture metadata, the synthetic and full-stack screenshots have identical decoded RGBA pixels at 1024 x 600. Their PNG file bytes differ only in encoding.

### Phase 3: reduce to one charging connector - complete

- Derived `single-charging` from the validated dual fixture and its current-stack normalization.
- Reduced the system structure and static routing to satellite 1, connector 2.
- Published only the transient state topic `kempower/panel/state/1/2`; connector 1 is not replayed.
- Captured and verified a 1024 x 600 full-width charging layout showing only connector 2 at 38 kW and 19 percent SoC.
- Saved the result as `output/screenshots/minimal-single-charging-hu.png`.

### Phase 4: reproduce the reference target - complete

- Set 21 percent SoC, 7.2 kW, 0.73 kWh, and retained the fixture's 400 V value.
- Reproduced vehicle limitation, mobile QR, simulation mode, the stop action, pricing, and the long connector label.
- Verified the QR geometry at 119 x 119 pixels while intentionally ignoring its encoded content.
- Captured the reproduced layout at 1024 x 600 as `output/screenshots/minimal-reference-charging-hu.png`.

### Phase 5: automate layout checks - in progress

- Runs all four scenarios across the five configured languages for their initial station configurations.
- Detects clipped text and suspicious text/icon intersections.
- Produces annotated screenshots and machine-readable reports.

The first vertical slice is complete for `reference-charging` in Hungarian at 1024 x 600:

- Discovers visible direct text nodes and semantic image/SVG icons from the rendered DOM.
- Records text, stable DOM locators, bounding boxes, client/scroll dimensions, overflow, and computed typography.
- Detects constrained or viewport-clipped text and suspicious text/icon bounding-box intersections.
- Ignores hidden, zero-area, fully off-screen, ancestor/descendant, contained, and decorative background elements.
- Writes a versioned JSON report while preserving the clean capture and producing a separate annotated screenshot.
- Has a synthetic Puppeteer test for clipping, overlap, hidden content, off-screen content, and intentional containment.

The sequential matrix runner is also complete. A verified run produced all 20 reports and annotated screenshots. The initial finding counts are:

- `single-ready`: 0 in every language.
- `single-charging`: 1 in `en`, `fi`, `fr`, and `de`; 2 in `hu`.
- `dual-charging`: 4 in `en`, `fi`, `fr`, and `de`; 6 in `hu`.
- `reference-charging`: 4 in `en`, `fi`, `fr`, and `de`; 5 in `hu`.

These counts are a review baseline, not pass/fail thresholds. The Hungarian reference report includes the intentionally long connector label clipping and intersecting the language and vehicle-limit icons, the charging status intersecting the details button, and the vehicle-limit text overlapping its icon by four pixels.

## Next session

Continue Phase 5 from the completed 20-combination matrix.

The existing measurement reference is `../charger-node-mono/projects/tools/panel-screenshot/src/main.ts`, inside `ScreenShotter.takeScreenshots()`. Its `page.evaluate()` block records element offsets, dimensions, and computed typography for a fixed list of panel elements. Phase 5 should reuse that browser-side measurement pattern while generalizing element discovery and checks for the currently visible panel state.

Next, review the matrix output by grouping repeated findings by element locator, finding type, and language. Classify each repeated pattern as a genuine layout issue, an intentional stress-case result, or detector noise. Add narrowly justified exclusions only for confirmed detector noise, then regenerate the matrix and record the revised baseline. Keep genuine findings in reports even when a scenario intentionally stresses the layout.

Do not make findings fail CI yet. Add further station configurations only when this review identifies a concrete layout risk that the current four scenarios do not cover.

Suggested output paths:

```text
output/reports/<scenario>-<language>.json
output/screenshots/<scenario>-<language>-annotated.png
```

QR validation remains geometry-only. Do not compare or decode the QR module pattern or payload.
