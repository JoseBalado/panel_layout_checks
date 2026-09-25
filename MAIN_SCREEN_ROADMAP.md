# Main-screen coverage roadmap

This is the primary development roadmap for panel layout checks. The first goal is representative coverage of the screens users normally see. Secondary popups and exhaustive edge combinations come after the main-screen baseline.

Use [COVERAGE.md](COVERAGE.md) for the complete tested/not-tested inventory. Analyzed captures update their language section under `findings/<scenario>.md` automatically.

## Concepts

A scenario, a fixture, and a validation are different things:

- A **scenario** is the exact user-visible state being tested, such as one ready connector or two ready connectors.
- A **fixture** is recorded MQTT source data. Its filename describes the station where it was recorded, not every scenario that may safely reuse one of its connector states.
- A **validation** establishes that the transformed fixture renders the intended scenario. Configuration checks or dry runs do not establish visual equivalence.

Panel-ui chooses single, dual, or triple layout from the published system structure. A connector state copied from a dual recording does not by itself force a dual layout.

### Equivalence policy

- `single-ready` is the reference example: its transformed synthetic capture and equivalent full-stack capture had identical rendered pixels at 1024 x 600 after metadata normalization.
- A new scenario that changes connector count or station metadata must be compared with an equivalent full-stack state before its 25-language matrix is treated as a baseline.
- Compare decoded pixels or a reviewed visual diff, because PNG encoding bytes can differ without rendered pixels differing.
- Record the result in this roadmap and update [COVERAGE.md](COVERAGE.md) from missing to reviewed only after the screenshots have been inspected.
- When an equivalent full-stack state cannot be produced, label the scenario fixture-dependent and record the missing validation explicitly.

## Priority order

| Order | Scenario | Main screen | Status | Source and next evidence |
| --- | --- | --- | --- | --- |
| 1 | `single-ready` | One available CCS connector | Reviewed in 25 languages | Derived from connector 2 in `dual_ready.json`; synthetic and equivalent full-stack captures were visually identical after normalization |
| 2 | `dual-ready` | Two available connectors | Synthetic matrix complete in 25 languages; fixture-dependent | Current detector reports zero findings; equivalent dual full-stack comparison remains pending |
| 3 | `triple-ready` | Three available connectors | Synthetic matrix complete in 25 languages; fixture-dependent | Normalized from `triple_ready.json` as ChaDeMo `A` at 40 kW, CCS2 `B` at 40 kW, and AC `C` at 22 kW; equivalent triple full-stack comparison remains pending |
| 4 | `single-charging` | One charging CCS2 connector | Current matrix complete in 25 languages | Derived from the validated charging recording; current findings include a repeated simulation-label/400 V badge contact plus language-specific heading and vehicle-limitation contacts |
| 5 | `dual-charging` | Left ready, right charging | Current matrix complete in 25 languages | Current detector reports zero findings; it does not cover the mirrored position or both connectors charging |
| 6 | CCS pre-charge states | Connected and authorized but not yet charging | Four static matrices complete in 25 languages | `single-cable-detected`, `single-ev-detected`, `single-insulation-test`, and `single-preparing` each report zero findings |
| 7 | `single-ended` | Completed charging session, cable still connected | Synthetic matrix complete in 25 languages; fixture-dependent | Stopped-session fields follow the sessmgr lifecycle; equivalent full-stack comparison and post-unplug receipt coverage remain pending |
| 8 | Connector unavailable | Ready layout with one unavailable or disabled connector | Missing | Record representative disabled reasons and verify which are user-visible and translated |
| 9 | Station maintenance | Station-wide maintenance screen and reason | Missing | Trace the minimum connector/system state and validate representative translated reason text |
| 10 | Authorization and payment | RFID, mobile, EMV, and failure overlays on the main flow | Missing | Inventory materially different rendered states; external payment dependencies may require mocks or the full stack |
| 11 | Triple CCS charging | Triple layout with right-side CCS charging | Current matrix complete in 25 languages; fixture-dependent | AC supplementary note intersects the Type2 icon in every language; equivalent triple full-stack comparison remains pending |

Only add mirrored, simultaneous, or connector-specific multi-charging combinations after a tester confirms that the hardware configuration supports them and representative payloads are available.

## CCS pre-charge state evidence

Preparing is a real sessmgr state, not a proposed synthetic state. The CCS session controller emits the sequence `CableDetected` -> `EVDetected` -> `InsulationTest` -> `PrepareToCharge` -> `Charging`. On the initial cable event it starts an active session with `evPresent: true`, `cableIsConnected: true`, `isCharging: false`, and `chargingState: CableDetected`. Connector status derives `isPreparing: true` for that state and the later pre-charge states.

These states are related but not pixel-equivalent. Panel-ui shows a distinct progress position for each one. `CableDetected` also shows the hold-the-plug-steady instruction, while `EVDetected`, `InsulationTest`, and `PrepareToCharge` show the generic preparing-to-charge instruction. They are represented as separate static scenarios because layout checks do not need to replay the timing between states.

None of the existing `dual_ready.json`, `dual_charging.json`, or `triple_ready.json` recordings contains a complete preparing session. The static scenarios therefore start from the recorded ready CCS connector and apply the fields emitted by sessmgr for each phase. The AC state with `isPreparing: true` in `triple_ready.json` has no connected-session or charging-state fields and is not used as evidence for this screen.

The pre-charge baselines use implicit authorization. This is a real free-mode combination and prevents panel-ui's screenshot-mode authorization override from replacing the preparing content with an authentication prompt. Authorization methods and pending/failed authorization remain separate future scenarios.

## Single-ended evidence

`single-ended` covers the first ended phase after charging stops while the CCS cable remains connected. Sessmgr sets `isCharging: false`, `chargingState: Stopped`, and `chargingEndTime` at this point. Panel-ui selects its single-connector `app-ended` view when `chargingEndTime` is present and `checkConnection` is false, and displays the charging summary, translated end reason, and cable-disconnect guidance.

The scenario derives the real charging session from `dual_charging.json`, filters the topology to its CCS connector, and applies fixed start/end timestamps, 21-to-82 percent SoC, 12.34 kWh transferred energy, and the translated `Local` stop reason. Simulation mode, mobile QR, receipt QR, and charging-cost display are explicitly disabled so test-only UI and external network, receipt, or tariff behavior cannot alter this production baseline.

This does not cover the second ended phase after cable removal. Sessmgr publishes `cableDisconnectedTimestamp` during unplug and later publishes `ended`, `endTime`, and finally `active: false`. Panel-ui then changes the illustration and can show receipt or mobile QR content. Treat that as separate follow-up coverage because it has different layout and external configuration dependencies.

## Why `single-ready` uses `dual_ready.json`

The repository currently has only three recorded source files: `dual_ready.json`, `dual_charging.json`, and `triple_ready.json`. There is no separately recorded single-ready fixture.

For `single-ready`, scenario generation:

1. Selects the recorded state for satellite 1, connector 2, which is a ready CCS connector.
2. Removes connector 1 from the system structure.
3. Removes static routes to the removed output.
4. Publishes only connector 2's transient panel state.
5. Overrides the current scenario metadata: connector name `2`, `40 kW` power values and note, disabled authorization, disabled mobile QR, and product code `T500P40C5CS`.
6. Configures the requested language.

The transformation changes the structure from two outputs and two routes to one output and one route. The source connector remains a real recorded ready state; it is not converted from another plug type or charging state.

This reuse did alter the initial visual result before normalization: the old recording displayed connector name `B` and `20 - 40 kW`. Those values were replaced with current single-station metadata. After that change, the synthetic and equivalent full-stack ready captures had identical rendered pixels at 1024 x 600.

## Risk and policy for fixture reuse

The current `single-ready` result is credible for its tested configuration because the controlling topology is filtered, visible station metadata is explicit, and equivalence was checked against the full stack. Reusing the fixture is not itself a reason to discard the existing 25-language baseline.

There is still maintenance risk because each recorded connector state contains a broad settings snapshot from the original station. Fields not explicitly overridden can affect future panel behavior after configuration or UI changes.

Apply these rules to every scenario:

1. Name the scenario after the rendered state, not the source fixture.
2. Document the fixture and every structural transformation.
3. Make layout-relevant station metadata explicit in `scenarios.json` instead of relying on accidental fixture values.
4. Add publication tests for connector selection, system-structure filtering, routing, metadata, and optional UI settings.
5. Compare with an equivalent full-stack capture when topology or configuration has been transformed.
6. Do not create a charging state for one plug type by relabeling another plug type's payload.
7. Treat a configured or dry-run matrix entry as unverified until screenshots are rendered and reviewed.

For `dual-ready`, the implemented normalization follows the current dual-charging baseline: two CCS2 connectors, connector 1 unnamed, connector 2 named `2`, both at `40 kW`, and product code `T500P40CC5CS`. The source states are genuine recorded ready states, but the local full stack currently exposes only one CCS connector, so the equivalent dual comparison remains pending.

## Immediate work

1. Run the complete matrix after the explicit `simulated: false` normalization of `single-charging` and `single-ended`. This regenerates all 276 configured captures as one consistent baseline; the existing `single-charging` findings are stale and `single-ended` has no current findings file.
2. Keep `reference-charging` simulated because its reviewed Hungarian target includes the demo label and its offline QR behavior depends on simulation mode. Do not include it in the production-baseline rerun.
3. Add unavailable, maintenance, and authorization scenarios in the priority order above, with representative validated payloads. Add the post-unplug receipt branch separately when representative receipt configuration is available.
4. Review and classify the complete findings inventory, then prioritize panel-ui fixes. The known `triple-ready` AC note/plug overlap remains a product-fix candidate, but it does not take priority over completing coverage.
5. Add the missing `single-ready` publication test for structure filtering and explicit metadata, and compare `dual-ready` and `triple-ready` with equivalent full-stack configurations when those configurations are available.

Popup work, including `ChargingDetails`, should wait until these primary screens have representative coverage.

### Next-session starting point

Start by running `npm run analyze:matrix`. This runs 11 baseline scenarios in all 25 languages plus the Hungarian-only `reference-charging` check, for 276 captures total. `single-charging` and `single-ended` now publish `simulated: false`; the existing `single-charging` findings describe the prior simulated captures, and `single-ended` has no current findings file. Review the new outliers and update this roadmap and `COVERAGE.md`; then begin tracing representative connector-unavailable reasons.

The previous `single-ended` matrix covered a stopped CCS session while its cable remained connected but inherited simulation mode from the source fixture. Every reported finding involved that test-only label. The scenario is now non-simulated and awaits a replacement matrix; it remains fixture-dependent until an equivalent full-stack stopped session is available. Post-unplug receipt and mobile QR content remain separate future coverage.

The current `triple-charging` matrix reports two AC supplementary-note/Type2 contacts in every language. Dutch, Danish, and Croatian also report an available-label/400 V badge contact, while Hungarian reports a low-opacity charging-heading/battery contact. Representative English, Danish, Croatian, and Hungarian annotated screenshots confirm these as visible review candidates. The scenario remains fixture-dependent until an equivalent triple full-stack state is available.

The current `dual-charging` matrix reports zero findings in all 25 languages. Representative screenshots from Danish, Croatian, Dutch, and Slovak were reviewed because those languages had candidates under the earlier detector; the current captures are visually clean. The scenario still covers only left ready plus right charging, not mirrored or simultaneous charging.

The previous `single-charging` matrix reports a simulation-label/400 V badge contact in every language. Dutch and Hungarian also report the charging heading against the details button, while Lithuanian reports vehicle-limitation text against the mobile-link icon. The scenario is now non-simulated and awaits a replacement matrix to determine which production-facing findings remain.

The existing `triple-ready` findings contain one clear pattern: the AC supplementary note intersects hundreds of opaque Type2 pixels in every language. Dutch, Danish, and Croatian retain voltage-badge candidates for later visual review; Croatian also retains a low-opacity CCS2 contact. Keep these in the findings inventory until coverage is complete and product fixes can be prioritized together.

The scenario remains fixture-dependent. Its recorded playlist publishes the `kp_drop_in_qr.png` ready image, and its static routing maps the two DC outputs while leaving the AC output unrouted. Compare it with an equivalent triple full-stack state when suitable hardware configuration is available.
