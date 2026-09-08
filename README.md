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

### Start the panel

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

### Start the full single-connector stack

Stop the standalone panel first so that the full-stack panel can use port 4200. Then run the maintained startup script. It expects no existing tmux session named `session1`:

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

The monorepo currently provides these snapshots under `projects/tools/panel-screenshot/recordedStates`:

- `dual_ready.json`
- `dual_charging.json`
- `triple_ready.json`

They are source material for deterministic scenarios, not the final scenario catalog. A generated scenario may replay a fixture unchanged first, then reduce or override it in small verified steps.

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

## Roadmap to the reference screen

With the ready-screen proof complete, progress in small steps:

1. Replay the existing `dual_charging.json` fixture unchanged and confirm that the real charging view renders.
2. Compare that unchanged charging fixture with a corresponding full-stack charging screen.
3. Reduce the fixture to one charging CCS connector and compare again.
4. Make charging values deterministic and confirm that each value appears in the expected component.
5. Reproduce `references/reference-charging-hu.png` at 1024 x 600 with Hungarian, 21 percent state of charge, 7.2 kW power, 0.73 kWh delivered energy, vehicle power limitation, mobile QR code, and a simulated session.

Only after these comparisons should the tool expand to the full screen catalog. Later coverage must include main states, menus and dialogs, connector layouts, and configuration variants; menus and dialogs may require real Puppeteer interactions in addition to MQTT input.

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

## Planned automation

1. Replay and verify `dual_charging.json` as the next scenario.
2. Add scenario and language selection to the screenshot command.
3. Add the remaining main-state scenarios, followed by authorization flows and interactive dialogs.
4. Exercise applicable scenarios against the station configurations above.
5. Detect overflow and suspicious text/icon intersections.
6. Generate a screenshot gallery and JSON report.