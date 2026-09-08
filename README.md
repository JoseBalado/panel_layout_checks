# Panel layout checks

Local tooling for reviewing translated Kempower panel layouts. This folder is independent of the
`charger-node-mono` repository and can be moved without changing its internal paths.

## Current step

The CLI validates and lists declarative scenarios. It can publish individual MQTT messages and generate the complete `single-ready` MQTT publication plan through the locally installed `mosquitto_pub` command.

```bash
npm run check
```

With the real Angular panel running at the configured `panelUrl`, generate a Hungarian `single-ready` screenshot at the configured 1024 x 600 viewport:

```bash
npm run screenshot
```

This starts no charger applications. The minimum test stack is:

1. Mosquitto with MQTT on port 1883 and MQTT over WebSocket on port 1884.
2. The real panel frontend from `charger-node-mono/projects/services/panel`.
3. This tool, acting as the panel's MQTT data source.

The default output is `output/screenshots/minimal-single-ready-hu.png`. After starting the full charger stack, configuring Hungarian, and placing it in the same ready state, capture the comparison image with:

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

Not proven yet:

- A minimal-stack screenshot has not been compared with the equivalent full-stack screenshot.
- Only `single-ready` has an implemented scenario generator. The other entries in `scenarios.json` are placeholders.
- Menus, dialogs, time-dependent values, and all other panel states are not covered yet.

## Next session: basic ready-screen proof

The immediate next task is to validate the simplest screen already implemented. Do not add another scenario yet.

1. Start Mosquitto and the real Angular panel only.
2. Run `npm run screenshot:minimal` to create `minimal-single-ready-hu.png` from synthetic MQTT input.
3. Start the full charger stack with one ready connector and configure the panel language as Hungarian.
4. Run `npm run screenshot:full` to create `full-single-ready-hu.png` without publishing MQTT data.
5. Compare the images and explain every meaningful difference.

This proves whether the lightweight approach can reproduce one real full-stack screen. Do not proceed until the
comparison is understood.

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