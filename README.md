# Panel layout checks

## What this tool does

This tool renders the real Kempower Angular panel with controlled MQTT input and captures screenshots for layout testing. It replaces the other charger applications with reproducible scenarios, allowing panel states to be checked without starting the full charger stack.

For each synthetic capture, it loads a recorded panel-state fixture, publishes the required MQTT configuration and connector state, opens the panel in its official screenshot mode, selects Hungarian through the real UI, and saves a 1024 x 600 screenshot.

The tool currently captures known panel states. Automatic text clipping and text/icon overlap detection is planned but not implemented.

## How Puppeteer is used

Puppeteer is a Node.js module and a direct development dependency of this project. It is not embedded in the Angular panel or required by the deployed panel application. The panel runs normally, while `src/screenshot.js` uses Puppeteer to launch a separate Chromium browser and control it like an automated user.

For each synthetic capture, the tool:

1. Publishes the scenario's retained and transient MQTT messages.
2. Launches headless Chromium through Puppeteer.
3. Opens the running panel at `http://localhost:4200?screenShotMode=true`.
4. Sets the browser viewport to the panel resolution of 1024 x 600.
5. Waits until the expected Angular component and state are visible.
6. Uses the real panel controls to select Hungarian when necessary.
7. Captures the rendered page as a PNG and closes the browser.

Chromium, rather than Puppeteer itself, loads and executes the real Angular application. Puppeteer controls the browser, queries the resulting DOM, dispatches UI events, waits for visible state, and takes the screenshot. The panel does not need to know that Puppeteer is controlling it.

There are two communication mechanisms because they serve different purposes. MQTT supplies the charger state that panel-ui renders. Puppeteer controls the Chromium browser that displays that state. In simplified sequence:

```text
1. panel_layout_checks --scenario state over MQTT--> panel-ui
2. panel_layout_checks --Puppeteer commands--------> Chromium
3. Chromium ----------loads over HTTP--------------> panel-ui
4. Chromium ----------returns screenshot-----------> panel_layout_checks
```

The first step prepares what the panel should display. The remaining steps open that prepared panel in a browser and capture the result.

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

Two scenarios are implemented:

### `single-ready`

- Uses the recorded `dual_ready.json` fixture.
- Reduces the system structure and routing to satellite 1, connector 2.
- Renders one ready CCS connector in Hungarian.
- Run with `npm run screenshot:minimal`.
- Writes `output/screenshots/minimal-single-ready-hu.png`.

### `dual-charging`

- Uses the complete recorded `dual_charging.json` fixture.
- Renders connector A ready and connector B charging at 36 kW and 19 percent SoC.
- Renders Hungarian status labels. The instruction remains English because the fixture playlist contains only an English translation.
- Run with `npm run screenshot:dual-charging`.
- Writes `output/screenshots/minimal-dual-charging-hu.png`.

The old charging fixture needed two compatibility adjustments for the current panel:

- The scenario supplies `session.active = true` because the fixture has `session.isCharging = true`, while the current panel requires both values.
- The scenario adds `hu` to `AvailableUiLanguages`, then Puppeteer selects `Magyar` through the panel language menu.

The implementation also:

- Enables the panel's supported `screenShotMode=true` data path.
- Replays transient connector state while the panel is open so component lifecycle changes do not lose it.
- Waits for scenario-specific visible content before capturing.
- Keeps full-stack capture non-invasive: it publishes no synthetic MQTT and does not change the language.
- Validates both scenarios through `npm run check`.

## Phases

### Phase 0: validate the lightweight approach - pending

- Compare the synthetic `single-ready` capture with an equivalent full-stack ready state.
- Explain all meaningful visual differences before treating the scenario as equivalent.

### Phase 1: establish the charging baseline - complete

- Added `single-ready` and `dual-charging` from recorded fixtures.
- Rendered the expected ready and charging states in Hungarian.
- Traced the visible charging values and labels to fixture data.
- Kept both scenarios reproducible through the real panel.

### Phase 2: compare charging with the full stack - next

- Reproduce equivalent single-ready and dual-charging states with the full stack.
- Capture them without synthetic MQTT publication.
- Explain every meaningful visual difference.

### Phase 3: reduce to one charging connector

- Derive a single-CCS charging scenario from the validated dual fixture.
- Reduce system structure, routing, and connector states together.

### Phase 4: reproduce the reference target

- Set 21 percent SoC, 7.2 kW, 0.73 kWh, and 400 V.
- Enable vehicle limitation, mobile QR, simulation mode, and the stop action.
- Reproduce `references/reference-charging-hu.png` at 1024 x 600.

### Phase 5: automate layout checks

- Run scenarios across configured languages and station configurations.
- Detect clipped text and suspicious text/icon intersections.
- Produce annotated screenshots and machine-readable reports.

## Next session

Validate the two synthetic scenarios against equivalent full-stack states before changing fixture values or reducing the charging layout.

1. Start the standalone panel and regenerate both synthetic screenshots.
2. Stop the standalone panel.
3. Start the single-connector full stack with `/home/jose/Documents/Documentation/Kempower/charger_applications/general_start_scripts/start_all_apps_single_2.0.sh`.
4. Capture its ready state with `npm run screenshot:full` and compare it with `single-ready`.
5. Stop that stack and start the dual OCPP 2.0 stack with `/home/jose/Documents/Documentation/Kempower/charger_applications/general_start_scripts/start_all_apps_dual_2.0.sh`.
6. Reproduce connector A ready and connector B charging as closely as possible to the fixture.
7. Capture with `node src/screenshot.js --scenario dual-charging --capture-only` and compare it with `dual-charging`.
8. Record every meaningful difference and decide whether the fixture compatibility adjustments should remain.

This phase is complete when both scenarios have controlled full-stack comparison results and no unexplained visual differences remain.
