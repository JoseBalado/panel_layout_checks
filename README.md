# Panel layout checks

Local tooling for reviewing translated Kempower panel layouts. This folder is independent of the
`charger-node-mono` repository and can be moved without changing its internal paths.

## Current step

The CLI validates and lists declarative scenarios. It can also publish individual MQTT messages through the
locally installed `mosquitto_pub` command. It does not generate complete scenario payloads or open a browser yet.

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

## Planned steps

1. Generate and publish one scenario's complete structure and panel state through MQTT.
2. Open the panel at 1024 x 600 and capture a screenshot.
3. Run each scenario in the configured languages.
4. Detect overflow and suspicious text/icon intersections.
5. Generate a screenshot gallery and JSON report.