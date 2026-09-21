# Panel layout coverage

This document separates configured coverage from captures that have actually been rendered and reviewed. It is a living inventory for Phase 6, not a claim of complete panel-ui coverage.

Scenario implementation order is defined in [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md). Main user-facing screens take priority over popup expansion.

## Languages

Panel-ui declares 25 locales in `projects/packages/charger-config/src/locales.ts`, and has a matching JSON translation asset for every code under `projects/services/panel/src/assets/localizations`.

| Status | Languages |
| --- | --- |
| Rendered and reviewed | English (`en`), Finnish (`fi`), Norwegian (`no`), Swedish (`se`), German (`de`), Italian (`it`), French (`fr`), Spanish (`es`), Dutch (`nl`), Russian (`ru`), Bulgarian (`bg`), Lithuanian (`lt`), Polish (`pl`), Romanian (`ro`), Hungarian (`hu`), Luxembourgish (`lb`), Danish (`da`), Catalan (`ca`), Icelandic (`is`), Slovak (`sk`), Estonian (`et`), Latvian (`lv`), Slovene (`sl`), Croatian (`hr`), Czech (`cs`) |

The original matrix completed all 100 combinations: 25 languages times four scenarios. The new `triple-ccs-charging` scenario has been rendered and reviewed in English and Hungarian; its remaining 23 languages have not yet been rendered.

## Expanded language baseline

| Scenario | Finding counts | Non-stress findings |
| --- | --- | --- |
| `single-ready` | 25 languages with 0 | None |
| `single-charging` | 21 languages with 0; 4 with 1 | Visible issues in `hu` (heading/button) and `lt` (text/QR); `nl` and `pl` are detector-only shadow/edge contacts |
| `dual-charging` | 19 languages with 0; 6 with 1 | Available-state text touches the CCS plug in `da`, `hr`, `it`, `nl`, `no`, and `sk` |
| `reference-charging` | 21 languages with 3; 4 with 4 | The same four raw language-specific results, plus three intentional long connector-name findings in every language; `nl` and `pl` are not visible collisions |
| `triple-ccs-charging` | `en` has 2; `hu` has 3; 23 languages not yet rendered | The AC supplementary note intersects the plug icon in both reviewed languages; the Hungarian charging heading also reaches the battery graphic |

These are detector findings, not automatic pass/fail results. Each non-stress pattern remains a candidate product issue until its annotated screenshot and image bounds are reviewed during fix selection.

The reviewed problems, exact translated text, and colliding UI elements are recorded separately in [LAYOUT_FINDINGS.md](LAYOUT_FINDINGS.md).

## Existing scenarios

| Scenario | Visual state | Reproduction status | Validation status |
| --- | --- | --- | --- |
| `single-ready` | One ready CCS connector | Synthetic MQTT from `dual_ready.json` | Verified in all 25 languages |
| `single-charging` | One focused charging connector | Synthetic MQTT from `dual_charging.json` | Verified in all 25 languages |
| `dual-charging` | Two connectors, one ready and one charging | Synthetic MQTT from `dual_charging.json` | Verified in all 25 languages |
| `reference-charging` | Charging with tariff, QR, vehicle limit, and long connector name | Synthetic MQTT from `dual_charging.json` | Verified in all 25 languages |
| `triple-ccs-charging` | Three connectors: ChaDeMo and AC ready, right-side CCS charging | Synthetic MQTT composed from `triple_ready.json` and `dual_charging.json` | Verified in `en` and `hu`; full-stack equivalence not yet checked |

## State feasibility inventory

### Main screens

| State or surface | Known control path | Current classification | Next evidence needed |
| --- | --- | --- | --- |
| Single ready | One connector in system structure plus a ready connector state | Directly reproducible and reviewed in 25 languages | Add publication tests for structure filtering and explicit metadata |
| Dual ready | Two connectors in system structure plus two ready states | Missing; recorded `dual_ready.json` is available | Normalize to a current supported dual configuration, compare with the full stack, then run 25 languages |
| Triple ready | Three connectors in system structure plus three ready states | Missing; recorded `triple_ready.json` is available | Verify fixture metadata and product configuration, compare if uncertain, then run 25 languages |
| Single charging | One connector in system structure plus a charging state | Directly reproducible and reviewed in 25 languages | Add publication tests and retain known language findings |
| Dual ready plus charging | Per-side state selected independently by the dual panel | Right-side charging baseline reviewed in 25 languages | Validate mirrored or simultaneous combinations before adding them |
| Triple connector layout: one CCS charging | Three devices selected by system structure; connector 2 uses the charging state | Fixture-dependent, directly reproducible | Expand the reviewed baseline beyond `en` and `hu`, then compare with an equivalent full-stack state if available |
| Triple connector layout: other or simultaneous charging | Panel-ui independently selects ready, charging, or ended content for each position | UI path exists; hardware feasibility and payload validity unknown | Ask a tester which combinations are supported, confirm power sharing, and obtain representative connector-specific states |
| Preparing and authorization | Focused connector `active` page plus authorization overlays | Missing | Record and validate representative cable, RFID, mobile, and payment transitions |
| Ended session and receipt | Single `ended` page and dual/triple ended components plus completed session fields | Missing | Trace minimum completed-session payload and receipt dependencies |
| Connector unavailable | Ready component maintenance branch and translated reason | Missing | Record representative disabled reasons and verify single/multi layouts |
| Station maintenance | Station-wide maintenance overlay and reason | Missing | Trace minimum connector/system publications and capture translated reasons |

### Secondary surfaces

| State or surface | Known control path | Current classification | Next evidence needed |
| --- | --- | --- | --- |
| Charging details | Touching the charging battery opens the popup; `forcedPage=ChargingDetails` is also supported in screenshot mode | Likely sequence/config driven | After main-screen coverage, select the language, open the popup through the real battery interaction, and verify it with fixture data |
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
