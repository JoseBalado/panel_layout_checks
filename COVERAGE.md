# Panel layout coverage

This document separates configured coverage from captures that have actually been rendered and reviewed. It is not a claim of complete panel-ui coverage.

Scenario implementation order is defined in [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md). Main user-facing screens take priority over popup expansion.

## Configured languages

Panel-ui declares 25 locales in `projects/packages/charger-config/src/locales.ts`, and has a matching JSON translation asset for every code under `projects/services/panel/src/assets/localizations`.

| Status | Languages |
| --- | --- |
| Configured for every matrix | English (`en`), Finnish (`fi`), Norwegian (`no`), Swedish (`se`), German (`de`), Italian (`it`), French (`fr`), Spanish (`es`), Dutch (`nl`), Russian (`ru`), Bulgarian (`bg`), Lithuanian (`lt`), Polish (`pl`), Romanian (`ro`), Hungarian (`hu`), Luxembourgish (`lb`), Danish (`da`), Catalan (`ca`), Icelandic (`is`), Slovak (`sk`), Estonian (`et`), Latvian (`lv`), Slovene (`sl`), Croatian (`hr`), Czech (`cs`) |

The original matrix completed 100 combinations using an earlier detector: 25 languages times four scenarios. Under the current detector, all 17 baseline scenarios have current findings for all 25 languages. A complete 426-capture matrix run on 2026-09-30 (17 baseline scenarios in 25 languages plus the Hungarian-only `reference-charging` check) followed the occlusion change; the 401 captures that existed before it kept exactly the same findings and ignored findings. `single-charging` and `single-ended` are non-simulated production baselines. `reference-charging` intentionally remains a simulated Hungarian regression tied to its reviewed visual reference, not a production baseline. A baseline scenario without current findings for all 25 languages is unfinished analysis. The dual scenarios matched the local dual stack on 2026-10-05; the synthetic ended scenario and the triple scenarios are not full-stack-equivalent yet. The latest complete run was on 2026-10-13: 36 scenarios, 876 captures, 640 reported findings, with glyph ink placed on the font baseline and the `image-overlap` finding (125 of the 640: RFID logo over the Visa card in `single-auth-to-stop-emv`, progress bar over the plug in the four pre-charge scenarios). About 55 of the authorization findings are descenders that touch opaque near-white image pixels; they are not visible and are kept reported for visual triage (see "Full rerun after Q5c and Q5d" in the roadmap).

## Current analysis status

| Scenario | Finding counts | Non-stress findings |
| --- | --- | --- |
| `single-ready` | 25 languages with 0 | None |
| `dual-ready` | 25 languages with 0 | None; remote playlist pixels were inspected and opaque white image padding was excluded |
| `triple-ready` | 21 languages with 2; `no` and `da` with 3; `nl` and `hr` with 4 | AC supplementary note visibly intersects the middle Type2 icon in every language; Norwegian, Dutch, Danish, and Croatian retain voltage-badge candidates, while Dutch also has a low-opacity CCS2 contact |
| `single-charging` | 15 languages with 0; `bg`, `ca`, `es`, `hr`, `lb`, `pl`, `ru`, and `sl` with 1; `lt` with 2; `hu` with 3 | With the cloud online (the explicit default since 2026-10-02) the mobile QR is shown, and its `Follow the charging on mobile` text overflows its 63 px box by 23 to 53 px in 10 languages; the Lithuanian vehicle-limit text also touches the QR. The Hungarian charging heading visibly intersects the details button (reported as both contact and overflow). The Dutch heading only enters the baked-in drop shadow of the details button, and Slovak and Czech headings have a minor accented-capital overflow; both are ignored by rule after visual review |
| `dual-charging` | 25 languages with 0 | None; Slovak and Czech minor diacritic overflow is ignored by rule |
| `single-ended` | 25 languages with 0 | None; minor 2-4 px diacritic overflow in 10 languages is ignored by rule |
| `single-cable-detected` | 25 languages with 0 | None; Swedish minor diacritic overflow is ignored by rule; renders the hold-the-plug-steady instruction and first CCS progress step |
| `single-ev-detected` | 25 languages with 0 | None; renders the preparing instruction and second CCS progress step |
| `single-insulation-test` | 25 languages with 0 | None; renders the preparing instruction and third CCS progress step |
| `single-preparing` | 25 languages with 0 | None; renders the preparing instruction and fourth CCS progress step |
| `reference-charging` | Targeted `hu` recheck has 8 | Long connector-name stress findings, including its overflow, Hungarian heading/button intersection, mobile-follow text overflow, and simulation-label/400 V badge contact; not part of the 25-language baseline |
| `dual-unavailable` | 22 languages with 0; `bg`, `pl`, and `ca` with 1 | The translated `Maintenance` heading on the disabled right connector is clipped by the screen edge. Additional manual design issues are listed in the roadmap design review |
| `triple-unavailable-ac` | 15 languages with 0; `no`, `it`, `es`, `ru`, `bg`, `pl`, and `ca` with 1; `nl`, `da`, and `hr` with 2 | The translated `Maintenance` heading in the disabled middle AC column is clipped at the column edge in `bg`, `ca`, `da`, `es`, `it`, `pl`, and `ru` (Italian loses only the final letter). The AC note/Type2 overlap disappears because the note is hidden. Norwegian, Dutch, Danish, and Croatian retain the `triple-ready` badge candidates |
| `triple-unavailable-ccs` | 19 languages with 2; `no`, `nl`, `bg`, `da`, `ca`, and `hr` with 3 | The translated `Maintenance` heading on the disabled right CCS2 connector is clipped by the screen edge in `bg` and `ca`. The AC note/Type2 overlap from `triple-ready` remains in every language; Norwegian, Dutch, Danish, and Croatian retain the left badge candidate |
| `triple-hw-failure-ccs-medium` | 19 languages with 3; `no`, `nl`, `bg`, `da`, `ca`, and `hr` with 4 | New in every language: the 30-character reason renders at 20 px, wraps to two lines, and overflows its fixed 25 px box by 16 px into empty space. The remaining findings match `triple-unavailable-ccs` |
| `triple-hw-failure-ccs-long` | 19 languages with 3; `no`, `nl`, `bg`, `da`, `ca`, and `hr` with 4 | New in every language: the 63-character reason renders at 16 px, wraps to two lines, and overflows its fixed 25 px box by 8 px into empty space. Its longest code widens the reason line from 310 to 326 px, ending 12 px before the screen edge. The remaining findings match `triple-unavailable-ccs` |
| `triple-charging` | 18 languages with 2; `no`, `da`, and `hr` with 3; `ru` and `lb` with 4; `nl` and `hu` with 5 | AC supplementary note visibly intersects the Type2 icon in every language. In Dutch, Russian, Hungarian, and Luxembourgish the charging heading wraps below its 59 px slot, overflows by about 40 px, and collides with the lightning icon and power value; the lightning icon is painted over part of the second line. Dutch, Danish, and Croatian available labels intersect the 400 V badge; the Hungarian heading also touches the battery outline |
| `single-maintenance` | 23 languages with 0; `hu` and `lt` with 1 | The translated `Maintenance underway` heading can be at most 512 px wide because it is positioned at `left: 50%`. The Hungarian and Lithuanian headings wrap to two lines and the second line touches the wrench image. Spanish (492 px) and Dutch (482 px) are closest to the limit |
| `single-auth-prompt-rfid`, `-mobile`, `-rfid-mobile`, `-none` | 25 languages with 0 each | None |
| `single-auth-prompt-emv`, `-mobile-emv` | 10 languages with 0; `se`, `fr`, `es`, `bg`, `ro`, `hu`, `lb`, `ca`, `sk`, `et`, `hr`, `cs` with 1; `ru`, `pl`, `sl` with 2 | The `Bank card` label (fixed 200 px, ellipsis) is truncated in `ca`, `cs`, `es`, `fr`, `hr`, `pl`, `ru`, `sk`, `sl`, and its descenders are clipped in `hu` and `et`. The hold text overflow in `se`, `bg`, `ru`, `pl`, `sl`, `ro`, `lb` is a 1.5 px descender on white image pixels, not visible |
| `single-auth-prompt-rfid-emv`, `-rfid-emv-terminal`, `-rfid-mobile-emv` | 10 languages with 0; most others with 1 or 2; `ru` with 3 | Same truncation, clipping, and invisible hold-text overflow; the truncated Russian label also touches the contactless symbol in the card image. The `bg` prompt heading overflow (4 px onto the light terminal image) is not visible |
| `single-auth-invalid`, `-emv-declined` | 14 languages with 0; `es`, `bg`, `ro`, `ca`, `is` with 1; `ru`, `lt`, `pl`, `lb`, `sl`, `hr` with 2 | The detail text is unreadable on the black image in 11 languages. The heading contact with the image in the six languages with 2 is a descender on the image's white rim, not visible |
| `single-auth-reading-tag` | 20 languages with 0; `fr`, `es`, `lb`, `ca`, `et` with 2 | `es` and `ca` wrap to four lines and collide with the RFID image. In `fr`, `lb`, and `et` only descenders reach the image's white rim, not visible |

These are detector findings, not automatic pass/fail results. Each non-stress pattern remains a candidate product issue until its annotated screenshot and image bounds are reviewed during fix selection. Minor diacritic overflow that reaches no other element and shadow-only image contacts were visually confirmed invisible and are ignored by rule; they are counted in the findings Markdown and listed in the JSON reports.

The latest detector output for each analyzed language is generated under `findings/<scenario>.md`. It is not a human-reviewed issue list.

## Reference target review

`references/reference-charging-hu.png` is the original 720 x 422 visual target. A fresh current-tool capture at 1024 x 600 reproduced its intended Hungarian composition: 21 percent SoC, 7.2 kW, 0.73 kWh, tariff header, vehicle limitation, mobile QR, simulation label, 400 V badge, and stop action. The capture also verified the QR geometry at 119 x 119 pixels.

The reference is not suitable for byte-for-byte or full-frame pixel comparison because it is resized and its QR payload differs. It remains useful as a reviewed visual target. The current detector reports seven candidates in the fresh capture: long-name clipping and overflow, two long-name/icon intersections, the Hungarian heading/details-button intersection, mobile-follow text overflow, and the simulation-label/400 V badge contact. See [findings/reference-charging.md](findings/reference-charging.md) for the generated result.

## Existing scenarios

| Scenario | Visual state | Reproduction status | Validation status |
| --- | --- | --- | --- |
| `single-ready` | One ready CCS connector | Synthetic MQTT from `dual_ready.json` | Verified in all 25 languages |
| `dual-ready` | Two ready CCS2 connectors | Synthetic MQTT from `dual_ready.json` | Rendered in all 25 languages; full-stack equivalent in `en` and `hu` (0 differing pixels) |
| `triple-ready` | Three ready connectors: ChaDeMo, AC, and CCS2 | Synthetic MQTT from `triple_ready.json` with explicit current metadata | Rendered in all 25 languages; fixture-dependent, full-stack equivalence pending |
| `single-charging` | One focused charging connector | Synthetic MQTT from `dual_charging.json`, explicitly normalized to a non-simulated session | Rendered in all 25 languages; Hungarian heading/button finding reviewed; Dutch shadow-only contact ignored |
| `dual-charging` | Two connectors, one ready and one charging | Synthetic MQTT from `dual_charging.json` | Current detector rendered all 25 languages with zero findings; full-stack equivalent in `en` and `hu` apart from the battery-fill animation; mirrored and simultaneous charging remain unvalidated |
| `single-ended` | One stopped CCS session with its cable still connected | Charging state from `dual_charging.json` transformed with sessmgr's stopped-session fields, non-simulated mode, and deterministic ended-view settings | Rendered in all 25 languages with zero findings; equivalent full-stack comparison pending |
| `single-cable-detected` | Connected CCS plug at progress step 1 | Static sessmgr `CableDetected` fields applied to the recorded ready CCS connector | Rendered and reviewed in all 25 languages with zero findings |
| `single-ev-detected` | EV communication established at progress step 2 | Static sessmgr `EVDetected` fields applied to the recorded ready CCS connector | Rendered and reviewed in all 25 languages with zero findings |
| `single-insulation-test` | CCS insulation test at progress step 3 | Static sessmgr `InsulationTest` fields applied to the recorded ready CCS connector | Rendered and reviewed in all 25 languages with zero findings |
| `single-preparing` | CCS ready to start charging at progress step 4 | Static sessmgr `PrepareToCharge` fields applied to the recorded ready CCS connector | Rendered and reviewed in all 25 languages with zero findings |
| `reference-charging` | Targeted Hungarian charging reference with tariff, QR, vehicle limit, and long connector name | Synthetic MQTT from `dual_charging.json` | Current `hu` capture reviewed against the Hungarian reference; targeted check complete |
| `dual-unavailable` | Left CCS2 ready, right CCS2 disabled with `REMOTE` | Synthetic MQTT from `dual_ready.json` with sessmgr disabled fields on connector 2 | Rendered in all 25 languages; full-stack equivalent in `en`, `bg`, and `pl` (0 differing pixels) |
| `triple-unavailable-ac` | Triple ready layout with the middle AC connector disabled with `REMOTE` | Synthetic MQTT from `triple_ready.json` with sessmgr disabled fields on connector 3 | Rendered in all 25 languages; all headings verified against translation text; fixture-dependent |
| `triple-unavailable-ccs` | Triple ready layout with the right CCS2 connector disabled with `REMOTE` | Synthetic MQTT from `triple_ready.json` with sessmgr disabled fields on connector 2 | Rendered in all 25 languages; all headings verified against translation text; fixture-dependent |
| `triple-hw-failure-ccs-medium` | Triple ready layout with the right CCS2 connector in hardware failure; 30-character reason at 20 px | Synthetic MQTT from `triple_ready.json` with sessmgr hardware-failure fields on connector 2 | Rendered in all 25 languages; fixture-dependent |
| `triple-hw-failure-ccs-long` | Triple ready layout with the right CCS2 connector in hardware failure; 63-character reason at 16 px | Synthetic MQTT from `triple_ready.json` with sessmgr hardware-failure fields on connector 2 | Rendered in all 25 languages; fixture-dependent |
| `triple-charging` | Three connectors: ChaDeMo and AC ready, right-side CCS charging | Synthetic MQTT composed from `triple_ready.json` and `dual_charging.json` | Current detector rendered all 25 languages; finding candidates reviewed; full-stack equivalence not checked |
| `single-maintenance` | Station maintenance overlay on a single-connector station whose only connector is disabled with `REMOTE` | `single-ready` normalization with sessmgr disabled fields and a fixed charger serial | Rendered in all 25 languages; `hu` and `lt` captures reviewed; `en`, `hu`, and `lt` pixel-identical to a real `REMOTE`-disabled connector outside the run-dependent date line |
| `single-auth-prompt-*` (9 scenarios) | Authentication prompt for each `AllowedAuthenticationMethods` combination on an unauthorized cable-first CCS session | `single-cable-detected` normalization without authorization fields, without the operator authorization playlist positions, with explicit `TariffCostCtrlr` and tariff | Rendered in all 25 languages; `en` and flagged captures reviewed; full-stack comparison pending |

## State feasibility inventory

### Main screens

| State or surface | Known control path | Current classification | Next evidence needed |
| --- | --- | --- | --- |
| Single ready | One connector in system structure plus a ready connector state | Directly reproducible and reviewed in 25 languages | Add publication tests for structure filtering and explicit metadata |
| Dual ready | Two connectors in system structure plus two ready states | Directly reproducible from `dual_ready.json`; rendered in 25 languages; matched the local dual stack on 2026-10-05 | None |
| Triple ready | Three connectors in system structure plus three ready states | Directly reproducible from `triple_ready.json`; rendered in 25 languages | Review current layout candidates and compare with an equivalent triple full-stack configuration when available |
| Single charging | One connector in system structure plus a charging state | Directly reproducible; current detector rendered all 25 languages | Add publication tests and retain the current findings inventory |
| Dual ready plus charging | Per-side state selected independently by the dual panel | Right-side charging baseline reviewed in 25 languages | Validate mirrored or simultaneous combinations before adding them |
| Triple connector layout: one CCS charging | Three devices selected by system structure; connector 2 uses the charging state | Fixture-dependent; current detector rendered all 25 languages | Retain the current findings inventory and compare with an equivalent full-stack state if available |
| Triple connector layout: other or simultaneous charging | Panel-ui independently selects ready, charging, or ended content for each position | UI path exists; hardware feasibility and payload validity unknown | Ask a tester which combinations are supported, confirm power sharing, and obtain representative connector-specific states |
| CCS pre-charge states | Focused connector `active` page with four progress phases | Static `CableDetected`, `EVDetected`, `InsulationTest`, and `PrepareToCharge` scenarios reviewed in all 25 languages with zero findings | Keep authorization methods as separate follow-up states |
| Ended session, cable connected | Single `ended` page with stopped charging fields and unplug guidance | Synthetic MQTT rendered and reviewed in 25 languages; fixture-dependent | Compare with a stopped evsim session on the local single stack, excluding live summary values |
| Ended session after unplug and receipt | Ended page after `cableDisconnectedTimestamp`, with optional receipt or mobile QR content | Missing | Capture a completed unplugged session and validate receipt/mobile configuration branches separately |
| Connector unavailable | Dual/triple ready component maintenance branch; translated heading, untranslated reason codes | `dual-unavailable`, `triple-unavailable-ac`, and `triple-unavailable-ccs` (one connector `REMOTE`) rendered in 25 languages; heading clipped in 3, 7, and 2 languages respectively. `triple-hw-failure-ccs-medium` and `-long` cover the 20 and 16 px reason paths; both wrap and overflow the fixed 25 px reason box | Dual matched the local dual stack on 2026-10-05; compare triple when an equivalent stack exists |
| Station maintenance | App-level overlay shown when every connector is disabled with a non-transient reason, or after the boot grace period when the charger is unavailable | `single-maintenance` (connector-disabled trigger) rendered in 25 languages; `hu` and `lt` headings wrap into the wrench. The boot-grace trigger is skipped by panel-ui in screenshot mode. `en`, `hu`, and `lt` match a real `REMOTE`-disabled connector outside the date line | The boot-grace reason texts need a non-screenshot capture |

### Secondary surfaces

| State or surface | Known control path | Current classification | Next evidence needed |
| --- | --- | --- | --- |
| Charging details | Touching the charging battery opens the popup; `forcedPage=ChargingDetails` is also supported in screenshot mode | Likely sequence/config driven | After main-screen coverage, select the language, open the popup through the real battery interaction, and verify it with fixture data |
| Info, settings, language, pricing, history, and system information popups | `forcedPage` URL parameter in screenshot mode | Likely sequence/config driven | Verify required settings and content for each popup |
| Regulatory popup | Rendered by panel-ui but not accepted by the current forced-page allowlist | Unknown | Trace its normal browser interaction and required metadata |
| Authorization flows | Prompt in `app-active`; overlays in `app-auth-steps` | Prompt variants rendered in 25 languages; overlays not yet | Two-phase overlay scenarios, authorize-to-stop, full-stack comparison |
| EMV payment | Session `emvDeviceState` plus retained `TariffCostCtrlr` and tariff | EMV prompt variants rendered synthetically | Compare one EMV prompt with evsim `emv_enable` on the local single stack |
| Reservations | Per-connector reservation MQTT topics | Likely synthetic MQTT | Capture a real payload and verify ready/charging variants |
| Error and alarm states | Session error codes and alarms | Unknown | Map codes to distinct rendered components and record representative payloads |
| Maintenance, initialization, and factory mode | Charger status, disabled connectors, system state, and switch input | Likely synthetic MQTT | Trace minimum retained and transient publications |
| Playlist/custom content | Playlist configuration and optional online content | Fixture dependent | Separate local deterministic media from network-dependent content |
| Time-based transitions and popup expiry | Navigation delays, idle reset, and popup timers | Sequence driven | Add deterministic waits or browser interaction where layout changes materially |

Validation and scenario-selection rules are defined in [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md).
