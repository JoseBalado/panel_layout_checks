# Panel layout checks

Local tooling for reviewing translated Kempower panel layouts. This folder is independent of the
`charger-node-mono` repository and can be moved without changing its internal paths.

## Current step

The CLI validates and lists declarative scenarios. It can publish individual MQTT messages and generate the
complete `single-ready` MQTT publication plan through the locally installed `mosquitto_pub` command. It does not
open a browser yet.

```bash
npm run check
```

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

The scenario is derived from the repository's recorded dual-ready panel fixture and reduced to its single CCS
connector. Scenario execution is a dry run unless `--publish` is provided.

## Planned steps

1. Open the panel at 1024 x 600 and capture a screenshot.
2. Run each scenario in the configured languages.
3. Detect overflow and suspicious text/icon intersections.
4. Generate a screenshot gallery and JSON report.