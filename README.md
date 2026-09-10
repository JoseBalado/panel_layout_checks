# Panel layout checks

Independent local tooling for reviewing translated Kempower panel layouts. It runs the real panel and communicates through the panel's real MQTT interface, while replacing the other charger applications with reproducible synthetic scenarios. The folder can be moved without changing its internal paths.

## Setup

Requirements:

- Node.js 22.12 or newer.
- A local `charger-node-mono` checkout containing the real panel and recorded panel-state fixtures.
- `mosquitto`, `mosquitto_pub`, and `mosquitto_sub` installed locally.

Install this tool's dependencies:

```bash
npm install
```

The tested environment runs Mosquitto as a systemd service. Its configuration must expose native MQTT on port 1883 and MQTT over WebSocket on port 1884:

```bash
sudo systemctl start mosquitto
ss -ltn '( sport = :1883 or sport = :1884 )'
```

## Current step

The CLI validates and lists the declarative scenario. It can publish individual MQTT messages and generate the complete `single-ready` MQTT publication plan through the locally installed `mosquitto_pub` command.

```bash
npm run check
```

With the real Angular panel running at the configured `panelUrl`, generate a Hungarian `single-ready` screenshot at the configured 1024 x 600 viewport:

```bash
npm run screenshot:minimal
```

This starts no charger applications. Using the real panel and MQTT is intentional: the rendered application and its input path are the same as in the full charger stack. The minimum test stack is:

1. Mosquitto with MQTT on port 1883 and MQTT over WebSocket on port 1884.
2. The real panel frontend from `charger-node-mono/projects/services/panel`.
3. This tool, acting as the panel's MQTT data source.

This is the normal workflow for this project. Run the standalone panel and this tool; do not start the full charger stack as well. The full-stack procedure below is a temporary confidence-building measure for each synthetic scenario. Use it exceptionally when accepting a new or materially changed scenario, or when a synthetic result looks suspect. Once a scenario has been shown to reproduce the relevant full-stack panel state, routine layout checks for that scenario should use only the standalone panel and this tool.

### Normal workflow: start the panel

From the `charger-node-mono` repository root, start the Angular development server:

```bash
cd /home/jose/development/kempower/charger-node-mono
npx nx run panel:start
```

The panel is ready when the terminal shows:

```text
Watch mode enabled. Watching for file changes...
Local: http://localhost:4200/
```

This terminal is not waiting for input. Leave it running and open a second terminal in this repository to capture the minimal-stack screenshot:

```bash
cd /home/jose/development/kempower/panel_layout_checks
npm run screenshot:minimal
```

If `npx` asks to install Nx, cancel it and verify that the first command was run from the `charger-node-mono` repository root. Stop the panel with Ctrl+C when all screenshots are finished.

The default output is `output/screenshots/minimal-single-ready-hu.png`.

### Optional verification: compare with the full single-connector stack

This procedure is not required for normal layout checks. Use it as an exceptional acceptance or diagnostic check, not on every run. A scenario can move to the normal lightweight workflow after its output has been compared successfully with the same state produced by the full charger stack. Repeat the comparison only after material changes to the scenario or panel input contract, or when a result gives reason for doubt.

Do not run both stacks at the same time. Stop the standalone panel first so that the full-stack panel can use port 4200. Then run the maintained startup script. It expects no existing tmux session named `session1`:

```bash
/home/jose/Documents/Documentation/Kempower/charger_applications/general_start_scripts/start_all_apps_single_2.0.sh
```

Enter the sudo password when prompted. The script configures the single CCS connector, creates tmux session `session1`, starts SECCV3, EVSim, the OCPP simulator, session manager, NCM, the panel, and both EVSim UI services, then attaches to tmux. It also publishes retained cloud and authorization configuration and enables its configured development-cloud connection. Inspect the external script before running it when those side effects are unwanted. No EVSim command is needed for the ready state.

Wait until the session-manager pane reports connector 2 as `AVAILABLE` and the panel pane reports `Local: http://localhost:4200/`. Leave tmux running, open another terminal in this repository, and capture the full-stack image:

```bash
npm run screenshot:full
```

`screenshot:full` is capture-only: it does not publish or modify any MQTT data. Both captures use the real Angular panel at 1024 x 600. The minimal capture publishes synthetic connector state; the full capture receives connector state from the running charger applications. Retained panel configuration is kept consistent for the comparison.

When finished, stop all applications started in tmux:

```bash
tmux kill-session -t session1
```

## Current status

Proven with the lightweight stack:

- The real Angular panel can run with only Mosquitto and synthetic MQTT input from this tool.
- Minimal captures enable the panel's official `screenShotMode`, which subscribes to the synthetic `kempower/panel/state/<satellite>/<connector>` topics.
- Transient connector states are republished throughout capture so they survive panel subscription and component lifecycle changes.
- The panel selects Hungarian and renders the `single-ready` view at 1024 x 600.
- The panel renders the recorded dual layout with connector A ready and connector B charging at 36 kW and 19 percent SoC.
- The status text is Hungarian (`ELÉRHETŐ`), while the current instruction text remains English in both captures.
- `npm run screenshot:minimal` publishes the fixture and captures it.
- `npm run screenshot:dual-charging` publishes the charging fixture and captures it.
- `npm run screenshot:full` captures the existing panel state without publishing MQTT messages.

Not proven yet:

- The corrected screenshot-mode captures have not yet been compared with matching full-stack captures.
- Menus, dialogs, time-dependent values, and all other panel states are not covered yet.

## Implementation map

- `scenarios.json` defines the broker, panel URL, viewport, configured languages, and implemented scenario entries.
- `src/index.js` is the CLI for configuration validation, dry runs, and MQTT publication.
- `src/scenario.js` loads recorded fixtures and builds MQTT publications. It reduces `dual_ready.json` to connector `1/2` for `single-ready` and replays both states and the complete structure from `dual_charging.json` for `dual-charging`.
- `src/screenshot.js` drives the real panel with Puppeteer. It selects the requested scenario, enables screenshot mode for synthetic captures, keeps transient state alive, waits for the scenario-specific view, and selects Hungarian through the real panel controls.
- `src/mqtt.js` invokes the locally installed `mosquitto_pub` command.
- `output/` contains ignored generated screenshots. `references/` contains tracked source images that define visual targets.

## Scenario catalog

The long-term catalog should cover the following user-visible states. These are possible scenarios, not claims that the generators and screenshot commands already implement them.

### Main charging flows

- Single ready.
- Dual ready.
- Triple ready.
- Single charging.
- Dual charging with RFID.
- Dual charging with RFID and mobile QR code.
- Triple charging.
- Charging ended, including delivered energy, duration, price, and receipt QR variants.

### Authorization and connector states

- Authorization required.
- RFID reading and checking.
- Authorization accepted.
- Authorization failure, including an invalid or wrong token.
- Connector selection after authorization on a multi-connector station.
- Authorization to stop an active session.
- Vehicle checking before charging starts.
- Connector unavailable, disabled, initializing, communication-not-ready, hardware-failure, and main-switch-off states.

### Menus, dialogs, and operational views

- Language selection.
- Information and system-information views.
- Pricing and tariff details.
- Settings, event log, and charging details.
- OCPP display-message dialogs.
- Regulatory information.
- Maintenance mode.

Each scenario must eventually be exercised across relevant languages, connector counts, plug types, authorization methods, QR settings, and display options. Interactive menus and dialogs require Puppeteer actions in addition to MQTT publications.

### Recorded fixture starting points

In this project, a fixture is a saved snapshot of known panel input data. It contains the configuration, station structure, and connector states needed to reproduce a particular screen through MQTT. Replaying the same fixture makes the result repeatable; changing selected fields creates a derived scenario for a specific test.

The monorepo currently provides these snapshots under `projects/tools/panel-screenshot/recordedStates`:

- `dual_ready.json`
- `dual_charging.json`
- `triple_ready.json`

They are source material for deterministic scenarios, not the final scenario catalog. A generated scenario may replay a fixture unchanged first, then reduce or override it in small verified steps.

### Language strategy

English is the panel's default language and remains part of the required coverage. Because it is the default and is exercised most often during development, English layout problems are also more likely to be noticed and corrected early through normal development work.

Hungarian is the initial reference and layout stress-test language, not the panel default. Its relatively long words put pressure on constrained labels, the motivating text-over-icon problem was observed in Hungarian, and the tracked charging reference is Hungarian. These factors make it the best initial candidate for developing and proving the overlap checks.

The project is not limited to Hungarian. Its goal is to detect overlapping or clipped text in common panel scenarios across all supported languages, including English. After the initial Hungarian scenarios establish the workflow, each applicable scenario should be exercised in every configured language.

## Station configurations

The authoritative station-configuration scripts are kept at:

```text
/home/jose/development/kempower/charger-node-mono/x_scripts/station-configuration
```

Review that directory whenever a scenario needs a realistic system structure. The available layout families currently include:

- Single CCS2 movable charger, with or without a DC meter.
- Dual CCS2 movable charger with dynamic or sequential routing, with an optional DC meter.
- Sequential CHAdeMO plus CCS2 movable charger.
- Development C-station with two CCS2 connectors and one metered AC socket.
- Standalone satellite configuration.
- Empty cabinet configuration.
- Static cabinet configurations, including a single-satellite CCS2 cabinet and a four-satellite/eight-output dual-CCS layout.

The concrete layout scripts include `defaultMovableStructure.sh`, `defaultMovableStructureWithMeter.sh`, `defaultMovableStructure2CCS.sh`, `defaultMovableStructure2CCSWithMeter.sh`, `sequentialMovableStructure2CCS.sh`, `chademoCcsSequentialMovable.sh`, `devCStation2CCS1AC.sh`, `defaultSatelliteStructure.sh`, `emptyCabinetStructure.sh`, `salkkuDefault.sh`, `salkkuMcS1.sh`, and `test3CabinetStatic8DualCCS.sh`.

These scripts publish retained station configuration and invoke `update_station_configuration_dev.sh` to synchronize development configuration. `resetSecurityProfile.js` and `update_station_configuration_dev.sh` are helpers rather than panel-layout definitions. Inspect a script before running it because its effects are not limited to this tool.

## Ready-screen proof correction

On 2026-09-08, `minimal-single-ready-hu.png` and `full-single-ready-hu.png` were captured and found to be byte-for-byte identical with SHA-256 `f7dffa5f3aad8c576dc53b9de941ca783564931c781638e64c2d635c907b38e2`.

Phase 1 investigation found that the minimal capture had opened the panel without `screenShotMode=true`. In normal mode the panel does not subscribe to `kempower/panel/state/<satellite>/<connector>`, so that comparison did not prove that the synthetic connector state produced the ready screen.

The tool now enables the official panel screenshot mode for minimal captures. The corrected `minimal-single-ready-hu.png` has SHA-256 `4b847b73e0a8e8e8bf0bc658ff0ee20508b933fa0f9de3ee75be2335d13828b5`, while the previous full-stack image remains `f7dffa5f3aad8c576dc53b9de941ca783564931c781638e64c2d635c907b38e2`. A new controlled full-stack comparison is required before claiming equivalence.

## Dual-charging baseline

Completed on 2026-09-10 with the standalone panel, Mosquitto, and this tool:

- `dual-charging` replays the complete `dual_charging.json` system structure and both connector states.
- Connector A is ready with the fixture's `DisplayMessageCtrlr.Number = "A"`, `plugType = "ChaDeMo"`, and `MaxPowerDisplay = "40"`.
- Connector B is charging with `DisplayMessageCtrlr.Number = "B"`, `session.isCharging = true`, `powerkW = 36`, and `SoC = 19`.
- The 20-40 kW ranges are shown because `DisplayCtrlr.ShowPowerRange` is enabled. The center QR code is shown because `MobileQrCodeEnabled` is enabled.
- The status labels are Hungarian. The instruction remains English because the recorded playlist contains only the English translation `Use App, Tag or QR-code to start charging`.
- The resulting `minimal-dual-charging-hu.png` has SHA-256 `3708eea4b39a4e39bd3186721f63c304914a686ac42ab7a73b027c0c1b4dc3a7`.

Two compatibility adjustments are required by the current panel version:

- The 2023 charging fixture has `session.isCharging = true` but no `session.active`. The current panel requires both fields to select its charging component, so the scenario supplies `active = true` only when a charging fixture omits it.
- Screenshot mode deliberately starts in English and the fixture's available-language list omits Hungarian. The scenario adds the requested language to `AvailableUiLanguages`, and Puppeteer selects `Magyar` through the real language menu after configuration initialization settles.

## Reference charging screen

The tracked target for this work is [`references/reference-charging-hu.png`](references/reference-charging-hu.png). It is an unchanged copy of the supplied source image and has SHA-256 `c9f0f5c66110d04b3ff636d18f92ef9a9745a04db80e9a33c788e45ca8204fe9`.

![Hungarian charging reference](references/reference-charging-hu.png)

The reference is a 720 x 422 capture with effectively the same aspect ratio as the 1024 x 600 test viewport. It is not another ready-screen baseline: it defines the charging state that the roadmap is working toward. The visible target includes:

- Hungarian charging status.
- 21 percent state of charge.
- 7.2 kW charging power.
- 0.73 kWh delivered energy.
- A central battery visualization and 400 V label.
- Vehicle power limitation.
- A mobile follow-up QR code.
- Demo/simulation mode.
- A stop action.

Compared with the proven `single-ready` screenshot, the reference replaces the ready-state power and connector instructions with live charging values, a battery, charging limitations, a session QR code, and a stop control. Because the images represent different states and resolutions, they are compared structurally and semantically at this stage. Pixel comparison becomes meaningful after the reference scenario is reproduced at 1024 x 600.

Use another configuration file:

```bash
node src/index.js --config /absolute/path/to/scenarios.json --list
```

Scenario generation reads the recorded fixture from `/home/jose/development/kempower/charger-node-mono` by default. Override that repository location when needed:

```bash
CHARGER_NODE_MONO_ROOT=/another/path/charger-node-mono \
	node src/index.js --scenario single-ready --language hu
```

## MQTT

MQTT commands are dry runs unless `--publish` is provided:

```bash
node src/index.js \
	--mqtt-topic kempower/test/panel-layout-checks \
	--mqtt-message '{"status":"ok"}'
```

Publish the message:

```bash
node src/index.js \
	--mqtt-topic kempower/test/panel-layout-checks \
	--mqtt-message '{"status":"ok"}' \
	--publish
```

Add `--retain` only for configuration or state that intentionally needs to remain in the broker. The broker host and port are configured in `scenarios.json`.

Preview the complete `single-ready` publication plan in Hungarian:

```bash
node src/index.js --scenario single-ready --language hu
```

Publish it to the configured broker:

```bash
node src/index.js --scenario single-ready --language hu --publish
```

The scenario is derived from the repository's recorded dual-ready panel fixture and reduced to its single CCS connector. Scenario execution is a dry run unless `--publish` is provided.

## Automatic layout checks

Because the tool opens the real Angular panel with Puppeteer, it can inspect the rendered DOM automatically. No image recognition is required for most cases.

The planned flow is:

1. Publish a scenario in one language.
2. Wait until the panel finishes rendering.
3. Find every visible text element and icon.
4. Measure their rendered rectangles with `getBoundingClientRect()`.
5. Detect intersections, clipping, and overflow.
6. Repeat for every configured language.
7. Save failures to JSON and capture evidence screenshots.

For two rectangles, overlap exists when:

```javascript
function rectanglesOverlap(text, icon) {
	return (
		text.left < icon.right &&
		text.right > icon.left &&
		text.top < icon.bottom &&
		text.bottom > icon.top
	);
}
```

Puppeteer could execute something like:

```javascript
const problems = await page.evaluate(() => {
	const textElements = [...document.querySelectorAll('[data-layout-text]')];
	const iconElements = [...document.querySelectorAll('[data-layout-icon]')];

	return textElements.flatMap((textElement) => {
		const text = textElement.getBoundingClientRect();

		return iconElements
			.filter((iconElement) => {
				const icon = iconElement.getBoundingClientRect();

				return (
					text.left < icon.right &&
					text.right > icon.left &&
					text.top < icon.bottom &&
					text.bottom > icon.top
				);
			})
			.map((iconElement) => ({
				text: textElement.textContent.trim(),
				textElement: textElement.outerHTML,
				iconElement: iconElement.outerHTML,
			}));
	});
});
```

It can also detect text clipped by its own container:

```javascript
const isOverflowing =
	element.scrollWidth > element.clientWidth ||
	element.scrollHeight > element.clientHeight;
```

A stronger check uses `Range.getClientRects()` to measure the actual text glyph area rather than the entire containing element. This matters because a button may legitimately contain both an icon and text while their actual painted areas do not overlap.

The main challenge is distinguishing bugs from intentional combinations. For example:

- An icon and label inside the same button are expected.
- Text rendered over a background image may be expected.
- Hidden elements must be ignored.
- SVGs, pseudo-elements, transforms, and animations need special handling.

The reliable approach is to give important panel elements stable markers, for example:

```html
<span data-layout-text>ELÉRHETŐ</span>
<mat-icon data-layout-icon>...</mat-icon>
```

Then the checker can understand which elements are text and icons without depending on fragile CSS class names.

The future implementation belongs in `src/screenshot.js`, after the panel reaches the expected state and before the screenshot is taken. It should produce both:

- A JSON report containing element selectors, text, coordinates, language, and scenario.
- An annotated screenshot showing each suspicious intersection.

This means the checks can be automated. Human review is still useful when accepting new layouts or tuning allowed combinations, but routine language checks can fail automatically in CI whenever text is clipped or intersects an icon.

## Full roadmap

Work through these phases in order. Each phase should end with a reproducible screenshot, an explanation of meaningful differences, updated documentation, and a commit before the next phase begins.

### Phase 0: validate the test approach - correction pending

- Reproduce the single-ready screen with synthetic MQTT data.
- Repeat the single-connector full-stack comparison using the corrected screenshot-mode path.
- Keep the resulting screenshots and comparison result as proof that the lightweight approach uses the real panel correctly.

### Phase 1: establish the charging baseline - complete

- Replayed the system structure and connector data from `dual_charging.json`, with the two current-panel compatibility adjustments documented above.
- Rendered and inspected the real dual-charging view in Hungarian.
- Traced the visible connector labels, plug type, power limits, charging power, SoC, QR code, and instruction text to the fixture.
- Reproduced `single-ready` through the corrected screenshot-mode path as a regression check.

### Phase 2: compare charging with the full stack

- Start the matching dual-connector OCPP 2.0 stack with `/home/jose/Documents/Documentation/Kempower/charger_applications/general_start_scripts/start_all_apps_dual_2.0.sh`. Review the script first because it publishes retained configuration and enables configured cloud connections.
- Put the connectors into the same charging state represented by the fixture.
- Capture the full-stack screen without synthetic publication.
- Compare the minimal and full-stack images and explain every meaningful difference before changing the fixture.

### Phase 3: reduce to one charging connector

- Derive a single-CCS charging scenario from the verified dual fixture.
- Reduce the system structure, routing, and connector states together.
- Compare the reduced synthetic screen with an equivalent single-connector full-stack screen.

### Phase 4: make the target values deterministic

- Set Hungarian, 21 percent state of charge, 7.2 kW charging power, 0.73 kWh delivered energy, and 400 V.
- Enable vehicle power limitation, mobile follow-up QR, simulation mode, and the stop action.
- Confirm which MQTT fields control each visible component and document them.

### Phase 5: reproduce the reference screen

- Capture the deterministic scenario at 1024 x 600.
- Compare it structurally with `references/reference-charging-hu.png`, accounting for the reference's 720 x 422 resolution.
- Resolve all unexplained text, layout, icon, and state differences.
- Establish the resulting 1024 x 600 image as the reproducible charging baseline.

### Phase 6: generalize the tooling

- Add scenario and language selection to the screenshot command.
- Add state-specific readiness checks instead of hard-coding the ready view.
- Produce consistent filenames, comparison output, and machine-readable results.
- Keep every previously verified scenario as a regression check.

### Phase 7: expand the scenario catalog

- Add the remaining ready and charging layouts first.
- Add authorization, connector failure, and charging-ended states next.
- Add menus, dialogs, and maintenance views with Puppeteer interactions where MQTT alone is insufficient.

### Phase 8: exercise configuration and language coverage

- Run applicable scenarios across the station configurations documented above.
- Run each scenario in its relevant configured languages.
- Detect overflow and suspicious text/icon intersections.
- Generate a screenshot gallery and JSON report.

### Handoff before the next session (2026-09-10)

Work completed so far:

- Created a portable Node.js tool with declarative broker, panel, viewport, language, and scenario configuration.
- Added CLI validation, scenario listing, MQTT dry runs, direct MQTT publication, and retained-message support through `mosquitto_pub`.
- Built `single-ready` from the recorded `dual_ready.json` fixture by selecting connector `1/2`, reducing the system structure to that connector, and applying scenario-specific display and authorization settings.
- Added Puppeteer capture of the real Angular panel at 1024 x 600, including retained configuration publication, repeated transient state publication, Hungarian rendering detection, and ready-view detection.
- Added a capture-only mode for recording an already running full-stack panel without modifying MQTT state.
- Corrected minimal captures to use the panel's official screenshot mode; this invalidated the previous byte-identical proof and must be followed by a new controlled full-stack comparison.
- Added and verified the Hungarian `dual-charging` baseline with connector B at 36 kW and 19 percent SoC.
- Preserved the supplied Hungarian charging image as the target reference and documented its visible values, fixture sources, station configurations, scenario catalog, language strategy, and phased roadmap.
- Re-ran `npm run check` and the image hash comparison successfully on 2026-09-10. Before this documentation update, `main` was clean at commit `6f1f203` (`docs: clarify lightweight and full-stack verification workflows`).

Resume at Phase 2. Compare the corrected synthetic dual-charging capture with a matching full-stack state before reducing the fixture or tuning it toward the reference values. Also repeat the single-ready comparison because the original proof did not use screenshot mode. The exact procedure and completion criteria are in **Next session: compare corrected captures with the full stack** below.

## Next session: compare corrected captures with the full stack

The next objective is to verify that the corrected screenshot-mode scenarios reproduce equivalent full-stack states. Do not reduce the charging fixture or tune it toward the reference image until this comparison is understood.

1. Preserve the corrected minimal captures and their hashes before starting the full stack.
2. Repeat the single-connector full-stack ready capture and explain every difference from `minimal-single-ready-hu.png`.
3. Start the dual-connector OCPP 2.0 stack with the documented startup script and reproduce connector A ready plus connector B charging as closely as possible to the fixture.
4. Capture the full-stack dual screen without synthetic MQTT publication.
5. Compare the minimal and full-stack dual images and trace meaningful differences to state, configuration, timing, or fixture age.
6. Update the proof status and only then decide whether the compatibility adjustments should remain in the scenario generator.

The session is complete when both corrected minimal scenarios have controlled full-stack comparison results and no unexplained visual differences remain.
