# Panel layout checks

Local tooling for reviewing translated Kempower panel layouts. This folder is independent of the
`charger-node-mono` repository and can be moved without changing its internal paths.

## Current step

The CLI validates and lists the declarative scenario. It can publish individual MQTT messages and generate the complete `single-ready` MQTT publication plan through the locally installed `mosquitto_pub` command.

```bash
npm run check
```

With the real Angular panel running at the configured `panelUrl`, generate a Hungarian `single-ready` screenshot at the configured 1024 x 600 viewport:

```bash
npm run screenshot:minimal
```

This starts no charger applications. The minimum test stack is:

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

This terminal is not waiting for input. Leave it running and open a second terminal in this repository to capture
the minimal-stack screenshot:

```bash
cd /home/jose/development/kempower/panel_layout_checks
npm run screenshot:minimal
```

If `npx` asks to install Nx, cancel it and verify that the first command was run from the `charger-node-mono`
repository root. Stop the panel with Ctrl+C when all screenshots are finished.

The default output is `output/screenshots/minimal-single-ready-hu.png`.

### Start the full single-connector stack

Stop the standalone panel first so that the full-stack panel can use port 4200. Then run the maintained startup
script:

```bash
/home/jose/Documents/Documentation/Kempower/charger_applications/general_start_scripts/start_all_apps_single_2.0.sh
```

Enter the sudo password when prompted. The script configures the single CCS connector, creates tmux session
`session1`, starts SECCV3, EVSim, the OCPP simulator, session manager, NCM, the panel, and both EVSim UI services,
then attaches to tmux. No EVSim command is needed for the ready state.

Wait until the session-manager pane reports connector 2 as `AVAILABLE` and the panel pane reports
`Local: http://localhost:4200/`. Leave tmux running, open another terminal in this repository, and capture the
full-stack image:

```bash
npm run screenshot:full
```

`screenshot:full` is capture-only: it does not publish or modify any MQTT data. Both captures use the real Angular panel at 1024 x 600; only the source of its MQTT state differs.

## Current status

Proven with the lightweight stack:

- The real Angular panel can run with only Mosquitto and synthetic MQTT input from this tool.
- The panel receives retained configuration and transient connector state through its normal MQTT subscriptions.
- The real Hungarian translation and `single-ready` view render at 1024 x 600.
- `npm run screenshot:minimal` publishes the fixture and captures it.
- `npm run screenshot:full` captures the existing panel state without publishing MQTT messages.
- The minimal-stack and full-stack PNG files are byte-for-byte identical at 1024 x 600.

Not proven yet:

- Only `single-ready` has an implemented scenario generator.
- Menus, dialogs, time-dependent values, and all other panel states are not covered yet.

## Ready-screen proof

Completed on 2026-09-08:

1. Captured `minimal-single-ready-hu.png` from synthetic MQTT input.
2. Started the single-connector OCPP 2.0 full stack and confirmed connector 2 was available.
3. Captured `full-single-ready-hu.png` without synthetic MQTT publication.
4. Compared the files visually and by SHA-256.

Both files have SHA-256 `f7dffa5f3aad8c576dc53b9de941ca783564931c781638e64c2d635c907b38e2`.
There are no visual, layout, text, or pixel differences. This proves that the lightweight scenario reproduces the
full-stack single-ready screen exactly under the tested configuration.

## Roadmap to the reference screen

After the ready-screen proof succeeds, progress in small steps:

1. Replay the existing `dual_charging.json` fixture unchanged and confirm that the real charging view renders.
2. Compare that unchanged charging fixture with a corresponding full-stack charging screen.
3. Reduce the fixture to one charging CCS connector and compare again.
4. Make charging values deterministic and confirm that each value appears in the expected component.
5. Reproduce the final reference layout with Hungarian, 21 percent state of charge, 7.2 kW power, 0.73 kWh
   delivered energy, vehicle power limitation, mobile QR code, and a simulated session.

Only after these comparisons should the tool expand to the full screen catalog. Later coverage must include main
states, menus and dialogs, connector layouts, and configuration variants; menus and dialogs may require real Puppeteer interactions in addition to MQTT input.

Use another configuration file:

```bash
node src/index.js --config /absolute/path/to/scenarios.json --list
```

The charger repository defaults to `/home/jose/development/kempower/charger-node-mono`. Override it when needed:

```bash
CHARGER_NODE_MONO_ROOT=/another/path/charger-node-mono npm run check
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

Add `--retain` only for configuration or state that intentionally needs to remain in the broker. The broker host
and port are configured in `scenarios.json`.

Preview the complete `single-ready` publication plan in Hungarian:

```bash
node src/index.js --scenario single-ready --language hu
```

Publish it to the configured broker:

```bash
node src/index.js --scenario single-ready --language hu --publish
```

The scenario is derived from the repository's recorded dual-ready panel fixture and reduced to its single CCS connector. Scenario execution is a dry run unless `--publish` is provided.

## Planned steps

1. Run each scenario in the configured languages.
2. Detect overflow and suspicious text/icon intersections.
3. Generate a screenshot gallery and JSON report.