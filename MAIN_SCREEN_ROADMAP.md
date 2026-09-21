# Main-screen coverage roadmap

This is the primary development roadmap for panel layout checks. The first goal is representative coverage of the screens users normally see. Secondary popups and exhaustive edge combinations come after the main-screen baseline.

Use [COVERAGE.md](COVERAGE.md) for the complete tested/not-tested inventory and [LAYOUT_FINDINGS.md](LAYOUT_FINDINGS.md) for reviewed layout problems.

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
| 2 | `dual-ready` | Two available connectors | Missing, add next | Start from `dual_ready.json`; normalize both connectors and station metadata to a current supported dual configuration, then compare with the equivalent full stack |
| 3 | `triple-ready` | Three available connectors | Missing | Start from `triple_ready.json`; first verify that its connector types, names, power values, and product code still represent a supported station |
| 4 | `single-charging` | One charging CCS2 connector | Reviewed in 25 languages | Derived from the validated charging recording; four detector findings are recorded, two visibly confirmed |
| 5 | `dual-charging` | Left ready, right charging | Reviewed in 25 languages | It does not cover the mirrored position or both connectors charging |
| 6 | `single-preparing` | Connected/authorized but not yet charging | Missing | Trace and record a representative active-session transition; do not fabricate authorization fields without validating the rendered path |
| 7 | `single-ended` | Completed charging session | Missing | Obtain or build a validated completed-session payload including the fields used by receipt and payment content |
| 8 | Connector unavailable | Ready layout with one unavailable or disabled connector | Missing | Record representative disabled reasons and verify which are user-visible and translated |
| 9 | Station maintenance | Station-wide maintenance screen and reason | Missing | Trace the minimum connector/system state and validate representative translated reason text |
| 10 | Authorization and payment | RFID, mobile, EMV, and failure overlays on the main flow | Missing | Inventory materially different rendered states; external payment dependencies may require mocks or the full stack |
| 11 | Triple CCS charging | Triple layout with right-side CCS charging | Reviewed only in English and Hungarian | Complete the remaining languages after the simpler triple-ready baseline is established |

Only add mirrored, simultaneous, or connector-specific multi-charging combinations after a tester confirms that the hardware configuration supports them and representative payloads are available.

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

For `dual-ready`, the current dual-charging baseline suggests the normalization candidate: two CCS2 connectors, connector 1 unnamed, connector 2 named `2`, both at `40 kW`, and product code `T500P40CC5CS`. Confirm those values against an equivalent current full-stack ready state before adopting them; do not assume the old fixture's CHAdeMO/CCS names and power range are current.

## Immediate work

1. Add publication tests for `single-ready` to lock down its one-output structure, one route, one state topic, connector metadata, language settings, QR setting, authorization setting, and product code.
2. Add `dual-ready` from the recorded ready fixture with explicit current dual-station metadata.
3. Render and compare `dual-ready` in English against an equivalent full-stack state.
4. After equivalence is established, run and review all 25 languages and record findings.
5. Add `triple-ready`, confirm its product code, connector types, names, and power values with a tester or equivalent full-stack station, then establish its language baseline.
6. Continue through preparing, ended, unavailable, maintenance, and authorization states in the priority order above.

Popup work, including `ChargingDetails`, should wait until these primary screens have representative coverage.

### Next-session starting point

Start in `test/scenario.test.js` by adding a `single-ready` publication test. Assert one output, one matching static route, only topic `kempower/panel/state/1/2`, plug type `CCS`, connector name `2`, `40 kW` values, requested language configuration, disabled QR and authorization, and product code `T500P40C5CS`. The source ready state has no `plugTypeDetail`; decide and validate whether future normalized scenarios should set `CCS2` explicitly rather than silently asserting it.

Once that test passes, add `dual-ready`; do not begin with popup or product-layout changes. Record new visual findings in [LAYOUT_FINDINGS.md](LAYOUT_FINDINGS.md), and update [COVERAGE.md](COVERAGE.md) only after captures are rendered and reviewed.
