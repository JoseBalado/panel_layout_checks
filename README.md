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
- The panel receives retained configuration and transient connector state through its normal MQTT subscriptions.
- The panel selects Hungarian and renders the `single-ready` view at 1024 x 600.
- The status text is Hungarian (`ELÉRHETŐ`), while the current instruction text remains English in both captures.
- `npm run screenshot:minimal` publishes the fixture and captures it.
- `npm run screenshot:full` captures the existing panel state without publishing MQTT messages.
- The minimal-stack and full-stack PNG files are byte-for-byte identical at 1024 x 600.

Not proven yet:

- Only `single-ready` has an implemented scenario generator.
- Menus, dialogs, time-dependent values, and all other panel states are not covered yet.

## Implementation map

- `scenarios.json` defines the broker, panel URL, viewport, configured languages, and implemented scenario entries.
- `src/index.js` is the CLI for configuration validation, dry runs, and MQTT publication.
- `src/scenario.js` loads recorded fixtures and builds MQTT publications. It currently accepts only `single-ready`, reads `dual_ready.json`, and reduces it to connector `1/2`.
- `src/screenshot.js` drives the real panel with Puppeteer. It currently hard-codes `single-ready`, Hungarian, and the ready-view selector, so Phase 1 must make those choices scenario-aware.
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

## Ready-screen proof

Completed on 2026-09-08:

1. Captured `minimal-single-ready-hu.png` from synthetic MQTT input.
2. Started the single-connector OCPP 2.0 full stack and confirmed connector 2 was available.
3. Captured `full-single-ready-hu.png` without synthetic MQTT publication.
4. Compared the files visually and by SHA-256.

Both files have SHA-256 `f7dffa5f3aad8c576dc53b9de941ca783564931c781638e64c2d635c907b38e2`.
There are no visual, layout, text, or pixel differences. This proves that the lightweight scenario reproduces the full-stack single-ready screen exactly under the tested configuration; it does not assert that every displayed string has a Hungarian translation.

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

### Phase 0: validate the test approach - complete

- Reproduce the single-ready screen with synthetic MQTT data.
- Compare it with the single-connector full stack.
- Keep the byte-identical screenshots and SHA-256 result as proof that the lightweight approach uses the real panel correctly.

### Phase 1: establish the charging baseline - next session

- Replay the system structure and connector data from `dual_charging.json` unchanged, overriding only the UI language to Hungarian for the initial layout test.
- Render and inspect the real dual-charging view.
- Trace every visible value back to the fixture.
- Preserve the existing single-ready behavior as a regression check.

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
- Verified that the synthetic minimal-stack and real full-stack `single-ready` captures are byte-for-byte identical. Both files have SHA-256 `f7dffa5f3aad8c576dc53b9de941ca783564931c781638e64c2d635c907b38e2`.
- Preserved the supplied Hungarian charging image as the target reference and documented its visible values, fixture sources, station configurations, scenario catalog, language strategy, and phased roadmap.
- Re-ran `npm run check` and the image hash comparison successfully on 2026-09-10. Before this documentation update, `main` was clean at commit `6f1f203` (`docs: clarify lightweight and full-stack verification workflows`).

Resume at Phase 1. Implement only `dual-charging` by replaying `dual_charging.json` unchanged except for the Hungarian language override, make screenshot selection and readiness detection scenario-aware, and retain `single-ready` as the regression check. Do not reduce the charging fixture or tune it toward the reference values yet. The exact procedure and completion criteria are in **Next session: replay dual charging unchanged** below.

## Next session: replay dual charging unchanged

The next objective is to prove that the real panel can render the existing `dual_charging.json` fixture through this tool. Preserve its system structure and connector data unchanged; the only intended payload override is `DisplayCtrlr.DefaultUiLanguage = "hu"`, using Hungarian as the initial layout stress-test language. Do not reduce the fixture, tune values to match the reference image, or add other scenarios yet.

1. Start Mosquitto and the standalone real panel using the instructions above. The full charger stack is not needed for this first step.
2. Inspect `/home/jose/development/kempower/charger-node-mono/projects/tools/panel-screenshot/recordedStates/dual_charging.json`. It contains `playlist`, `systemStructure`, `productCode`, and two panel-state messages: connector `1/1` is ready and connector `1/2` is charging.
3. Use the recorded charging values as initial assertions: connector `1/2` has 19 percent SoC, 36 kW, 423 V, 12 Wh, vehicle power limitation, a simulated session, mobile QR enabled, and RFID/mobile/EMV authorization settings. Do not change these values in this phase.
4. Add one `dual-charging` scenario that publishes both connector states and preserves the fixture's system structure. Apply only the Hungarian language override described above.
5. Extend the screenshot command just enough to select `dual-charging` and wait for a visible `app-dual-charging` view instead of the ready-screen class. Keep `single-ready` working unchanged.
6. Publish the scenario through MQTT and capture `output/screenshots/minimal-dual-charging-hu.png` at 1024 x 600.
7. Compare the rendered screen with the fixture data and explain where every visible charging value comes from.
8. Run `npm run check`, reproduce `minimal-single-ready-hu.png` as a regression check, update this README with the result, and commit the verified checkpoint.

The session is complete when the dual-charging screenshot is reproducible from Mosquitto, the real panel, and this tool; the screenshot command still reproduces `single-ready`; and all visible values in the new screen are understood. A full-stack charging comparison belongs to the following phase, not this session.
