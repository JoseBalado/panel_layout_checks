# Panel layout checks

## What this tool does

This tool renders the real Kempower Angular panel with controlled MQTT input and captures screenshots for layout testing. It replaces the other charger applications with reproducible scenarios, allowing panel states to be checked without starting the full charger stack.

For each synthetic capture, it loads a recorded panel-state fixture, publishes the required MQTT configuration and connector state, opens the panel in its official screenshot mode, selects Hungarian through the real UI, and saves a 1024 x 600 screenshot.

The tool currently captures known panel states. Automatic text clipping and text/icon overlap detection is planned but not implemented.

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
