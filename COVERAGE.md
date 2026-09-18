# Panel layout coverage

This document separates configured coverage from captures that have actually been rendered and reviewed. It is a living inventory for Phase 6, not a claim of complete panel-ui coverage.

## Languages

Panel-ui declares 25 locales in `projects/packages/charger-config/src/locales.ts`, and has a matching JSON translation asset for every code under `projects/services/panel/src/assets/localizations`.

| Status | Languages |
| --- | --- |
| Rendered and reviewed | English (`en`), Finnish (`fi`), Norwegian (`no`), Swedish (`se`), German (`de`), Italian (`it`), French (`fr`), Spanish (`es`), Dutch (`nl`), Russian (`ru`), Bulgarian (`bg`), Lithuanian (`lt`), Polish (`pl`), Romanian (`ro`), Hungarian (`hu`), Luxembourgish (`lb`), Danish (`da`), Catalan (`ca`), Icelandic (`is`), Slovak (`sk`), Estonian (`et`), Latvian (`lv`), Slovene (`sl`), Croatian (`hr`), Czech (`cs`) |

The original matrix completed all 100 combinations: 25 languages times four scenarios. The new `triple-ccs-charging` scenario has been rendered and reviewed in English and Hungarian; its remaining 23 languages are configured but not yet verified.

## Expanded language baseline

| Scenario | Finding counts | Non-stress findings |
| --- | --- | --- |
| `single-ready` | 25 languages with 0 | None |
| `dual-charging` | 19 languages with 0; 6 with 1 | Available-state text touches the CCS plug in `da`, `hr`, `it`, `nl`, `no`, and `sk` |
| `single-charging` | 21 languages with 0; 4 with 1 | Charging heading touches the details button in `hu`, `nl`, and `pl`; Lithuanian vehicle-limit text reaches the QR area |
| `reference-charging` | 21 languages with 3; 4 with 4 | The same `hu`, `nl`, `pl`, and `lt` intersections, plus three intentional long connector-name findings in every language |
| `triple-ccs-charging` | `en` has 2; `hu` has 3; 23 languages not yet rendered | The AC supplementary note intersects the plug icon in both reviewed languages; the Hungarian charging heading also reaches the battery graphic |

These are detector findings, not automatic pass/fail results. Each non-stress pattern remains a candidate product issue until its annotated screenshot and image bounds are reviewed during fix selection.

## Existing scenarios

| Scenario | Visual state | Reproduction status | Validation status |
| --- | --- | --- | --- |
| `single-ready` | One ready CCS connector | Synthetic MQTT from `dual_ready.json` | Verified in all 25 languages |
| `dual-charging` | Two connectors, one ready and one charging | Synthetic MQTT from `dual_charging.json` | Verified in all 25 languages |
| `single-charging` | One focused charging connector | Synthetic MQTT from `dual_charging.json` | Verified in all 25 languages |
| `reference-charging` | Charging with tariff, QR, vehicle limit, and long connector name | Synthetic MQTT from `dual_charging.json` | Verified in all 25 languages |
| `triple-ccs-charging` | Three connectors: ChaDeMo and AC ready, right-side CCS charging | Synthetic MQTT composed from `triple_ready.json` and `dual_charging.json` | Verified in `en` and `hu`; full-stack equivalence not yet checked |

## State feasibility inventory

| State or surface | Known control path | Current classification | Next evidence needed |
| --- | --- | --- | --- |
| Ready and charging | Connector state plus display and system-structure MQTT | Directly reproducible | Add materially different ready and charging content/configuration variants |
| Dual connector layout | Two connector states plus system structure | Directly reproducible | Add combinations where both connectors have layout-risk content |
| Triple connector layout: one CCS charging | Three devices selected by system structure; connector 2 uses the charging state | Fixture-dependent, directly reproducible | Expand the reviewed baseline beyond `en` and `hu`, then compare with an equivalent full-stack state if available |
| Triple connector layout: other or simultaneous charging | Panel-ui independently selects ready, charging, or ended content for each position | UI path exists; hardware feasibility and payload validity unknown | Ask a tester which combinations are supported, confirm power sharing, and obtain representative connector-specific states |
| Ended session and receipt | Navigation page `ended` plus completed session fields | Unknown | Trace minimum completed-session payload and receipt dependencies |
| Charging details | `forcedPage=ChargingDetails` in screenshot mode plus charging metrics | Likely sequence/config driven | Add URL support and verify the popup with real fixture data |
| Info, settings, language, pricing, history, and system information popups | `forcedPage` URL parameter in screenshot mode | Likely sequence/config driven | Verify required settings and content for each popup |
| Regulatory popup | Rendered by panel-ui but not accepted by the current forced-page allowlist | Unknown | Trace its normal browser interaction and required metadata |
| Authorization flows | Authorization fields rendered by `app-auth-steps` | Unknown | Inventory distinct RFID, mobile, and payment visual states and payloads |
| EMV payment | Session state plus payment-terminal services and hardware configuration | Possibly external/full-stack dependent | Determine whether recorded MQTT and terminal mocks are sufficient |
| Reservations | Per-connector reservation MQTT topics | Likely synthetic MQTT | Capture a real payload and verify ready/charging variants |
| Error and alarm states | Session error codes and alarms | Unknown | Map codes to distinct rendered components and record representative payloads |
| Maintenance, initialization, and factory mode | Charger status, disabled connectors, system state, and switch input | Likely synthetic MQTT | Trace minimum retained and transient publications |
| Playlist/custom content | Playlist configuration and optional online content | Fixture dependent | Separate local deterministic media from network-dependent content |
| Time-based transitions and popup expiry | Navigation delays, idle reset, and popup timers | Sequence driven | Add deterministic waits or browser interaction where layout changes materially |

## Working rules

- Do not count a configured or dry-run combination as verified coverage.
- Compare synthetic and full-stack captures whenever the synthetic state may omit a dependency or transition.
- Prefer representative high-risk states over every theoretical field combination.
- Name multi-connector scenarios for the charging position or combination they actually cover; do not use `triple-charging` as an umbrella label.
- Do not synthesize AC or ChaDeMo charging by relabeling the existing CCS charging payload.
- Keep known findings visible until the expanded baseline supports a product-level fix.
- Do not make findings fail CI until expected findings and detector exclusions have been reviewed across representative coverage.
