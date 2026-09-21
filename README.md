# Panel layout checks

## What this tool does

This tool renders the real Kempower Angular panel with controlled MQTT input and captures screenshots for layout testing. It replaces the other charger applications with reproducible scenarios, allowing panel states to be checked without starting the full charger stack.

For each synthetic capture, it loads a recorded panel-state fixture, publishes the required MQTT configuration and connector state, opens the panel in its official screenshot mode, selects the configured language through the real UI, and saves a 1024 x 600 screenshot.

The tool captures known panel states and automatically reports text clipping and suspicious text/icon intersections.

Development is driven by [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md): establish representative single-, dual-, and triple-connector main-screen coverage before expanding secondary popups. [COVERAGE.md](COVERAGE.md) records what has actually been tested, while [LAYOUT_FINDINGS.md](LAYOUT_FINDINGS.md) records the reviewed problems.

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
npm run screenshot:dual-charging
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

Run all five scenarios in all 25 configured languages with:

```bash
npm run analyze:matrix
```

The matrix runs sequentially and stops on the first failed capture. Inspect its 125 planned combinations without opening Chromium or publishing MQTT with:

```bash
npm run analyze:matrix -- --dry-run
```

Run one scenario in all 25 configured languages with:

```bash
npm run analyze:matrix -- --scenario single-ready
```

Add `--dry-run` to inspect the filtered plan without running captures.

## Automated tests

Run the test suite with:

```bash
npm test
```

The layout tests exercise the generic clipping and text/icon intersection detector in synthetic browser pages. Matrix tests cover scenario filtering and invalid scenario names.

The single test in `test/scenario.test.js` covers only the new `triple-ccs-charging` MQTT transformation. It loads the real scenario configuration and source fixtures, calls `createScenarioPublications`, and verifies that:

- The published system structure has three outputs.
- Exactly one transient panel-state message is produced for each of connectors 1, 2, and 3.
- Connector 2 remains active and charging after composition.
- Connector 2 carries the configured 38 kW and 19 percent SoC values.

This is not a screenshot test and does not establish full-stack or hardware equivalence. The successful English and Hungarian Puppeteer captures separately prove that panel-ui accepts the publications and renders the intended state.

Scenario-generation coverage is currently incomplete. The next test is `single-ready`, because it must lock down the transformation from a two-connector recording to a one-connector scenario: one output, one static route, one state topic, current connector metadata, language configuration, disabled QR and authorization, and the single-station product code. Then add focused tests for `dual-charging`, `single-charging`, and `reference-charging`, including connector metadata, tariffs, and QR-related settings. Expand the triple test when validated connector-specific fixtures become available; do not fabricate AC or ChaDeMo charging by relabeling the CCS payload.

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

Five scenarios are implemented:

### `single-ready`

- Uses the recorded `dual_ready.json` fixture.
- Reduces the system structure and routing to satellite 1, connector 2.
- The fixture is a source recording, not the scenario topology. Panel-ui renders the single layout because only one connector remains in the published system structure.
- Renders one ready CCS connector in Hungarian.
- Run with `npm run screenshot:minimal`.
- Writes `output/screenshots/single-ready-hu.png`.

### `single-charging`

- Uses the validated `dual_charging.json` fixture normalization.
- Keeps only satellite 1, connector 2 in the system structure, routing, and transient state publications.
- Run with `npm run screenshot:single-charging`.
- Writes `output/screenshots/single-charging-hu.png` after panel-ui is available and the rendered layout is verified.

### `dual-charging`

- Uses the complete recorded `dual_charging.json` fixture.
- Normalizes the old fixture to the current dual-stack metadata.
- Renders unnamed connector 1 ready and connector 2 charging at 38 kW and 19 percent SoC.
- Renders Hungarian status labels. The instruction remains English because the fixture playlist contains only an English translation.
- Run with `npm run screenshot:dual-charging`.
- Writes `output/screenshots/dual-charging-hu.png`.

### `reference-charging`

- Derives the reference state from the verified `single-charging` scenario.
- Renders 21 percent SoC, 7.2 kW, 0.73 kWh, 400 V, vehicle limitation, mobile QR, simulation mode, and the stop action.
- Reproduces the reference header with pricing enabled, EUR currency, and the long connector label.
- Validates that the QR SVG occupies 119 x 119 pixels. Its encoded content and module pattern are intentionally ignored because they do not affect the layout check.
- Run with `npm run screenshot:reference-charging`.
- Writes `output/screenshots/reference-charging-hu.png`.

### `triple-ccs-charging`

- Uses the recorded three-connector structure and ready states from `triple_ready.json`.
- Replaces connector 2 with the validated charging state from `dual_charging.json`, while connectors 1 and 3 remain ready.
- Renders ChaDeMo ready on the left, AC ready in the middle, and CCS charging at 38 kW and 19 percent SoC on the right.
- Run with `npm run screenshot:triple-ccs-charging`.
- Has been rendered and reviewed in English and Hungarian at 1024 x 600.
- Its remaining 23 configured languages have not yet been rendered; establish `triple-ready` first.
- Is fixture-dependent but directly reproducible with synthetic MQTT. It is validated against panel-ui's native triple-state path, but not yet against an equivalent full-stack capture.

This scenario intentionally covers only one charging connector. Panel-ui evaluates the left, middle, and right connector states independently, so its triple view can render charging in any position and can render multiple connectors as charging at the same time. That UI capability does not prove that every combination is valid for product code `C501P80DC5BSD4` or that the existing fixtures contain realistic data for those combinations.

Before adding more triple charging scenarios, confirm with a tester:

- Whether ChaDeMo and CCS can charge simultaneously.
- Whether AC can charge while either DC connector is charging.
- Whether all three connectors can charge simultaneously.
- How station power sharing changes each connector's displayed power and capacity.
- Whether representative MQTT recordings can be captured for each supported combination.

Keep future scenarios explicit about position and combination. Suggested names are `triple-chademo-charging`, `triple-ac-charging`, `triple-dc-charging`, and `triple-all-charging`. Do not create them by relabeling the CCS payload; use recorded connector-specific states or validate equivalent synthetic payloads against the full stack.

The old charging fixture needed compatibility adjustments for the current panel and dual-stack configuration:

- The scenario supplies `session.active = true` because the fixture has `session.isCharging = true`, while the current panel requires both values.
- The scenario adds `hu` to `AvailableUiLanguages`, then Puppeteer selects `Magyar` through the panel language menu.
- It replaces the old `A` and `B` connector names with the current empty connector 1 name and connector 2 name `2`.
- It replaces the old CHAdeMO/CCS combination with two CCS2 connectors.
- It supplies the current 40 kW connector capacities and dual product code `T500P40CC5CS`.
- It updates the charging value from the old fixture's 36 kW to the current stack's stable 38 kW while preserving 19 percent SoC.

The old ready fixture also contains display metadata from a different station configuration. The live single-connector stack uses connector name `2`, 40 kW power values, product code `T500P40C5CS`, and a `40 kW` screenshot-mode supplementary note. The `single-ready` scenario overrides only these values while preserving the recorded fixture.

This reuse does not convert a dual UI into a single UI. The scenario keeps one real recorded ready CCS state, filters the system structure from two outputs to one, filters the corresponding static route, and publishes only that connector state. The system structure controls whether panel-ui renders its single, dual, or triple layout. The transformed single-ready capture was compared with an equivalent full-stack capture and produced identical rendered pixels after metadata normalization. The remaining risk is inherited, unoverridden configuration from the older recording, so publication tests and explicit scenario metadata are required before extending this pattern. See [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md#why-single-ready-uses-dual_readyjson).

The implementation also:

- Enables the panel's supported `screenShotMode=true` data path.
- Replays transient connector state while the panel is open so component lifecycle changes do not lose it.
- Waits for scenario-specific visible content before capturing.
- Keeps full-stack capture non-invasive: it publishes no synthetic MQTT and does not change the language.
- Runs the configured scenario/language matrix sequentially and stops on the first failed capture.
- Validates all five configured scenarios through `npm run check`.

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
- Saved the result as `output/screenshots/single-charging-hu.png`.

### Phase 4: reproduce the reference target - complete

- Set 21 percent SoC, 7.2 kW, 0.73 kWh, and retained the fixture's 400 V value.
- Reproduced vehicle limitation, mobile QR, simulation mode, the stop action, pricing, and the long connector label.
- Verified the QR geometry at 119 x 119 pixels while intentionally ignoring its encoded content.
- Captured the reproduced layout at 1024 x 600 as `output/screenshots/reference-charging-hu.png`.

### Phase 5: automate layout checks - complete

- Established the first reviewed baseline by running all four scenarios across five languages (`en`, `fi`, `fr`, `de`, and `hu`) for their initial station configurations.
- Detects clipped text and suspicious text/icon intersections.
- Produces annotated screenshots and machine-readable reports.

The first vertical slice is complete for `reference-charging` in Hungarian at 1024 x 600:

- Discovers visible direct text nodes and semantic image/SVG icons from the rendered DOM.
- Records text, stable DOM locators, bounding boxes, client/scroll dimensions, overflow, and computed typography.
- Detects constrained or viewport-clipped text and suspicious text/icon bounding-box intersections.
- Ignores hidden, zero-area, fully off-screen, ancestor/descendant, contained, and decorative background elements.
- Writes a versioned JSON report while preserving the clean capture and producing a separate annotated screenshot.
- Has a synthetic Puppeteer test for clipping, overlap, hidden content, off-screen content, and intentional containment.

The sequential matrix runner is also complete. A verified run produced all 20 reports and annotated screenshots. Review of the initial matrix identified repeated intersections caused by decorative image bounds and transparent raster margins. The detector now narrowly excludes the confirmed cases: bottom-button backgrounds, the oversized power-icon bounds, the QR image's transparent margins in the demonstrated layouts, and the four-pixel transparent margin on the vehicle-limit icon.

The revised finding counts are:

- `single-ready`: 0 in every language.
- `single-charging`: 0 in `en`, `fi`, `fr`, and `de`; 1 in `hu`.
- `dual-charging`: 0 in every language.
- `reference-charging`: 3 in `en`, `fi`, `fr`, and `de`; 4 in `hu`.

These counts are a review baseline, not pass/fail thresholds. The intentionally long reference connector label remains reported as clipped and intersecting the language and vehicle-limit icons in every language. The Hungarian charging status also remains reported where `Töltés folyamatban` intersects the details button in `single-charging` and `reference-charging`. The former three findings are intentional stress-case results; the Hungarian-only intersection is a genuine language-specific layout issue.

### Phase 6: expand coverage and establish simulation feasibility - in progress

The initial 20-capture matrix proved the analysis workflow but was not representative coverage of panel-ui. Language coverage has since expanded, while state coverage remains limited to five scenarios, one viewport, and the initial station configurations. The current results must not be treated as a complete inventory of panel-ui layout issues.

The expanded 100-capture matrix completed successfully for the original four scenarios, confirming that every configured language can be selected and rendered in those scenarios. `triple-ccs-charging` was added afterward and has been reviewed only in English and Hungarian, although the runner now plans all 125 combinations.

The expanded baseline found additional language-specific detector results: six available-state translations reach the CCS plug bounds in `dual-charging`; the Hungarian charging heading visibly intersects the details button; Dutch and Polish produce non-visible shadow/edge contacts; and Lithuanian vehicle-limit text reaches the QR area. The complete counts and classifications are recorded in [COVERAGE.md](COVERAGE.md).

The initial language and state feasibility inventory is maintained in [COVERAGE.md](COVERAGE.md).

Completed in Phase 6:

- Inventoried all 25 languages supported by panel-ui and added them to the automated matrix.
- Rendered and reviewed the 100 scenario/language combinations.
- Created the initial state feasibility inventory in [COVERAGE.md](COVERAGE.md).
- Added a deterministic `triple-ccs-charging` scenario by combining the recorded triple structure with the validated connector 2 charging state.
- Rendered and reviewed `triple-ccs-charging` in English and Hungarian. The AC supplementary note intersects its plug icon in both, and the Hungarian charging heading reaches the battery graphic.
- Confirmed that panel-ui has independent charging components for all three positions. Hardware-supported simultaneous combinations remain to be confirmed with a tester before adding scenarios.

Remaining before choosing broad product fixes:

- Follow the ordered main-screen inventory in [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md), beginning with the missing `dual-ready` and `triple-ready` baselines.
- Trace the data and transitions required to reach each state.
- Classify each state as directly reproducible with synthetic MQTT, reproducible with timed publications or browser interaction, dependent on a new recorded fixture, or requiring the full stack.
- Validate synthetic captures against equivalent full-stack states wherever visual equivalence is uncertain.
- Prioritize scenarios by layout risk and automate a representative set rather than assuming every theoretical data combination is useful.
- Record a reviewed baseline across the expanded coverage before deciding how to fix the discovered issues.

Product layout changes should generally wait for this baseline. A local fix for Hungarian could change wrapping, spacing, or sizing in other languages and states. Once representative automated coverage exists, candidate fixes can be evaluated across the complete matrix and selected based on their overall effect rather than one capture.

## Next session

Start with [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md#next-session-starting-point). It is the authoritative implementation order; this section is only the short handoff.

1. Add focused publication tests for `single-ready`, including its one-output structure, filtered routing, one connector-state topic, current metadata, language configuration, QR setting, authorization setting, and product code.
2. Add `dual-ready` from `dual_ready.json`, but normalize it to an explicitly chosen current dual-station configuration rather than accepting all old fixture metadata.
3. Render `dual-ready` in English and compare it with an equivalent full-stack ready state. Run all 25 languages only after equivalence is established.
4. Add and validate `triple-ready` from `triple_ready.json` before expanding the triple charging matrix.
5. Continue with preparing/authorization, ended, unavailable, and maintenance main screens in roadmap order.

`ChargingDetails` and other popup coverage are useful but are not the next priority while foundational main screens remain missing.

The current triple baseline is intentionally limited to right-side CCS charging with the other two connectors ready. Compare it with an equivalent full-stack state if one can be reproduced; do not treat it as coverage of left, middle, or simultaneous charging.

For each target, document whether it is directly synthetic, sequence driven, fixture dependent, or full-stack only. Add the scenario only after its rendered state is validated against the controlling panel-ui path.

Keep all findings from the expanded language baseline visible, including the intentional long connector-name findings. Do not make findings fail CI or begin broad panel-ui layout fixes until representative state coverage has been added and reviewed.

Suggested output paths:

```text
output/reports/<scenario>-<language>.json
output/screenshots/<scenario>-<language>-annotated.png
```

QR validation remains geometry-only. Do not compare or decode the QR module pattern or payload.
