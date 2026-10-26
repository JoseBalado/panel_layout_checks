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

### Local full stacks

The start scripts live in `~/Documents/Documentation/Kempower/charger_applications/general_start_scripts/`. Each runs sessmgr, NCM, the OCPP simulator, panel-ui, evsim, and SECC containers in a tmux session; only one stack can run at a time.

| Start script | Structure script | Connectors | Can reproduce |
| --- | --- | --- | --- |
| `start_all_apps_single_2.0.sh` | `defaultMovableStructure.sh` | One CCS2, `1/2` | Single ready, maintenance (compared), charging, ended, and pre-charge states through evsim |
| `start_all_apps_dual_2.0.sh`, `start_all_apps_dual_1.6.sh`, `start_all_apps_dual_2.0CE_template.sh` | `defaultMovableStructure2CCS.sh` | Two CCS2, `1/1` and `1/2` | Dual ready, unavailable, and charging (all compared with `start_all_apps_dual_2.0.sh`) |
| None | `devCStation2CCS1AC.sh` | Two CCS and one AC | Not equivalent to the ChaDeMo, CCS2, and AC triple fixture; AC simulation is unverified |

Static states (ready, unavailable, maintenance) can be compared pixel for pixel. Charging, ended, and pre-charge states contain live or short-lived values, so their comparison must exclude those regions or pause the simulator.

### How to run a full-stack comparison

Outside screenshot mode, panel-ui reads station settings from retained `kempower/config/*` topics and connector state from sessmgr's `kempower/<satellite>/<connector>/session`. In screenshot mode both arrive inside our synthetic `kempower/panel/state/<satellite>/<connector>` message. `src/fullstack.js` publishes the scenario's settings into the config topics, so the only remaining difference is the real connector state, which is what the comparison validates.

| Step | Command | What it does |
| --- | --- | --- |
| 1 | Start a local stack | See the table above |
| 2 | `node src/fullstack.js backup` | Saves every retained `kempower/config/#` topic to `output/fullstack/retained-config-backup.json`; refuses to overwrite an existing backup |
| 3 | `node src/fullstack.js apply --scenario <name> --language <code>` | Publishes the scenario's `playlist`, `productcode`, `DisplayCtrlr`, `AuthCtrlr`, `TariffCostCtrlr`, serial, and `evse/<satellite*10+connector>/DisplayMessageCtrlr`; never `system_structure`. Rerun it for each language, because only that language is added to the language list |
| 4 | Put the real stack in the state: `kempower/<sat>/<conn>/request/disable` `{"reason":"REMOTE"}`, or evsim `kempower/<sat>/<conn>/evsim/run` `{"command":"plugin"\|"stop"\|"plugout"}` | Real sessmgr state |
| 5 | `npm run screenshot:full -- --scenario <name> --language <code>`; for a `switchTo` overlay add `--trigger '<evsim command>'` | Full-stack capture `output/screenshots/full-<name>-<code>.png`. With `--trigger`, the evsim command is published to `kempower/1/2/evsim/run` after language selection and the overlay is captured as soon as it appears |
| 6 | `node src/screenshot.js --scenario <name> --language <code> --analyze` | Synthetic capture on the same panel build |
| 7 | `node src/fullstack.js compare --scenario <name> --language <code>` | Counts differing decoded pixels and writes `diff-<name>-<code>.png` with differences in red |
| 8 | Undo step 4, then `node src/fullstack.js restore` | Republishes the backup, clears topics that did not exist before, verifies every topic, and deletes the backup |

To compare session fields instead of pixels, record sessmgr while the stack runs: `mosquitto_sub -t kempower/1/2/session -F '%j' > output/fullstack/session-1-2.jsonl`.

### Single-stack comparison results (2026-10-02)

| Scenario | Method | Result |
| --- | --- | --- |
| `single-maintenance` | Pixels, `en`/`hu`/`lt` | Identical outside the date line |
| `single-ready` | Pixels, `en` | Identical (0 differing pixels) after the plug-type fix below |
| `single-cable-detected`, `single-ev-detected`, `single-insulation-test`, `single-preparing` | Session fields recorded during a real evsim free-mode session | `chargingState`, `cableIsLocked`, `insulationTestStatus`, `isPreparing`, `authorized`, `authorizationMethod: IMPLICIT`, and `startReason` match each scenario; the real `checkConnection` and `insulationTestFailed` are `undefined` where the scenarios use `false`, which renders the same |
| `single-charging` | Pixels, `en`/`hu` | Same layout. Expected differences: live kWh, the evsim `Demo mode` label (`simulated: true`), and the live limitation reason. The real stack also showed the mobile QR, which exposed the online-status dependency below |
| `single-ended` | Pixels and session fields, `en` | Same layout and stopped-session fields. Expected differences: values, end reason (evsim EV stop gives `Other`, the scenario uses `Local`), and `simulated`. The real stats column put minutes after SoC because the stack's leftover `reference-charging` tariff has a TIME dimension (`paymentDetails.activeTariff`); the baseline has no tariff |

### Dual-stack comparison results (2026-10-05)

Stack: `start_all_apps_dual_2.0.sh`. Its structure script gives both outputs the symbol `output_S1_C2`; panel-ui does not show the symbol, and the captures are unaffected.

| Scenario | Real stack state | Languages | Result |
| --- | --- | --- | --- |
| `dual-ready` | Both connectors idle | `en`, `hu` | Identical (0 differing pixels) |
| `dual-unavailable` | `kempower/1/2/request/disable` `{"reason":"REMOTE"}`, re-enabled afterwards | `en`, `bg`, `pl` | Identical (0 differing pixels). The clipped `Maintenance` heading in `bg` and `pl` is the real panel output |
| `dual-charging` | evsim `plugin` on `kempower/1/2/evsim/run`, then `stop` and `plugout` | `en`, `hu` | Identical except 7355 pixels at x 941-1023, y 151-450: the animated stripes inside the battery fill, whose phase depends on capture time |

The evsim session starts at SoC 19 and charges at 38 kW, the same values as `dual_charging.json`, so the recording was evidently made with evsim. The real session is `simulated: true`; the dual layout shows no `Demo mode` label for it, so both captures render the same. No new hidden input was found, and no scenario or matrix change was needed.

### Problems the single-stack comparison found

| Problem | Effect before the fix | Fix |
| --- | --- | --- |
| `single-ready` and `single-maintenance` published `plugType: undefined`, because those scenarios defined no plug type and `configureReadyState()` overwrote the fixture's `CCS` | `single-ready` had no plug icon and no `CCS2` text in all 25 languages; the maintenance overlay hid the problem | Both scenarios declare `CCS`/`CCS2`; a ready scenario without a plug type now fails; a test checks every connector of every scenario |
| Panel-ui counts cloud 0 as online only when `kempower/onlinestatus/0` was published within 60 seconds. Matrix runs used whatever the broker held, so results depended on whether a stack was running | Non-simulated `single-charging` hid the mobile QR; the Hungarian `Kövesse a töltést mobilon` overflow (23 px) was missed | Every scenario publishes its own `kempower/onlinestatus/0` with each transient publication: online by default like a cloud-connected charger, `"online": false` for `reference-charging`, whose reviewed reference uses the offline demo QR |
| Playlist images are inserted into the DOM only after their download finishes, so "all images loaded" was true before the customer image existed | An early capture showed the plug icon instead of the customer image | Captures wait until HTTP traffic has been idle for one second |
| The language menu occasionally ignores the first touch | Intermittent capture failures | Up to three attempts |

### Panel-ui finding from the comparison

The triple layout can never show the operator's customer image. `showMiddleImage` in `triple-panel.component.ts` requires `AuthCtrlr.Enabled` and `!AuthCtrlr.Enabled` at the same time, so it is always false. The triple captures render what the panel really shows and remain valid.

## Priority order

| Order | Scenario | Main screen | Status | Source and next evidence |
| --- | --- | --- | --- | --- |
| 1 | `single-ready` | One available CCS connector | Reviewed in 25 languages | Derived from connector 2 in `dual_ready.json`; synthetic and equivalent full-stack captures were visually identical after normalization |
| 2 | `dual-ready` | Two available connectors | Synthetic matrix complete in 25 languages; full-stack equivalent in `en` and `hu` | Current detector reports zero findings; 0 differing pixels against the local dual stack |
| 3 | `triple-ready` | Three available connectors | Synthetic matrix complete in 25 languages; fixture-dependent | Normalized from `triple_ready.json` as ChaDeMo `A` at 40 kW, CCS2 `B` at 40 kW, and AC `C` at 22 kW; equivalent triple full-stack comparison remains pending |
| 4 | `single-charging` | One charging CCS2 connector | Current matrix complete in 25 languages | Derived from the validated charging recording and normalized to a non-simulated, cloud-online session; the Hungarian charging heading intersects the details button, and the mobile-QR text overflows its box in 10 languages |
| 5 | `dual-charging` | Left ready, right charging | Current matrix complete in 25 languages; full-stack equivalent in `en` and `hu` | Current detector reports zero findings; only the battery-fill animation differs from a real evsim session; it does not cover the mirrored position or both connectors charging |
| 6 | CCS pre-charge states | Connected and authorized but not yet charging | Four static matrices complete in 25 languages | `single-cable-detected`, `single-ev-detected`, `single-insulation-test`, and `single-preparing` each report one `image-overlap` in every language: the progress bar's white band cuts off the plug cable end (cosmetic) |
| 7 | `single-ended` | Completed charging session, cable still connected | Synthetic matrix complete in 25 languages with zero findings; fixture-dependent | Stopped-session fields follow the sessmgr lifecycle; equivalent full-stack comparison and post-unplug receipt coverage remain pending |
| 8 | Connector unavailable | One connector disabled (`REMOTE`) or in hardware failure beside ready connectors | `dual-unavailable`, `triple-unavailable-ac`, `triple-unavailable-ccs`, `triple-hw-failure-ccs-medium`, and `triple-hw-failure-ccs-long` synthetic matrices complete in 25 languages; fixture-dependent | The translated `Maintenance` heading is clipped in every variant: dual `bg`/`pl`/`ca`, triple middle AC in 7 languages, triple right CCS2 `bg`/`ca`. Hardware-failure reasons at 20 and 16 px wrap and overflow the fixed 25 px reason box in every language |
| 9 | Station maintenance | Station-wide maintenance screen and reason | `single-maintenance` synthetic matrix complete in 25 languages; full-stack equivalent in `en`, `hu`, and `lt` | Hungarian and Lithuanian headings wrap to two lines and touch the wrench; every pixel outside the run-dependent date line matches a real `REMOTE`-disabled connector |
| 10 | Authorization and payment | RFID, mobile, EMV, and failure overlays on the main flow | Complete (2026-10-14). Synthetic matrices complete in 25 languages: nine authentication prompt variants (see "Authentication prompt scenarios"), seven auth-steps overlays (see "Overlay scenarios"), and two authorize-to-stop popups (see "Authorize-to-stop scenarios"). Full-stack equivalent in `en` for the `rfid` prompt, `CheckingTag`, `InvalidAuth`, and the EMV prompt | `Bank card` label truncated with an ellipsis in 9 languages in every EMV variant; `InvalidAuth` detail unreadable in 11 languages; `ReadingTag` wraps onto the image in `es`/`ca`; RFID logo over the VISA card in the EMV authorize-to-stop popup in every language (panel bug). Simple notifications cannot be captured because of a panel bug |
| 11 | Triple CCS charging | Triple layout with right-side CCS charging | Current matrix complete in 25 languages; fixture-dependent | AC supplementary note intersects the Type2 icon in every language; equivalent triple full-stack comparison remains pending |

Mirrored, simultaneous, and connector-specific multi-charging combinations are added synthetically (Q30, decision 2026-10-19) and marked as unconfirmed by hardware until a tester confirms them.

## CCS pre-charge state evidence

Preparing is a real sessmgr state, not a proposed synthetic state. The CCS session controller emits the sequence `CableDetected` -> `EVDetected` -> `InsulationTest` -> `PrepareToCharge` -> `Charging`. On the initial cable event it starts an active session with `evPresent: true`, `cableIsConnected: true`, `isCharging: false`, and `chargingState: CableDetected`. Connector status derives `isPreparing: true` for that state and the later pre-charge states.

These states are related but not pixel-equivalent. Panel-ui shows a distinct progress position for each one. `CableDetected` also shows the hold-the-plug-steady instruction, while `EVDetected`, `InsulationTest`, and `PrepareToCharge` show the generic preparing-to-charge instruction. They are represented as separate static scenarios because layout checks do not need to replay the timing between states.

None of the existing `dual_ready.json`, `dual_charging.json`, or `triple_ready.json` recordings contains a complete preparing session. The static scenarios therefore start from the recorded ready CCS connector and apply the fields emitted by sessmgr for each phase. The AC state with `isPreparing: true` in `triple_ready.json` has no connected-session or charging-state fields and is not used as evidence for this screen.

The pre-charge baselines use implicit authorization. This is a real free-mode combination and prevents panel-ui's screenshot-mode authorization override from replacing the preparing content with an authentication prompt. Authorization methods and pending/failed authorization remain separate future scenarios.

## Connector unavailable evidence

Sessmgr `connectorstatus.ts` sets `available: false` with `unavailableReason: ['DISABLED']` when a connector is `disabled`, unless every `disabledReason` is a transient one (`SLAC_RETRY`, `SATELLITE_BUSY`, `BUDGET_RESUME_BEB`, `REMOTE_START`, or reservation-only). `REMOTE` is the persisted reason set by OCPP `ChangeAvailability` Inoperative through `kempower/<satellite>/<connector>/request/disable`.

Panel-ui renders an unavailable connector differently by layout:

- Dual and triple: the per-connector ready component takes its maintenance branch. It shows the translated `states.maintenance` heading, the raw untranslated reason codes (`disabledReason`, `commNotReadyReasons`, `hwFailureReasons`), a wrench, and in the dual layout the translated `states.charging_not_available_at_the_moment`. `EVSE_OCCUPIED` shows `states.on_hold` and `FLEX_COOLING_PHASE` shows `states.cooling_down` instead.
- Single, or every connector disabled: the app-level station maintenance overlay (`states.maintenance_underway`) replaces the screen. That is priority 9, not this scenario.

Reason codes are not translated, so the language-dependent layout risk is the heading and the not-available text. The reason font shrinks from 25 px to 20 or 16 px for longer combined reason strings (`calculateMaintenanceReasonFontSize()` in `dual-ready-base`, shared by the triple components).

`dual-unavailable` reuses the `dual-ready` normalization and applies the sessmgr disabled fields to connector 2. Connector 1 is named `1` so both tabs are labeled as on a real dual station. On 2026-10-05 it matched the local dual stack with connector `1/2` disabled by `REMOTE` pixel for pixel in `en`, `bg`, and `pl` (see "Dual-stack comparison results").

The triple layout uses two different components, so it is covered by two scenarios that reuse the `triple-ready` normalization:

| Scenario | Disabled connector | Component | Why this position |
| --- | --- | --- | --- |
| `triple-unavailable-ac` | C (AC), middle | `triple-ready-middle` | Only connector rendered by the middle component; narrow column between two dividers |
| `triple-unavailable-ccs` | B (CCS2), right | `triple-ready` | Narrowest side configuration (250 px with the plug icon) and ends at the right screen edge |

The left ChaDeMo side uses the same `triple-ready` component with a wider 310 px container and no plug icon in this fixture, so it is not tested separately. Like the dual layout, the triple layout has no `charging_not_available_at_the_moment` text; the heading and reason codes are the only text in the unavailable column.

Results: the middle AC heading is clipped at the column edge in `bg`, `ca`, `da`, `es`, `it`, `pl`, and `ru`; the Italian heading loses only its final letter. The right CCS2 heading is clipped by the screen edge in `bg` and `ca`. The known AC note/Type2 overlap is absent in `triple-unavailable-ac` because the note is hidden in the maintenance branch, and it remains in every language of `triple-unavailable-ccs`.

Every flagged heading was compared with its full `states.maintenance` translation and is really truncated; every unflagged heading in both scenarios renders completely. Lithuanian and Hungarian fill the middle column almost exactly, and Polish ends about 2 px before the right screen edge, so slightly longer translations would clip.

### Hardware-failure reason length

| Scenario | `hwFailureReasons` on right CCS2 `B` | Combined length | Font size | Lines | Overflow below the 25 px box |
| --- | --- | --- | --- | --- | --- |
| `triple-unavailable-ccs` | none (`disabledReason: REMOTE`) | 6 | 25 px | 1 | none |
| `triple-hw-failure-ccs-medium` | `PARTIALLY_OK`, `RUNTIME_PMC_ERROR` | 30 | 20 px | 2 | 13.5 px |
| `triple-hw-failure-ccs-long` | `PARTIALLY_OK`, `RUNTIME_PMC_ERROR`, `RT_PMC_TEMPERATURE_SENSOR_BROKEN` | 63 | 16 px | 2 | 6.5 px |

Sessmgr sets `hwFailureReasons` to the system state followed by the connector's finding problems, and marks the connector `available: false`, `hwFailure: true`, `unavailableReason: ['HW_FAILURE']` when a `PARTIALLY_OK` system state has a `BROKEN` finding on it. The scenarios apply those fields to connector 2. The codes come from sessmgr, evsim, and their tests; they are not a recorded field failure.

The reason line has a fixed `height: 25px`, and its shrink rule assumes a single line. In the 310 px right column, both reasons wrap, so the second line is drawn below the box. The overflow falls into the 40 px bottom margin above the wrench and touches nothing, but it is a real `text-overflow` that the detector reports in every language. The 32-character `RT_PMC_TEMPERATURE_SENSOR_BROKEN` cannot wrap and widens the line to 326 px; it still ends 12 px before the screen edge. The heading-to-reason gap stays positive (7 to 14 px) in every language. All other findings are identical to `triple-unavailable-ccs`.

### Design review (manual)

The detector reports only the heading clipping. Visual review of the captures and the panel code found these additional product-design issues:

1. The status heading has no width limit or shrink rule, and the right column ends at the screen edge. Long translations of `states.maintenance` are clipped: `bg`, `pl`, `ca` in the dual layout when an operator customer image is shown, seven languages in the triple middle column, and `bg`, `ca` on the triple right side. Without the customer image the dual heading moves 35 px left and the Bulgarian heading runs over the vertical divider instead (see "Q10 results"). The reason line below it does shrink for long text, so the two blocks follow different rules.
2. Raw internal reason codes (`REMOTE`, `E_METER_ERROR`, or several joined codes) are shown to drivers untranslated. They are useful to technicians, not drivers.
3. The `Maintenance` label is used for every reason without a dedicated label. `REMOTE` means the operator set the connector Inoperative through OCPP, not that maintenance is happening.
4. The customer ready image spans both sides and invites the driver to start charging while one side is unavailable. In this fixture the image is `kp_drop_in_qr.png`, whose English text is baked into the operator image rather than a panel translation.
5. The plug-type icon is hidden on the unavailable side, so only the grey connector tab identifies which physical connector is out of service. The triple layout behaves the same for both the middle AC and the right CCS2 connector.

## Station maintenance evidence

The station maintenance screen is an overlay: a `div.maintenance` in `app.component.html` with `position: absolute`, a solid white background, and `z-index: 99999`. It covers the whole 1024 x 600 screen, while the normal ready or charging screen stays in the DOM underneath.

| Trigger | Condition in `app.component.ts` | Reason text | Screenshot mode |
| --- | --- | --- | --- |
| Connectors disabled | Every connector has `disabled: true` and a `disabledReason` other than `WAITING_AUTH`, `SLAC_RETRY`, `BUDGET_RESUME_BEB`, `RESERVED`, or `FLEX_COOLING_PHASE` | Connector `commNotReadyReasons`, `hwFailureReasons`, and `disabledReason` codes | Works |
| Boot grace period | The charger state is still unavailable 35 seconds after boot | Station reasons such as `NO_CHARGER_STATE`, `PANEL_NOT_READY`, or `SATELLITE_1_NOT_FOUND` | Skipped: panel-ui returns before showing the overlay |

Both triggers render the same overlay, so the connector-disabled trigger covers its layout. On a single-connector station, disabling that one connector triggers it. Sessmgr applies `REMOTE` through `kempower/<satellite>/<connector>/request/disable`, patches `disabled: true` and `disabledReason: 'REMOTE'` into the combined state, and `connectorstatus.ts` derives `available: false` and `unavailableReason: ['DISABLED']`.

| Overlay element | Position | Content | Language dependent |
| --- | --- | --- | --- |
| Serial number | Top left, 20 px | `kempower/config/external_serialnumber`; the satellite serial field is never assigned | No |
| Date | Top right, 20 px | `kempower/time` from NCM, or the panel's own clock in italics | No |
| Heading | Top 100 px, centered with `left: 50%` and `translate(-50%)`, 35 px uppercase | Translated `states.maintenance_underway` | Yes |
| Wrench | Top 165 px, 225 x 225 px | `image_maintenance_225.png` | No |
| Reason | Bottom right | Raw untranslated reason codes | No |

`single-maintenance` reuses the `single-ready` normalization and applies the sessmgr disabled fields. It publishes a fixed charger serial, `ABC123` (the value used by the charger-node-mono tests), because no recorded serial exists and the local broker otherwise supplies whatever retained value it has. The date changes on every run. NCM publishes `kempower/time` every 5 seconds; until the panel receives it, or when NCM is not running, the panel shows its own clock in italics. A capture can therefore show either style.

The ready screen under the overlay was initially measured as visible and produced two false intersections with the wrench in English. The detector now excludes elements that an unrelated fully opaque layer covers completely. A complete rerun after that change kept the findings of every earlier capture identical.

Result: an absolutely positioned element at `left: 50%` has only the right half of the screen, 512 px, as its available width, so a longer heading wraps. The wrapped heading is also no longer centered as one line. Hungarian (`Karbantartás folyamatban`) and Lithuanian (`Vykdoma techninė priežiūra`) wrap to two lines, and the second line touches the wrench ring. The other 23 languages fit on one line; Spanish at 492 px and Dutch at 482 px are closest to the limit.

### Full-stack comparison (2026-10-02)

| Step | Full stack | Synthetic |
| --- | --- | --- |
| Station | `start_all_apps_single_2.0.sh`: sessmgr, NCM, evsim, and SECC with one CCS connector `1/2` | `single-maintenance` publications in `screenShotMode=true` |
| Disable | `kempower/1/2/request/disable` `{"reason":"REMOTE"}`; sessmgr derived `disabled: true`, `disabledReason: REMOTE`, `available: false`, `unavailableReason: ['DISABLED']` | Same four fields applied to the recorded ready state |
| Serial | Retained `ABC123` published for the capture | `ABC123` |
| Languages | Local `DisplayCtrlr` enables only `en,fi,se,cs`; `hu,lt` added for the capture, then selected through the panel menu | Requested language added to `AvailableUiLanguages`, then selected through the panel menu |
| Capture | `npm run screenshot:full -- --scenario single-maintenance --language <lang>` | `node src/screenshot.js --scenario single-maintenance --language <lang> --analyze` |

| Language | Differing decoded pixels | Bounding box of differences | Outside the date line |
| --- | --- | --- | --- |
| `en` | 2456 | x 719-1010, y 14-29 | 0 |
| `hu` | 2434 | x 719-1010, y 14-29 | 0 |
| `lt` | 431 | x 874-952, y 15-28 | 0 |

The heading, its Hungarian and Lithuanian wrap, the wrench contact, the serial, and the `REMOTE` reason are pixel-identical. Only the date differs: its time value always changes, and in `en` and `hu` the full-stack capture still showed the italic own-clock style because NCM's first `kempower/time` message had not yet reached the panel. The fresh synthetic captures reproduced the earlier findings exactly (`en` 0, `hu` 1, `lt` 1).

The stack's retained `DisplayCtrlr`, `system_structure`, `productcode`, and `playlist` were saved before the synthetic captures and republished afterwards, the serial was restored to `JOSEDEV123`, and connector `1/2` was re-enabled with `kempower/1/2/request/enable` `{"reason":"REMOTE"}`.

## Authorization and payment evidence

Panel-ui inventory from the source code, 2026-10-06. Paths are relative to `projects/services/panel/src/app/`. Sessmgr fields are confirmed from source in "Sessmgr fields per state" below (step 2), which also corrects three points of this inventory.

On a dual or triple station, the split screen shows only the ready columns. Once a connector is focused (cable connected or touched), the full-screen single panel `app-panel` takes over (`app.component.html`). All authorization views below are therefore rendered by the single panel in every layout. The split screen also receives `authState` and an RFID side notice; those were not inspected yet.

### Where authorization is rendered

| Element | Component | Driven by | Lifetime | Screenshot mode |
| --- | --- | --- | --- | --- |
| Authentication prompt | `states/active` `.auth-container`; replaces the charging-progress column | `AuthCtrlr.Enabled && !session.authorized` (`active.component.ts:326`) | Until authorized | `authEnabled` is forced to `true` in `ngOnInit` (`active.component.ts:196`), so every unauthorized active session shows the prompt. This is why the pre-charge scenarios use `authorized: true` with `IMPLICIT` |
| Authorization steps overlay | `auth-steps`, mounted in `app.component.html` for the focused connector | `session.authorizationState`, `authorizationReadingCard`, `authorizationMethod`, `active` | 2 s or up to 30 s (table below) | No override; state-driven only |
| Simple notification | `app-simple-notification` in `app.component.html` | `kempower/<sat>/0/authorizationevent` `{type}` (`app.component.ts:950-990`) | 5 or 10 s | No override; needs an event |
| Authorize-to-stop overlay | `panel/components/please-auth`, single panel only | `session.stopWaitingForAuthentication` (`panel.component.ts:269`), authorization events during charging, or an OCPP display message that requires reauthorization | 4 s to the reauthorization timeout | `forcedPage=authToStop` shows it permanently and navigates to `charging` (`panel.component.ts:264`, `navigation.service.ts:122`) |

### Authentication prompt variants

The prompt text and images depend on `AuthCtrlr.AllowedAuthenticationMethods` (comma-separated `rfid`, `mobile`, `emv`, `rfid_payment_terminal`). `emv` counts only when `session.emvDeviceState` is `ENABLED`, `SESSION`, `VEND_A`, `VEND_B`, or `ONLINE`, or the hardware list has a cloud payment terminal, and there is no reservation (`active.component.ts:423-470`, `emv.service.ts:99`).

| Methods | Instruction key | Images and extra text | Layout risk |
| --- | --- | --- | --- |
| `rfid` | `instructions.auth_with_tag` | `image_auth_rfid.png`, hint arrow | Instruction text |
| `mobile` | `instructions.auth_with_mobile_app` | `image_mobile.png` centered, optional playlist `appImage` | Instruction text; `{{appName}}` from `DisplayCtrlr.AppName` |
| `rfid`, `mobile` | `instructions.auth_with_tag_or_mobile_app` | RFID and mobile images | Instruction text |
| `emv` | `instructions.auth_with_credit_card` | `image_auth_bank_card.png`, `payment.bank_card`, `payment.reservation`, formatted reservation amount | Labels and amount box |
| `rfid`, `emv` | `instructions.auth_with_tag_or_credit_card` | `image_auth_rfid_card_bank_card.png`, `instructions.rfid_card`, `payment.bank_card`, reservation | Three labels in one image area |
| `rfid`, `emv`, `rfid_payment_terminal` | Same as above | `image_auth_rfid_tag_bank_card.png` instead, no `rfid_card` label | Same |
| `mobile`, `emv` | `instructions.auth_with_mobile_app_or_credit_card` | Mobile image hidden; bank card and reservation | Instruction text |
| `rfid`, `mobile`, `emv` | `instructions.auth_with_tag_or_mobile_app_or_credit_card` | RFID and bank card images | Longest instruction text |
| none | `instructions.auth_required` | `notif_image_user_invalid.png` | Instruction text |

| Modifier | Field | Effect |
| --- | --- | --- |
| Smaller instruction font | Instruction length over 45 characters | `.smaller` class; the threshold is in characters, not pixels |
| No reservation box | `TariffCostCtrlr.AllowExceedingPreAuthorizationCents` | Hides `payment.reservation` and the amount |
| Reservation font | `TariffCostCtrlr.EmvPreAuthorizationCents` | Smaller font for 100 units or more, or with cents |
| Countdown | `session.mustAuthorizeBeforeTime`, `AuthCtrlr.AuthorizationTimeOut` | `app-timeout-clock`, moved left for the multi-method sets; live value |
| Operator text or image | Playlist `authorizationText`, `authorizationImage` | Replaces the built-in text or images |

### Authorization steps overlay

| Display state | Trigger | Text | Image | Visible for |
| --- | --- | --- | --- | --- |
| `ReadingTag` | `authorizationReadingCard` becomes `true` | `instructions.reading_card` | `notif_image_rfid.png` with an animated logo and arrow | 2 s |
| `CheckingTag` | `authorizationState: AUTHORIZATION_PENDING`, method not `EVMAC` | `instructions.checking_tag`; `pnc.png` instead of text for `CONTRACT` (Plug and Charge) | `notif_image_user_rfid.png` with 4-frame progress | Until the state changes, at most 30 s |
| `CheckingEV` | `AUTHORIZATION_PENDING` with `EVMAC` (Autocharge) | None, transparent background | `notif_image_ev.png` with 4-frame progress | Until the state changes, at most 30 s |
| `Authenticated` | `authorizationState: AUTHORIZED` and no `chargingStartTime` | `instructions.authenticated` | `notif_image_ev_ok.png` (EVMAC) or `notif_image_user_ok.png` | 2 s |
| `InvalidAuth` | `AUTHORIZATION_FAILED` or `AUTHORIZATION_ERROR` | `instructions.invalid_authentication_please_try_again` plus `(authorizationFailedDetail)`, untranslated | `notif_image_user_invalid.png` | 2 s; not shown after `CheckingEV` |

The overlay is hidden when `authorizationStartedInFreeMode` is true or the session is simulated with `IMPLICIT`. It reacts to changes of `authorizationState`, not to its current value, and only while `session.active` is true.

### Simple notifications and authorize-to-stop

| Event or condition | Text | Visible for |
| --- | --- | --- |
| `AuthorizationReadingCard` | `instructions.reading_card` | 5 s |
| `AuthorizationChooseConnector`, or `AuthorizationNotEnabled` with no focused connector | `instructions.choose_connector` | 10 s |
| `AuthorizationNotEnabled` with a focused connector | `instructions.start_charging` | 5 s |
| Any event after charging ended | `instructions.disconnect_plug` | 5 s |
| Authorize-to-stop, no event (`forcedPage=authToStop`) | `components.auth.identify_to_stop_charging` or playlist `authToStopText`; RFID or bank-card image by `authorizationMethod` | Permanent in screenshot mode |
| `WrongAuthorizationToken` | `components.auth.same_identifier_to_stop_charging` (`same_identifier_to_show_message` for a display message) | 4 s |
| `AuthorizationRefreshed` | `components.auth.authorized_to_stop_charging` | Event timeout |
| `AuthorizedAndStopping` | `instructions.authenticated` and `components.auth.stopping` | Event timeout |
| Display message requires reauthorization | `instructions.auth_required` or `same_identifier_to_show_message` | Reauthorization timeout |

### Sessmgr fields per state (step 2, 2026-10-06)

From the source code only; nothing below was observed on a running stack yet. Paths are relative to `projects/services/sessmgr/src/controllers/` unless stated otherwise.

Default `AuthCtrlr` (`projects/packages/charger-config/src/defaults.ts`):

| Setting | Default | Effect on the panel states |
| --- | --- | --- |
| `Enabled` | `false` | Free mode: every session gets `IMPLICIT` authorization, so no prompt or overlay |
| `AllowedAuthenticationMethods` | `rfid` | Selects the prompt variant |
| `AuthorizationTimeOut` | `0` | CCS waits for authorization before pre-charge; no `mustAuthorizeBeforeTime` countdown |
| `RfidAllowLocalStop` | `false` | An RFID session needs the card again to stop once the 10 s validity has passed |
| `EMVAllowLocalStop` | `true` | An EMV session stops without the card |
| `AuthorizeEmvTx` | `false` | EMV approval does not go through OCPP Authorize |

Where tokens come from:

| Source | Topic and payload | Producer |
| --- | --- | --- |
| RFID reader | `kempower/<sat>/0/input/event` `{"source":"CARDREADER","args":{"serial":"...","validated":true}}`; a read without `validated` comes first and only triggers "reading card" | Card reader; evsim `rfid <tag>` sends only the validated read |
| Connector 0 relay | Sessmgr republishes a validated read to `kempower/<sat>/<focused>/input/event`. With no focused connector on dual or triple, it publishes `kempower/<sat>/0/panel/request/choose_side/show` `{matches, timeoutMs: 10000}` instead | `authorization.ts:1388-1450` |
| Remote start | Input event with source `REMOTEAUTH` and `evseId` | NCM |
| Autocharge | The session's `vehicleMacAddress` when `evmac` is allowed | `authorization.ts:810-840` |
| Plug and Charge | `kempower/<sat>/<conn>/contractauth/request` | SECC |
| Token check | Sessmgr publishes `kempower/<sat>/<conn>/auth/request`; NCM answers on `auth/response` with `tokenValid`, `status`, `systemError`, `parentId` | `authorization.ts:1810-1830`; NCM `controllers/authorization.ts:73-110` |

Session fields for each panel state:

| Panel state | Sessmgr source | `authorized` | `authorizationMethod` | `authorizationState` | Other fields |
| --- | --- | --- | --- | --- | --- |
| Authentication prompt, cable first | `ccsSession.ts:1407-1450` | unset | unset | unset | `active: true`, `cableIsConnected: true`, `evPresent: true`, `chargingState: CableDetected`, `isCharging: false`, `startReason: CablePluggedIn`. With `AuthorizationTimeOut: 0`, `authorizedToPrecharge` is false (`authorization.ts:262-280`), so the CCS session stays before pre-charge |
| Authentication prompt with countdown | `authorization.ts:497-548` | unset | unset | unset | Same, plus `mustAuthorizeBeforeTime` = now + `AuthorizationTimeOut`; only when the timeout is above 0 or the connector is not CCS |
| `ReadingTag` overlay and `AuthorizationReadingCard` notification | `authorization.ts:883-920` | unchanged, false | unchanged | not `AUTHORIZATION_PENDING` | `authorizationReadingCard: true`, back to `false` after 1.5 s. The same read publishes the event, so both appear together |
| `CheckingTag`, session already active | `authorization.ts:1088-1106` | `false` | `RFID_TOKEN` (`EVMAC` gives `CheckingEV`, `CONTRACT` the `pnc.png` image) | `AUTHORIZATION_PENDING` | `authorizationToken`, `authorizationTokenType`; earlier authorization times cleared |
| `CheckingTag`, card before cable | `authorization.ts:1135-1160` | unset | `RFID_TOKEN` | `AUTHORIZATION_PENDING` | New session: `active: true`, `chargingState: WaitingCablePlugIn`, `startReason: Authorized`, `stopAvailable: true` |
| `Authenticated` | `authorization.ts:1198-1225` | `true` | The pending method | `AUTHORIZED` | `authorizationFailedDetail` and `mustAuthorizeBeforeTime` cleared, `authorizationValidUntil` = now + 10 s; overlay only while `chargingStartTime` is absent |
| `InvalidAuth`, token rejected | `authorization.ts:1198-1210`, `1730-1741` | `false` | Stays the pending method | `AUTHORIZATION_FAILED` | `authorizationFailedDetail` = NCM `status` (OCPP `Invalid`, `Blocked`, `Expired`, ...) |
| `InvalidAuth`, check failed | `authorization.ts:1694-1702`, `1780-1795` | `false` | Stays the pending method | `AUTHORIZATION_ERROR` | `authorizationFailedDetail`: `System` or `Timeout` (`AuthenticationTokenCheckTimeout`, default 15 s) |
| `InvalidAuth`, reservation | `authorization.ts:1880-1890` | `false` | Stays the pending method | `AUTHORIZATION_FAILED` | `authorizationFailedDetail: ReservationTokenMismatch` |
| Free mode | `authorization.ts:1929-1950` | `true` | `IMPLICIT` | `AUTHORIZED` | `authorizationStartedInFreeMode: true` hides the overlay. The pre-charge scenarios use this |
| EMV prompt | `emvPayment.ts:437-455` | unset | unset | unset | `emvDeviceState` from `kempower/<sat>/0/emv/response/status` `{status}`: `ENABLED`, `DISABLED`, `ONLINE`, `OFFLINE`, `SESSION`, `VEND_A`, `VEND_B`, `UNKNOWN` |
| EMV card declined | `emvPayment.ts:836-848` | `false` | unchanged | `AUTHORIZATION_FAILED` | `authorizationFailedDetail: CardNotAccepted`, `waitingForPaymentReservation: false` |
| EMV approved | `emvPayment.ts:2095-2125` | `true` | `EMV` | `AUTHORIZED` | `maxCostCents`, `paymentReference`, `paymentDetails` with `maskedCardNumber`, `cardScheme`, `reservation` |
| Authorize-to-stop | `chargingstop.ts:216-300` | `true` | `RFID_TOKEN` (default), `REMOTE_AUTH`, `EMV` with `EMVAllowLocalStop: false`, `EVMAC` with local stop disallowed | `AUTHORIZED` | STOP pressed after `authorizationValidUntil` sets `stopWaitingForAuthentication: true` for 8 s (EMV 16 s); the STOP button is hidden meanwhile |
| Deauthorized by timeout | `authorization.ts:1955-1975` | `false` | unset | `NOT_AUTHORIZED` | `deauthorizedReason: AuthorizationTimeout`; only with `AuthorizationTimeOut` above 0. The overlay ignores `NOT_AUTHORIZED` |

`kempower/<sat>/0/authorizationevent` is published only by sessmgr (`lib/authorization-events.ts`), QoS 0, not retained, throttled to one per 100 ms:

| `type` | Sent when | Source |
| --- | --- | --- |
| `AuthorizationReadingCard` | Card read without `validated`, authorization enabled, session not authorized or pending | `authorization.ts:898` |
| `AuthorizationNotEnabled` | RFID card read while `AuthCtrlr.Enabled` is false | `authorization.ts:933`, `972` |
| `WrongAuthorizationToken` | Different card on an authorized session | `authorization.ts:1616`, `1626` |
| `AuthorizationRefreshed` | Same card on an authorized session | `authorization.ts:1581`, `1613` |
| `AuthorizedAndStopping` | Stop confirmed | `chargingstop.ts:326` |
| `AuthorizationChooseConnector` | Never: `chooseConnector()` has no caller | None |

Corrections to the step 1 inventory:

| Inventory said | Sessmgr shows |
| --- | --- |
| Authorize-to-stop is driven by events or an OCPP display message | The main trigger is `session.stopWaitingForAuthentication`, set when STOP is pressed on an RFID session (default config) after the 10 s validity |
| `AuthorizationChooseConnector` shows `choose_connector` | It is never sent. Dual and triple show a separate choose-side screen through `panel/request/choose_side/show` (`display.service.ts:40`), not yet inventoried |
| `ReadingTag` overlay and `AuthorizationReadingCard` notification are separate | One card read triggers both at the same time |

What the local stacks can produce (from the simulator source, not yet tried):

| State | Local stack | How |
| --- | --- | --- |
| Authentication prompt | Single | Publish `AuthCtrlr` with `Enabled: true` and the methods, then evsim `plugin` |
| `ReadingTag` | Single, manual | Publish `kempower/1/2/input/event` `{"source":"CARDREADER","args":{"serial":"X"}}` without `validated` |
| `CheckingTag` | Single, about 250 ms | The OCPP 2.0.1 simulator answers Authorize after 250 ms unless the request has `customData.simulatedDelayMs`; whether NCM can send that was not checked |
| `Authenticated` | Single | evsim `rfid <tag>`; the 2.0.1 simulator accepts every token except two |
| `InvalidAuth` | Single | evsim `rfid invalid` (`Invalid`), `rfid expired` (`Expired`), or `rfid 15C25936` (`Blocked`); corrected in step 4 |
| `WrongAuthorizationToken`, `AuthorizationRefreshed` | Single | A second `rfid` on an authorized session, with a different or the same tag |
| Authorize-to-stop | Single | RFID session, wait more than 10 s, press STOP |
| EMV | Single, needs a sessmgr restart | evsim `emv_enable` adds `worldline_valina` hardware and `emv_sim` software to the retained `system_structure`; then `emv_read_card`. The retained structure must be restored afterwards |
| Choose side | Dual | `rfid <tag>` with no focused connector |
| Autocharge, Plug and Charge | Not checked | evsim has `enable_pnc` |

### Capture timing

A capture currently publishes the scenario every 500 ms, loads the panel, selects the language, waits for one second of network idle, waits another 1.1 s, and captures. Static states fit this flow. The overlays and notifications do not:

| State group | Problem | Possible approach |
| --- | --- | --- |
| Authentication prompt | None; static while `authorized: false` | Plain scenario with `authorizationMethods` and the EMV fields |
| `CheckingTag`, `CheckingEV` | Disappear 30 s after the first state message; language selection may come close | Publish the pending state only after language selection |
| `ReadingTag`, `Authenticated`, `InvalidAuth` | Visible for 2 s, gone long before the capture | Publish the triggering state change after language selection and capture inside the 2 s window |
| Simple notifications | Need an event on `kempower/<sat>/0/authorizationevent`; 5 to 10 s | Publish the event after language selection |
| Authorize-to-stop | Permanent only with `forcedPage=authToStop`; outside screenshot mode `stopWaitingForAuthentication` lasts 8 s; other notices need events | `forcedPage` for the base view, events for the rest |

### Capture mechanism (step 3, 2026-10-06)

Decided from a timing experiment on panel-ui in screenshot mode, not from the source alone. The experiment used `single-cable-detected` with RFID authorization in `en`, switched the republished connector state between authorization states, published authorization events, and logged what the panel rendered in every animation frame. A second run used `single-charging` with `forcedPage=authToStop` and selected Hungarian.

| Measurement | Result |
| --- | --- |
| Same state republished every 500 ms | Never shows an overlay again. Auth-steps reacts only when `authorizationState` (while `active`) or `authorizationReadingCard` changes (`distinctUntilChanged`) |
| State change published to overlay visible | 10 to 20 ms |
| Screenshot | 36 ms |
| `measureLayout()` | 7 to 11 ms; it is synchronous, so no panel timer can run during it |
| `ReadingTag`, `Authenticated`, `InvalidAuth` | Hidden exactly 2000 ms after they appear |
| `CheckingTag` | Stays until the next state change |
| Overlay coverage | Opaque white overlay (z-index 11) over the main screen; the top buttons and connector tab stay visible. The language menu (z-index 9998) opens above it |
| `AuthorizationReadingCard` and `AuthorizationNotEnabled` events | Received (`authEvent received` in the panel log), but the notification never rendered, not even for one frame. See the panel bug below |
| `forcedPage=authToStop` | Overlay shown permanently on the charging screen; language selection through the menu still works |
| Prompt and authorize-to-stop text | The fixture playlist's English-only operator content replaced the panel's translated text and images in Hungarian too. See "Fixture playlist overrides" below |

Decision per state group:

| State group | Mechanism | Capture window | Status |
| --- | --- | --- | --- |
| Authentication prompt variants | Static scenario: unauthorized `CableDetected` session (fields in "Sessmgr fields per state") and `AuthCtrlr.AllowedAuthenticationMethods` | Unlimited | Ready for step 5 |
| `CheckingTag`, `CheckingEV` | Two-phase scenario: publish the prompt state, select the language, wait for network idle, then switch the republished state to `AUTHORIZATION_PENDING` and capture when the overlay is visible | Until the 30 s fallback | Ready for step 5 |
| `ReadingTag`, `Authenticated`, `InvalidAuth` | Same two-phase switch, to `authorizationReadingCard: true`, `AUTHORIZED`, or `AUTHORIZATION_FAILED` with `authorizationFailedDetail`. Capture, measure, and annotate right after the overlay appears, then check that it is still visible; fail and retry otherwise | 2 s; capture and measurement take about 60 ms | Ready for step 5 |
| Simple notifications | None possible while the panel bug below exists | None | Blocked by panel-ui |
| Authorize-to-stop | `forcedPage=authToStop` URL parameter on a charging scenario. In screenshot mode the panel ignores `stopWaitingForAuthentication` | Unlimited | Ready for step 5 |

Rules for the two-phase scenarios:

| Rule | Reason |
| --- | --- |
| Put the switched state into the 500 ms republication loop, not a single publication | Republishing the old state afterwards would be another change and restart the overlay |
| Switch straight from the prompt to the final state | The overlay content depends only on the new display state, so the real sequence prompt, pending, final renders the same final overlay |
| No `chargingStartTime` or `chargingEndTime` in the session | The overlay is skipped once charging has started or ended |
| Exclude the animated image from pixel comparisons | The RFID logo (2 frames) and checking progress (4 frames) change every second on a timer that does not restart with the overlay. The frames have the same size, so layout checks are unaffected |

### Panel bug: simple notifications are never shown

The authorization-event pipeline in `app.component.ts` uses `switchMap(async (e) => { ...; return timer(5000); })`. An async function returns a Promise, so `switchMap` emits the `timer` Observable itself as soon as the Promise resolves, without subscribing to it. The `subscribe` callback then sets `authSimpleNotice = { visible: false }` and re-enables the touchscreen in the same task, before Angular runs change detection.

| Event | Expected | Experiment |
| --- | --- | --- |
| `AuthorizationReadingCard` | `instructions.reading_card` for 5 s | `Touchscreen disabled` and `Touchscreen enabled` logged 1 ms apart; nothing rendered |
| `AuthorizationNotEnabled`, focused connector | `instructions.start_charging` for 5 s | Same |

The code is unchanged since at least the 2024-09 monorepo move (`e1f25a4b9`). Not yet confirmed on the full stack: evsim `rfid <tag>` with `AuthCtrlr.Enabled: false` sends `AuthorizationNotEnabled`.

### Fixture playlist overrides

All three fixtures carry the same 2022 operator playlist. Its authorization positions replace the panel's built-in content in every language:

| Playlist position | Fixture value | Replaces |
| --- | --- | --- |
| `authorizationText` | `en` only: `Use App, Tag or QR-code to start charging` | The 9 translated prompt instructions |
| `authorizationImage` | `kp_drop_in_qr.png` | The RFID, mobile, and bank-card prompt images |
| `authToStopText` | `en` only: `Use App, Tag or QR-code to start STOP` | `components.auth.identify_to_stop_charging` |
| `authToStopImage` | `kp_drop_in_qr.png` | The RFID or bank-card image |

With the fixture playlist, the prompt variants and the authorize-to-stop overlay show the same English text in all 25 languages, so they would not test any translation.

Decision (2026-10-06): authorization scenarios publish the playlist without these four positions, so they test the panel's own translations, as on a station without an operator playlist. No operator-playlist variant: the operator chooses that content and is responsible for how it fits. The other playlist positions stay unchanged.

The same applies to the ready screens already covered. The fixture's `readyText`, `readyImage`, and `readyImageFreeMode` are the same English-only operator content, so the ready baselines show the operator image and text, not the panel's built-in ready content. They are left unchanged for now; covering the built-in ready content means removing these positions and rerunning every ready matrix (follow-up, not scheduled).

#### Pending: rerun every scenario without the operator playlist

The playlist is station-wide retained config, so removing the operator positions changes the input of every scenario, not only the ready ones. Every existing baseline must therefore be rerun in all 25 languages before the matrix is consistent again.

| Item | Detail |
| --- | --- |
| Why | All 18 earlier scenarios publish the fixture playlist: English-only `readyText` and `readyTextFreeMode`, and the operator images `readyImage`, `readyImageFreeMode` (`kp_drop_in_qr.png`, English text baked in), and `infoScreenImage`. Their ready-side captures show this operator content instead of the panel's translated ready content |
| Affected screens | Every ready column: `single-ready`, `dual-ready`, `triple-ready`, the ready sides of `dual-charging`, `triple-charging`, `dual-unavailable`, `triple-unavailable-*`, and `triple-hw-failure-*`. The other scenarios are rerun as well, because the change is station-wide and unexpected differences must be seen, not assumed absent |
| Same rerun | Make every scenario publish `kempower/config/TariffCostCtrlr` and `kempower/config/tariffs` (or clear the tariff) explicitly. Panel-ui reads `TariffCostCtrlr.Enabled` and the active tariff from these retained topics, not from the connector state, so the existing scenarios still render whatever the broker holds; a matrix run leaves the `reference-charging` EUR tariff behind for every later scenario. The authentication prompt scenarios already publish both (see "Authentication prompt scenarios") |
| Size | 17 baseline scenarios times 25 languages plus `reference-charging` `hu`: 426 captures, about 6 s each |
| Review | `git diff findings/` against the committed baseline. Every changed language needs a visual check; new ready-screen findings are new coverage, not regressions |
| Status | Scenario change and part 1 done 2026-10-14 in Q9 (see "Q9 results"); part 2 done 2026-10-14 in Q10 (see "Q10 results"); part 3 done 2026-10-16 in Q11 (see "Q11 results"). The rerun is complete |

#### Q9 results

| Item | Detail |
| --- | --- |
| Scenario change (`src/scenario.js`) | Every scenario publishes `kempower/config/playlist` as `{ lastModified }` only: all 9 fixture positions (`readyText`, `readyTextFreeMode`, `readyImage`, `readyImageFreeMode`, `infoScreenImage`, and the 4 authorization positions) are English-only operator content. Every scenario publishes retained `kempower/config/TariffCostCtrlr` (its connector settings) and `kempower/config/tariffs` (the EUR tariff when `tariffCurrency` is set, else an empty message that clears it). `authorizationRequired` no longer controls either. New test covers every scenario; 73 tests |
| Built-in ready content | Without the playlist, `single-ready` shows only the status (`Available`), plug type, power, supplementary note, and plug icon. `readyText_single` is empty and the custom image container is hidden; panel-ui has no translated replacement for the operator instruction text |
| Run | 8 scenarios x 25 languages = 200 captures, all exit 0; wrapped in `node src/fullstack.js backup`/`restore` because the single stack was running |
| `single-ready` | Every language loses exactly 1 ignored `minor-overflow`: the English operator text. Still 0 findings in all 25; `en` and `hu` checked visually |
| `single-cable-detected`, `single-ev-detected`, `single-insulation-test`, `single-preparing`, `single-charging`, `single-ended`, `single-maintenance` | Findings files unchanged: these screens do not render playlist content, and the tariff config does not change them (`ShowTariffsInPanel` and `ShowChargingCostInPanel` are false) |

#### Q10 results

| Item | Detail |
| --- | --- |
| Run | 9 dual and triple scenarios x 25 languages plus `reference-charging` `hu` = 226 captures, all exit 0; wrapped in `node src/fullstack.js backup`/`restore` because the single stack was running |
| Unchanged findings files | `dual-ready`, `dual-charging`, `triple-ready`, `triple-charging`, `triple-unavailable-ac`, `triple-unavailable-ccs`, `triple-hw-failure-ccs-medium`, `triple-hw-failure-ccs-long`, `reference-charging` |
| `dual-ready` | Still 0 findings; the screen now shows the built-in ready content (status, plug type, power, plug icon on both sides) instead of the operator image spanning both sides. `en` checked visually |
| Triple scenarios | Unchanged: the triple components do not take `showCustomerImage` |
| `dual-unavailable` | `bg`, `pl`, and `ca` lose their `text-clipping` finding on the `Maintenance` heading; now 0 in all 25 languages. Cause below |

Why the dual heading moved. `calculateContainerPosition()` in `dual-ready-layout2.component.ts` places the 345 px connector container (`width: 345px` in the component SCSS) by `showCustomerImage` and `showPlugTypeIcon`. The disabled right side has no plug icon:

| Step | Old run, operator customer image | Q10, no customer image |
| --- | --- | --- |
| Branch | `showCustomerImage` only | Neither |
| `right` | 55 px | 90 px |
| Container left edge | 1024 − 55 − 345 = 624 | 1024 − 90 − 345 = 589 |
| Container right edge | 1024 − 55 = 969 | 1024 − 90 = 934 |
| Heading center | (624 + 969) ÷ 2 = 796.5 | (589 + 934) ÷ 2 = 761.5; measured `en` ink (615.9 + 908.7) ÷ 2 = 762.3 |
| `bg` heading, 512 px ink | 796.5 − 256 = 540.5 to 796.5 + 256 = 1052.5: past the 1024 px screen edge, clipped | 761.5 − 256 = 505.5 to 1017.5: on screen; measured ink 505.7 to 1017.9 |

The new position trades clipping for a collision the detector cannot see: the vertical divider between the sides is a CSS element (about x 508 to 516, y 108 to 555), not text or an image, so ink drawn over it is not reported. Measured heading ink left edges, sorted:

| Language | Ink left (px) | Gap to divider right edge 516 | Result |
| --- | --- | --- | --- |
| `bg` | 505.7 | 505.7 − 516 = −10.3 | `С` drawn over the divider (zoomed crop checked) |
| `ca` | 522.1 | 522.1 − 516 = 6.1 | Clear |
| `pl` | 531.0 | 531.0 − 516 = 15.0 | Clear |
| `ru` | 550.5 | 550.5 − 516 = 34.5 | Clear |
| Other 21 | 576.9 or more | 60.9 or more | Clear |

Verdict: the heading has no width limit in either case. With an operator customer image it is clipped at the screen edge (`bg`, `pl`, `ca`, matched with the dual full stack on 2026-10-05, which had the operator image); without one, Bulgarian collides with the divider. The detector limitation (CSS elements invisible) is already known from the `text-overflow` work; it stays a manual finding. Since Q10b (2026-10-15) the detector reports it as `text-line-intersection` (see "Q10b results").

#### CSS line experiment (2026-10-14)

Question: can the detector report text drawn over a CSS-painted line, such as the divider, without false positives?

| Item | Detail |
| --- | --- |
| Divider source | `.panel-divider` in `dual-panel.component.scss` (8 px wide, `max-height` 448 px) and `triple-panel.component.scss` (8 x 290 px), `background-color` `$dark-gray` = `rgb(55, 58, 59)`, `border-radius: 5px`; a `div` with no text and no image |
| Survey (opt-in, `CSS_LINES=1`) | `measureLayout` option `surveyCssLines` adds `cssLineSurvey` to the JSON report: every visible, fully opaque element whose opaque background, or one of whose opaque borders, is 1 to 12 px thick and at least 30 px long; and every text whose ink box intersects one, with the glyph pixels of the text (`renderTextPixels`) inside the line box. Findings are not changed |
| Run | 37 captures: `en` for the 35 other scenarios, `reference-charging` `hu`, `dual-unavailable` `bg`; findings files unchanged |

Results:

| Line | Size | Captures with it | Texts touching it |
| --- | --- | --- | --- |
| Dual divider | 8 x 448 px | 4 (`dual-ready`, `dual-charging`, `dual-unavailable` `en` and `bg`) | 1: `dual-unavailable` `bg` heading `Сервизно обслужване`, 166 glyph pixels in x 508 to 516, y 123 to 151 |
| Triple left divider | 8 x 290 px | 6 (all `triple-*` `en`) | 0 |
| Triple right divider | 8 x 290 px | 6 | 0 |
| Any border line | none | 0 | 0 |

No other thin CSS line is painted on any covered screen (the single-connector and authorization screens have none), and the only contact is the known real one. A first run had a survey bug (a spread `DOMRect` has no own properties, so every background line had `NaN` edges and matched every text); fixed before the run above.

Conclusion: detecting it is cheap and, on the current screens, has no false positives. Any future contact can only be text on one of the three dividers, which is a real collision. Rounded corners are ignored (the box is used), which can only matter at the divider's 5 px ends. Implementation and rerun are queued as Q10b and Q10c.

#### Q10b results (2026-10-15)

The survey became the `text-line-intersection` finding type; the `CSS_LINES` switch, the `surveyCssLines` option, and `cssLineSurvey` are removed.

| Item | Detail |
| --- | --- |
| Lines (`findCssLines` in `src/layout.js`) | Same rule as the survey. The visibility and opacity checks now run only for elements with a background or border of line size, because `isVisible` hit-tests 9 points per element. Each line is a `line-N` element in the JSON report with `kind`, `name` (tag and classes, such as `div.panel-divider`), `color`, `locator`, and `bounds` |
| Glyph pixels (`inspectLineGlyphPixels`) | The text is rasterized into the line box: single-line text with `renderTextPixels`, as for image contacts; wrapped text line by line at each line box (`renderTextLinePixels`), so a wrapped label is checked by its glyphs, not its ink box |
| Covered and hidden | A glyph pixel counts only when `isCoveredAt(text)` is false (no unrelated opaque layer over the text) and `isHiddenBetween(line, text)` is false. For lines, `isHiddenBetween` also treats an element with an opaque `background-color` as a cover (option `opaqueBackgrounds`), so text on a popup panel painted over a divider is not reported; image contacts keep the images-only rule |
| Finding | More than `paintedPixelTolerance` (8) counted glyph pixels. `elementIds` are the text and the line, `bounds` is the box of the counted pixels (used by the annotation), `glyphPixelCount` the count. The Markdown names the text and the line (`CSS line` and its name) and adds, for example, `(166 visible glyph pixels on the 8 x 448 px background line)` |
| Tests | New layout test: crossing, clear, wrapped, popup-hidden, translucent, too-wide, own-border, and horizontal-line cases; a mutation run without `opaqueBackgrounds` made the popup case fail. New findings test for the Markdown line. 75 tests |
| Run | The 37 survey captures (`en` for 35 scenarios, `reference-charging` `hu`, `dual-unavailable` `bg`), no full stack running, all exit 0 |
| Result | Lines found are exactly the survey's: the dual divider in the 3 dual scenarios, both triple dividers in the 6 triple scenarios, none elsewhere. `git diff findings/`: only `dual-unavailable` `bg` changed, from 0 to 1 finding, `Сервизно обслужване` on `div.panel-divider`, 166 glyph pixels as in the survey. The annotated screenshot marks the `С` on the divider (checked visually) |

#### Q10c results (2026-10-15)

| Item | Detail |
| --- | --- |
| First run | The 9 dual and triple scenarios in 25 languages, 225 captures, all exit 0; no full stack was running, so no backup and restore. `git diff findings/`: only `triple-unavailable-ac` changed, gaining a `text-line-intersection` on the right `div.panel-divider` for the `Maintenance` heading in `es`, `ru`, `bg`, `pl`, `da`, and `ca` (68 to 114 glyph pixels) |
| Visual check | All 6 are false. The heading starts at x 405.8 and its unclipped ink runs to x 641 to 753, but its own `overflow: hidden` cuts it at x 618.75; the last ink column in the screenshot is x 617 (610 for `ca`), and every divider pixel in the heading rows (x 628 to 633, y 187 to 211) is the divider color `rgb(55, 58, 59)`. `it` was not flagged: its ink ends at x 627.0, 0.2 px before the divider at 627.2 |
| Cause | `inspectLineGlyphPixels` rasterized the whole text and ignored clipping. Image contacts had the same gap: the `ru` `Банковская карта` contact with the contactless symbol in the three `rfid` plus `emv` prompts, classified as real in step 5, came from glyphs cut off by the ellipsis at x 832; the visible `Банковска...` ends about 14 px before the symbol |
| Decision | User chose to fix it in this step for lines and image contacts, then rerun |
| Detector change (`src/layout.js`) | `clipRectOf` intersects the padding boxes of the text element and of ancestors whose `overflow-x`/`overflow-y` is not `visible`, per axis; an absolutely or fixed positioned element skips ancestors outside its containing block. Recorded as `clipBounds` on text elements when any element clips. Image contacts use the clipped ink (`visibleInkOf`) for the overlap and the clipped text box for the "inside an image box" rule; line contacts skip glyph pixels outside the clip box; overflow contacts clip the spilled regions and the other text's ink |
| Tests | The line test gained an own-overflow clip, an ancestor clip, and an absolute text escaping a static clipping ancestor (still reported); a new test covers image contacts with an ellipsis clip, an ancestor clip, a clipped label inside an image box with a dark symbol beyond the clip, and an unclipped control. Both fail on the old detector (all 5 clipped cases reported). 76 tests |
| Rerun scope | The change can only shrink the text area used for contacts, so only captures with a `text-icon-intersection`, `text-line-intersection`, or `text-overflow` with `touchedElementIds` (reported or ignored) can change: 205 of 876, in 20 scenarios, including all dual and triple captures with one. Rerun one by one, all exit 0 |
| Result | `git diff findings/` against the Q10b commit: only the `ru` sections of `single-auth-prompt-rfid-emv`, `-rfid-emv-terminal`, and `-rfid-mobile-emv` lose the false bank-card contact (3 to 2 findings). `triple-unavailable-ac` is back to its committed content. Ignored counts unchanged. Total findings 638 to 635; `dual-unavailable` `bg` stays the only `text-line-intersection` |
| Rerun overlap with Q11 | The 64 authorization captures among the 205 (the other 141: 135 dual and triple, 3 `single-charging`, 2 `single-maintenance`, `reference-charging` `hu`) used the current scenarios; nothing changed besides the 3 contacts, consistent with Q11's expectation, but Q11 still reruns all authorization captures |
| Ellipsis follow-up (user review) | The removed `ru` contact had pointed at a real problem: the label does not fit and is shown with an ellipsis, which should not happen. The ellipsis was already a `text-clipping` finding, but not named as one. Each text element now records `ellipsis: true` when its computed `text-overflow` is `ellipsis`, `overflow-x` is not `visible`, and the unclipped text is more than 1/32 px wider than the exact content box (border box minus borders and padding; `clientWidth` is rounded and missed sub-pixel cases). Such text is always a horizontal `text-clipping`, and the finding carries `ellipsis: true`; the Markdown says `(truncated with an ellipsis)`. Probe: Chrome draws no ellipsis at 0 and 0.01 px of excess width and draws one from 0.1 px; the detector flags exactly the latter |
| Ellipsis tests | Layout test with an ellipsis, a 0.6 px sub-pixel ellipsis, plain `overflow: hidden` clipping (no `ellipsis`), and a fitting label; findings test for the Markdown label. Both fail on the previous code. 78 tests |
| Ellipsis rerun | In panel-ui only `.bank-card-text`, `.rfid-tag-text`, and `.rfid-card-text` in `active.component.scss` use `text-overflow: ellipsis`. Rerun the 9 prompt scenarios and `single-auth-checking-ev` (transparent overlay over the prompt): 250 captures, all exit 0. `git diff findings/`: exactly the 45 known truncated `Bank card` labels (`ca`, `cs`, `es`, `fr`, `hr`, `pl`, `ru`, `sk`, `sl` in the 5 EMV scenarios) gained the label; no other change, counts unchanged. `hu` and `et` stay plain clipping (only their descenders are cut) |

#### Q11 results (2026-10-16)

| Item | Detail |
| --- | --- |
| Preflight | Tree clean, 78 tests pass, broker up; no local stack running, so no backup and restore |
| Run | The 18 authorization scenarios (`authorizationRequired: true`) x 25 languages = 450 captures, one `npm run analyze:matrix -- --scenario <name>` per scenario, every run exit 0; no failed capture and no retry in the logs; all 18 findings files rewritten |
| Result | `git diff findings/` empty: every findings file is byte-identical to the Q10c commit, as expected, because these scenarios already dropped the operator playlist and published the tariff config |
| Findings in the run | 161 in total, matching the committed files. Below |

| Scenario | Findings (25 languages) |
| --- | --- |
| `single-auth-prompt-rfid`, `-mobile`, `-rfid-mobile`, `-none` | 0 each |
| `single-auth-prompt-emv` | 18 |
| `single-auth-prompt-rfid-emv` | 19 |
| `single-auth-prompt-rfid-emv-terminal` | 19 |
| `single-auth-prompt-mobile-emv` | 18 |
| `single-auth-prompt-rfid-mobile-emv` | 18 |
| `single-auth-reading-tag` | 10 |
| `single-auth-checking-tag`, `-checking-ev`, `-checking-pnc`, `-authenticated` | 0 each |
| `single-auth-invalid` | 17 |
| `single-auth-emv-declined` | 17 |
| `single-auth-to-stop-rfid` | 0 |
| `single-auth-to-stop-emv` | 25 (the Visa/RFID `image-overlap`, one per language) |
| Total | 18 + 19 + 19 + 18 + 18 + 10 + 17 + 17 + 25 = 161 |

With Q9, Q10, and Q11 every scenario has been rerun without the operator playlist; total findings stay 635.

### State sources (step 4, 2026-10-06)

In screenshot mode, panel-ui renders every authorization state from the published session fields and settings. No state needs a running stack or a payment terminal to be captured; synthetic scenarios cover all of them. The local single stack is needed only for the equivalence comparison, because these scenarios change station metadata (`AuthCtrlr`). Simulator behavior below is from source (`projects/tools/evsim`, `projects/tools/ocpp-backend-simulator/src/ocpp201`); nothing was run yet.

| State | Synthetic scenario publishes | Full-stack reproduction | Compare |
| --- | --- | --- | --- |
| Prompt without EMV (`rfid`, `mobile`, combinations, none) | `AuthCtrlr.Enabled: true`, `AllowedAuthenticationMethods`, unauthorized `CableDetected` session | Publish `AuthCtrlr`, then evsim `plugin` | Yes, `rfid` |
| Prompt with `emv` | Same, plus `emvDeviceState: ENABLED` in the session and `TariffCostCtrlr.EmvPreAuthorizationCents` | evsim `emv_enable` adds `worldline_valina` and `emv_sim` to the retained `system_structure`; then restart sessmgr and evsim (evsim registers its terminal handlers only when EMV is configured at startup). Sessmgr enables the terminal and receives `ENABLED` | Yes, one variant, last; restore `system_structure` afterwards |
| `ReadingTag` | Two-phase: `authorizationReadingCard: true` | `kempower/1/2/input/event` card read without `validated`; 1.5 s | No |
| `CheckingTag` | Two-phase: `AUTHORIZATION_PENDING`, `RFID_TOKEN` | evsim `rfid delay20000`: the simulator delays Authorize by the number after `delay` in the token | Yes |
| `CheckingEV`, Plug and Charge (`pnc.png`) | Two-phase: `AUTHORIZATION_PENDING` with `EVMAC` or `CONTRACT` | Not checked | No |
| `Authenticated` | Two-phase: `AUTHORIZED` | evsim `rfid <tag>`; 2 s | No |
| `InvalidAuth` | Two-phase: `AUTHORIZATION_FAILED` with `authorizationFailedDetail` | evsim `rfid invalid`, `rfid expired`, or `rfid 15C25936` (`Blocked`) | Yes, one status |
| EMV declined | Two-phase: `AUTHORIZATION_FAILED`, `CardNotAccepted` | evsim alarm `EMV_DECLINE_CARD` (`READ` or `PREAUTH`) on `kempower/evsim/alarms`, then `emv_read_card`; payload format not checked | No |
| Authorize-to-stop | `forcedPage=authToStop` on a charging scenario | RFID session, wait over 10 s, press STOP; visible 8 s, outside screenshot mode only | Decide in step 5: needs a scripted STOP press after language selection |
| Simple notifications | None, panel bug | None | No |
| Choose side | Dual only, not inventoried | evsim `rfid <tag>` with no focused connector on the dual stack | Later |

One comparison per capture mechanism is enough: the `rfid` prompt (static), `CheckingTag` and `InvalidAuth` (two-phase), and one EMV prompt. The other states reuse a compared mechanism with different field values; they stay synthetic only, labeled as such.

`authorizationFailedDetail` is shown untranslated in parentheses after the translated `InvalidAuth` text, so its length adds to the layout risk. The realistic values range from `Invalid` to `ReservationTokenMismatch` (24 characters); step 5 uses the longest one.

### Authentication prompt scenarios (step 5, 2026-10-06)

Nine static scenarios, one per prompt variant in "Authentication prompt variants". Each reuses the `single-cable-detected` normalization and applies the sessmgr cable-first fields without a token.

| Scenario | `AllowedAuthenticationMethods` | Instruction key | `en` | Findings in 25 languages |
| --- | --- | --- | --- | --- |
| `single-auth-prompt-rfid` | `rfid` | `auth_with_tag` | Reviewed | 0 |
| `single-auth-prompt-mobile` | `mobile` | `auth_with_mobile_app` | Reviewed | 0 |
| `single-auth-prompt-rfid-mobile` | `rfid, mobile` | `auth_with_tag_or_mobile_app` | Reviewed | 0 |
| `single-auth-prompt-emv` | `emv` | `auth_with_credit_card` | Reviewed | `Bank card` truncated in 9 languages |
| `single-auth-prompt-rfid-emv` | `rfid, emv` | `auth_with_tag_or_credit_card` | Reviewed | Same 9; `ru` also 1 contact, false, removed in Q10c |
| `single-auth-prompt-rfid-emv-terminal` | `rfid, emv, rfid_payment_terminal` | `auth_with_tag_or_credit_card` | Reviewed | Same 9; `ru` also 1 contact, false, removed in Q10c |
| `single-auth-prompt-mobile-emv` | `mobile, emv` | `auth_with_mobile_app_or_credit_card` | Reviewed | Same 9 |
| `single-auth-prompt-rfid-mobile-emv` | `rfid, mobile, emv` | `auth_with_tag_or_mobile_app_or_credit_card` | Reviewed | Same 9; `ru` also 1 contact, false, removed in Q10c |
| `single-auth-prompt-none` | empty | `auth_required` | Reviewed | 0 |

What each scenario publishes:

| Input | Value | Reason |
| --- | --- | --- |
| Session | `active: true`, `CableDetected`, `cableIsConnected: true`, `authorizedToPrecharge: false`; `authorized`, `authorizationMethod`, `authorizationState` removed | Sessmgr cable-first session before a token (`ccsSession.ts`) |
| `AuthCtrlr` | `Enabled: true`, the methods, `AuthorizationTimeOut: 0` | Sessmgr default timeout; no countdown clock |
| `emvDeviceState` | `ENABLED` for EMV variants, `UNKNOWN` (fixture value) otherwise | Panel-ui counts `emv` only for an enabled terminal |
| `TariffCostCtrlr` | Published retained to `kempower/config/TariffCostCtrlr` (`Enabled: true`, `EmvPreAuthorizationCents: 1000`) | See the hidden input below |
| `kempower/config/tariffs` | EMV variants: the `dual_charging.json` ready tariff with currency EUR. Others: cleared | The reservation amount needs a currency |
| Playlist | Fixture playlist without `authorizationText`, `authorizationImage`, `authToStopText`, `authToStopImage` | Decision in "Fixture playlist overrides" |

Hidden input found: panel-ui's tariff service reads `TariffCostCtrlr.Enabled` from the retained `kempower/config/TariffCostCtrlr` topic, not from the connector state settings. The local broker held `{"Enabled": false}`, so the first EMV captures showed `Authorization hold` without an amount. The scenarios now publish the topic explicitly, and the amount `10,00 €` renders.

Detector change: an `overflow: hidden` label with `line-height: 100%` has a line box a few pixels taller than its box, so `scrollHeight` exceeded `clientHeight` and English `Bank card` was reported as vertically clipped although its glyphs were fully visible. Vertical clipping from the scroll size now also requires the glyph ink to reach past the box. No earlier finding depended on this (checked against all existing reports); a test covers it.

Results:

| Finding | Languages | Variants | Verdict |
| --- | --- | --- | --- |
| `payment.bank_card` truncated with an ellipsis: fixed 200 px width, `white-space: nowrap`, `text-overflow: ellipsis` | `ca`, `cs`, `es`, `fr`, `hr`, `pl`, `ru`, `sk`, `sl` | All five EMV variants | Real; for example `Банковска...` and `Carte banca...` |
| The truncated Russian label touches the contactless symbol baked into `image_auth_rfid_card_bank_card.png` | `ru` | The three `rfid` plus `emv` variants | The contact itself is not visible: it came from the glyphs replaced by the ellipsis, and the visible `Банковска...` ends about 14 px before the symbol. Removed in Q10c; the real problem it pointed at, a label too long for its 200 px box, is the ellipsis, which `text-clipping` now labels `truncated with an ellipsis` (see "Q10c results") |

Manual review: the `en` capture of every variant shows the expected text, images, and reservation box. The Lithuanian `rfid, mobile` instruction wraps to two tight lines but touches nothing.

Not done yet in step 5: the two-phase overlays (`ReadingTag`, `CheckingTag`, `Authenticated`, `InvalidAuth`), authorize-to-stop, and the full-stack comparison of the `rfid` prompt and one EMV prompt.

### Two-phase capture (step 5b, 2026-10-07)

A scenario with `switchTo` is captured in two phases. `switchTo.overlay` names the expected auth-steps display state, and `switchTo.session` lists the session fields to switch to.

| Part | Implementation |
| --- | --- |
| Publications | `createScenarioPublications()` adds the switched connector state as an extra non-retained publication with `phase: 'switched'`. Its session is the prompt session plus the `switchTo.session` fields. A switched session with `chargingStartTime` or `chargingEndTime` is rejected, because auth-steps skips its overlay then |
| Phase 1 | Unchanged flow: republish the prompt state every 500 ms, wait for the prompt, select the language, wait for network idle and 1.1 s |
| Switch | Replace the prompt state with the switched state in the 500 ms republication loop and publish it immediately |
| Capture | Wait for `app-auth-steps .auth-outer-container:not(.hidden) <overlay>:not(.hidden)`, then take the clean screenshot, measure, and take the annotated screenshot into memory |
| Verify | Check that the overlay is still visible. An overlay hides only once, so if it is visible after the capture, it was visible during it. Files are written only after this check |
| Retry | Republish the prompt state, wait until the overlay hides, and switch again; at most 3 attempts |
| Dry run | `node src/index.js --scenario <name>` labels the switched publication `switched to after language selection` |

Verification with `single-auth-reading-tag` (`authorizationReadingCard: true`, the 2 s `ReadingTag` overlay):

| Check | Result |
| --- | --- |
| Capture time after the overlay appeared, `en`, `lt`, `hu` | 58 to 60 ms of the 2000 ms window; 0 findings, one ignored minor overflow in `hu` |
| Retry, with a temporary 2.5 s delay inside the window | Attempts 1 and 2 detected the vanished overlay; attempt 3 switched again and captured it in 58 ms |
| Regression, `single-auth-prompt-rfid-emv` `en` and `ru` | Findings file unchanged; annotated screenshot still shows the annotations |
| Tests | 52 pass, including the switched publication and the rejected charging start |

`single-auth-reading-tag` has `en`, `lt`, and `hu` captured so far; its 25-language matrix belongs to step 5c.

### Overlay scenarios (step 5c, 2026-10-07)

Seven two-phase scenarios, one per auth-steps display state or content variant. Each publishes the `single-auth-prompt-rfid` prompt state (`single-auth-emv-declined`: the `single-auth-prompt-emv` state), then switches to the sessmgr fields below. No `chargingStartTime`.

| Scenario | `switchTo.overlay` | Switched session fields | Sessmgr source | Findings in 25 languages |
| --- | --- | --- | --- | --- |
| `single-auth-reading-tag` | `ReadingTag` | `authorizationReadingCard: true` | `authorization.ts:883-920` | `es`, `ca`: 2 each (instruction wraps to 4 lines into `notif_image_rfid.png`); 6 ignored minor overflows |
| `single-auth-checking-tag` | `CheckingTag` | `authorized: false`, `RFID_TOKEN`, `AUTHORIZATION_PENDING` | `authorization.ts:1088-1106` | 0 |
| `single-auth-checking-ev` | `CheckingEV` | `authorized: false`, `EVMAC`, `AUTHORIZATION_PENDING` | Same | 0; `ru` 1 ignored shadow-only contact |
| `single-auth-checking-pnc` | `CheckingTag` | `authorized: false`, `CONTRACT`, `AUTHORIZATION_PENDING` | Same | 0 (`pnc.png` replaces the text, so nothing is translated) |
| `single-auth-authenticated` | `Authenticated` | `authorized: true`, `RFID_TOKEN`, `AUTHORIZED` | `authorization.ts:1198-1225` | 0 |
| `single-auth-invalid` | `InvalidAuth` | `authorized: false`, `RFID_TOKEN`, `AUTHORIZATION_FAILED`, `authorizationFailedDetail: ReservationTokenMismatch` | `authorization.ts:1880-1890` | 11 languages: detail unreadable on the image; `is` also instruction/image contact |
| `single-auth-emv-declined` | `InvalidAuth` | `authorized: false`, `AUTHORIZATION_FAILED`, `authorizationFailedDetail: CardNotAccepted`, `waitingForPaymentReservation: false` | `emvPayment.ts:836-848` | Same 11 languages |

All 175 captures (and the 50 `InvalidAuth` reruns below) passed on the first attempt; the overlay was captured 45 to 172 ms after it appeared. The `en` capture of every scenario was reviewed and shows the expected overlay, text, and image.

| Finding | Languages | Verdict |
| --- | --- | --- |
| `InvalidAuth` detail hidden: when the translated instruction wraps to three lines, the `(detail)` line moves down onto the black square of `notif_image_user_invalid.png`. `.instructions` has `z-index: 10`, so the detail is painted in front of the image, black on black | `bg`, `ca`, `es`, `hr`, `is`, `lb`, `lt`, `pl`, `ro`, `ru`, `sl` | Real; the driver cannot read why authorization failed |
| `InvalidAuth` instruction's third line touches the top of the image | `is` | Real, same cause |
| `ReadingTag` instruction wraps to four lines; the fourth runs onto the RFID tag image | `es`, `ca` | Real |
| `instructions.invalid_authentication_please_try_again` is missing from `de.json` and `it.json`, so both show the English text | `de`, `it` | Real translation gap; not detectable by layout checks (found in the visual review, then confirmed in the localization files). The other overlay keys and `identify_to_stop_charging` exist in all 25 files |
| `CheckingEV` has a transparent background: the EV image is drawn over the right side of the prompt, and the prompt text stays visible and measured | All | By design; no contacts |

Detector change: the intersection check skipped any text whose box lies completely inside an image's box, to avoid flagging labels that are designed to sit on an image (the bank-card prompt labels). The hidden `InvalidAuth` detail lies inside the image box, so it was skipped too. Painted-pixel counts cannot separate the two cases: the bank-card labels lie on opaque white image pixels, the detail on opaque black ones. The pixel evidence now also counts `textColorPixelCount`, the glyph pixels that lie on opaque image pixels (alpha at least 200) within 64 per channel of the text color. Text inside an image box is reported only when that count is above the 8-pixel tolerance, as `unreadableOnImage` ("text is unreadable on the image" in the findings).

| Check | Result |
| --- | --- |
| Bank-card labels, `en`, `ru`, `ca`, five EMV variants | `textColorPixelCount` 0 for every label; the hidden detail 1934 (`ReservationTokenMismatch`) and 2035 (`CardNotAccepted`) |
| Regression | Text boxes inside image boxes occur only in the five EMV prompt scenarios and the two `InvalidAuth` scenarios (checked over every report in `output/reports`). All seven were rerun in 25 languages: EMV prompt findings unchanged, `InvalidAuth` gained the 11 hidden details |
| Tests | 55 pass, including a layout test (same-color versus contrasting image under a contained label) and a findings test for the label |

Charging cost and payment details on the charging and ended screens come from tariffs (`TariffCostCtrlr`, `paymentDetails`); `reference-charging` already covers one tariff display. They are separate from the authorization flow above.

### Authorize-to-stop scenarios (step 5d, 2026-10-08)

The authorize-to-stop popup (`app-please-auth`) asks the driver to identify again before a charging session stops. It is drawn over the charging screen. Screenshot mode shows it permanently with `forcedPage=authToStop` in the panel URL (see "Simple notifications and authorize-to-stop").

| Scenario | `authorizationMethod` | `AllowedAuthenticationMethods` | Popup image | Extra input |
| --- | --- | --- | --- | --- |
| `single-auth-to-stop-rfid` | `RFID_TOKEN` | `rfid` | `notif_image_user_rfid.png` | None |
| `single-auth-to-stop-emv` | `EMV` | `rfid, emv` | `notif_image_user_bankcard.png` | `emvDeviceState: ENABLED`, `EmvPreAuthorizationCents: 1000`, EUR tariff |

Both start from the `dual_charging.json` CCS state, normalized like `single-charging` (SoC 19, 38 kW, not simulated, single-connector structure), in `configureAuthorizeToStopState()` in `src/scenario.js`.

| Input | Value | Why |
| --- | --- | --- |
| `authorized`, `authorizationState` | `true`, `AUTHORIZED` | The session was authorized when it started |
| `authorizationValidUntil` | 10 s after `authorizedTime` | Sessmgr `chargingstop.ts` asks again when STOP is pressed after this time |
| `stopWaitingForAuthentication` | `true` | The real trigger of the popup (8 s, EMV 16 s) |
| `RfidAllowLocalStop`, `EMVAllowLocalStop` | `false` | Local stop without a card would skip the popup |
| Operator playlist positions | Dropped (`authorizationRequired: true`) | `authToStopText`/`authToStopImage` would replace the translated text (decision in step 4) |
| `forcedPage` | `authToStop` | Added to the panel URL by `src/screenshot.js` |
| `expectedSelector` | The method's image inside `app-please-auth:not(.hidden)` | Capture waits until the right variant is drawn |

Results, 50 captures:

| Scenario | Findings | Ignored by rule |
| --- | --- | --- |
| `single-auth-to-stop-rfid` | 0 in all 25 languages | `sk`, `cs`: 1 minor overflow each (charging heading under the popup) |
| `single-auth-to-stop-emv` | 0 in all 25 languages | Same |

The `identify_to_stop_charging` text exists in all 25 localization files. The `en` captures show the popup over the charging screen as expected.

Panel bug, found in the visual review on 2026-10-12 (earlier wrongly called a design note): the EMV variant draws the animated RFID logo (`notif_image_rfid_logo_01/02.png`) over the card logos of `notif_image_user_bankcard.png` in every language. In `please-auth.component.html` the `.animation` div sits inside `.reading-tag` with no `authMethod` condition. The detector does not compare images with each other, so no finding reports it.

#### Detector change 1: background images hide content (Q1)

The first `en` captures had false positives: `rfid` 3, `emv` 2. All were `38`, `kW`, and `battery_anim05.png` of the charging screen under the popup. The popup's white panel is an image (`notif_bgr_full.png`, z-index 10 inside the 99999 container), not a CSS background, so `isFullyCovered` did not count it as a cover.

| Attempt | Rule for "this element is fully covered" | Result |
| --- | --- | --- |
| 1 | Any opaque image in front of the element (alpha at least 200 at each sample point, no ancestor opacity below 1) covers like an opaque CSS background | `npm test` failed: a text completely covered by an ordinary icon disappeared from the report instead of being a collision. That would underreport the worst case |
| 2 (kept) | Only background images cover: class `background`, or `_bgr` in the source, such as `notif_bgr_full.png` | Both `en` captures 0 findings; any other image in front of text stays a collision. 57 tests pass |

Worked example, `38` on the charging screen in `single-auth-to-stop-rfid` `en`:

| Question | Work | Result |
| --- | --- | --- |
| What is in front of each 3 x 3 sample point of `38`? | `elementsFromPoint` at each point | `notif_bgr_full.png` before `38` at all 9 points |
| Is it a background image? | Source contains `_bgr` | Yes |
| Is it opaque there? | Alpha at each point at least 200, no ancestor opacity below 1 | Yes |
| Verdict | | `38` is fully covered and not measured |

Implementation: `isFullyCovered()` in `src/layout.js` checks `isFullyOpaque` for the ancestor opacity; `alphaReaders` moved to the top of `measureLayout` because `isFullyCovered` runs before its old declaration.

Regression (Q2): one `en` capture of each of the other 33 scenarios plus `reference-charging` `hu`; `git diff findings/` was empty, so the change affects only the authorize-to-stop popup.

#### Detector change 2: covered image contacts (Q3)

The first 25-language run had one finding: in `hu` EMV, the charging heading `Töltés folyamatban` under the popup touched the popup's `notif_image_user_bankcard.png`. The heading is only partly covered, so it stays measured, and the contact lay where the popup panel hides it.

| Attempt | Rule for "this glyph pixel is covered" | Result |
| --- | --- | --- |
| 1 | An opaque cover is hit before the text at the pixel | Fixed `hu`, but removed real contacts: ink spilling outside its own box is never hit, so any opaque element behind it counted as a cover. `reference-charging` `hu` lost the car-icon contact; `is` `InvalidAuth` 820 to 408 pixels |
| 2 | As 1, but the text must be hit below the cover at the same pixel | Fixed the regressions, but `hu` still had 77 pixels: the heading ink runs past the right edge of its box |
| 3 | Opaque covers at the pixel; paint order read at the nearest point inside the text's element box | `is` `InvalidAuth` still lost pixels: the span's bounding box includes gaps between its line boxes |
| 4 (kept) | Opaque covers at the pixel (CSS background or background image); paint order read at the nearest point inside one of the text's line boxes (`getClientRects`) | `hu` 0; the 160 captures with an image contact match the committed findings exactly |

Covers are the same as in change 1: an opaque CSS background, or a background image with alpha at least 200 at the pixel. `isCoveredAt()` in `src/layout.js` implements the rule.

Worked example, one glyph pixel of `Töltés folyamatban` that touches the bank-card image in `hu` EMV:

| Question | Work | Result |
| --- | --- | --- |
| Is an opaque cover at this pixel? | `elementsFromPoint` at the pixel; `notif_bgr_full.png` alpha there | Yes, alpha at least 200 |
| Where is the text in paint order? | Nearest point inside one of the heading's line boxes (`getClientRects`), because the ink may lie outside the box; `elementsFromPoint` there | The cover is before the heading |
| Verdict | | Pixel covered; the contact is ignored. All such pixels covered, so no finding |

The same steps for `reference-charging` `hu` keep the car-icon contact: no opaque cover lies in front of the text at its nearest line-box point, so the pixel is not covered.

Two layout tests cover it: contacts of in-box and overflowing ink behind a background panel are ignored, and overflowing ink in front of an opaque sibling still collides. 59 tests pass. Regression: the 160 captures with a `text-icon-intersection` (listed from `findings/*.md`) were rerun and matched the committed findings.

### Full-stack comparison of the `rfid` prompt (Q5, 2026-10-09)

Stack: `start_all_apps_single_2.0.sh`. `node src/fullstack.js apply --scenario single-auth-prompt-rfid --language en` published `AuthCtrlr` (`Enabled: true`, `rfid`, `AuthorizationTimeOut: 0`), `TariffCostCtrlr`, and a cleared `tariffs`; then evsim `plugin` on `kempower/1/2/evsim/run`.

| Field | Real sessmgr session | Synthetic before the fix | Effect |
| --- | --- | --- | --- |
| `stopAvailable` | `true` | unset | Panel-ui `buttons.service.ts`, `SINGLE` on page `ready`: `true` shows `STOP` bottom right, unset shows the instructions button bottom left. Real difference, fixed |
| `chargingState` | `EVDetected` (stays there while `authorizedToPrecharge: false`) | `CableDetected` | None: the prompt replaces the progress column, and the prompt area was pixel-identical |
| `cableIsLocked` | `true` | `false` | None visible |
| `simulated` | `true` (evsim) | unset | `Demo mode - Simulation` label; expected, as in the `single-charging` comparison |

Sessmgr sets `stopAvailable = active && (!chargingEndTime \|\| isCharging)` (`chargingstop.ts:87`), so it is `true` in every pre-charge state. `configurePreparingState()` in `src/scenario.js` now publishes it, and the pre-charge test checks it. The earlier session-field comparison of the pre-charge states (2026-10-02) did not include this field.

| Capture | Differing decoded pixels | Bounding box | Cause |
| --- | --- | --- | --- |
| Before the fix | 63086 | x 0-1023, y 475-599 | Soft buttons: instructions button versus `STOP`, plus the demo label |
| After the fix | 2501 | x 374-649, y 570-589 | Only the `Demo mode - Simulation` label |

The animated RFID logo happened to be in the same frame in both captures. The `en` findings stayed at 0. The fix changes the bottom-right button in every scenario built on `configurePreparingState()`: the 4 pre-charge states, the 9 prompts, and the 7 overlays (the soft buttons stay visible above the overlay). Their 25-language matrices are rerun in Q5b.

#### Rerun with `STOP` (Q5b, 2026-10-09)

All 500 captures passed. The broker's retained config was backed up before and restored after, because the local single stack was still running.

| Scenarios | Findings change |
| --- | --- |
| 19 of 20 | None; `git diff findings/` empty |
| `single-auth-prompt-mobile-emv` | +1 in every language: `STOP` (`СТОП`, `STOPP`, ...) touches `image_auth_bank_card.png`, 282 to 2383 painted pixels |

Why only this variant: without the mobile image, the bank-card image is centered further right. Its box ends at x 835 instead of 732, so it now reaches under the `S` of `STOP` (x 787 onward).

| Question | Work | Result |
| --- | --- | --- |
| What image pixels lie under the `S`? | `image_auth_bank_card.png` at image x 470-516, y 351-399 | All RGB 255, alpha 255: opaque white |
| Does the white-padding rule exclude them? | The rule needs four identical white corners | No: the left corners are the grey terminal pillar |
| What is painted between the image and `STOP`? | `button_bottom_right.png` (z-index 10000) at button x 286-333, y 55-103 | Alpha 255, RGB 253 to 255: opaque |
| Is anything visible? | Annotated `en` capture | No: black `STOP` on the white button, as in `single-auth-prompt-emv` |
| Verdict | | False positive: the touched image pixels are hidden by an opaque image painted between them and the text |

`isCoveredAt()` handles only covers in front of the text. A cover between the image and the text is a different case; the fix is queued as Q5d.

#### Detector change: opaque image between the touched image and the text (Q5d, 2026-10-12)

Decision (user, 2026-10-12): any image counts as a cover, not only soft-button images, but checked pixel by pixel and only when it is painted between the touched image and the text.

| Option | Rule | Upside | Risk |
| --- | --- | --- | --- |
| A (chosen) | Any image painted above the touched image and below the text whose pixel at that point is opaque (alpha >= 200) | Matches what is painted on screen; works for future popups and buttons | Wider than B |
| B | Only soft-button images (`button_bottom_*`) | Cannot hide anything else | Every new cover needs its own rule |

Why A does not repeat the Q1 problem:

| Q1 (rejected) | Q5d (chosen) |
| --- | --- |
| Any opaque image in front of a text dropped the whole text element as fully covered | Only single image pixels of one contact are skipped |
| Text hidden behind an image vanished from the report | A cover in front of the text never counts; the contact stays reported |
| Text's contact with the cover itself was lost | The text's contact with the cover is still checked as its own pair |

Rule in `isHiddenBetween()` (`src/layout.js`), applied to every contact pixel in `inspectPaintedImagePixels()` next to `isCoveredAt()`:

| Check | How |
| --- | --- |
| 1. Which images are above the touched image at this pixel? | `elementsFromPoint(x, y)`: images listed before the touched image |
| 2. Is the candidate opaque there? | Element and ancestors at opacity 1, image alpha at the pixel >= 200 |
| 3. Is the cover below the text? | At the nearest point inside the text's line boxes (shared `nearestPointInside()`), the cover must come after the text in `elementsFromPoint`, not before |
| 4. Verdict | All three true: the pixel is hidden, not counted |

Worked example, `STOP` on `button_bottom_right.png` over `image_auth_bank_card.png` (`single-auth-prompt-mobile-emv` `en`, numbers from the Q5b table above):

| Question | Work | Result |
| --- | --- | --- |
| Contact pixel under the `S` | Bank-card image x 470-516, y 351-399 | Opaque white bank-card pixel, counted before Q5d |
| Images above the bank card at that pixel | `elementsFromPoint`: soft-button `img`, then the bank card | Candidate: `button_bottom_right.png` |
| Opaque? | Button pixel x 286-333, y 55-103: alpha 255 | Yes |
| Below the text? | Inside the `STOP` line box: `STOP` text, then the button image | Yes |
| Result | Pixel skipped; all contact pixels are hidden the same way | 1397 painted pixels become 0: no finding |

| Check | Result |
| --- | --- |
| Tests | 61 pass. New case with three rows: opaque cover between (ignored), translucent cover between (reported), opaque cover in front of the text (reported). It fails on the old detector |
| `single-auth-prompt-mobile-emv` `en` | 0 findings; the `STOP`/bank-card contact is gone. One ignored minor overflow: the heading descender spill predicted in Q5c |
| Other languages and scenarios | Rerun in Q5e together with Q5c |

#### Detector change: glyph ink sits on the baseline (Q5c, 2026-10-09)

The visual review of the Q5b captures found descenders cut off at the bottom of the bank-card label (fixed 30 px box, `overflow: hidden`, `line-height: 100%`): `Tarjeta` in `es`, `Targeta` in `ca`, and `Pangakaart` in `et`. The detector reported nothing for `et`, and for `es` and `ca` only the horizontal ellipsis.

| Cause | Effect |
| --- | --- |
| `textInkBounds()` and `renderTextPixels()` placed the glyph ink in the vertical center of the text rectangle | A text rectangle spans the font's ascent and descent, and glyphs sit on its baseline. Centering moved descender ink up by about 3 px, back inside the box |
| Every line of wrapped text used the ascent and descent of the whole string | With baseline positioning, a `p` on line 1 pushed line 2 (`autorización`) 1.5 px out of its box: a false `text-overflow` in `es` |

Fix: `inkTopIn()` puts the baseline at `rect.top + rect.height × ascent / (ascent + descent)` (font ascent and descent from canvas `measureText`), and `textLines()` measures each line from its own characters.

Worked example, `Tarjeta del banco` in `single-auth-prompt-emv` `es` (30 px font, text rectangle y 231-272, box y 237-267):

| Question | Work | Result |
| --- | --- | --- |
| Old ink position | 30 px ink centered in the 41 px rectangle: 231 + (41 - 30) / 2 | y 236.5-266.5, inside the box: not clipped |
| Where is the baseline? | 231 + 41 × ascent / (ascent + descent) | About y 263 |
| New ink position | Baseline minus the `T` ascent, baseline plus the `j` descent | y 240-270 |
| Clipped? | 270 > 267 + 1 px tolerance | Yes, vertically, as seen in the capture |

| Check | Result |
| --- | --- |
| Tests | 60 pass. Two new cases fail on the old detector: a clipped descender in a `line-height` label, and a wrapped text whose descender is only on line 1 |
| `single-auth-prompt-emv` `en`, `es`, `ca`, `et` | `et` gains `text-clipping` on `Pangakaart`; `es` and `ca` keep one finding, now also vertical. The heading descenders spill 4 px below the non-clipping heading box in all four and are ignored as minor overflow |

Predicted from the translations: the bank-card label also clips descenders in `hu` (`Bankkártya`), `pl` (`płatnicza`), and the Cyrillic `р` in `ru` and `bg`; the RFID-card label in the `rfid` plus `emv` variants in `ca`, `es`, `fr` (`Badge`), and `hu`. Every ink position moves by a few pixels, so all 876 captures are rerun in Q5e.

#### Full rerun after Q5c and Q5d (Q5e, 2026-10-12)

All 36 scenarios in every captured language: 876 captures, no errors or retries. The baseline was the committed `findings/` at `9084175`. Findings were compared per capture by type, text, and image, ignoring pixel counts and distances.

| Total | Before | After |
| --- | --- | --- |
| Reported findings | 469 | 515 |
| Captures with a reported finding | | 253 |
| Ignored findings (captures) | | 410 (395) |
| Captures whose findings Markdown changed | | 219 |

Most changed captures only have new pixel counts or distances on the same finding, or a new ignored minor overflow: descenders now sit on the baseline and spill 1.5 to 4 px below boxes that do not clip, for example in every `single-ready` language. Findings that appeared or disappeared:

| Change | Captures | Verdict |
| --- | --- | --- |
| `STOP`/`STOPP`/`СТОП` touching `image_auth_bank_card.png` gone | `single-auth-prompt-mobile-emv`, all 25 | Expected from Q5d |
| New `text-clipping` `Bankkártya` | `hu` in the 5 EMV prompt variants | Real descender clipping, predicted in Q5c |
| New `text-clipping` `Pangakaart` | `et` in the 4 EMV variants not rerun in Q5c | Real, predicted in Q5c |
| New `Tilgjengelig` touching `400v_side.png` | `no` in the 6 `triple-*` scenarios with the left column | Same class as the existing `nl`, `da`, `hr` badge contacts: the `T` is 0 to 2 px from the badge edge |
| `Beschikbaar`/`Raspoloživo` low-opacity `plug_transparent_ccs2.png` contact moves from `hr` to `nl` | `triple-ready`, `triple-unavailable-ac` | Alpha 1/255 raster noise, retained conservatively as before |
| `Töltés folyamatban` contact with `show_button_more.png` is now also a `text-overflow` | `single-charging` `hu`, `reference-charging` `hu` | Same real collision, reported twice |
| `Ógild auðkenning…` contact with `notif_image_user_invalid.png` gone | `single-auth-invalid` `is`, `single-auth-emv-declined` `is` | Correct: `aftur` has no descender; the old centered ink was 3 px too low |
| New heading contact with `notif_image_user_invalid.png` | `pl`, `lb`, `hr`, `sl`, `lt`, `ru` in `single-auth-invalid` and `single-auth-emv-declined` (12) | Not visible, see below |
| New heading overflow or contact with `notif_image_rfid.png` | `single-auth-reading-tag` `fr`, `lb`, `et` | Not visible, see below |
| New hold-text overflow (`Reservering av belopp` and translations) reaching the bank-card image | `se`, `bg`, `ru`, `pl`, `sl`, `ro`, `lb` in the 5 EMV variants (35) | Not visible, see below |
| New prompt-heading overflow reaching the terminal image | `bg` in `single-auth-prompt-rfid-emv` and `-rfid-emv-terminal` | Not visible, see below |

Predicted descender clippings that did not appear as new findings: `pl`, `ru`, and `bg` bank-card labels and the RFID-card labels in `ca`, `es`, `fr`, and `hu`. Those labels were either already reported as truncated (the same finding key), or their descenders stay inside the box.

New class, about 55 findings: descender ink that spills 1.5 to 7 px onto opaque near-white image pixels. Nothing is visible, because the pixels are white or very light grey on a white background.

| Image | Pixels under the descenders | Why the existing rules do not catch it |
| --- | --- | --- |
| `image_auth_bank_card.png` and the two combined card images | Opaque 242 to 255 grey | White-padding rule needs four identical corners; one corner is 254, not 255 |
| `notif_image_user_invalid.png`, `notif_image_rfid.png` | Opaque white rim around the black shape | Corners are not opaque white, so no background colour is detected |
| Terminal illustration in the `rfid` plus `emv` prompts | Very light grey gradient | Same |

Worked example, `Reservering av belopp` in `single-auth-prompt-emv` `se` (box y 394 to 449, 30 px font):

| Question | Work | Result |
| --- | --- | --- |
| How far does the ink spill? | Ink bottom 450.5 − box bottom 449 | 1.5 px |
| Small enough to be minor? | 1.5 ≤ 0.25 × 30 = 7.5 | Yes |
| Does the spill reach anything? | `pp` descender pixels on `image_auth_bank_card.png` (x 216 to 732, y 179 to 600), image rows 270 to 271: opaque 255/254 white | Yes, so it is not ignored as minor |
| Visible? | White on white | No |

Decision 2026-10-12: keep these findings reported and triage them visually. Rejected for now: ignore contact pixels within 32/255 of the colour behind the image, or relax the corner-white check.

Visual review the same day (user): `single-auth-reading-tag` `fr`, `et`, `lb` and the hold text in the 5 EMV prompt variants are fine on screen; the `single-charging` hint above `STOP` in 9 languages is fine (cosmetic, `lt` stays real). The review also found the authorize-to-stop Visa/RFID overlap, which no finding reports. With 1129 PNGs the review needs a way to cover unflagged captures and to remember verdicts: queue steps Q5f to Q5i.

#### Language review sheets (Q5f, 2026-10-12)

Problem: the annotated PNGs show only what the detector finds. The user found two problems by looking at unflagged captures: clipped descenders (a detector bug, Q5c) and the Visa/RFID overlap (outside what the detector checks). Opening all 876 clean captures after every rerun is not practical.

| Kind of problem | Example | Where it shows | Reviewed in |
| --- | --- | --- | --- |
| Same in every language | Visa/RFID overlap, missing plug icon, wrong image | Identical in all languages | The clean reference at the top of the sheet: 1 per scenario |
| Language-dependent | Clipping, overflow, ellipsis, wrapping, fallback font, untranslated text | Only where the text differs | The region crops below it, all languages side by side |

`npm run review:sheets` (`src/review.js`) writes `output/review/<scenario>.png` and `output/review/index.md` from the existing clean captures:

| Step | How |
| --- | --- |
| 1. Reference | `en`, or the first captured language if the scenario has no `en` (`reference-charging`: `hu`) |
| 2. Difference grid | Each language against the reference, pixel by pixel in the browser; an 8 x 8 px cell is marked when any colour channel differs by more than 8. Each cell keeps one bit per differing language |
| 3. Regions | Marked cells closer than 3 cells (gap up to 16 px) join one region; boxes are padded by 8 px, and overlapping boxes merge (`findRegions()`) |
| 4. Sheet | Title; clean reference; reference with numbered magenta regions; per region a header and every language crop, grey label when that language equals the reference there (`layoutSheet()`) |

Worked example, `single-charging`:

| Question | Work | Result |
| --- | --- | --- |
| What differs from `en`? | 24 languages compared, cells marked | Heading area and the right column (vehicle-limit text, QR hint, `STOP`) |
| How many regions? | Joined across gaps of up to 16 px, padded 8 px | Region 1 x 24, y 88, 328 x 104 px; region 2 x 632, y 160, 392 x 440 px |
| Is the battery animation a region? | Battery stripe identical in all captures | No |
| What does the sheet show? | Region 2 crops of all 25 languages | `lt` `galią` behind the QR (known); `bg` `СТОП` in a fallback serif font, which no finding reports |

| Check | Result |
| --- | --- |
| Tests | 67 pass; 6 new in `test/review.test.js` (separate and joined regions, padding, merging, language mask, sheet layout, scaling of wide regions) |
| Run | 36 sheets in 12 s, 24 MB; 1 to 4 regions per scenario; `reference-charging` 0 (one language) |
| Spot check | `single-auth-to-stop-emv`: Visa/RFID overlap visible in the clean reference. `single-auth-prompt-rfid-emv`: heading, both card labels, hold text with `STOP`; the animated RFID logo did not form a region |

Observation for the user's review, not yet classified: `СТОП` in `bg` uses a different font in `single-charging` and `single-auth-prompt-rfid-emv`, the two sheets checked so far.

User feedback 2026-10-12: interesting and worth keeping as an option, but not faster. Every component on a sheet still needs its own look, so the review effort is about the same as for the individual PNGs. Review continues as before, with the annotated and clean PNGs; Q5g and Q5h are optional and not scheduled.

#### Plan: image-over-image experiment (Q5i, scheduled 2026-10-12 before Q6)

Why: the detector compares text with images only. The authorize-to-stop Visa/RFID overlap was found by eye. User decision 2026-10-12: try an image-over-image check before Q6, without affecting the existing results.

| Rule | How |
| --- | --- |
| Isolated | New function in `src/layout.js`, run only when asked (flag or environment variable in `src/screenshot.js`). Output goes to its own JSON file, not to `findings/` or the annotated PNG |
| Candidates | Visible `img` elements with opaque pixels; background images (class `background`, `_bgr` in the source, as in Q1) are skipped because they cover on purpose |
| Overlap | Pixels where two candidate images both have alpha >= 200; the one in front decided by `elementsFromPoint`. Report the pair, pixel count, and bounding box |
| Scope | One capture per scenario: `en` for 35 scenarios, `hu` for `reference-charging`. Image positions do not depend on the language |
| Regression | The same captures rewrite their `en` findings sections; `git diff findings/` must stay empty and `npm test` must pass |

| Outcome | Next |
| --- | --- |
| Finds the Visa/RFID overlap, few other pairs | User classifies every pair; then decide whether it becomes a finding type (which needs a full rerun) |
| Many intended layers (animations, icons on buttons) | Record the noise, keep it off, or narrow the rule with the user |
| Misses the Visa/RFID overlap | Find out why before changing anything else |

#### Image-over-image experiment results (Q5i, 2026-10-12)

| Item | Implementation |
| --- | --- |
| Switch | `IMAGE_OVERLAPS=1` in the environment of `npm run analyze:matrix` or `src/screenshot.js`; without it nothing changes |
| Code | `measureLayout({ imageOverlaps: true })` runs the nested `measureImageOverlaps()` after all findings, reusing `isVisible`, `isCoverAt`, and the pixel reader |
| Candidates | Visible, loaded `img` elements that are not background images (decorative toolbar and button images are included) |
| Per pixel | Both images alpha >= 200; walk `elementsFromPoint` from the top: the first two opaque candidates form the pair (front, back); an opaque cover (opaque background colour or background image) stops the walk |
| Counts per pair | `pixelCount`; `contrastingPixelCount` (front and back differ by more than 32 in a colour channel, so the back image visibly loses content); `unorderedPixelCount` (an image is missing from `elementsFromPoint` because of `pointer-events: none`, so the order is unknown; counted, never dropped) |
| Output | `output/image-overlaps/<scenario>-<lang>.json` and, when pairs exist, `<scenario>-<lang>.png` with boxes; nothing in `findings/` or the annotated PNG |
| Test | 1 new test (68 total): pair only with the option, front decided by paint order, transparent, background, and covered pixels excluded, same colour gives 0 contrasting pixels |

Run: 36 captures (`en`, `hu` for `reference-charging`), twice; `git diff findings/` empty both times.

| Question | Result |
| --- | --- |
| Found the Visa/RFID overlap? | Yes: `notif_image_rfid_logo_01.png` over `notif_image_user_bankcard.png` in `single-auth-to-stop-emv`, 5772 px, 4677 contrasting, box x 549, y 176, 78 x 74 |
| How many pairs? | 117 pairs in 35 captures (`single-maintenance` 0), 36 distinct image pairs |
| Low noise? | No: 1 known bug among 117 pairs |

Preliminary grouping (my reading of the boxes, not yet classified by the user):

| Group | Pairs | Image pairs (front over back) | Contrasting px | Reading |
| --- | --- | --- | --- | --- |
| Icons on toolbars and soft buttons | 75 | `icon_help`/`icon_language` over `toolbar_top_*`; `button_bottom_icon_arrows_*` over `button_bottom_left`/`_right` | 613 to 2056 | Intended layer |
| Animation frames on their base image | 12 | `direction_anim_01` over `image_auth_rfid`/`notif_image_rfid`; `*_progress_01` over `notif_image_user_rfid`/`notif_image_ev`; `progress_focus_01` over `progress_step_0N`; `notif_image_rfid_logo_01` over `notif_image_rfid` (`single-auth-reading-tag`) | 21 to 2317 | Intended layer |
| `CheckingEV` overlay over the prompt | 1 | `notif_image_ev` over `image_auth_rfid` | 8558 | Known: transparent overlay background (step 5c) |
| Unplug illustration | 2 | `image_ready_unplug_plug_ccs2` over `image_ready_unplug_car`, plus the reverse as unordered | 10655 | Intended: plug drawn into the car |
| White on white | 10 | `button_bottom_right` over `image_charging_ccs2`, `image_hold_plug_ccs2`, `image_auth_bank_card`, the two combined card images; `toolbar_top_left` over `show_button_more` | 0 | Invisible |
| Unordered only | 8 | Prompt images and `button_bottom_right` (reverse direction of rows above) | 0 (127 to 400 unordered px) | The image has `pointer-events: none`; same pixels as the ordered row |
| Needs a look | 8 | `button_bottom_right` over `image_auth_rfid` (3 scenarios, 5456 contrasting); `progress_step_0N` over the plug illustration (4 scenarios, 736 to 904: the progress bar's white band covers the cable end); `notif_image_rfid_logo_01` over `notif_image_user_rfid` (`single-auth-to-stop-rfid`) | 736 to 5456 | User to classify |
| Bug | 1 | `notif_image_rfid_logo_01` over `notif_image_user_bankcard` | 4677 | Visa/RFID overlap |

Why geometry cannot separate the bug: in `single-auth-to-stop-rfid` and `single-auth-reading-tag` the same RFID logo sits at the same pixels over an RFID card image, which looks intended. Only the image identity (logo over a bank card) makes the EMV case wrong. A rule would need a per-pair allow list, which is a review ledger (Q5g) for image pairs.

Status: experiment kept, off by default. Not a finding type. Next decision for the user: classify the "Needs a look" rows, then choose between dropping it, keeping it as an opt-in review aid, or a finding type with an allow list of intended image pairs (needs a full rerun).

User verdicts 2026-10-12 on the "Needs a look" rows:

| Row | Verdict | Why |
| --- | --- | --- |
| `button_bottom_right` over `image_auth_rfid` | Fine | Intended look |
| `progress_step_0N` over the plug illustration | Real, cosmetic | The progress bar's white band cuts off the cable end; invisible unless you know the icon |
| `notif_image_rfid_logo_01` over `notif_image_user_rfid` | Fine | The tag's empty black circle is the slot for the animated logo (`_01`/`_02`) |
| `notif_image_rfid_logo_01` over `notif_image_user_bankcard` | Bug | `please-auth.component.html` shows the RFID animation for both `RFID_TOKEN` and `EMV`; only the person image switches, so the logo lands on VISA |

Open: the allow-list option (report every front/back image pair not on a reviewed list) would separate the bug from the intended RFID case; geometry alone cannot.

#### Plan: `image-overlap` finding with an allow list (Q5j, Q5k)

User decisions 2026-10-12:

| Question | Decision |
| --- | --- |
| Progress bar over the plug cable | Report it (not on the allow list) |
| Also check the position of allowed pairs? | No: only which images overlap. A position check would catch only an allowed pair overlapping in the wrong place |
| Finding type or opt-in? | Finding type, with a full rerun of all 876 captures in its own session (Q5k, about 1.5 hours) |

Rules:

| Rule | How |
| --- | --- |
| Allow list | New `image-overlap-allowlist.json` in the repo root: entries `{ "front": "<file glob>", "back": "<file glob>", "reason": "..." }`; matched on the file name (`path.basename` of `src`); `*` matches any characters |
| Visible only | Report a pair only when `contrastingPixelCount` > 8 (`paintedPixelTolerance`); white-on-white pairs need no entry |
| Unknown order | A pair with only `unorderedPixelCount` matches an entry in either direction; count contrasting pixels for it too (the colour difference does not depend on the order) |
| Reported | Every pair not matched: type `image-overlap`, `elementIds` [front, back], `bounds`, `pixelCount`, `contrastingPixelCount`. Images that are not in `elements` (decorative) are added like the `cover-N` entries |
| Allowed pairs | Go to `ignoredFindings` with `ignoredReason: allowed-image-pair`, so the Markdown shows a count only |
| Output | Findings Markdown line, for example ``- `image-overlap`: image `notif_image_rfid_logo_01.png` in front of image `notif_image_user_bankcard.png` (4677 visible of 5772 overlapping pixels)``; annotated PNG box. `IMAGE_OVERLAPS=1` and `output/image-overlaps/` are removed |
| Allow list in the browser | `measureLayout` runs in the page, so `screenshot.js` reads the JSON and passes it as an option |

Allow list, from the Q5i results and the user's verdicts:

| Front | Back | Reason |
| --- | --- | --- |
| `icon_help.png` | `toolbar_top_*.png` | Icon on its toolbar button |
| `icon_language.png` | `toolbar_top_*.png` | Icon on its toolbar button |
| `button_bottom_icon_arrows_*.png` | `button_bottom_*.png` | Arrows on their soft button |
| `button_bottom_right.png` | `image_auth_rfid.png` | User: looks fine |
| `direction_anim_0*.png` | `image_auth_rfid.png` | Animation frame on its base image |
| `direction_anim_0*.png` | `notif_image_rfid.png` | Animation frame on its base image |
| `notif_image_rfid_logo_0*.png` | `notif_image_rfid.png` | The tag's circle is the logo slot (`ReadingTag`) |
| `notif_image_rfid_logo_0*.png` | `notif_image_user_rfid.png` | The tag's circle is the logo slot (authorize-to-stop RFID) |
| `notif_image_user_rfid_progress_0*.png` | `notif_image_user_rfid.png` | Progress frame on its base image |
| `notif_image_ev_progress_0*.png` | `notif_image_ev.png` | Progress frame on its base image |
| `progress_focus_0*.png` | `progress_step_0*.png` | Focus frame on its progress step |
| `notif_image_ev.png` | `image_auth_rfid.png` | `CheckingEV` overlay has a transparent background (known, step 5c) |
| `image_ready_unplug_plug_*.png` | `image_ready_unplug_car.png` | Plug drawn into the car |

Not listed, so reported: `notif_image_rfid_logo_0*` over `notif_image_user_bankcard.png` (bug), `progress_step_0*` over `image_hold_plug_ccs2.png` and `image_charging_ccs2.png` (cosmetic, user: report).

Expected effect of the Q5k rerun:

| Scenario | Languages | Change |
| --- | --- | --- |
| `single-auth-to-stop-emv` | 25 | +1 `image-overlap` (Visa/RFID) |
| `single-cable-detected`, `single-ev-detected`, `single-insulation-test`, `single-preparing` | 25 each | +1 `image-overlap` (progress bar over the plug) |
| All others | All | Only an `Ignored by rule` count for `allowed-image-pair` |

About 125 new findings. Any other new `image-overlap` (for example another animation frame or plug type) is reviewed and either added to the list or kept.

#### `image-overlap` finding results (Q5j, 2026-10-13)

| Item | Implementation |
| --- | --- |
| Allow list | `image-overlap-allowlist.json`, a JSON array of the 13 entries above; `src/screenshot.js` reads it and passes it as `measureLayout({ allowedImagePairs })` |
| One entry per image pair | Pixels of unknown order are added to the same pair as the ordered pixels, because two images always paint in the same order. The Q5i "Unordered only" rows (reverse direction, 1-pixel rows at the screen edge) are now part of their ordered pair. A pair with no ordered pixel gets `orderKnown: false` |
| Contrasting pixels | Counted for every overlapping pixel, including those of unknown order |
| Threshold | Reported or allowed only when `contrastingPixelCount` > 8; otherwise dropped without an entry |
| Report fields | `type: image-overlap`, `elementIds` [front, back], `bounds` (all overlapping pixels), `pixelCount`, `contrastingPixelCount`, `orderKnown: false` when unknown; allowed pairs add `ignoredReason: allowed-image-pair` and `allowedBecause` (the entry's reason) |
| Element ids | Decorative images (toolbar, soft buttons) get `cover-N` entries, the same function as the hidden-text check (`elementIdOf`) |
| Removed | `IMAGE_OVERLAPS=1`, `output/image-overlaps/` |
| Tests | The Q5i test now checks findings: reported pair, transparent, background, covered, same colour, allowed pair, and an allowed pair of unknown order matched in reverse (`pointer-events: none`). The page is served from a same-origin test URL so the file names match. One Markdown test. 69 tests |

Check on the 36 captures (`en`, `hu` for `reference-charging`):

| Result | Count |
| --- | --- |
| New findings | 5: `single-auth-to-stop-emv` (`notif_image_rfid_logo_01.png` in front of `notif_image_user_bankcard.png`, 4677 visible of 5772 overlapping pixels); `single-cable-detected` (`progress_step_01.png` in front of `image_hold_plug_ccs2.png`, 736 of 8328); `single-ev-detected`, `single-insulation-test`, `single-preparing` (`progress_step_02` to `_04` in front of `image_charging_ccs2.png`, 814, 892, 904 of 8328) |
| Other finding changes | None |
| Allowed pairs | 93 entries, all from the 13 list entries; `single-maintenance` has none. Q5i had 117 pairs: 93 allowed + 5 reported + 10 white on white (now dropped) + 9 pixel sets of unknown order (now merged into their ordered pair) |
| Unlisted pair that was not reported | None |
| Measurement time | `measureLayout` took on average 334 ms more than before (largest 1565 ms, `single-auth-checking-ev`; 1036 and 1080 ms in the `rfid` prompts with the large `image_auth_rfid.png` under several images). A capture takes about 6 s, so the 876-capture rerun grows by about 5 minutes. The `ReadingTag` overlay capture took 300 ms of its 2 s window; no overlay retry was needed |

The annotated PNGs of `single-auth-to-stop-emv` and `single-preparing` were checked visually: the box is on the RFID logo over VISA and on the progress bar across the cable end.

#### Full rerun with `image-overlap` (Q5k, 2026-10-13)

| Result | Count |
| --- | --- |
| Captures | 876 (36 scenarios), matrix exit code 0, no failed capture |
| Reported findings | 515 before, 640 after: 515 + 125 = 640 |
| New `image-overlap` findings | 125 = 5 scenarios x 25 languages; the `en` sections were already added in Q5j, so `git diff findings/` shows 5 x 24 = 120 |
| `single-auth-to-stop-emv` | 24 new: `notif_image_rfid_logo_0N.png` in front of `notif_image_user_bankcard.png` |
| `single-cable-detected` | 24 new: `progress_step_01.png` in front of `image_hold_plug_ccs2.png` |
| `single-ev-detected`, `single-insulation-test`, `single-preparing` | 24 new each (72): `progress_step_0N.png` in front of `image_charging_ccs2.png` |
| Allowed pairs (`allowed-image-pair`, ignored) | 2421 in all reports |
| Other finding changes | None. The other diff lines are the `Ignored by rule` line gaining `allowed-image-pair`, and the 120 sections that had no findings now link their annotated screenshot |
| Unlisted pair not in the expected table | None |

The 120 changed sections all had `No automatic findings` before, so each now shows `1 automatic finding`. The result matches "Expected effect of the Q5k rerun" exactly.

### Full-stack comparison of `CheckingTag` and `InvalidAuth` (Q6, 2026-10-14)

Stack: `start_all_apps_single_2.0.sh`. The overlays appear only on a state change and `InvalidAuth` hides after 2 s, so the full-stack capture needs the trigger after language selection, like the synthetic two-phase capture. `src/screenshot.js` got `--trigger '<evsim command>'` (only with `--capture-only` and a `switchTo` scenario): it publishes `{"command": "<evsim command>"}` to `kempower/1/2/evsim/run`, waits up to 35 s for the overlay, captures once, and fails if the overlay vanished during the capture. There is no retry, because each trigger shows the overlay once.

| Step | Command |
| --- | --- |
| 1 | `node src/fullstack.js backup`, then `node src/fullstack.js apply --scenario <name> --language en` |
| 2 | Record sessmgr: `mosquitto_sub -t kempower/1/2/session -F '%I %j' > output/fullstack/q6-session-1-2.jsonl` |
| 3 | evsim `plugin`; wait until the session is `EVDetected` with no `authorizationState` (the prompt) |
| 4 | `npm run screenshot:full -- --scenario <name> --language en --trigger '<evsim command>'` |
| 5 | `node src/screenshot.js --scenario <name> --language en --analyze`, then `node src/fullstack.js compare --scenario <name> --language en` |
| 6 | evsim `stop` and `plugout`; for the next state start again at step 3 |
| 7 | `node src/fullstack.js restore` |

Real sessmgr session fields while the overlay was shown, compared with the synthetic `switchTo`:

| Scenario | evsim trigger | Real fields | Synthetic `switchTo` | Same? |
| --- | --- | --- | --- | --- |
| `single-auth-checking-tag` | `rfid delay20000` | `authorized: false`, `RFID_TOKEN`, `AUTHORIZATION_PENDING`, `EVDetected`, `stopAvailable: true` | `authorized: false`, `RFID_TOKEN`, `AUTHORIZATION_PENDING` on the prompt session (`CableDetected`, `stopAvailable: true`) | Yes; `CableDetected` versus `EVDetected` is not visible, as in Q5 |
| `single-auth-invalid` | `rfid invalid` | `authorized: false`, `RFID_TOKEN`, `AUTHORIZATION_FAILED`, `authorizationFailedDetail: Invalid`; `AUTHORIZATION_PENDING` came 259 ms earlier | Same fields with `authorizationFailedDetail: ReservationTokenMismatch` | Yes, except the detail, chosen as the longest value on purpose (step 4) |

Pixel comparison, `en`:

| Scenario | Overlay visible during capture | Differing decoded pixels | Bounding box | Cause |
| --- | --- | --- | --- | --- |
| `single-auth-checking-tag` | Full stack 81 ms, synthetic 404 ms | 3227 | x 374-649, y 410-589 | The animated progress arcs inside the tag image (different frame) and the `Demo mode - Simulation` label |
| `single-auth-invalid` | Full stack 49 ms, synthetic 154 ms | 6011 | x 336-686, y 257-589 | The detail line, `(Invalid)` versus `(ReservationTokenMismatch)`, and the demo label |

Both differences are expected: the progress frames were excluded by plan, the demo label comes from evsim (`simulated: true`), and the detail differs by design. Nothing in the scenarios changed; `git diff findings/` is empty after the two synthetic `en` captures.

Observed on the way, not a layout problem:

| Observation | Evidence | Consequence |
| --- | --- | --- |
| Sessmgr gives up on a pending Authorize after about 15 s: `AUTHORIZATION_PENDING` at 12:53:20.715, `AUTHORIZATION_ERROR` with `authorizationFailedDetail: Timeout` at 12:53:36.100 (15.4 s) | `rfid delay20000` delays the simulator's answer by 20 s | `CheckingTag` stays at most about 15 s on the real stack, not the 30 s the panel allows. Panel-ui shows `AUTHORIZATION_ERROR` with the same `InvalidAuth` overlay as `AUTHORIZATION_FAILED` (`auth-steps.component.ts:88`), so `(Timeout)` is covered by the same layout as the longer `(ReservationTokenMismatch)` |
| After `AUTHORIZATION_FAILED`, sessmgr ends the session about 9 s later: `NOT_AUTHORIZED`, `Stopping`, then `Stopped` | Recording at 12:57:58.590 and 12:57:59.016 | A second `rfid` on the same plug-in needs a new `plugin`; step 6 above |
| The evsim unplug command is `plugout`; `unplug` is ignored | `Commands` in `projects/tools/evsim/src/index.ts` | Fixed in "How to run a full-stack comparison" and the dual table |

### Full-stack comparison of the EMV prompt (Q7, 2026-10-14)

Stack: `start_all_apps_single_2.0.sh`. Scenario: `single-auth-prompt-emv` (`AllowedAuthenticationMethods: emv`), the simplest EMV variant; the other four EMV variants use the same terminal state with other method lists.

| Step | Command | Result |
| --- | --- | --- |
| 1 | `node src/fullstack.js backup`, then `node src/fullstack.js apply --scenario single-auth-prompt-emv --language en` | 97 topics backed up; `AuthCtrlr` (`emv`), `TariffCostCtrlr` (`EmvPreAuthorizationCents: 1000`), and the EUR `tariffs` published |
| 2 | evsim `emv_enable` on `kempower/1/2/evsim/run` | evsim added `worldline_valina` to `hardware` and `emv_sim` to `software` in the retained `system_structure` |
| 3 | Restart evsim (`q` in its pane, then `npm run seccv3-right`) | `EmvSim: EMV is enabled in configuration` |
| 4 | Restart sessmgr: `touch projects/services/sessmgr/release/main.js` | See the restart note below. Sessmgr logged `worldline_valina found in system structure`, sent `emv/request/enable`, got `{"status":"ENABLED"}`; the session showed `emvDeviceState: ENABLED` |
| 5 | evsim `plugin`; wait until the session has `EVDetected` and `emvDeviceState: ENABLED` (18 s) | Prompt state |
| 6 | `npm run screenshot:full -- --scenario single-auth-prompt-emv --language en`, synthetic capture, `node src/fullstack.js compare` | See below |
| 7 | evsim `stop`, `plugout`; `node src/fullstack.js restore`; restart evsim and sessmgr again as in steps 3 and 4 | `system_structure` back to `["rfid", "ledcontrol"]`, no `software`; evsim `EMV is disabled in configuration`; sessmgr `EMV changed to disabled`; no `emvDeviceState` in the session |
| 8 | Clear the retained `kempower/evsim/emvState` | evsim publishes it only when EMV is configured, so after step 7 it stayed at `configured: true`; only evsim-ui reads it |

Real sessmgr session fields at the prompt, compared with the synthetic scenario:

| Field | Real | Synthetic | Effect |
| --- | --- | --- | --- |
| `emvDeviceState` | `ENABLED` | `ENABLED` | Same |
| `authorized`, `authorizationMethod`, `authorizationState` | unset | unset | Same |
| `authorizedToPrecharge` | `false` | `false` | Same |
| `stopAvailable` | `true` | `true` | Same (Q5 fix) |
| `chargingState` | `EVDetected` | `CableDetected` | None visible, as in Q5 |
| `cableIsLocked` | `true` | `false` | None visible, as in Q5 |
| `simulated` | `true` | unset | `Demo mode - Simulation` label |

| Capture | Differing decoded pixels | Bounding box | Cause |
| --- | --- | --- | --- |
| `single-auth-prompt-emv` `en` | 2501 | x 374-649, y 570-589 | Only the `Demo mode - Simulation` label, the same box as in Q5 |

The full-stack capture shows the same heading (`Pay with card`), terminal image, `Bank card` label, and `Authorization hold 10,00 €`. Nothing in the scenario changed; `git diff findings/` is empty after the synthetic `en` capture (0 findings).

Observed on the way, not a layout problem:

| Observation | Evidence | Consequence |
| --- | --- | --- |
| `emvDeviceState` is missing from the session after plug-in until the next terminal status ping (every 30 s, `PING_INTERVAL_MS` in `emvPayment.ts`) | Recording `output/fullstack/q7-session-1-2.jsonl`: present at 13:41:12 before plug-in, missing from 13:41:13 (new CCS context) to 13:41:30 | Sessmgr patches `emvDeviceState` only when the status differs from the current session value. A capture 6 s after a plug-in right after a ping still showed the EMV prompt, so no visible effect was found; not investigated further |
| The SECC ends an unauthorized session after 180 s: `seccEndReason: AuthorizationTimeout180s`, `chargingState: Stopped`, panel `CHARGING ENDED` | First attempt: plug-in at 10:41:13, stop at 10:44:16 | Capture within 3 minutes of `plugin`, independent of `AuthCtrlr.AuthorizationTimeOut: 0` |
| `Ctrl+C` and nodemon's `rs` in the sessmgr pane did not restart sessmgr | Same process start time afterwards. Sessmgr's `nodemon.json` has `restartable: false`, and `concurrently --raw` does not pass input on | Restart sessmgr by touching `release/main.js`, which nodemon watches |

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

For `dual-ready`, the implemented normalization follows the current dual-charging baseline: two CCS2 connectors, connector 1 unnamed, connector 2 named `2`, both at `40 kW`, and product code `T500P40CC5CS`. The source states are genuine recorded ready states. The local dual stack (`start_all_apps_dual_2.0.sh`) runs the same two-CCS2 topology; on 2026-10-05 the synthetic and full-stack captures had identical pixels in `en` and `hu`.

## Findings inventory (Q13, 2026-10-16)

Every reported detector finding in `findings/*.md` (1081 in 93 scenarios, 1818 captures, on 2026-10-26) and every manual finding in this roadmap, each with one verdict. Detector findings were grouped by scenario, finding type, element, and image, with the translated text removed; each group's verdict comes from the earlier evidence sections named in the table. The only groups without an earlier verdict were the 400 V badge contacts and the Dutch low-opacity CCS2 contact; both were checked visually in this step.

Q13 classified the 635 findings of 36 scenarios and 876 captures. On 2026-10-22 the 88 findings added since then (Q15c to Q17) were grouped the same way, each with the verdict of its step's evidence section: 52 extend D4, D5, D13, and D16, and 36 form the new rows D25 to D28. Q18 added 8 findings as D29 to D32. Q20b and Q20c (2026-10-23) added 144: 142 repeat their base scenario (D6, D7, D17, D19, D20) and 2 form D33. Q22 (2026-10-23) added 2 as D34. Q22b reran the 6 `triple-*` scenarios with their left and right notes shown; no finding changed. Q23b (2026-10-26) added 202 from the error scenarios as D35 to D41, and its detector change (decorative images over text) added 2 to D24.

| Verdict | Meaning | Detector findings | At Q13 |
| --- | --- | --- | --- |
| Real, text hidden or unreadable | The driver loses information | 368 | 283 |
| Real, truncated or clipped | Text is cut by its box, a box or image in front of it, or the screen edge | 184 | 68 |
| Real, visible collision | Text or image runs into another element, still readable | 66 | 34 |
| Real, cosmetic | Wrong but harmless: spill into empty space, a touch, or a cut-off image edge | 306 | 185 |
| Not visible | Geometrically true, but ink on near-white or alpha-1 pixels; kept reported by decision (2026-10-12) | 147 | 57 |
| Stress fixture | `reference-charging` only, outside the 25-language baseline | 10 | 8 |
| Total | | 1081 | 635 |

### Detector findings

| # | Finding | Scenarios | Languages | Count | Found by | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| D1 | AC supplementary note `3.6 - 22` / `kW` covered by the middle `plug_type2_middle_smaller.png` icon; `- 22` is hidden (checked visually in Q13) | `triple-ready`, `triple-charging`, `triple-unavailable-ccs`, `triple-hw-failure-ccs-medium`, `-long` | All 25 | 250 (2 per capture) | Detector | Real, text hidden. Language independent; fixture-dependent, no triple full stack to confirm |
| D2 | `InvalidAuth` `(detail)` line drawn black on the black square of `notif_image_user_invalid.png` | `single-auth-invalid`, `single-auth-emv-declined` | `bg` `ca` `es` `hr` `is` `lb` `lt` `pl` `ro` `ru` `sl` | 22 | Detector (rule added in 5c) | Real, text unreadable |
| D3 | Charging heading wraps below its 59 px slot into the power value and `icon_power.png`, partly hidden behind the icon; `hu` also touches the battery | `triple-charging` | `hu` `lb` `nl` `ru` | 9 | Detector | Real, text hidden |
| D4 | Mobile-QR hint 4th line `telefone` hidden behind `button_bottom_right.png` | `single-charging`, `single-charging-limit-shared`, `-charger`, `-grid`, `-queue` | `lt` | 5 (1 per scenario) | Detector | Real, text hidden |
| D5 | Limitation reason's third line under the mobile QR SVG, hidden except the letters left of the QR: `Vehicle` `lt` (`galią`), `Charger` `pl` `is` `sk`, `Grid` `lt` | `single-charging`, `single-charging-limit-charger`, `-grid` | `lt` `pl` `is` `sk` | 5 | Detector (4 since Q16e) | Real, text hidden. The label has no height limit and `.mobile-link` is absolutely placed |
| D6 | `Bank card` label truncated with an ellipsis (fixed 200 px) | 5 EMV prompts and their `-countdown` variants (Q20c) | `ca` `cs` `es` `fr` `hr` `pl` `ru` `sk` `sl` | 90 | Detector | Real, truncated |
| D7 | `Bank card` label descenders clipped (fixed 30 px box) | 5 EMV prompts and their `-countdown` variants | `hu` `et` | 20 | Manual (Q5b review), detector since Q5c | Real, clipped |
| D8 | `Maintenance` heading clipped at the middle column edge | `triple-unavailable-ac` | `bg` `ca` `da` `es` `it` `pl` `ru` | 7 | Detector | Real, clipped (`it` loses one letter) |
| D9 | `Maintenance` heading clipped at the right screen edge | `triple-unavailable-ccs`, `triple-hw-failure-ccs-medium`, `-long` | `bg` `ca` | 6 | Detector | Real, clipped |
| D10 | `Maintenance` heading `С` drawn over the CSS divider | `dual-unavailable` | `bg` | 1 | Manual (Q10), detector since Q10b | Real, visible collision |
| D11 | `ReadingTag` instruction wraps to 4 lines onto `notif_image_rfid.png` | `single-auth-reading-tag` | `es` `ca` | 4 (overflow + contact) | Detector | Real, visible collision |
| D12 | `Maintenance underway` wraps to 2 lines; the second touches the wrench | `single-maintenance` | `hu` `lt` | 2 | Detector | Real, visible collision |
| D13 | Charging heading touches the details button `show_button_more.png` | `single-charging`, `single-charging-limit-*` (4) | `hu` | 10 (contact + overflow per scenario) | Detector | Real, visible collision |
| D14 | Animated RFID logo drawn over the card logos of `notif_image_user_bankcard.png` | `single-auth-to-stop-emv` | All 25 | 25 | Manual (2026-10-12), detector since Q5j | Real, panel bug (`.animation` has no `authMethod` condition) |
| D15 | Hardware-failure reason wraps and overflows its fixed 25 px box into the empty margin | `triple-hw-failure-ccs-medium`, `-long` | All 25 | 50 | Detector | Real, cosmetic; the codes are untranslated (M2) |
| D16 | Mobile-QR hint 3rd line below its 63 px box, on empty white | `single-charging`, `single-charging-limit-*` (4) | `bg` `ca` `es` `hr` `hu` `lb` `pl` `ru` `sl` | 45 (9 per scenario) | Detector | Real, cosmetic (reviewed 2026-10-05 and 2026-10-12) |
| D17 | Progress bar's white band cuts off the plug cable end | `single-cable-detected`, `-ev-detected`, `-insulation-test`, `-preparing`, `single-cable-detected-slac-retry`, `-slac-retrying` (Q20b, Q20c) | All 25 | 150 | Detector (Q5j) | Real, cosmetic |
| D18 | `Available` label touches the `400v_side.png` badge, 0 to 2 px; `hr` on both sides where the right connector is ready | `triple-ready`, `triple-charging`, `triple-unavailable-ac`, `-ccs`, `triple-hw-failure-ccs-medium`, `-long` | `no` `nl` `da` `hr` | 26 | Detector | Real, cosmetic; checked visually in Q13: the label fills the column, stays readable, and has no clearance left |
| D19 | Hold text `Reservering av belopp` and translations: 1.5 px descender on opaque near-white card image | 5 EMV prompts and their `-countdown` variants | `se` `ru` `bg` `pl` `ro` `lb` `sl` | 70 | Detector | Not visible (user review 2026-10-12) |
| D20 | Prompt heading overflow 4 px onto the light terminal image | `single-auth-prompt-rfid-emv`, `-rfid-emv-terminal`, and their `-countdown` variants | `bg` | 4 | Detector | Not visible |
| D21 | `InvalidAuth` heading descender on the white rim of `notif_image_user_invalid.png` | `single-auth-invalid`, `single-auth-emv-declined` | `ru` `lt` `pl` `lb` `sl` `hr` | 12 | Detector | Not visible |
| D22 | `ReadingTag` descender on the white rim of `notif_image_rfid.png` | `single-auth-reading-tag` | `fr` `lb` `et` | 6 (overflow + contact) | Detector | Not visible (user review 2026-10-12) |
| D23 | `Beschikbaar` low-opacity-only contact with `plug_transparent_ccs2.png`, alpha 1/255 | `triple-ready`, `triple-unavailable-ac` | `nl` | 2 | Detector | Not visible (checked visually in Q13): raster noise, retained conservatively by the detector |
| D24 | Long connector name `Connector CCS or something` (clipping, overflow, `icon_limit_001_car.gif`, `icon_language.png`, and since Q23b hidden under `toolbar_top_middle.png` and `toolbar_top_right.png`), demo label on `400v_middle.png`, plus D13 and D16 in Hungarian | `reference-charging` | `hu` | 10 | Detector | Stress fixture; the two baseline classes are already counted in D13 and D16 |
| D25 | Info popup footer serial line `CHARGERSERIAL / SAT_SERIAL`: with 4 buttons, the first button's white box `div.background.smaller` (`common_button_single_thin.png`) hides its end, 67 glyph pixels (`SAT_SERIA` stays visible) | `popup-info` | All 25 | 25 | Manual (Q15b), detector since Q15c (`text-covered`) | Real, truncated or clipped. Language independent |
| D26 | `ChargingDetails` limitation label cut at the left screen edge after a touch on a short first graph segment, 6 to 14 px; each label loses its first letter or part of it (`lt` `utomobilis`) | `popup-charging-details-edge-first-vehicle`, `-charger`, `-grid` | `lt` `lv` `pl` `ca` `is` | 8 | Detector (`canvas-text-clipping`, Q16f) | Real, truncated or clipped. `drawPowerLineHeader` centres the label with no `maxWidth` and no clamp to the canvas |
| D27 | Info popup bold heading wraps to 2 lines; its descenders end 2 px into the authentication line's box | `popup-info` | `lv` | 1 | Detector (Q17) | Real, cosmetic: tight but readable |
| D28 | Language menu page number `2/` or `3/` touches the soft shadow of the page-up button `common_paging_buttons_up.png`, alpha 1/255 | `popup-language-menu-page-2`, `-3` | `en` | 2 | Detector (Q17) | Not visible |
| D29 | History `Max power` header overflows its `max-width: 125px` cell and is cut by the scroll area's right edge; the last letter is lost (`Максималн`, `Maksimaaln`) or half of it (`Maksymalna`) | `popup-history` | `bg` `et` `pl` | 3 | Detector (Q18) | Real, truncated or clipped |
| D30 | Same header, cut by 1.7 to 2.7 px: one glyph edge lost, readable | `popup-history` | `hu` `hr` | 2 | Detector (Q18) | Real, cosmetic |
| D31 | Same header, `Huipputeho` 0.2 px past the scroll area | `popup-history` | `fi` | 1 | Detector (Q18) | Not visible |
| D32 | Pricing valid-until line `Ceny platné do...` overflows its box by 2 px toward the `Štartovací poplatok` label; the glyphs stay apart | `popup-pricing`, `-parking-periods` | `sk` | 2 | Detector (Q18) | Real, cosmetic |
| D33 | The `STOPP` soft button is about 58 px wider than `STOP`, so the white band of `button_bottom_right.png` reaches the plug and cuts about 8 px off its tip in `image_connect_ccs2_auth.png` (279 visible pixels) | `single-auth-connect-cable`, `-countdown` | `se` | 2 | Detector (Q20c) | Real, cosmetic |
| D34 | Triple middle (AC) reservation note: its 3 lines run under `plug_type2_middle_smaller.png`, which hides the reservation number and the expiry time; only `Reservation` stays readable. The same cause as D1 | `triple-ready-reserved` | `en` `fi` (the other languages show the `en` text) | 2 | Detector (Q22) | Real, text hidden. Language independent; shown only when the middle has a supplementary note (M26) |
| D35 | Ended page code list `(EV_FAULT_BAT_VOLTAGE_DEVIATION_ERROR,...,COMMUNICATION_ERROR)`: its box starts under the battery's `battery_bgr.png`, which hides 3 to 5 characters at the start of 3 of its 4 lines | `single-ended-error` | All 25 | 25 | Detector (Q23b, `text-covered` on decorative images) | Real, truncated or clipped. Language independent |
| D36 | The 4-line code list pushes the unlock instruction onto `image_ready_unplug_plug_ccs2.png` | `single-ended-error` | 24 (not `no`) | 24 | Detector (Q23b) | Real, visible collision |
| D37 | Ended page reason's second line: the battery image's top edge cuts its bottom 3 px | `single-ended-error` | `fi` `lb` | 2 | Detector (Q23b) | Real, cosmetic |
| D38 | CHAdeMO check-connection detail starts at y 518 below the tall `image_error_chademo.png`: its second line runs under both soft buttons and its third off the screen; the first touches the plug's cable | `triple-check-connection-chademo` | All 25 | 75 (clipping, overflow, contact) | Detector (Q23b) | Real, text hidden. Language independent; stress detail (2 EV codes and an alarm) |
| D39 | The `START` button's white band cuts the CHAdeMO plug's cable end | `triple-check-connection-chademo` | All 25 | 25 | Detector (Q23b) | Real, cosmetic; the same kind as D33 |
| D40 | 3-line check-connection heading 16 px below its 108 px box, 8 px above the plug, no contact | `triple-check-connection-chademo` | `se` | 1 | Detector (Q23b) | Real, cosmetic |
| D41 | Focused middle connector: the `C` tab's 82 px line box starts 6 px above the screen (glyph intact), and the toolbar is drawn over the tab's corner | `triple-locking-failed-ac` | All 25 | 50 | Detector (Q23b) | Not visible |

D25 to D28 were added on 2026-10-22, D29 to D32 the same day by Q18, D33 on 2026-10-23 by Q20c, D34 the same day by Q22, D35 to D41 on 2026-10-26 by Q23b. Row numbers are kept stable because the rest of this roadmap refers to them, so the new rows are not in verdict order.

Not counted above: findings ignored by rule (minor diacritic overflow, shadow-only contact, `allowed-image-pair`), each reviewed when its rule was added.

### Manual findings

| # | Finding | Where | Languages | Found by | Verdict |
| --- | --- | --- | --- | --- | --- |
| M1 | `instructions.invalid_authentication_please_try_again` missing from `de.json` and `it.json`; English is shown | `InvalidAuth` overlay | `de` `it` | Manual (5c review), confirmed in the localization files | Real, translation gap |
| M2 | Raw internal reason codes (`REMOTE`, `PARTIALLY_OK RUNTIME_PMC_ERROR`, ...) shown to drivers untranslated | Dual and triple unavailable, hardware failure, station maintenance; since Q23b also the ended page's EV error codes and alarms and the check-connection detail (`connectorLockFailed`, `EV_FAULT_...`) | All | Manual (design review) | Design issue |
| M3 | `Maintenance` label used for every reason, including `REMOTE` (operator set Inoperative) | Dual and triple unavailable | All | Manual (design review) | Design issue |
| M4 | Operator customer image spans both sides and invites charging while one side is unavailable; its text is baked into the image | `dual-unavailable` with the operator playlist | All | Manual (design review) | Design issue; not in current captures, which publish no playlist |
| M5 | Plug-type icon hidden on the unavailable side; only the grey tab identifies the connector | Dual and triple unavailable | All | Manual (design review) | Design issue |
| M6 | `Maintenance` heading clipped at the screen edge when an operator customer image is shown | `dual-unavailable` with the operator playlist | `bg` `pl` `ca` | Detector before Q10, matched with the dual full stack 2026-10-05 | Real, clipped; same root cause as D10 (heading without width limit); not in current captures |
| M7 | `showMiddleImage` in `triple-panel.component.ts` is always false, so the triple layout never shows the customer image | Triple layout | All | Manual (code review) | Panel bug, logic |
| M8 | Authorization simple notifications (`AuthorizationReadingCard`, `AuthorizationNotEnabled`) are never rendered (`switchMap` with an async function) | Main screen | All | Manual (step 3 experiment) | Panel bug; blocks that coverage |
| M9 | Near misses without a finding: `lt` and `hu` fill the triple middle column, `pl` ends 2 px before the right screen edge, `es` (492 px) and `nl` (482 px) are closest to the 512 px station-maintenance limit | Triple unavailable, `single-maintenance` | `lt` `hu` `pl` `es` `nl` | Manual (measurements) | Risk: a slightly longer translation would clip or wrap |
| M10 | **Catalan native name misspelled: `Catalá` (U+00E1, acute accent) in `PANEL_LOCALES`; Catalan writes `Català` (U+00E0, grave accent)** | Language menu (`charger-config/src/locales.ts` line 29) | All (native names are not translated) | Manual (Q17 review), confirmed by code point | **Real, wrong text shown to every driver who opens the language menu** |
| M11 | **Russian native name `Pусский` starts with a Latin `P` (U+0050) instead of the Cyrillic `Р` (U+0420)** | Language menu (`charger-config/src/locales.ts` line 21) | All | Manual (Q17 review), confirmed by code point | **Real, data error: it looks right, but the menu sorts it among the Latin names (page 3, between `Polski` and `Română`) instead of after them, next to `български`** |
| M12 | **Missing translations: 51 of the 134 keys in `en.json` are missing from at least one language, and panel-ui then shows the English text. 30 of them are shown in English in our captures (20 until Q18, 9 more in the pricing popup, 1 in the regulatory popup), in 19 languages: all but `fi`, `lv`, `sl`, `hr`, and `cs`; most of them in `de` and `it`. Q22 added 2 more, the reservation status and note, in every language but `fi`: 32 in 23 languages** (table in "Translation gaps (M12)" below; includes M1) | Authorization prompts and overlays, cable-detected, ended, charging, info, settings, language menu, charging details, pricing, regulatory, reservations | `de` and `it` 49 and 51 keys; `nl`, `lt` 26; `bg` 22; `hu` 14; the others 1 to 13 | Manual (Q16d, Q17 reviews), then a full key comparison of the localization files and a search of every capture report on 2026-10-22 | **Real, translation gap; in `de`, 29 of the captured 25-language scenarios show English text (26 until Q18, plus the 2 pricing scenarios and `popup-regulatory`)** |
| M13 | Limitation labels start with a lowercase letter, unlike the other labels | Charging graph labels (`shared_power` `распределенная мощность`, `charger_max` `максимальная мощность`) | `ru` | Manual (Q16d review) | Real, wording |
| M14 | Label without the trailing colon that `en` and the other languages have | `components.pin_temp` in `no`, `da`, `ru`, `sk` (charging details); `settings.power_supply_fuse` in `da`, `sk` (settings popup) | `no` `da` `ru` `sk` | Manual (Q16d and Q17 reviews), confirmed in the localization files | Real, wording |
| M15 | The charging graph's first drawing after the popup opens can use an earlier language's labels: `ChargingDetailsGraph.update` requests `components.charging_limits` asynchronously and draws at once with the previous result, and the closed popup does not update the graph | `ChargingDetails` graph (`charging-details-graph.ts` line 476, `ngOnChanges` line 137) | All | Manual (Q16f, seen in 3 of 10 captures before the capture waited for it) | Panel bug, logic: after a language change the label can be in the previous language until the next state update redraws the graph |
| M16 | A battery touch released before the `SHOW_CHARGING_GRAPH` input returns focuses the graph segment under the finger: the battery opens the popup on `touchstart` without `preventDefault`, so Chrome's compatibility `mousedown` reaches the open popup's canvas | `ChargingDetails` (`battery.component.html` line 8) | All | Manual (Q16f) | Panel bug, logic: the popup can open with a past segment focused instead of the current one (from the source; not seen on hardware) |
| M17 | **`sk` pricing strings without their placeholders: `these_prices_are_valid_until` is `Ceny platné do...` (no `{{date}}`) and `all_prices_includes_vat` is `Všetky ceny vrátane DPH` (no `{{percentage}}`)** | Pricing popup | `sk` | Manual (Q18 review), confirmed in `sk.json` | **Real, translation: Slovak drivers never see the tariff's end date or VAT rate** |
| M18 | **`lt` `these_prices_are_valid_until` uses the parameter `{{data}}` instead of `{{date}}`, so the raw text `{{data}}` is shown** | Pricing popup | `lt` | Manual (Q18 review), confirmed in `lt.json` | **Real, wrong text shown** |
| M19 | `no` `all_prices_includes_vat` is `Alle priser inkl. {{percentage}}MVA`: shown as `25.5MVA`, without `%` and a space | Pricing popup | `no` | Manual (Q18 review) | Real, wording |
| M20 | `bg` `payment.charging_time` is `Време зазареждане`; `за зареждане` (for charging) is written as one word | Pricing popup | `bg` | Manual (Q18 review) | Real, wording |
| M21 | `fi` `components.history.energy` is `Teho` (power) on the energy column, next to `Huipputeho` (peak power) | History popup | `fi` | Manual (Q18 review) | Real, wording: wrong meaning |
| M22 | A history entry without SoC (an AC session; sessmgr `acSession.ts` publishes no `startSoC` or `SoC`) shows a bare `→ %` | History popup (`log-box.component.html`, the `charge` cell) | All | Manual (Q18, synthetic entry) | Panel bug, logic: the cell has no check for a missing SoC |
| M23 | **Parking-period row: the label and its 2-line value sit in a flex row with no gap, so a label line runs into a value line (`PysäköintiaikaEnsimmäiset`, `parkingAu-delà`, `parkowaniaBeyond`)** | Pricing popup with two parking periods (`pricing-menu.component.html`) | `fi` `fr` `pl` `ca` `sk` `ru` `lv` `sl` | Manual (Q18 review); the detector compares overlaps, and the two boxes only touch | **Real, visible collision: label and price read as one word** |
| M24 | The long `ru` column headers widen their columns until the date column wraps (`21.10` / `18:42`): every row is twice as tall, and 4 of the 15 rows show before scrolling (8 in `en`) | History popup | `ru` | Manual (Q18 review) | Real, layout: readable, but half the rows are hidden |
| M25 | **The emergency-stop alert is never shown: `app.component.html` line 311 passes `mainSwitch?.type`, but the app component has no `mainSwitch` field (it exists only on the connector state), so the alert always shows `Power switch is off`** | Main-switch alert on a `TROLLEY` station (`main-switch-alert.component.ts`) | All | Manual (Q21 code review) | **Panel bug, logic: a driver at a pressed emergency stop is told to turn on the main switch** |
| M26 | The triple middle column shows a reservation only when a supplementary note is configured: `triple-ready-middle.component.ts` line 33 sets `showSupplementaryNote = !!supplementaryNote`, ignoring the reservation, while the template shows `reservationText` first | Triple middle (AC) ready column | All | Manual (Q21 code review) | Panel bug, logic: on most stations the reserved AC connector shows nothing of the reservation in its column, because the middle also hides its status unless `ShowConnectorNameAsBig` is set; only the middle tab turns orange (corrected in Q22). With a note configured, the number and time are hidden behind the plug icon (D34) |
| M27 | **A reservation with id 0 is shown as `Available`: `app.component.ts` line 1051 checks `value?.id` for truth, while NCM treats 0 as a valid OCPP `reservationId` (`reservation.ts`, "reservationId 0 is valid, so compare against null")** | Ready screens, every layout | All | Manual (Q22 code review), confirmed by an experiment capture | **Panel bug, logic: the connector looks free while NCM holds it reserved for one driver** |
| M28 | A reserved connector on an EMV-only station shows the no-method `Authentication required` prompt: the reservation removes EMV (`active.component.ts` line 433), which leaves no method, and nothing says the connector is reserved | Authentication prompt | All (`auth_required` is English in 6 languages, M12) | Manual (Q22 capture) | Design issue: the reservation holder gets no hint how to start |
| M29 | **A CCS charging start that fails shows `CHARGING ENDED` with the green check mark and `+0.00 kWh` instead of `Could not start charging. Please unplug the cable and try again.`: sessmgr publishes `chargingState: 'Stopped'` together with or before `checkConnection` (`ccsSession.ts` lines 2329 and 1290), and `panel.component.ts` line 229 (added in `f476e9ba8`, 2024-10-03, for AC) navigates every `Stopped` session to the ended page; `app-active`, which holds the check-connection screen, is shown only on page `ready`. Dual and triple show the connector as an `ended` column and do not focus it** | Main screen after a failed start; CCS confirmed, AC by the same pattern in the source | All | Manual (Q23a code review), confirmed on the single full stack with an evsim SLAC failure and an insulation-test failure | **Panel bug, logic: a failed start is presented as a completed charge, and the instruction to unplug and retry is never shown** |
| M30 | The end reason `Other` has no `endReason` key, so the ended page shows the English word `Other` in every language. Sessmgr publishes `Other` whenever the SECC gives a reason other than `Unknown` (`ccsSession.ts` line 1279), which includes every failed start in Q23a; the more specific `seccEndReason` (`EVSEDisabled`, `InsulationTestFailed`) is used only when the reason is empty | Ended page | All | Manual (Q23a full stack) | Real, untranslated text that tells the driver nothing |

D7, D10, D14, and D25 were first found manually and are now reported by the detector; they are counted once, as detector findings.

M10 to M16 were added on 2026-10-22 from the Q16d, Q16f, and Q17 reviews, and M17 to M24 the same day from the Q18 review. M25 and M26 were added on 2026-10-23 from the Q21 code review, M27 and M28 the same day by Q22, M29 and M30 on 2026-10-26 by Q23a. The detector findings of Q15c to Q17 were grouped into D rows on the same day (see the verdict table above). From Q18 on, each step adds its new findings to this inventory when it classifies them; Q34 checks the totals against `findings/*.md`.

### Translation gaps (M12, 2026-10-22)

Method: every key of `panel/src/assets/localizations/en.json` (134 texts) was looked up in the 24 other files. Panel-ui falls back to English for a missing key (`translateService.setDefaultLang('en')`, `providers/language.service.ts` line 44; `LanguageService.get` merges the language's object over the English one, line 163). Then every capture report in `output/reports/` was searched for the English text of each key that its language lacks. One match was false (`Reservation` inside `(ReservationTokenMismatch)`) and is left out; 4 were confirmed in the reports (`de` EMV prompt, `it` cable detected, `de` ended, `hu` no-method prompt). The search misses texts with a line break, such as M1's, which are known from review. In `de`, 26 scenarios show English: the 24 found by the search (all but `reference-charging`, which runs in `hu` only) plus the 2 `InvalidAuth` scenarios.

**Shown in English in our captures:**

| Key | English text | Missing in | Seen in |
| --- | --- | --- | --- |
| `instructions.invalid_authentication_please_try_again` | `Invalid authentication` / `Try another method` | `de` `it` | `single-auth-invalid`, `single-auth-emv-declined` (M1) |
| `instructions.auth_required` | `Authentication required` | `bg` `de` `hu` `it` `lt` `nl` | `single-auth-prompt-none` |
| `instructions.auth_with_credit_card`, `auth_with_mobile_app_or_credit_card`, `auth_with_tag_or_credit_card`, `auth_with_tag_or_mobile_app_or_credit_card` | Prompt headings, for example `Authenticate with tag or pay with card` | `de` `it` | The 5 EMV prompts |
| `instructions.rfid_card` | `RFID card` | `bg` `de` `it` `lt` `nl` | `single-auth-prompt-rfid-emv`, `-rfid-mobile-emv` |
| `payment.bank_card` | `Bank card` | `bg` `de` `it` `lt` `nl` | The 5 EMV prompts |
| `payment.reservation` | `Authorization hold` | `de` `it` `lt` `nl` | The 5 EMV prompts |
| `instructions.hold_the_plug_steady` | `Hold the plug steady` | `de` `it` | `single-cable-detected` |
| `states.charging_ended` | `Charging ended` | `de` `it` | `single-ended` |
| `components.charging_limits.*` (5 labels) | `Vehicle limits`, `Shared power`, `Charger max`, `Grid limits`, `Queued` | `de` `it` | `single-charging`, `single-charging-limit-*`, `single-auth-to-stop-*`, `popup-charging-details*` (canvas, Q16d) |
| `components.pin_temp` | `Pin temperature:` | `bg` `de` `it` `lt` `nl` | `popup-charging-details*` |
| `components.info.emv` | `Pay with credit/debit card` | `de` `it` `lt` `nl` | `popup-info` |
| `settings.screen_brightness` | `Screen brightness` | `bg` `de` `it` `lt` `nl` | `popup-settings` |
| `languages.choose_language` | `Choose language` | `de` `it` `lt` `nl` | `popup-language-menu` |
| `payment.pricing`, `startup_fee`, `charged_energy`, `charging_time`, `all_prices_includes_vat`, `these_prices_are_valid_until` | `Pricing`, `Startup fee`, `Charged energy`, `Charging time`, the VAT and valid-until lines | `de` `it` | `popup-pricing`, `-parking-periods` (Q18) |
| `payment.parking_time` | `Parking time` | `de` `it` `es` `nl` `bg` `lt` `ro` `hu` | `popup-pricing`, `-parking-periods` (Q18) |
| `components.pricing.first_parking`, `second_parking` | `First 1h, …` / `Beyond 1h, …` | 18: all but `fi`, `fr`, `lv`, `sl`, `hr`, `cs` | `popup-pricing-parking-periods` (Q18) |
| `regulatory.total_energy` | `Connector {{connectorName}} total energy: {{energy}} kWh` | 19: all but `fi`, `lv`, `sl`, `hr`, `cs` | `popup-regulatory` (Q19) |
| `states.reserved`, `instructions.reservation_text` | `Reserved`, `Reservation` / `<id>` / `until <hh:mm>` | All but `fi` | `single-ready-reserved`, `dual-ready-reserved`, `triple-ready-reserved` (Q22: captured in `en` and `fi`; the other 23 languages are pixel-identical to `en`) |

Missing, but not shown in any capture so far:

| Key | Missing in | Note |
| --- | --- | --- |
| `states.cooling_down` | All 24 | Only `en` has it |
| `instructions.reservation_text`, `states.reserved` | All but `fi` | Shown since Q22, moved to the first table |
| `components.communication_failed_retrying_soon` | 18: all but `fi`, `et`, `lv`, `sl`, `hr`, `cs` | Not inventoried yet |
| `components.kWh_reading_informative` | 16 | Not inventoried yet |
| `components.auth.same_identifier_to_show_message` | 15 | Not inventoried yet |
| `endReason.UnauthorizedVehicle` | 15 | Ended reasons, not captured |
| `endReason.RCM_BAD` | `bg` `de` `it` `lt` `nl` | Ended reasons, not captured |
| `endReason.ProviderStoppedCharging` | `de` `it` `lt` `nl` | Ended reasons, not captured |
| `instructions.show_card`, `show_card_or_rfid_tag` | 14 | Not inventoried yet |
| `instructions.ensure_cable_is_connected` | `bg` `de` `it` `lt` `nl` | Not inventoried yet |
| `instructions.keep_tag_over_reader`, `reading_tag`, `states.active_oppcharge`, `active_oppcharge_waiting`, `components.leave_feedback`, `buttons.soft-buttons.STOP`, `START` | `de` `it` | `STOP` is the same word in both; the others not captured |
| `components.demand` | `bg` `de` `it` `lt` `nl` | Not used by any panel-ui template |

Later steps (Q20 to Q26) will show some of the second table in English; record them in the first table when they do. Q18 moved the 9 pricing keys to the first table, Q19 `regulatory.total_energy`, Q22 the 2 reservation keys.

### Root causes

The 32 real detector groups (D1 to D18, D25 to D27, D29, D30, D32 to D40) and the manual findings trace back to a few causes, most already in "Panel-ui layout patterns":

| Cause | Findings |
| --- | --- |
| Fixed-size box with `overflow: visible` | D3, D4, D11, D15, D16, D27, D29, D30, D32, D40 |
| Fixed-size box with clipping or ellipsis | D6, D7 |
| Heading without a width limit or shrink rule | D8, D9, D10, D12, M6, M9, M24 |
| Element placed over or near an image or button without clearance | D1, D5, D13, D17, D18, D25, D33 to D39, M23 (label and value without a gap) |
| Canvas text centred without `maxWidth` or a clamp | D26 |
| Contrast not checked for text on images | D2 |
| Panel logic | D14, M7, M8, M15, M16, M22, M25, M26, M27, M29 |
| Translation and wording | M1, M2, M3, M10, M11, M12, M13, M14, M17, M18, M19, M20, M21, M30 |
| Product design | M4, M5, M28 |

## Popup evidence

### Popup inventory (Q14, 2026-10-19)

Source: `charger-node-mono/projects/services/panel/src/app`, read on 2026-10-19. Paths below are relative to that folder.

| Popup | Component | Rendered in `app.component.html` | Normal opening path | `forcedPage` | Content depends on | Closes after | Sub-pages |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `Info` | `app-info-box` | Always in the DOM, `[opened]="popup === 'Info'"` | Help button in `app-top-buttons`, input action `INFO` | Yes | Firmware version, charger serial (`kempower/config/external_serialnumber`), satellite serial, `AuthCtrlr.AllowedAuthenticationMethods`, `DisplayCtrlr.AppName`, `InfoText`, `InfoQrCodeLink`, cloud flags, `infoScreenImage` playlist position | 25 s | Up to 4 buttons: regulatory, system information, history, settings |
| `LanguageMenu` | `app-language-menu` | Always in the DOM, `[opened]` | Language button (shown when at least 2 languages), action `LANGUAGE_MENU` | Yes | `DisplayCtrlr.AvailableUiLanguages`; language names are native names, not translated | 25 s | Pages of 8 languages: 25 languages = 4 pages |
| `PricingMenu` | `app-pricing-menu` | Always in the DOM, `[opened]` | Currency button (shown when a tariff is active with `TariffCostCtrlr.Enabled` and `ShowTariffsInPanel`, or California pricing), action `PRICING_MENU` | Yes | Active tariff and currency, `ShowUnusedPriceComponents`, `DefaultPrice`, `TariffFallbackMessage`, California pricing flag, `pricingImage` playlist position | 25 s | Price components `FLAT`, `ENERGY`, `TIME`, `PARKING_TIME`, optionally per time period |
| `SysInfoMenu` | `app-system-information` | `*ngIf` | Info box button (shown with `DisplayCtrlr.ShowSystemInformationBtnAlways`, or when logged in to the maintenance tool or a USB stick is plugged in), action `SYS_INFO` | Yes | Inventory, PMC status, system structure | 120 s | 3 tabs: `cabinets` (opened by default), `connectors`, `inventory` |
| `Regulatory` | `app-regulatory` | `*ngIf` | Info box button, shown only when the product code has the ETL flag; action `REGULATORY` | **No** | Firmware version, serials, calculated energies (`regulatoryDetails$`) | 25 s | None |
| `Settings` | `app-settings-box` | `*ngIf` | Info box button (shown with `DisplayCtrlr.SettingsEnabled`), action `SETTINGS` | Yes | `PmcCtrlr.MaximumInputCurrent`, `DisplayCtrlr.ScreenBrightness`, system type | 25 s | Input current and screen brightness sliders |
| `HistoryLog` | `app-log-box` | `*ngIf` | Info box button (shown with `DisplayCtrlr.SettingsEnabled`), action `HISTORY_LOG` | Yes | Session log from `chargerStateService.getLog`, at most 15 entries; empty without sessions | 25 s | None |
| `ChargingDetails` | `app-charging-details` | Always in the DOM | Touch on the charging battery (`battery.component.html` line 8, `openChargingGraph()`); no input action | Yes | Focused connector session: power, SoC, voltage, current, pin temperatures, forecast, start and end time, phases, reservation, plus `DisplayCtrlr.ShowPinTemperature`, `ShowVehicleCurrentRequest`, `ShowPowerLimitation`, `DefaultVehicleTypeForIcons` | 60 s | None |

Other overlays found in `app.component.html` that are not popups. They belong to the state inventory (Q21) and the maintenance step (Q24):

| Overlay | Shown when |
| --- | --- |
| `app-display-message` | Display message modal; traced in Q21, see "State inventory (Q21, 2026-10-23)" |
| `app-main-switch-alert` | `equipmentStopPressed` on a `TROLLEY` system |
| `app-screensaver` | Screensaver playlist image, nothing disabled or unavailable |
| Factory mode | `satelliteFactoryMode` or `chargerFactoryMode`; the `EXIT FACTORY MODE` label is not translated |
| Initializing | `showInitializing`, Kempower logo, `POWER_ON_SELF_TEST` progress, and the untranslated `initReason` |

### How a popup is opened and closed

| Mechanism | Source | Notes |
| --- | --- | --- |
| `forcedPage=<popup>` URL parameter | `providers/navigation.service.ts` line 105 | Screenshot mode only; opens the popup once, when panel-ui starts. Allow list: `ChargingDetails`, `Info`, `HistoryLog`, `Settings`, `LanguageMenu`, `PricingMenu`, `SysInfoMenu`. `Regulatory` is missing |
| Input event `{source, action}` on `kempower/<sat>/<connector>/input/event` | `providers/connector-state.ts` line 671 publishes, `app.component.ts` line 851 handles | The panel's own buttons use this path: a touch publishes the action, and panel-ui opens the popup when the event comes back from the broker. Covers every popup except `ChargingDetails`, including `Regulatory` |
| Touch on the battery | `battery/battery.component.ts` line 145 | The only way to open `ChargingDetails` besides `forcedPage` |
| Timer | `app.component.ts` lines 82 (`POPUP_TIMEOUT_MS`) and 1220 (`checkPopup()`), `utils/constants.ts` (`DIMMED_TIME_MS = 5 s`) | Runs in screenshot mode too. Checked once per second; the screen dims 5 s before the popup closes |

Worked example of the popup timer for `Info` (the `Default` timeout):

| Question | Work | Result |
| --- | --- | --- |
| When does the timer start? | `popupTimestamp` is set when the popup changes | t = 0 s when `Info` opens |
| When does the screen dim? | Timeout minus `DIMMED_TIME_MS`: 25 s − 5 s | Dimmed from t = 20 s |
| When does the popup close? | `checkPopup()` closes when the elapsed time is greater than 25 s; it runs every 1 s | Closed at the first check after t = 25 s, at most t = 26 s |
| Is a capture in time? | A matrix capture takes about 6 s after the state is published; 6 s < 20 s | Yes, if the popup is opened right before the capture |

The same steps for `ChargingDetails`: 60 s − 5 s = dims at 55 s. For `SysInfoMenu`: 120 s − 5 s = dims at 115 s.

### Consequence for the capture mechanism (input to Q15)

Our capture selects the language through the language menu (`selectLanguage()` in `src/screenshot.js`). Read from the code, not yet tested:

| Step | Popup state |
| --- | --- |
| 1. panel-ui starts with `forcedPage=Info` | `popup = 'Info'` |
| 2. `selectLanguage()` taps the language button | `popup = 'LanguageMenu'`; `Info` is replaced |
| 3. `selectLanguage()` taps the language | The language menu closes; no popup is open |

So `forcedPage` alone cannot show a popup in a selected language. Q15 tests this and the two alternatives: publishing the input action after language selection (every popup except `ChargingDetails`), and tapping the battery after language selection (`ChargingDetails`).

Open questions for Q15, answered from the code in Q15:

| Question | Answer | Source |
| --- | --- | --- |
| Which product code carries the ETL flag? | Only satellite codes: an `L` after the user-interface letter, for example `SC5BSL`. Trolley codes such as `T500P40C5CS` cannot carry it; `T500P40C5CSL` still parses as `etl: undefined` (checked by running `parseCode` with ts-node) | `projects/packages/productcode/src/parseCode.ts` line 333, spec line 519; panel-ui reads the code from the `satProductCode` URL parameter (`shared/environment.ts` line 8), which our capture does not set |
| Are the `SysInfoMenu` and `Regulatory` titles translated? | No. `SysInfoMenu` has the hard-coded title `System Information` with `// TODO translate` and no `translate` in its template. `Regulatory` has the hard-coded title `Regulatory`, but its body line `regulatory.total_energy` is translated | `system-information.component.ts` line 95, `regulatory.component.ts` and `.html` |
| What does `HistoryLog` need? | Entries on `kempower/<sat>/<connector>/session/history/<n>` (`n` = 0 to 19, published retained by ncm): `connectorId`, `sessionId`, `chargingStartTime`, `chargingEndTime`, `timeSpentChargingMs`, `startSoC`, `endSoC`, `energykWh`, `maxPowerkW`. The popup shows the newest 15. Column headers are translated (`components.history.*`) | `providers/charger-state.ts` lines 125 and 143; `ncm/src/controllers/sessionHistory.ts` line 123 |
| What does `SysInfoMenu` need? | Retained `kempower/inventory`, `kempower/pmc/runtime_status`, `kempower/+/0/sysmetrics`, connector counters, and sessions. A change on `kempower/maintenance/login/status` closes the popup, so do not publish that topic during a capture | `providers/system-information.service.ts` lines 36 to 42 and the `loggedInToMaintenanceToolOrUsbPluggedIn$` subscription |
| What does `Regulatory` need? | Per connector, retained `kempower/config/<sat>/<connector>/counters` with `energyWh` (or `kempower/<sat>/<connector>/emeter/value` when the connector has a meter), and the connector name from `DisplayMessageCtrlr.Number`. Not gated by the ETL flag: the input action opens it on any product code. Screenshot mode replaces the serials with `CHARGERSERIAL / SAT_SERIAL` and the version with `FW_VERSION` | `providers/system-information.service.ts` lines 264 to 319; `regulatory.component.ts` |
| What does `ChargingDetails` need? | The focused connector's session; `details$()` accumulates samples from the session messages while the popup is open, so the 500 ms republication gives a flat graph. Opened only by a touch on `app-battery` | `providers/connector-state.ts` line 461; `battery.component.html` line 8 |

### Popup capture mechanism (Q15, 2026-10-19)

Decision: open each popup **after** language selection, the way the panel's own buttons do, then capture. `forcedPage` is not used for popups, because the language selection replaces and closes the forced popup.

| Popup | How the capture opens it | Extra input to publish | Languages |
| --- | --- | --- | --- |
| `Info` | Publish `{"source":"PANEL","action":"INFO"}` on `kempower/1/0/input/event` | `kempower/config/external_serialnumber`; `DisplayCtrlr.SettingsEnabled: true` and `ShowSystemInformationBtnAlways: true` so the history, settings, and system-information buttons show; `InfoText` and `InfoQrCodeLink` to fill the free-text area; URL parameter `satProductCode=SC5BSL` (ETL) so the regulatory button shows too | 25 |
| `LanguageMenu` | Action `LANGUAGE_MENU` | None. Language names are native names, so only the selected entry and any title change by language | Page 1 in 25; pages 2 to 4 in `en` |
| `PricingMenu` | Action `PRICING_MENU` | The explicit tariff already published by every scenario, extended to all four price components (`FLAT`, `ENERGY`, `TIME`, `PARKING_TIME`) and one time-period variant | 25 |
| `Settings` | Action `SETTINGS` | `DisplayCtrlr.SettingsEnabled: true`, `PmcCtrlr.MaximumInputCurrent`, `DisplayCtrlr.ScreenBrightness` | 25 |
| `HistoryLog` | Action `HISTORY_LOG` | 15 synthetic history entries (more would be hidden) with long and short values | 25 |
| `Regulatory` | Action `REGULATORY` | Counters with a large `energyWh` (longest number) per connector | 25 |
| `SysInfoMenu` | Action `SYS_INFO`, then each tab | Synthetic `kempower/inventory`, PMC runtime status, sysmetrics. Not translated, so layout only | `en` only, 3 tabs |
| `ChargingDetails` | Puppeteer touch on `app-battery` of `single-charging` (and the charging side of `dual-charging` and `triple-charging`) | None beyond the charging scenario | 25 |

Why `source: "PANEL"`: panel-ui throttles `TOUCHPANEL` and `KEYBOARD` inputs and passes every other source straight through (`providers/connector-state.ts` around line 660, comment at line 680). The popup timer starts when the popup opens; a capture takes about 6 s, well under the 20 s before `Default` popups dim (see the worked example above).

Retained topics added for popups (history, inventory, counters) must not leak into other scenarios: the history entries go into the 500 ms transient publications where the subscription allows it (`HistoryLog` uses `observe`), and the retained ones are cleared with an empty retained message after the capture. On a running local stack, wrap captures with `node src/fullstack.js backup` and `restore` as before.

Implementation plan for Q15b (where the code goes):

| Change | File | Detail |
| --- | --- | --- |
| Scenario field `popup` | `scenarios.json`, `src/scenario.js` (`FIXTURE_FILES` for each new name) | `{ "action": "INFO", "selector": "app-info-box.open" }` or `{ "tap": "app-battery", "selector": "app-charging-details.open" }`; optional `tab` for `SysInfoMenu` and `page` for `LanguageMenu` |
| Extra publications per scenario | `src/scenario.js` | Config overrides (`DisplayCtrlr`, `PmcCtrlr`, tariff components) the same way `TariffCostCtrlr` is published today; history entries, inventory, and counters as new publication lists |
| Open the popup | `src/screenshot.js`, after `selectLanguage()`, the network-idle wait, and the 1.1 s delay, where `capture(page)` runs today | Publish the action with `publishMessage()` from `src/mqtt.js` (topic `kempower/1/0/input/event`) or `page.touchscreen.tap()` on the element centre; `waitForSelector(popup.selector)`; capture; verify the popup is still open, like `captureSwitchedOverlay()` |
| Clear retained popup topics | `src/screenshot.js` `finally` block | Empty retained message on each retained topic the scenario added |
| Tests | `test/scenario.test.js` | Publications per popup scenario: input-event payload, config overrides, history entries |

To verify in the Q15b spike (the code reading suggests it, not yet seen): the `.open` host class on each popup component (`app-regulatory` has `[class.open]`, the others still to check), and that the `PANEL` input event comes back to panel-ui through the broker.

### Popup capture implementation (Q15b, 2026-10-19)

A first Q15b commit was reviewed the same day and removed from `main` (force push), because it reformatted `scenarios.json`, chose popup data by scenario name in code, and captured content that came from retained full-stack data left on the broker (see "Leftover broker data" below). This section describes the replacement.

| Scenario field | Used by | Effect |
| --- | --- | --- |
| `baseState` | Every popup scenario | Name of the scenario whose state the popup opens over (`single-ready`, `single-charging`). It selects the fixture, the state builder in `src/scenario.js`, and the screen `waitForScenario()` waits for, so popup scenarios need no name-based code and no `FIXTURE_FILES` entry |
| `popup` | Every popup scenario | `{ "action", "selector" }` publishes `{"source":"PANEL","action":...}` on `kempower/1/0/input/event`; `{ "tap", "selector" }` touches the centre of the `tap` element with `page.touchscreen.tap()`. `npm run check` requires a selector and exactly one of the two |
| `displayController` | `popup-info` | Merged into `DisplayCtrlr` of every published state after the base state is built |
| `satelliteProductCode` | `popup-info` | URL parameter `satProductCode`; `SC5BSL` (ETL) adds the regulatory button |
| `energyCounterWh` (connector field) | `popup-regulatory` | Publishes retained `kempower/config/<sat>/<connector>/counters` and `kempower/config/evse/<sat><connector>/DisplayMessageCtrlr` (the connector name) |
| `chargerSerialNumber` | `popup-info`, `popup-regulatory` | The footer serial line is rendered only when a serial exists; screenshot mode shows it as `CHARGERSERIAL / SAT_SERIAL` |

| Popup scenario | Base | Opened by | Data | `en` result |
| --- | --- | --- | --- | --- |
| `popup-info` | `single-ready` | Action `INFO` | All four authentication methods (`rfid, mobile, evmac, emv`) with `AppName`, `InfoText`, `InfoQrCodeLink`, `SettingsEnabled`, `ShowSystemInformationBtnAlways`, ETL code: 4 smaller buttons, the widest variant | 0 findings; `app-info-box.open` verified after the capture (118 ms) |
| `popup-regulatory` | `single-ready` | Action `REGULATORY` | `energyWh` 99,999,999,999.9: `99,999,999.9999 kWh` | 0 findings; open verified (98 ms) |
| `popup-charging-details` | `single-charging` | Touch on `app-charging app-battery .battery` | Charging session of `single-charging` | 0 findings; open verified (136 ms) |

Answers to the spike questions:

| Question | Answer |
| --- | --- |
| `.open` host class | `app-info-box`, `app-regulatory`, and `app-charging-details` all bind `[class.open]` (`host` metadata in each component); the popups have no CSS transition, so `.open` means the popup is in place |
| `PANEL` round trip | Works: both action popups open within the 5 s wait |
| Tap target | `app-charging-details` contains its own `app-battery`, and it is always in the DOM above the screen, so the tap selector is scoped to `app-charging`. A missing or zero-size target fails with a named error |

Decisions that differ from the Q15 plan:

| Plan | Done instead | Why |
| --- | --- | --- |
| Clear retained popup topics with an empty message in `finally` | Not cleared | The counters and EVSE topics are under `kempower/config/` like every other config topic the captures overwrite, only the regulatory and system-information popups read them, and every scenario that needs them republishes them. Clearing would delete a local stack's real counters; `node src/fullstack.js backup` and `restore` already cover `kempower/config/#`. Revisited in Q18: the history entries are not retained, and the system information data is cleared before and after its captures (see "Pricing, history, and system information popups (Q18, 2026-10-22)") |
| Input-event payload tests | Covered by the captures | The payload is built in `src/screenshot.js`, which runs only against panel-ui; the scenario tests cover the publications (base session unchanged, `DisplayCtrlr` overrides, info content, regulatory topics only for `popup-regulatory`) |

`image-overlap-allowlist.json` now allows `button_bottom_icon_back.png` in front of `button_bottom_left.png`: the back icon on its soft button, present on every popup.

Leftover broker data: the local broker held retained `kempower/config/1/2/counters` (327.5259 kWh), `kempower/config/evse/12/DisplayMessageCtrlr` (`Number` `2`), and `kempower/config/external_serialnumber` from earlier full stacks. The removed attempt published only the serial, and only for `popup-info`, so its regulatory energy, connector name, and regulatory footer serial came from that leftover data and would differ on another broker. The scenarios now publish all three.

Manual finding, `popup-info` `en`: with 4 buttons the first button's white box starts at x 535, and the serial line ends at x 548, so `CHARGERSERIAL / SAT_SERIAL` is drawn as `CHARGERSERIAL / SAT_SERIA`. The detector reports 0, because it compares text only with `img`/`svg` elements and thin lines, not with an opaque non-image box in front of the text. Real serials have a different length than the screenshot-mode placeholder, so the real overlap depends on the station. Detecting text covered by an opaque element is queued as Q15c, before the 25-language popup captures. Since Q15c the detector reports it as `text-covered` (see "Detector change: text under an opaque CSS box (Q15c, 2026-10-19)").

### Detector change: text under an opaque CSS box (Q15c, 2026-10-19)

Cause of the miss: the white box in front of the serial line is `app-button`'s `div.background.smaller`, painted with the CSS rule `background: url('/assets/images/common_button_single_thin.png')`. It is not an `img`, not a background colour, and not a thin line, so no existing check looked at it.

| Question | Decision |
| --- | --- |
| What is a cover? | A visible, fully opaque element that is not an image or SVG, with an opaque `background-color` (`kind: background-color`) or a single-layer `url()` background image (`kind: background-image`). Images in front of text stay with the image checks; their order-independent contacts are already reported, so adding them here would duplicate findings |
| Where does a background image paint? | The image is decoded again (`measureLayout` is now `async`) and placed with the computed `background-size`, `-position`, `-repeat`, `-origin`, and `-clip`. Only pixels with alpha at least 200/255 cover, the same threshold as for images, so the button's transparent margin and soft shadow do not count. Unsupported values (gradients, several layers, `space`, `round`) make the element no cover |
| Is the box in front of the text? | `elementsFromPoint` at the centre of the overlap of a text line box and the box; unknown order reports nothing |
| When is it a finding? | More than 8 glyph pixels of the text, rasterized line by line within its clip box, lie where the box paints |
| What about thin CSS lines? | A line painted below text stays `text-line-intersection`. A line painted in front of text covers the glyphs, so `text-line-intersection` never counts them; `text-covered` reports it. No duplicate is possible |
| What about text completely under such a box? | The full-cover test (`isCoverAt`) now also accepts opaque CSS background-image pixels, so such text is excluded like text under any other opaque layer, and image or line contacts behind such a box are not reported |

Worked example, `popup-info` `en`:

| Step | Value |
| --- | --- |
| Serial line ink | Ends at x 548 |
| Button box | `div.background.smaller`, 120 x 117 px; the PNG is an opaque white box with rounded corners inside a transparent margin and a soft shadow; on the serial line rows its opaque pixels start at x 535 |
| Paint order | `.buttons` has `z-index: 10`, so the box is in front of the footer |
| Hidden glyph pixels | 67, from x 535 to 548 and y 539 to 553: the `L` of `SAT_SERIAL` |
| Finding | `text-covered`: text `CHARGERSERIAL / SAT_SERIAL` behind CSS box `div.background.smaller` (background image `common_button_single_thin.png`) (67 glyph pixels hidden) |

Checks:

| Check | Result |
| --- | --- |
| Unit tests | 84 tests. The new layout test covers a background image box in front of text, its transparent margin, the same box behind the text, a background-colour box, a thin line in front of and behind text, text completely under a box, and `background-size` with `background-position: 100% 0`. The findings test covers the Markdown line |
| `en` regression | 39 captures (`reference-charging` in `hu`): only `popup-info` `en` changed, gaining the expected finding |
| Full rerun | The 36 existing scenarios in every captured language, 876 captures, all exit 0, 91 minutes (about 6 s per capture, as before): no findings file changed. 636 findings in total (635 plus the `popup-info` one) |

So in the current captures, no translated text is under an opaque CSS box. The popup scenarios get their 25-language runs in Q16 to Q19.

### `ChargingDetails` evidence (Q16a, 2026-10-20)

Source: `charger-node-mono/projects/services/panel/src/app`, read on 2026-10-20. Paths below are relative to that folder.

What the popup renders (`panel/components/charging-details/charging-details.component.html`):

| Part | Rendered as | Translated text | Shown when |
| --- | --- | --- | --- |
| Graph | `<canvas>` drawn by `charging-details-graph.ts` | 5 power-limitation labels from `components.charging_limits` (`vehicle_limit`, `shared_power`, `charger_max`, `grid_limit`, `queued`). The other canvas text (`kW`, `min`, `h:min`, `%`, axis numbers, the SoC bubble) is not translated | Label: `ShowPowerLimitation` on, plug not AC, and the session has limitation history (see below). Only the **focused** (by default the latest) segment gets a label; older segments show only their duration in minutes |
| Power and SoC | DOM | None (`kW`, `%`) | Always; SoC hidden for AC |
| Voltage and current | DOM | None (`V`, `A`) | Not AC |
| AC phase table | DOM | None (`P1` to `P3`, `A`, `V`) | AC only |
| Current demand | DOM, two icons | None | `ShowVehicleCurrentRequest` on and not ended |
| Pin temperature | DOM | `components.pin_temp` (`Pin temperature:`) | `ShowPinTemperature` on, both pin temperatures numeric, plug CCS or `oppcharge` |

Consequences:

| Question | Answer |
| --- | --- |
| Do dual and triple add layout? | No. The popup covers the whole screen and binds only the focused connector's session (`app.component.html` line 165). The plug type changes the layout: AC shows the phase table, CHAdeMO has no pin temperature. Neither variant has translated DOM text, so they need `en` only |
| Why does the `en` capture show no limitation label? | The graph history comes from an always-on collector (`providers/connector-state.ts` `startDetailsCollection`, line 231) that takes one sample every 5 s of real time, at x = session `timestamp` − `chargingStartTime`. The fixture's `timestamp` is fixed 17 s after the start and republished unchanged, so every sample has x = 16 s; the latest limitation segment has 0 s duration and `filterPowerLimitationSamples` (`HIDE_POWER_LIMITATION_SECS` = 30 s) drops it. Only the `min` legend is drawn |
| Can the detector check the canvas labels? | No. `measureLayout` reads DOM text; canvas text is pixels only. The labels are reviewed visually, with the review sheets where useful |
| Missing translations | `de` and `it` have neither `components.charging_limits` nor `components.pin_temp`. To check in the captures what panel-ui draws: English fallback, the key, or `undefined` on the canvas. Corrected in Q16d: `nl`, `bg`, and `lt` also lack `pin_temp`; all fall back to English |
| Main charging screen | Shows the same 5 reasons as DOM text (`states/charging/charging.component.html` line 61), forced visible in screenshot mode. `single-charging` covers only `Vehicle limits` (the fixture's `powerLimitation`); the other 4 reasons are not covered on the main screen (Q16e; done, see "Limitation reasons on the main charging screen (Q16e, 2026-10-20)") |

Translated label lengths (`src/assets/localizations/<language>.json`, 23 languages with the keys):

| Key | `en` | Longest three |
| --- | --- | --- |
| `vehicle_limit` | `Vehicle limits` | `lt` `Automobilis riboja krovimo galią`, `pl` `Ograniczenie ze strony pojazdu`, `lv` `Transportlīdzekļu ierobežojumi` |
| `shared_power` | `Shared power` | `lb` `D'Leeschtung gëtt gedeelt`, `ru` `распределенная мощность`, `pl` `Ładowanie współdzielone` |
| `charger_max` | `Charger max` | `ca` `Carregador de potència màxima`, `is` `Hámarksafl hleðslustöðvar náð`, `sk` `Maximálna kapacita nabíjačky` |
| `grid_limit` | `Grid limits` | `lt` `Pasiektas elektros tinklo limitas`, `pl` `Ograniczenie z sieci elektrycznej`, `ro` `Limitări ale rețelei electrice` |
| `queued` | `Queued` | `lb` `An der Waardeschlaang`, `hu` `Sorban várakozik`, `sk` `Čakanie v poradí` |

How the graph sizes the x axis (`calculateSizes`, line 314): the window is 10 min for sessions up to 10 min, 30 min up to 30 min, 60 min up to 1 h, and grows beyond. A label is centred on its segment and is not clipped to it, so a long label can run past its segment or the canvas edge.

#### Decision: synthetic charging history (Q16a, 2026-10-20)

The user chose the full scope: capture all 5 limitation labels in 25 languages. Design, to implement in Q16b:

| Item | Decision |
| --- | --- |
| Scenario field | `chargingHistory: { endSoc, segments: [{ minutes, powerKw, powerLimitation }] }` on a popup scenario |
| Synthetic clock | After language selection, the 500 ms republication replaces each charging session with its state at a simulated session age: `timestamp` = `chargingStartTime` + age, `powerW` and `powerLimitation` of the segment at that age, and `SoC` rising linearly from the base SoC to `endSoc`. The age starts at the fixture's 17 s and advances 60 simulated seconds per real second (constant in `src/screenshot.js`), so the 5 s sampler takes a point every 5 simulated minutes |
| End of the history | The age stops at the total length; the capture waits for one more 5 s sample at the final age (the current position of the graph), then taps the battery |
| Where the code goes | A pure function in `src/scenario.js` builds the state at an age (unit-tested); the clock and the wait go in `src/screenshot.js`; `npm run check` validates the field in `src/index.js` |
| History shape | 24 simulated minutes (30 min window): 12 min under a preceding limitation, then 12 min under the label being tested, about 30 s of real time per capture |

| Scenario | Preceding segment | Tested segment |
| --- | --- | --- |
| `popup-charging-details-limit-vehicle` | `Charger`, 40 kW | `Vehicle`, 30 kW |
| `popup-charging-details-limit-shared` | `Charger`, 40 kW | `Shared`, 20 kW |
| `popup-charging-details-limit-charger` | `Shared`, 20 kW | `Charger`, 40 kW |
| `popup-charging-details-limit-grid` | `Charger`, 40 kW | `Grid`, 25 kW |
| `popup-charging-details-limit-queue` | `Charger`, 40 kW | `Queue`, 0 kW |

`popup-charging-details` stays as the fresh-session variant (no history), the state right after charging starts.

Run-time estimate for Q16d: 125 history captures at about 37 s plus 25 at about 7 s, about 80 minutes.

### Charging history implementation (Q16b, 2026-10-20)

| Part | Where | What it does |
| --- | --- | --- |
| `chargingHistory` field | `scenarios.json` | `{ endSoc, segments: [{ minutes, powerKw, powerLimitation }] }` on a popup scenario. `npm run check` (`src/index.js`) requires a `popup`, `endSoc` from 0 to 100, integer `minutes` above 0, `powerKw` at least 0, a `powerLimitation` from the 5 panel-ui values, and a changed limitation in every segment after the first |
| State at an age | `chargingStateAtAge` in `src/scenario.js` | Copies the charging state and sets the state `timestamp` to `chargingStartTime` + age, `powerW` and `powerkW` and `powerLimitation` of the segment at that age, and `SoC` linear from `startSoC` to `endSoc`. Ages past the end stop at the end. A segment starts at its first second, so the boundary age already has the new limitation |
| Initial state | `createScenarioPublications` | The normal state publication is the state at the fixture age (17 s), under the first segment; a session without `chargingStartTime` or with `chargingEndTime` is rejected |
| History steps | `createScenarioPublications`, `chargingHistoryStepAges` | One state publication per step with `phase: 'history'` and `ageSeconds`: every 4 simulated minutes, plus every segment start, plus the end. For the 5 scenarios: 4, 8, 12, 16, 20, and 24 min. The dry run (`node src/index.js --scenario <name>`) lists them |
| Clock | `playChargingHistory` in `src/screenshot.js` | After language selection, each step replaces the session in the 500 ms republication and is held for 6 s, then the popup is tapped |
| Check | `verifyChargingHistory` in `src/screenshot.js` | After the popup opens, reads the component's `details` through `window.ng.getComponent` (the development build that `npm start` serves) and fails the capture unless the limitation samples are exactly the segment starts and the last power sample is at the end of the history |

Decision that differs from the Q16a plan:

| Plan | Done instead | Why |
| --- | --- | --- |
| A continuous clock, 60 simulated seconds per real second, plus a wait for one more sample at the end | Fixed steps, each held for 6 s | The 5 s sampler runs at its own phase. With a continuous clock a sample can land anywhere within 5 simulated minutes, so the limitation change, the width of the tested segment, and the label position would differ between captures and languages, which also breaks comparison against `en` on the review sheets. With steps, each age is held longer than the 5 s sample interval, so it gets at least one sample, and duplicate samples at one age are removed by panel-ui (`_uniqBy` on x). Every capture has the same graph: two 12-minute segments and the current position at 0:24 |

Results, `en`:

| Scenario | Sampled history (verified) | Label on the latest segment | Findings |
| --- | --- | --- | --- |
| `popup-charging-details-limit-vehicle` | `Charger` from 0, `Vehicle` from 12 min, position 24 min | `Vehicle limits` with the vehicle icon | 0 |
| `popup-charging-details-limit-shared` | `Charger` from 0, `Shared` from 12 min | `Shared power` | 0 |
| `popup-charging-details-limit-charger` | `Shared` from 0, `Charger` from 12 min | `Charger max` | 0 |
| `popup-charging-details-limit-grid` | `Charger` from 0, `Grid` from 12 min | `Grid limits` | 0 |
| `popup-charging-details-limit-queue` | `Charger` from 0, `Queue` from 12 min | `Queued` | 0 |
| `popup-charging-details` (regression) | No history, unchanged | None | 0, findings file unchanged |

Notes:

| Observation | Effect |
| --- | --- |
| Both segments are labelled `12` minutes, the focused one has the blue triangle, and the label is centred at about x 512, between the icon and the minute row | The axis numbers are at least 350 px to each side of that centre; the longest translation (`lt` `Pasiektas elektros tinklo limitas`, 33 characters of 20 px bold) should be roughly 350 px wide in total, so it should stay well within the axes. Q16d checks it |
| The x axis runs to 0:32 for a 24-minute history | Panel-ui's window choice; same in every capture |
| SoC keeps rising during the 0 kW `Queue` segment | The clock moves SoC linearly whatever the power. It does not change the label or the layout, so it stays |
| Run time | About 40 s per capture (36 s of history steps), plus about 10 s when the matrix starts panel-ui |

Checks: `npm test` 88 tests (state at an age, step ages, the history publications of the 5 scenarios, rejection on an ended session, popup scenarios built on their base session); `npm run check` passes and rejects an unknown or repeated limitation, `endSoc` 120, a missing `popup`, and non-integer minutes.

Revised run-time estimate for Q16d: 125 history captures at about 40 s plus 25 at about 7 s, about 87 minutes.

### Dual, triple, and AC `ChargingDetails` (Q16c, 2026-10-20)

How a dual or triple station opens the popup (panel-ui source, read on 2026-10-20):

| Step | Real panel | Capture |
| --- | --- | --- |
| Choose the side | A touch on a side's `click-catcher-overlay` (production build only) publishes the input `SWITCH_CONNECTOR:<id>`; panel-ui handles its own input (`app.component.ts` line 854) and shows that connector's single view (`app-panel`) | `popup.switchConnector` publishes the same input with `source: "PANEL"`, then waits until the `tap` element is visible |
| Wait for touch | Every input event blocks touch for 1 s with a full-screen `div.screen-overlay` (`screen-disabler.service.ts`) | The first try tapped the overlay and the popup did not open. Every popup tap now waits until the element at the tap point is inside the target |
| Open the popup | A touch on the battery of the single view; the dual and triple tiles keep `disableGraph` on, so their battery ignores touches | The same `tap` as `popup-charging-details`, scoped to `app-panel:not(.hidden)` |

The single view stays up: the focus timeout is 20 s and is replaced by the 60 s popup timer once the popup is open; switch plus tap take about 2 s.

Scenarios, all with `matrixLanguages: ["en"]` (Q16a: no translated layout difference) and `simulated: false` like `popup-charging-details`, so the fixture's demo label is not drawn:

| Scenario | Base | Focused connector | Session |
| --- | --- | --- | --- |
| `popup-charging-details-dual` | `dual-charging` | 2, CCS2 | Unchanged base session (recorded CCS session at 38 kW, SoC 19) |
| `popup-charging-details-triple` | `triple-charging` | 2, CCS | Unchanged base session |
| `popup-charging-details-triple-ac` | `triple-charging`, with connector 3 charging instead of 2 | 3, AC (middle socket) | Synthetic AC session, see below |

The `triple-charging` composition now charges every connector that has a `chargingPowerKw` instead of always connector 2, so the AC scenario needs no new fixture entry. An AC connector gets the recorded CCS charging session without the fields sessmgr `acSession.ts` never publishes (`SoC`, `startSoC`, DC `voltage` and `current`, pin temperatures, `powerLimitation`, and the other DC-only values; only `ccsSession.ts` and `chademoSession.ts` set `SoC` and `powerLimitation`), plus balanced `phases` as `emeterAC.ts` publishes them (`number`, `current`, `voltage`, `powerW`) and `currentReservation`. At 11 kW: 16 A and 230 V per phase. A CCS charging power on any connector other than the recorded one is rejected.

Results, `en`:

| Scenario | Popup | Findings | Difference from `popup-charging-details` |
| --- | --- | --- | --- |
| `popup-charging-details-dual` | Opens after the switch | 0 | None: pixel-identical except the animated battery stripes (x 954 to 1024) |
| `popup-charging-details-triple` | Opens after the switch | 0 | No current-demand block, no `Pin temperature:` block, and no `min` legend. Cause: the recorded triple station (`triple_ready.json`, 2022) has `ShowVehicleCurrentRequest`, `ShowPinTemperature`, and `ShowPowerLimitation` off; both dual fixtures have them on. Station configuration, not layout |
| `popup-charging-details-triple-ac` | Opens after the switch | 0 | AC branch of the same component: a P1 to P3 table (`16A`, `230V`) instead of voltage, current, current demand, and pin temperature; the SoC row is hidden and the power row moved down 35 px; no `%` axis or SoC bubble; the battery is full and striped (`battery.component.ts` sets `SoC = 100` for AC); `11.0 kW` keeps one decimal (DC rounds up from 10 kW); y axis 0 to 20 because the axis follows the session's highest power. No translated text |

Ignored by rule, as in the single popup: the large power and SoC numbers overflow their 20 px line box by 5 px (`minor-overflow`; AC has only the power number), and the back icon on its soft button (`allowed-image-pair`).

Consequences:

| Item | Effect |
| --- | --- |
| Q16d | Unchanged: the 25-language run stays on the single popup and the 5 limit scenarios; the three new scenarios stay `en` only (done, see "`ChargingDetails` in 25 languages (Q16d, 2026-10-20)") |
| Q16e | The recorded triple configuration has `ShowPowerLimitation` off, so `triple-charging` never shows a limitation reason on its main screen either. Q16e covers the reasons on the single charging screen; a triple variant would need the flag on |
| Q30 | Other triple charging combinations can now be configured with `chargingPowerKw` per connector |

Checks: `npm test` 90 tests (the AC session, rejection of a CCS charging power on another connector, the popup scenarios on their base session); `npm run check` passes and rejects a `switchConnector` that is not a connector id of the base scenario. `popup-charging-details` `en` recaptured with the tap wait: findings file unchanged.

### `ChargingDetails` in 25 languages (Q16d, 2026-10-20)

Run: `npm run analyze:matrix -- --scenario <name>` for the 6 scenarios one after another, 150 captures, 93 minutes, every capture exit 0. Each of the 125 history captures logged `Charging history verified` with its two segments and the position at 24 min.

| Scenario | Findings | Ignored by rule (every language, same as `en`) |
| --- | --- | --- |
| `popup-charging-details` | 25 languages with 0 | 2 `minor-overflow` (the large power and SoC numbers), 1 `allowed-image-pair` (back icon on its soft button) |
| `popup-charging-details-limit-vehicle` | 25 languages with 0 | Same |
| `popup-charging-details-limit-shared` | 25 languages with 0 | Same |
| `popup-charging-details-limit-charger` | 25 languages with 0 | Same |
| `popup-charging-details-limit-grid` | 25 languages with 0 | Same |
| `popup-charging-details-limit-queue` | 25 languages with 0 | Same |

The detector reads only DOM text, so the canvas labels were reviewed visually: one crop sheet per limit scenario (screen x 80 to 860, y 35 to 135, all 25 languages), plus a measurement of the dark label ink on the label row (y 82 to 110).

| Label | Widest ink, px (screen x) | Narrowest | Visual review |
| --- | --- | --- | --- |
| `vehicle_limit` | `lt` 324 (350 to 673), `lv` 311, `pl` 308 | `de`/`it` (English) 133 | One line, centred on the latest segment, clear of the icon, the axes, and the minute row |
| `shared_power` | `ru` 283, `lb` 257, `pl` 255 | `da` 93 | Same |
| `charger_max` | `ca` 318, `pl` 315, `is` 310 | `nl` 108 | Same |
| `grid_limit` | `pl` 320, `lt` 318, `ru` 275 | `de`/`it` (English) 102 | Same |
| `queued` | `lb` 236, `hu` 171, `sk` 166 | `da` 33 | Same |

At the captured position (latest segment from x 389 to 638, centre about 512) even the widest label leaves about 200 px to each side, so there is no layout problem in these captures.

`Pin temperature:` header (DOM, `popup-charging-details` and every limit scenario): fits in every language. The widest is `fr` `Température des contacts:`, ending at x 984 of 1024; `hu` ends at x 949.

Missing translations, checked in the captures and in the source (all missing keys are in "Translation gaps (M12)"):

| Key | Languages without it | What panel-ui shows | Why |
| --- | --- | --- | --- |
| `components.charging_limits` | `de`, `it` | English labels (`Vehicle limits`, `Shared power`, `Charger max`, `Grid limits`, `Queued`) | `LanguageService.get` merges the language's object over the English one (`providers/language.service.ts` line 163) |
| `components.pin_temp` | `de`, `it`, `nl`, `bg`, `lt` | English `Pin temperature:` | `translateService.setDefaultLang('en')` (line 44). Correction to Q16a, which listed only `de` and `it`: `nl`, `bg`, and `lt` translate the limitation labels but not `pin_temp` |

**Not layout, for the panel-ui team, recorded as M13 and M14 in "Manual findings":**

| Observation | Languages |
| --- | --- |
| Limitation label starts with a lowercase letter, unlike the other labels | `ru` `распределенная мощность` (`shared_power`), `максимальная мощность` (`charger_max`) |
| `Pin temperature` header without the trailing colon the others have | `no`, `da`, `ru`, `sk` |

Uncaptured edge case, from the source: the focused label is drawn with `fillText` at the centre of its segment (`drawPowerLineHeader`, `charging-details-graph.ts` line 1157), with no `maxWidth` and no clamp to the canvas. A touch on the graph focuses any segment (`getCursorPosition`, line 1574) until the popup is opened again. The graph starts at about x 140, so a label on a short first segment is centred near x 140, and any label wider than about 280 px starts left of the screen edge:

| Case | Effect |
| --- | --- |
| The driver touches a short first segment | The first letters of the 8 labels over 280 px are cut, up to about 20 px (`lt` `Automobilis riboja krovimo galią`): `vehicle_limit` `lt`, `lv`, `pl`; `charger_max` `ca`, `pl`, `is`; `grid_limit` `pl`, `lt` |
| A session's only segment in its first minute (below 30 s it is hidden) | The segment centre moves from about x 155 to 170, so the same labels lose a few pixels for about 30 s |
| A short latest segment at the right end of the window | Not measured; a long label centred near the current position may reach the area under the `%` header |

Capturing these needs a segment touch inside the popup and a different history shape; queued as optional Q16f.

### Limitation reasons on the main charging screen (Q16e, 2026-10-20)

Source (panel-ui `states/charging/charging.component.html` line 61, sessmgr `util/mapPowerLimitation.ts`, read on 2026-10-20):

| Question | Answer |
| --- | --- |
| Where is the reason shown? | Only in `app-charging`, the single charging view (also the single view of a dual or triple side). The dual and triple tiles have no limitation text. All 5 reasons are in the DOM; the one that does not match `session.powerLimitation` has `.hidden` |
| When? | `ShowPowerLimitation` on, a `powerLimitation`, and 30 s after `chargingStartTime`; screenshot mode skips the 30 s wait |
| Layout | `.right-container` is 225 px wide at x 748; the label is 25 px bold, line height 1.1, centred under its icon. `.mobile-link` (QR and hint) is absolutely placed at screen y 230 and does not move |
| Which reasons does sessmgr publish? | `Vehicle` (PMC `NONE`), `Charger`, `Grid` (`FUSE`), `Shared`, from `ccsSession.ts` and `chademoSession.ts`. `Queue` is in the `CombinedState` type and the panel-ui template, but nothing in `charger-node-mono` publishes it, so it is synthetic only |

Implementation:

| Part | Where | What it does |
| --- | --- | --- |
| `powerLimitation` connector field | `configureChargingState` in `src/scenario.js` | Sets `session.powerLimitation` of the connector's charging session |
| Validation | `src/index.js` (`npm run check`) | One of the 5 panel-ui values, on a connector with a `chargingPowerKw` that is not AC (sessmgr's `acSession.ts` sets no limitation) |
| Scenarios | `scenarios.json` | `single-charging-limit-shared`, `-charger`, `-grid`, `-queue`: `baseState: "single-charging"` with the same connector plus `powerLimitation`, so no `FIXTURE_FILES` entries. `Queue` charges at 0 kW (shown as `0.0 kW`), as the popup's `Queue` segment; the others keep 38 kW. `Vehicle` stays covered by `single-charging` (the fixture's value) |
| Test | `test/scenario.test.js` | Each limit scenario publishes the same topics as `single-charging` and the same session except `powerLimitation` (and the power fields for `Queue`); 91 tests |

Run: `npm run analyze:matrix -- --scenario <name>` for the 4 scenarios, 100 captures, 12 minutes, every capture exit 0.

| Scenario | Findings | New compared with `single-charging` |
| --- | --- | --- |
| `single-charging-limit-shared` | 12 | None; D5 (`lt` `Vehicle limits` under the QR) is gone because `lt` `Galios pasidalinimas` has 2 lines |
| `single-charging-limit-charger` | 15 | `pl` `Ładowanie z maksymalną mocą`, `is` `Hámarksafl hleðslustöðvar náð`, `sk` `Maximálna kapacita nabíjačky`: third line under the QR SVG; D5 gone |
| `single-charging-limit-grid` | 13 | `lt` `Pasiektas elektros tinklo limitas`: third line under the QR SVG, replacing D5 |
| `single-charging-limit-queue` | 12 | None; D5 gone |

The other 48 findings are the `single-charging` findings repeated unchanged: D4 (`lt` mobile-QR hint behind the button image), D13 (`hu` heading on the details button), and D16 (mobile-QR hint 3rd line, 9 languages). The `minor-overflow` counts ignored by rule differ from `single-charging` in some languages because the label text differs. Findings in total: 636 + 52 = 688.

Visual review (crop sheets of x 730 to 1024, y 100 to 262, all 25 languages per reason) and label measurements, including `single-charging` for `Vehicle`:

| Reason | Lines (1 / 2 / 3) | Third line under the QR | Wider than the 225 px column |
| --- | --- | --- | --- |
| `Vehicle` | 13 / 11 / 1 | `lt` (D5) | `no` `Kjøretøybegrensninger` (x 719 to 1004), `se`, `da` |
| `Shared` | 15 / 10 / 0 | None | None |
| `Charger` | 11 / 11 / 3 | `pl`, `is`, `sk` | None |
| `Grid` | 12 / 12 / 1 | `lt` | `da` `Netværksbegrænset` (x 735 to 988), `no`, `se` |
| `Queue` | 24 / 1 / 0 | None | None |

| Observation | Verdict |
| --- | --- |
| A two-line label ends at y 224, 6 px above the QR; every third line runs under the QR SVG at y 230 and is hidden except the letters left of the QR (`mo`, `ná`, `na`, `lim`) | 4 new findings, the same class as D5: real, text hidden. Cause: the label has no height limit or shrink rule, and `.mobile-link` is absolutely placed. Without the mobile QR (cloud offline or mobile link off) the third line would be on empty white |
| A single long word is wider than the column and is centred over it, up to 29 px past each side, on empty white | Not a finding: no contact and no clipping; the detector correctly reports nothing (the centred text box grows with the word) |
| `de` and `it` show the English labels | Known translation gap (`components.charging_limits`, see Q16d) |
| The `Queue` screen shows `0.0 kW` with one decimal | Panel-ui formats DC power below 10 kW with one decimal; not a layout issue |

### Limitation labels at the graph edges (Q16f, 2026-10-21)

Before the captures, on the user's request (2026-10-21), canvas text became measurable, so a cut label is flagged rather than found only by eye:

| Part | Where | What it does |
| --- | --- | --- |
| Canvas text recorder | `installCanvasTextRecorder` in `src/layout.js`, installed by `screenshot.js` with `evaluateOnNewDocument` | Wraps `fillText` and keeps, per canvas, each text of its latest drawing with its ink box (`measureText` under the current transform). A full-canvas `clearRect` starts a new list; a `drawImage` copy carries the source canvas's texts to the target, scaled and limited to the copied area, and a `copy` composite operation first empties the target's list (panel-ui draws on an offscreen canvas and copies it this way) |
| `canvas-text-clipping` finding | `measureLayout` | Lists every recorded text of a visible canvas as a `canvas-text` element and reports one whose ink runs more than 1 px past the canvas, an ancestor's `overflow` clip box, or the screen, with the px cut per edge. The Markdown says, for example, `(14 px cut at the left)`. Contacts of canvas text with other text or images are still reviewed by eye |
| `popup.touchSegment` | `scenarios.json`, `touchGraphSegment` in `src/screenshot.js` | After the popup opens, touches the middle of that segment's limitation bar (canvas `mousedown`, `getCursorPosition`), retries up to 3 times, and fails unless `focusedPowerLimitationIndex` is that segment; the focus is checked again after the capture. `npm run check` requires the index of a `chargingHistory` segment |

Scenarios, all on `baseState: "single-charging"` with `matrixLanguages` set to `en` plus the languages whose label is wider than 280 px (Q16d):

| Scenario | History | Focused segment | Languages |
| --- | --- | --- | --- |
| `popup-charging-details-edge-first-vehicle` | 1 min `Vehicle`, then 23 min `Charger` | First, by a touch | `en`, `lt`, `lv`, `pl` |
| `popup-charging-details-edge-first-charger` | 1 min `Charger`, then 23 min `Shared` | First, by a touch | `en`, `ca`, `pl`, `is` |
| `popup-charging-details-edge-first-grid` | 1 min `Grid`, then 23 min `Charger` | First, by a touch | `en`, `pl`, `lt` |
| `popup-charging-details-edge-latest-vehicle` | 29 min `Charger`, then 1 min `Vehicle` | Latest, the default | `en`, `lt`, `lv`, `pl` |
| `popup-charging-details-edge-latest-charger` | 29 min `Shared`, then 1 min `Charger` | Latest | `en`, `ca`, `pl`, `is` |
| `popup-charging-details-edge-latest-grid` | 29 min `Charger`, then 1 min `Grid` | Latest | `en`, `pl`, `lt` |

Results, 22 captures, about 50 s each:

| Edge | Label position | Findings |
| --- | --- | --- |
| Short first segment, touched | Centred at x 148. `Vehicle limits`, `Charger max`, and `Grid limits` in `en` start at x 81 or later | 8 new `canvas-text-clipping`, one per wide label, all at the left screen edge: `vehicle_limit` `lt` 14 px (`Automobilis` shows as `utomobilis`), `lv` 8, `pl` 6; `charger_max` `ca` 11, `pl` 10, `is` 7; `grid_limit` `pl` 12, `lt` 11. Each loses its first letter or part of it. The Q16d estimate (up to about 20 px) was close; the largest cut is 14 px |
| Short latest segment, at the right end of a 30-minute window | Centred at x 754; the widest label (`lt` `Automobilis riboja krovimo galią`) runs from x 592 to 916 | 0. The label ends under the `%` header (x 876 to 910, y 57 to 85), 2 px below it, and clear of the battery outline (checked by eye). Not a finding: no contact, no cut |

Verdict: the 8 findings are real, truncated or clipped. The cause is the one Q16d read from the source: `drawPowerLineHeader` centres the label on its segment with no `maxWidth` and no clamp to the canvas. A driver sees it after touching a short first segment, and the label stays there until the popup is opened again. The `kW` header above the label (y 66 to 85) is not reached. The first case in the Q16d table, about 30 s during a session's first minute, was not captured: it needs a capture inside the first minute, and the cut is smaller than in these 8.

Capture problems found and fixed during the step. Both are in panel-ui's timing, and the capture now checks for both:

| Problem | Cause (panel-ui source) | Capture change |
| --- | --- | --- |
| The first runs of the latest-segment scenarios focused the long first segment, and one `ca` run focused segment 1 before the test touch | The battery opens the popup on `touchstart` (`battery.component.html` line 8) without `preventDefault`, so Chrome sends a `mousedown` when the touch ends, and that lands on the open popup's canvas at the battery position (about x 512, y 383). Puppeteer's `tap` ends the touch at once; panel-ui's 1 s touch block (`.screen-overlay`) is raised only when its own `SHOW_CHARGING_GRAPH` input returns over MQTT, so it was not up yet. A 100 ms hold was not always enough (`lv`) | Every popup touch is held until `.screen-overlay` is up (at most 1 s, with a warning otherwise). A history capture fails unless the graph opens with the default focus (`focusedPowerLimitationIndex` -1) |
| 3 of 10 latest-segment captures drew the label in English (`lv` and `pl` `Vehicle limits`, `pl` `Charger max`) | `ChargingDetailsGraph.update` requests `components.charging_limits` asynchronously and draws at once with the previous result (line 476); while the popup is closed the component does not update the graph (`ngOnChanges`, line 137), so the first drawing after opening uses translations from an update before the language selection | Every history capture waits until the focused label is drawn in the graph's current translation; it took 2 to 341 ms, one state republication |

Effect on earlier steps: the Q16b to Q16d limit scenarios have two 12-minute segments, and the battery position (x 512) is on the latest segment, so the stray `mousedown` focused the segment that is focused by default and the drawing was the same. Q16d reviewed all their labels in translation. Reruns with the final code of `popup-charging-details`, `-limit-vehicle`, and `-dual` in `en` and `-limit-vehicle` in `pl` left their findings files unchanged. The other 147 earlier `ChargingDetails` captures were not rerun with `canvas-text-clipping`. Their only translated canvas text is the label on the latest segment, which Q16d measured clear of the edges (centred at about x 512, at most 324 px wide). No other panel-ui screen has a canvas, so no other findings can change.

**Not layout, for the panel-ui team, recorded as M15 and M16 in "Manual findings":**

| Observation | Effect on a real panel (from the source, not seen on hardware) |
| --- | --- |
| The first drawing of the graph after it opens can use an earlier language's labels | After a language change the label can be in the previous language until the next state update redraws the graph |
| A battery touch released before the `SHOW_CHARGING_GRAPH` input returns focuses the segment under the finger | The popup can open with a past segment focused instead of the current one |

Checks: `npm test` 93 tests (the recorder on an offscreen copy with two redraws and a cut on two edges, the Markdown wording, and the history steps of the 6 new scenarios); `npm run check` passes and rejects a `touchSegment` outside the history. Findings in total: 696.

### Info, settings, and language popups (Q17, 2026-10-22)

Source: `charger-node-mono/projects/services/panel/src/app/panel/components` (`info-box`, `settings-box`, `language-menu`) and `projects/packages/charger-config/src/locales.ts`, read on 2026-10-22.

| Popup | Translated text | Other content | Opened, and checked open by |
| --- | --- | --- | --- |
| `Info` | Heading `components.info.charger` (smaller font from 35 characters), `components.info.title`, `.auth`, and one line per authentication method | Operator `InfoText`, QR link, footer serial and version, 4 icon-only buttons | `INFO`; `app-info-box.open` |
| `Settings` | `settings.power_supply_fuse` and `settings.screen_brightness`, both upper case at 30 px | `PmcCtrlr.MaximumInputCurrent` (`63A` at 120 px), `ScreenBrightness`, and an optional row of operator labels from `PmcCtrlr.MaximumInputPowerChoices` | `SETTINGS`; `app-settings-box .settings-box`. The component has no `.open` class; it is rendered with `*ngIf` |
| `LanguageMenu` | Heading `languages.choose_language` | Native language names from `PANEL_LOCALES`, not translated, 40 px (30 px above 13 characters); pages of 8 with a page number and up and down buttons | `LANGUAGE_MENU`; `app-language-menu.open` |

Decisions:

| Question | Decision | Why |
| --- | --- | --- |
| Which languages does the language menu offer? | All 25 (`AvailableUiLanguages` in the scenario's `displayController`) | `PANEL_LOCALES` has exactly our 25 languages, so 4 pages (8, 8, 8, 1) is the most a station can show. The fixture offers only `en,fi,se` plus the capture language: one page |
| Does `selectLanguage()` still find the capture language? | Yes, without turning a page | `update()` in `language-menu.component.ts` puts `DefaultUiLanguage` first on page 1, and every scenario sets it to the capture language |
| What do pages 2 to 4 need? | `en` only, `popup.page` 2, 3, and 4 | Their only translated text is the same heading as page 1. In `en` the 4 pages hold every native name once; in another language the names shift by one place, because that language moves to the front |
| Fuse choices in the settings popup? | Not rendered; the recorded `PmcCtrlr` (`MaximumInputCurrent` 63, `MaximumInputPowerChoices` `[]`) is kept | The choices are `[]` in every fixture, in `defaults.ts`, and in the configuration fixtures, and the maintenance tool hides `PmcCtrlr`. There is no source for realistic labels, and the labels are operator text, not translations |

Implementation: `popup.page` (`showLanguageMenuPage` in `src/screenshot.js`) touches `.next-page` until `.current-page-number` shows the page, and fails if the page changes during the capture. `npm run check` accepts it only with the `LANGUAGE_MENU` action, from page 2, and with `matrixLanguages`. The element touch of `openPopup` became the shared `touchElement`. New scenarios, all on `baseState: "single-ready"`: `popup-settings`, `popup-language-menu`, and `popup-language-menu-page-2` to `-4`. 2 new tests: every language-menu scenario publishes all 25 languages with the capture language as `DefaultUiLanguage`, and the settings scenario keeps the recorded `PmcCtrlr` with `SettingsEnabled`. 95 tests.

Results: 78 captures (`popup-info`, `popup-settings`, and `popup-language-menu` in 25 languages, 6 minutes for the 75; the 3 pages in `en`), all exit 0, no retries. The two tap popups `popup-charging-details` `en` and `popup-charging-details-edge-first-vehicle` `lt` were rerun after the `touchElement` change; their findings did not change.

| Scenario | Findings | Classification |
| --- | --- | --- |
| `popup-info` | 26: `text-covered` in all 25 languages, plus `text-overflow` in `lv` | The serial line under the regulatory button's box is the Q15c finding, independent of language (truncated or clipped). `lv`: the bold heading wraps to 2 lines, and its descenders end 2 px into the auth line's box; the lines are tight but readable (cosmetic). The tallest content is `hu` (heading, auth text, and the mobile line on 2 lines each), ending at y 461, 14 px above the buttons (y 475); a longer operator `InfoText` would close that gap, but that is operator content |
| `popup-settings` | 0 in 25 languages | Every fuse label fits on one line: widest `de` `SICHERUNG DER SPANNUNGSVERSORGUNG:`, 651 px (x 186 to 837), then `fr` 630 and `es` 626 |
| `popup-language-menu` | 0 in 25 languages | Every heading fits (widest `fr` `Choisir votre langue`, 398 px), and the capture language is first on page 1 in every language (reviewed on a contact sheet) |
| `popup-language-menu-page-2`, `-3` | 1 each, `en` | `text-icon-intersection`: the page number `2/` or `3/` touches the soft shadow of the page-up button (max alpha 1/255), not visible. On page 1 that button is hidden |
| `popup-language-menu-page-4` | 0, `en` | Only `български`, left in the first slot, because the list is a left-aligned row wrap from 5 languages up |

The widest names fit inside their button's 29 px padding (310 − 2 × 29 = 252 px): `Slovenščina` 232 px and `Nederlands` 227 px at 40 px, `Lëtzebuergesch` 231 px at 30 px.

**Missing translations, shown in English (found by review, not by the detector; recorded in M12, see "Translation gaps (M12)"):** `settings.screen_brightness` in `bg`, `de`, `it`, `lt`, `nl`; `languages.choose_language` in `de`, `it`, `lt`, `nl`; `components.info.emv` in `de`, `it`, `lt`, `nl`.

**Not layout, for the panel-ui team: two wrong native language names in `locales.ts`, recorded as M10 and M11 in "Manual findings":**

| # | Observation | Effect |
| --- | --- | --- |
| M10 | **The Catalan native name is `Catalá` (acute accent); Catalan writes `Català`** | **Shown misspelled in every language menu** |
| M11 | **The Russian native name `Pусский` starts with a Latin `P` (U+0050), not the Cyrillic `Р` (U+0420)** | **It looks right, but it sorts under the Latin P (page 3 between `Polski` and `Română`), not after the Latin names** |

Findings in total: 723 (696 plus 25 `popup-info` and 2 language-menu pages).

### Pricing, history, and system information popups (Q18, 2026-10-22)

Source: `charger-node-mono/projects/services/panel/src/app` (`panel/components/pricing-menu`, `log-box`, `system-information`; `providers/tariffs.service.ts`, `charger-state.ts`, `system-information.service.ts`) and `ncm/src/controllers/sessionHistory.ts`, read on 2026-10-22.

| Popup | Translated text | Other content | Data it reads | Opened, and checked open by |
| --- | --- | --- | --- | --- |
| `PricingMenu` | `payment.pricing` (title after the currency), `these_prices_are_valid_until` (with `end_date_time` as `HH:mm dd.MM.yyyy`), `startup_fee`, `charged_energy`, `charging_time`, `parking_time`, `components.pricing.first_parking` and `second_parking`, `all_prices_includes_vat` (VAT of the first component) | Prices formatted by the currency's locale (`EUR` as `de_DE`: `2,51 €`), not the panel language | Retained `kempower/config/tariffs` (first tariff), `TariffCostCtrlr` | `PRICING_MENU`; `app-pricing-menu.open` |
| `HistoryLog` | `components.history.title` and the 5 column headers | Newest 15 entries: number, `dd.MM HH:mm`, SoC `start → end %`, `+ x.x kWh`, `min`, `kW`; a line joins entries of one parent session | `observe` on `kempower/<sat>/+/session/history/+`, kept by topic in a service-level map | `HISTORY_LOG`; `app-log-box .log-box` (rendered with `*ngIf`) |
| `SysInfoMenu` | None: the title, tabs, headers, and status lines are English literals (`// TODO translate`) | Cabinets: one cabinet per PMC address range with its channels; Connectors: usage counters; Inventory: devices with metrics, and a `SCAN` soft button | Retained `kempower/inventory`, `inventory/lastModified`, `pmc/runtime_status`, `+/0/sysmetrics`, `config/+/+/counters`, `+/+/session`, all subscribed at panel start | `SYS_INFO`, then a touch on the tab button; `app-system-information` and the tab's `.focused-tab` |

Decisions:

| Question | Decision | Why |
| --- | --- | --- |
| Which tariff? | New scenario field `tariff`: a complete OCPI tariff, published instead of the fixture's; `FLAT` 2.00, `ENERGY` 0.55 per kWh, `TIME` 0.10 and `PARKING_TIME` 0.50 per minute, VAT 25.5 %, `end_date_time` 2026-12-31 | Every price component and every translated line of the popup is shown. The fixture tariff has only a time price |
| What is the "time-period variant" of the Q15 plan? | `popup-pricing-parking-periods`: two `PARKING_TIME` elements, `min_duration` 0 to `max_duration` 3600 and from 3600 | `pricing-menu.component.ts` formats the double-slot parking strings (`First 1h, …` / `Beyond 1h, …`) only when the second period starts where the first, from 0, ends; it is the only time-dependent text in the popup |
| Currency button and flags | New field `tariffCostController`, merged into `TariffCostCtrlr` like `displayController`; `ShowTariffsInPanel: true` | The station configuration that offers the pricing popup to drivers |
| How do the history entries reach the popup? | New field `sessionHistory`: 20 ncm-shaped entries, published not retained on `kempower/1/0/session/history/0` to `19` once the popup is open, repeated every 500 ms until `app-log-box`'s `history` holds exactly the newest 15 synthetic session ids | The popup subscribes only while open, so retained entries are not needed. ncm uses 20 slots on connector 0 (`LOG_LENGTH`), and panel-ui keys entries by topic: publishing all 20 slots replaces any retained entries a real stack left (the local broker held 20 from 2022 to 2026-10-05). Nothing is left on the broker |
| History content | 20 entries over 9 days: a split session (two entries, one parent), an AC session without SoC (sessmgr `acSession.ts` publishes none), a 0 kWh session, an MCS truck session `+ 1,234.5 kWh` at `1,200 kW`, and a 1,045 min session | The widest value of every column; 5 entries are older than the 15 shown |
| Dates | New field `timezone`: `Europe/Helsinki` for the 3 scenarios that show a date (`page.emulateTimezone`) | Panel-ui formats dates in the browser's time zone, so the captures would otherwise depend on the host |
| `SysInfoMenu` data | New field `systemInformation` naming `system-information.json`: a trolley inventory, the PMC runtime status of evsim `runtimeStatus.ts`, trolley sysmetrics (fields of the local single stack's real payload), and usage counters of connector 2; plus the scenario's session on `kempower/1/2/session`. The inventory scan time is set 2 days before publication | Panel-ui combines inventory, runtime status, metrics, structure, and sessions before it renders any tab. The fixture is the trolley `T500P40C5CS` with PMC addresses 2 and 3, the same as evsim's. No recorded inventory exists, so the inventory and counters are synthetic, built from `StationInventoryEntry` and `ConnectorCounters` |
| Leftover retained station data (user decision, 2026-10-22) | Before a `SysInfoMenu` capture, clear every retained topic under the 6 filters (`SYSTEM_INFORMATION_TOPIC_FILTERS`) that the scenario does not publish; publish the scenario's data retained; clear it after the capture. `node src/fullstack.js backup` and `restore` now also cover `kempower/inventory`, `inventory/lastModified`, and `pmc/runtime_status`, but not sessions and sysmetrics: sessmgr republishes those on a running stack, and restoring an old copy would replace its live state (found in the Q18 code review). Do not run the system information scenarios against a running stack | The popup lists every station on the broker. The local broker held sessions of satellites 0 to 5, counters of 6 satellites, and a runtime status from earlier stacks; the first capture cleared 20 topics. This replaces the Q15b decision "Not cleared" for these topics. The leftovers are saved in the session folder (`sysinfo-leftovers-2026-10-22.json`), and a `backup` and `restore` round trip of the retained topics was checked |
| `SysInfoMenu` languages and tabs | `en` only (`matrixLanguages`), one scenario per tab: `popup-system-information` (Cabinets, the default), `-connectors`, `-inventory`, with the new `popup.tab` | Not translated; the detail views opened by a row touch are not captured |

Detector change: `text-clipping` now skips text that its ancestors' clip box hides completely. In `popup-history` `en`, the 13th row lies below the 400 px scroll area `.entries` (`overflow-y: scroll`) and crosses the screen bottom, so all 8 of its texts were reported as cut by the screen edge; rows that the scroll area hides inside the screen were not. All 101 `text-clipping` findings in the 1259 saved reports were checked: none was on fully hidden text, so no other findings file changes and no rerun is needed. New test: rows of a scroll list are not reported, text cut by the screen still is (fails without the change).

Implementation: `src/scenario.js` (`tariff`, `tariffCostController`, `sessionHistory` with `phase: 'sessionHistory'`, `systemInformation` with `clearAfterCapture`), `src/screenshot.js` (`publishSessionHistory`, `showSystemInformationTab`, `clearForeignSystemInformation`, the `finally` clearing, `timezone`), `src/mqtt.js` (`readRetainedMessages`, shared with `src/fullstack.js`), and `npm run check` rules for each field. 4 new tests (pricing tariff, history slots, system information data, scroll list); 99 tests.

Results: 78 captures, all exit 0: `popup-pricing`, `popup-pricing-parking-periods`, and `popup-history` in 25 languages (75 in 7 minutes), and the 3 system information tabs in `en`. 8 findings.

| Scenario | Findings | Classification |
| --- | --- | --- |
| `popup-pricing`, `-parking-periods` | 1 each, `sk` | `text-overflow`: the shortened `sk` valid-until line `Ceny platné do...` overflows its box by 2 px, and its descenders reach 4 px below the top of the `Štartovací poplatok` label's ink; the glyphs stay apart and readable (cosmetic, D32). In the other languages the vertical gap between the two lines' ink is 2 to 10 px |
| `popup-history` | 6: `fi` `bg` `pl` `hu` `et` `hr` | `text-overflow`: the `Max power` header has `max-width: 125px` and overflows it by 6 to 22 px; the scroll area `.entries` (`overflow-x: hidden`) cuts it at its right edge. `bg` `Максималн(а)` and `et` `Maksimaaln(e)` lose their last letter (15 px), `pl` `Maksymalna` half of it (8 px): truncated (D29). `hu` (2.7 px) and `hr` (1.7 px) lose a glyph edge: cosmetic (D30). `fi` (0.2 px): not visible (D31) |
| `popup-system-information`, `-connectors`, `-inventory` | 0, `en` | Cabinets shows `Main cabinet` with channels `1A` and `1B`; Connectors one row (`40d 0h`, `123,457` kWh, `4321` sessions); Inventory `Inventory last scanned 2 days ago` and one `TROLLEY` row |

Review of the 75 translated captures on contact sheets (the detector does not report these; recorded as M17 to M24 in "Manual findings"):

| Observation | Languages |
| --- | --- |
| **Parking-period row: the label and the right-aligned 2-line value are in a flex row with no gap, and the value is as wide as its longest line, so a label line ends where a value line begins: `PysäköintiaikaEnsimmäiset`, `parkingAu-delà`, `parkowaniaBeyond`** (M23) | `fi` `fr` `pl` `ca` `sk` `ru` `lv` `sl` |
| **`lt` shows the raw placeholder: `Šios kainos galioja iki {{data}}` (the key's parameter is `{{date}}`)** (M18) | `lt` |
| **`sk` strings have no placeholders: `Ceny platné do...` (no date) and `Všetky ceny vrátane DPH` (no VAT percentage)** (M17) | `sk` |
| `no` VAT line `Alle priser inkl. 25.5MVA`: the string `inkl. {{percentage}}MVA` lacks `% ` (M19) | `no` |
| `bg` `payment.charging_time` `Време зазареждане`: `за зареждане` written as one word (M20) | `bg` |
| `fi` history `Energy` column is titled `Teho` (power), next to `Huipputeho` (peak power) (M21) | `fi` |
| The AC session row shows a bare `→ %`: the template prints `startSoC` and `endSoC` without a check (M22) | All |
| **`ru`: the long `Энергопотребление` and `Продолжительность` headers widen their columns, so the date column wraps (`21.10` / `18:42`); every row is twice as tall and only 4 of the 15 rows show before scrolling (8 in `en`)** (M24) | `ru` |
| The history list shows 8 to 9 rows and cuts the next one in half at the scroll area's edge; no scroll bar is drawn. The cut row is the only hint that more entries exist | All (design note, not a finding) |

**Missing translations, shown in English (recorded in "Translation gaps (M12)"):** `payment.pricing`, `startup_fee`, `charged_energy`, `charging_time`, `all_prices_includes_vat`, and `these_prices_are_valid_until` in `de` and `it`; `payment.parking_time` in `de` `it` `es` `nl` `bg` `lt` `ro` `hu`; `components.pricing.first_parking` and `second_parking` in 18 languages. Every history key is translated.

Findings in total: 731 (723 plus 2 pricing and 6 history).

### Regulatory popup (Q19, 2026-10-23)

Scenario: `popup-regulatory` (Q15b) unchanged: `single-ready` with `energyCounterWh` 99,999,999,999.9 Wh on connector 2, opened by the input action `REGULATORY`. Run with `npm run analyze:matrix -- --scenario popup-regulatory`: 25 captures, all exit 0, `app-regulatory.open` verified open for the whole capture in each (98 to 112 ms).

| Text | Source | Translated | Widest |
| --- | --- | --- | --- |
| `Regulatory` title | Hard-coded in `regulatory.component.ts` | No (known since Q15) | Same in every language |
| `Connector 2 total energy: 99,999,999.9999 kWh` | `regulatory.total_energy` plus `energyWh \| number: '1.4-4'` | Only `fi`, `lv`, `sl`, `hr`, `cs`; the other 19 show English | `lv` `Savienotāja 2 kopējā enerģija: …`, 762 px, x 64 to 826 |
| Footer `CHARGERSERIAL / SAT_SERIAL`, `v.1.7.4` | Screenshot-mode placeholders | No | Same in every language |

How the widest line fits, `lv`:

| Question | Work | Result |
| --- | --- | --- |
| Where does the line end? | Left edge 64 px + width 762 px = 826 px | x 826 |
| How much room is left to the screen edge? | 1024 − 826 = 198 px | 198 px free |
| How much longer than `en`? | 762 − 694 = 68 px | `en` ends at x 758 |

Results:

| Scenario | Findings | Ignored by rule | Classification |
| --- | --- | --- | --- |
| `popup-regulatory` | 0 in all 25 languages | 2 `minor-overflow` and 1 `allowed-image-pair` in every language | The minor overflows are the title (4 px) and the energy line (2 px) ink past their line boxes vertically, touching nothing; the image pair is the back icon on its soft button. `en` and `lv` checked visually: clean |

Translation: `regulatory.total_energy` is shown in English in 19 languages, recorded in the first table of "Translation gaps (M12)". `fr` had no English text in any earlier capture, so M12 now covers 19 languages.

Design note, not a finding: the number is `99,999,999.9999` in every language. Panel-ui provides `LOCALE_ID` as `en_EN` (`app.module.ts` line 137), so every `number` pipe uses the English grouping and decimal separators; `lv`, `fi`, and `de` would write `99 999 999,9999` or `99.999.999,9999`. Prices are different: they use the currency's locale (Q18).

Findings in total: 731 (unchanged).

### Time-based transitions (Q20a, 2026-10-23)

Source: every `setTimeout`, `setInterval`, `timer`, `interval`, `delay`, and `debounceTime` in `charger-node-mono/projects/services/panel/src/app` (commit `c848354ac`), plus the sessmgr publishers of the time fields. Paths are relative to the panel `app` folder.

Transitions that show a layout not captured yet:

| Transition | Source | Trigger | What appears | Translated | Capture plan |
| --- | --- | --- | --- | --- | --- |
| SLAC notice `slac_retry` | `states/active/active.component.ts` line 401, `SLAC_NOTICE_TIMEOUT_MS = 20 s` | `chargingState: CableDetected` and `slacBeginTimestamp` at least 20 s ago; checked every 1 s | `.slacRetryNotice` line (20 px) `Waiting for vehicle... Retrying soon.` under `Hold the plug steady` | Yes, `components.slac_retry` | Base `single-cable-detected` plus a `slacBeginTimestamp` in the past. Any fixed past timestamp works, because the panel compares it with its own clock |
| SLAC notice `slac_retrying` | Same | `disabledReason: SLAC_RETRY`, or `slacAttemptFailedCounter` at least 1, before the 20 s | Same line, `Attempting to restart communication...` | Yes, `components.slac_retrying` | Base `single-cable-detected` plus `disabledReason: SLAC_RETRY` |
| Authentication countdown | `states/active/active.component.html` line 158, `.auth-timer` in `active.component.scss` line 146 | `session.mustAuthorizeBeforeTime`; sessmgr `authorization.ts` line 537 sets it to now + `AuthCtrlr.AuthorizationTimeOut` when a session starts unauthorized, for CCS only when the timeout is above 0. The recorded fixtures have 180 s; our prompts set 0 (step 4), so the clock never rendered | `m:ss`, bold 50 px, absolute at y 423, right-aligned in 100 px at x 179, or at x 5 (`.left-side`) for the `rfid`+`emv`, `mobile`+`rfid`, and `mobile`+`emv` sets; visible while at most `AuthorizationTimeOut` seconds are left | Digits only; the prompt text and images around it are translated | All 8 prompt method sets with `AuthorizationTimeOut: 180` and `mustAuthorizeBeforeTime` relative to the capture clock |
| Connect-cable countdown | `states/active/active.component.html` line 36, `app-timeout-clock` in `active.component.scss` line 210 | `showConnectCable` (authorized, cable not plugged in) and `session.mustConnectCableBeforeTime`; sessmgr `authorization.ts` line 658 sets it to now + `TxCtrlr.EVConnectionTimeOut` (180 s in the fixtures, 120 s for ETL) after authorization without a cable | `m:ss`, absolute at y 310, centred, 180 px wide; shown only in the last 60 s | Digits only; `Connect the cable` heading translated | New auth-first base state (authorized, cable not plugged in, no `CableDetected`), then a variant with `mustConnectCableBeforeTime` 59 s ahead of the capture clock |
| Authorize-to-stop `WrongAuthorizationToken` | `panel/panel.component.ts` line 134 | Authorization event on `kempower/<sat>/0/authorizationevent` while the connector is charging | `notif_image_user_invalid.png` and `same_identifier_to_stop_charging`; hidden after 4 s | Yes | Base `single-auth-to-stop-rfid`; publish the event after language selection and capture within 4 s |
| Authorize-to-stop `AuthorizationRefreshed` | Same | Same, with `authorizationValidUntil` | `notif_image_user_ok.png` and `authorized_to_stop_charging`, until `authorizationValidUntil` | Yes | Same, with `authorizationValidUntil` far ahead |
| Authorize-to-stop `AuthorizedAndStopping` | Same | Same | `instructions.authenticated` heading, `notif_image_user_ok.png`, and `components.auth.stopping`; no timer | Yes | Same |

Transitions with no new layout, or covered by another step:

| Transition | Source | Why no Q20 capture |
| --- | --- | --- |
| Popup expiry: 25 s, `ChargingDetails` 60 s, `SysInfoMenu` 120 s | `app.component.ts` line 1220 | Closes to the page below, already captured |
| Focus timeout: 20 s, ended page 30 s, EMV ready page 60 s | `utils/checkFocusTimeout.ts` | Returns to the main view (single ready, dual or triple overview), already captured |
| Dimming 5 s before a popup or focus timeout | `providers/screen-brightness.service.ts` line 79 | Publishes `kempower/<sat>/0/screen/brightness/request/dim` for the display hardware; no DOM change |
| Language reset after 60 s idle on the main page | `app.component.ts` line 317 | Same page in the default language |
| Ready to charging delayed by 1 s | `providers/navigation.service.ts` line 58 | The ready page stays 1 s longer; the `Authenticated` overlay is captured (`single-auth-authenticated`) |
| `auth-steps` overlays, 2 s and 30 s fallback | `auth-steps/auth-steps.component.ts` line 123 | Captured in step 5c |
| Simple notifications, 5 s and 10 s | `app.component.ts` line 925 | Never rendered (panel bug); Q32 |
| Reauthorization notice 8 s | `panel/panel.component.ts` line 124 | Display messages; Q35 (inventoried in Q21) |
| Display message countdown | `display-message-dialog/display-message.component.ts` line 113 | Q35 (inventoried in Q21) |
| Boot grace 35 s, then maintenance or initializing | `app.component.ts` line 730 | Skipped in screenshot mode; Q24 and Q25 |
| Screensaver after `DisplayCtrlr.ScreensaverTimeS` (30 s) | `app.component.ts` line 1361 | Needs a playlist `screensaver` image; Q28 |
| Ad after 2 min idle | `app.component.ts` line 1263 | Dead code: `app.component.html` binds `[adMode]="false"` on every panel |
| Ended page `charging ended N minutes ago` | `states/ended/ended.component.ts` line 290 | `endedString` is computed but no template renders it |
| Power limitation hidden for the first 30 s of charging | `states/charging/charging.component.ts` line 19 | Forced off in screenshot mode; the hidden variant is the layout without a limitation, already captured |
| Energy interpolation, 2 s (AC 15 s) | `charging-stats/charging-stats.component.ts` line 179 | The first value is set at once; our publications repeat the same value |
| Graph sampling every 5 s | `providers/connector-state.ts` line 256 | Q16 |
| Demo auto-unplug after 15 s | `panel/components/top-buttons/top-buttons.component.ts` line 141 | Demo mode only; sends evsim commands that lead to captured states |
| MQTT recovery reload after 60 s | `app.component.ts` line 832 | No layout |
| Animations: battery, loading circle, hint arrow, RFID logo | `battery`, `loading-circle`, `hint-arrow`, `please-auth` | Swap image frames inside fixed boxes |

Elapsed charging time is not a timer: the charging and ended pages compute it from the session's own `timestamp` (`states/charging/charging.component.ts` line 116), so it is scenario data.

Open points for Q20b:

| Point | Why it matters | Check |
| --- | --- | --- |
| Times relative to the capture clock | The two countdowns compare a due time with the browser clock; a fixed date shows `0:00` or nothing | Publish `mustAuthorizeBeforeTime` and `mustConnectCableBeforeTime` as an offset from the publication time, so every capture shows about the same value |
| Clock value | `2:59` and `0:59` have the same digit count; a value of 10 minutes or more would be wider | Use 180 s (the fixture value) for authentication and 59 s for the cable |
| Authorize-to-stop notices in screenshot mode | `panel/panel.component.ts` line 186 sets `focused = ForcedPage === 'active'` in screenshot mode, and the event subscription filters on `focused`; the popup itself still shows with `forcedPage=authToStop` | Test in `en` first. If the events are filtered, fall back to setting `authNotice` through `ng.getComponent` (as planned for Q32) |
| Screenshot-mode artefact on the notices | With `forcedPage=authToStop`, `please-auth.component.html` line 14 also draws the `.reading-tag` RFID image next to the notice image | Record as a screenshot-mode artefact; allow-list the image pair (decision 2026-10-23) |
| SLAC notice on the authentication prompts | The prompts also use `chargingState: CableDetected`; whether sessmgr sets `slacBeginTimestamp` before authorization was not checked | Read `ccsSession.ts` line 828 against the cable-first flow; if it does, add the notice to one prompt |
| Auth-first base state fields | No scenario has an authorized session without a cable | Read sessmgr `authorization.ts` line 637 and the CCS session start for the published fields |

Decision (2026-10-23, user): Q20b covers all four groups: the 2 SLAC notices, the countdown on all 8 prompt method sets, the connect-cable countdown with its new auth-first base state, and the 3 authorize-to-stop notices with the reading-tag artefact allow-listed. Q20b captures `en`, Q20c runs 25 languages.

### Time-based transition captures (Q20b, 2026-10-23)

Scenarios, all captured in `en` with `node src/screenshot.js --scenario <name> --language en --analyze`:

| Scenario | Base | Scenario fields | What sessmgr would publish | Verified in the capture |
| --- | --- | --- | --- | --- |
| `single-cable-detected-slac-retry` | `single-cable-detected` | `slacNotice: "retry"` | `slacBeginTimestamp` (ccsSession.ts line 828) long past, counter 0 | `.slacRetryNotice` with progress step 1 |
| `single-cable-detected-slac-retrying` | Same | `slacNotice: "retrying"` | Also `slacAttemptFailedCounter` 1, `slacRetryInProgress`, and the 5 s `SLAC_RETRY` disable: `disabled`, `unavailableReason: ["DISABLED"]`, still `available` (connectorstatus.ts line 215) | Same |
| `single-auth-prompt-<set>-countdown`, 8 sets | `single-auth-prompt-<set>` | `authorizationTimeOut: 180`, `expectedClock: "2:59"` | `AuthorizationTimeOut` 180, `authorizedToPrecharge: true` (authorization.ts line 277: a timeout above 0 lets CCS pre-charge), `mustAuthorizeBeforeTime` 180 s ahead | `.auth-timer` shows `2:59` |
| `single-auth-connect-cable` | New, `dual_ready.json` | `chargingState: "WaitingCablePlugIn"`, `sessionAuthorizationMethod: "RFID_TOKEN"`, `expectedClock: ""` | Token-first session (authorization.ts line 1047): `startReason: "Authorized"`, authorized `RFID_TOKEN`, `stopAvailable`, no cable, no EV; `mustConnectCableBeforeTime` `EVConnectionTimeOut` (180 s) ahead (line 697) | `app-timeout-clock` present and empty (shown only in the last 60 s) |
| `single-auth-connect-cable-countdown` | `single-auth-connect-cable` | `countdownSecondsLeft: 59`, `expectedClock: "0:58"` | Same, 59 s left | Clock shows `0:58` |
| `single-auth-to-stop-rfid-wrong-token` | `single-auth-to-stop-rfid` | `authorizationEvent: "WrongAuthorizationToken"` | Event `{type, kpConId, authorizationMethod}` (authorization-events.ts line 25); stop still waiting | `notif_image_user_invalid.png` visible after the capture |
| `single-auth-to-stop-rfid-refreshed` | Same | `authorizationEvent: "AuthorizationRefreshed"` | Event with `authorizationValidUntil` 10 s ahead and `txId`; `stopWaitingForAuthentication: false` | `notif_image_user_ok.png` without the heading |
| `single-auth-to-stop-rfid-stopping` | Same | `authorizationEvent: "AuthorizedAndStopping"` | Event `{type, kpConId}`; `stopWaitingForAuthentication: false` (chargingstop.ts line 322 clears it first) | Same image with the `Authenticated` heading |

Mechanism:

| Part | Implementation | Why |
| --- | --- | --- |
| Due times | A publication carries `dueTimes` (field path to seconds ahead); `refreshDueTimes` in `src/scenario.js` sets them from the clock, and `src/screenshot.js` calls it at every 500 ms republication | The timer directive counts down from `dueTime` with the browser clock and restarts when it changes, so the clock reads `2:59` or `0:58` in every capture instead of a value that depends on how long the language selection took |
| Clock check | `expectedClock` is compared with the text of `app-active:not(.hidden) app-timeout-clock` before the capture | Proves the countdown is shown (or hidden) as intended |
| Authorization events | Published once after language selection on `kempower/1/0/authorizationevent`; capture as soon as the notice selector matches; verified visible afterwards, with up to 3 attempts (a new event restarts the notice) | Capture took 87 to 488 ms, well inside the 4 s of the wrong-card notice |
| Notice rendering | After the notice appears, `screenShotMode` of the `please-auth` component is set to false through `window.ng` and re-rendered | See the decision below |

Open points of Q20a, answered:

| Point | Answer |
| --- | --- |
| Times relative to the capture clock | Done with `dueTimes`, refreshed at every publication |
| Clock value | `2:59` (authentication) and `0:58` (cable): the published 180 s and 59 s, less the few milliseconds before the timer reads the clock. The connect-cable clock is shown only in the last 60 s, so it always has 3 digits; the authentication clock has 3 digits for any timeout under 10 minutes |
| Authorize-to-stop notices in screenshot mode | Not filtered. `focused = ForcedPage === 'active'` runs in the `PanelComponent` constructor, before Angular sets the `focused` input from `app.component.html` line 40, so `focused` is true on a single station |
| Screenshot-mode artefact on the notices | Larger than expected, and the decision changed; see below |
| SLAC notice on the authentication prompts | Cannot appear: the notice is inside `.charging-progress-container`, which is hidden while `showAuthentication` (`authEnabled && !authorized`) is true, whatever sessmgr publishes |
| Auth-first base state fields | From the token-first new-session patch in authorization.ts (line 1047) and the `mustConnectCableBeforeTime` publisher (line 697); `authorizedToPrecharge` is true because the session is authorized |

Decision (2026-10-23, user), replaces the allow-list part of the Q20a decision: with `forcedPage=authToStop`, `please-auth.component.html` line 14 draws the `.reading-tag` block (user and RFID images) next to every notice image. The two-image row is wider than the 491 px popup (x 266 to 757), so the images reach x 185 and x 802 and land on the charging page behind. In `en` that gave 4 findings for each of the wrong-card and refreshed notices and 5 for the stopping notice: text contacts with `Charging`, `19`, `%`, and `Vehicle limits`, plus an `image-overlap` with `icon_limit_001_car.gif`. An allow-listed image pair would have removed only the last. On a charger a notice replaces the card image (the `*ngIf` needs `!notice` outside screenshot mode), so the captures turn off the component's `screenShotMode` once the notice shows. The notice then renders with the real template, translations, and CSS. Result: 0 findings, and no allow-list entry needed.

STOP button: `app.component.html` line 196 hides STOP while `stopWaitingForAuthentication` is true, and the wrong-card and stopping notices also emit `hideStop`. The refreshed notice says `click stop to proceed`; sessmgr sends it alone only for a card presented without pressing STOP (in the STOP flow it is followed at once by `AuthorizedAndStopping`), so that scenario keeps STOP visible.

Results in `en`:

| Scenario | Findings | Layout |
| --- | --- | --- |
| `single-cable-detected-slac-retry`, `-retrying` | 1 each | The base scenario's progress-bar `image-overlap`, unchanged. The notice is one 27 px line at y 158 to 185 between the heading (bottom 155) and the plug image; `retrying` is the wider, 363 px |
| `single-auth-prompt-*-countdown`, 8 | 0 each | The clock line box is x 216 to 316 for `rfid`, `mobile`, and `emv`, and x 42 to 142 (`.left-side`) for the five sets with two or three methods; y 531 to 599, ink 547 to 584. Ignored entries are the same as the base prompts' |
| `single-auth-connect-cable` | 0 | `Connect cable`, the plug with the authenticated user image; no clock |
| `single-auth-connect-cable-countdown` | 0 | The `0:58` clock, ink x 464 to 600 and y 442 to 494; the plug image's first dark pixel in those rows is at x 624 or further, 24 px away |
| `single-auth-to-stop-rfid-wrong-token` | 0 | `To stop charging, read the same identifier as at the start`, 3 lines, y 304 to 427; the popup ends at y 517 |
| `single-auth-to-stop-rfid-refreshed` | 0 | 2 lines, y 304 to 386; STOP shown |
| `single-auth-to-stop-rfid-stopping` | 0 | `Authenticated` heading (y 40 to 81) and `Stopping` |

Regression: `single-cable-detected`, `single-auth-prompt-rfid-mobile-emv`, and `single-auth-to-stop-rfid` recaptured in `en`, findings unchanged. 104 tests (5 new: due-time refresh, SLAC fields, countdown prompts, connect-cable session, authorization events).

Risk for Q20c: the notices and the SLAC line are the translated parts. The wrong-card notice has 90 px below its third line in `en`; the SLAC line box ends 16 px above the plug image box (y 201), so a second line would reach the image.

Findings in total: 733 (731 plus the 2 inherited progress-bar overlaps).

### Time-based transitions in 25 languages (Q20c, 2026-10-23)

Run: `npm run analyze:matrix -- --scenario <name>` for each of the 15 Q20b scenarios, 375 captures in 39 minutes, all exit 0. Every capture passed its Q20b checks: the `expectedClock` (`2:59`, `0:58`, or no clock) and the visible notice.

| Scenarios | Findings in 25 languages | Classification |
| --- | --- | --- |
| `single-cable-detected-slac-retry`, `-slac-retrying` | 25 each | The base `single-cable-detected` progress-bar `image-overlap` in every language (D17). Identical to the base finding by finding |
| `single-auth-prompt-*-countdown`, 8 | `rfid`, `mobile`, `rfid-mobile`: 0. `emv`, `mobile-emv`, `rfid-mobile-emv`: 18 each. `rfid-emv`, `rfid-emv-terminal`: 19 each | Identical to each base prompt, finding by finding, in every language: D6, D7, D19, and D20. The clock adds none |
| `single-auth-connect-cable`, `-countdown` | `se` 1 each | New, D33: see below |
| `single-auth-to-stop-rfid-wrong-token`, `-refreshed`, `-stopping` | 0 | See the notice table |

Translated parts:

| Text | Lines | Widest or tallest | Room left |
| --- | --- | --- | --- |
| SLAC `retry` line | 1 in every language | `lt` `Laukiamas atsakymas iš automobilio... Kartosime netrukus.`, 552 px, x 236 to 788 | Box stays at y 158 to 185, 16 px above the plug image |
| SLAC `retrying` line | 1 in every language | `fr` `Tentative de redémarrage de la communication...`, 458 px | Same |
| `Connect cable` heading | 1 in every language | `fi` `Kytke latauskaapeli autoon`, 550 px | Box ends at y 155, 46 px above the plug image (y 201) |
| Wrong-card notice | 2 (`no`, `ca`, `is`), 3 (15 languages), 4 (`de`, `nl`, `ru`, `pl`, `sk`, `et`), 5 (`lb`) | `lb` `Fir den Luedevirgang ze stoppen, muss den selwechten Benotzer sech identifizéieren ewéi am Ufank`, ink to y 500 | 17 px to the popup bottom (y 517); a sixth line would not fit |
| Authorized-to-stop notice | 2 to 4 | `bg` and `de`, 4 lines, ink to y 466 | 51 px |
| `Authenticated` heading and `Stopping` | 1 each, except `ru` | `ru` `Аутентификация выполнена` wraps to 2 lines and moves the image and `Остановка` 41 px down, ink to y 426 | 91 px |
| Countdown clocks | Digits only | Same position and width in every language | Unchanged from Q20b |

Every new translated text (`components.slac_retry`, `components.slac_retrying`, the three notices, `Connect cable`) is translated in all 24 languages. The English text in these captures is the known M12 gaps of the base screens (`Hold the plug steady`, `Vehicle limits`, and the EMV prompt labels in `de` and `it`).

D33, `se` connect-cable plug tip:

| Question | Work | Result |
| --- | --- | --- |
| Why only `se`? | `STOPP` starts at x 729 instead of 787 for `STOP`; the button image moves with it to x 629 | The button's white band reaches the plug tip, x 695 to 848, y 498 to 536 |
| What is lost? | `en` and `se` crops compared | About 8 px of the plug tip; 279 of 5438 overlapping pixels contrast |
| Verdict | Same kind as D17, a cut-off image edge | Real, cosmetic |

Translation note, not a layout finding: the `lt` authorized-to-stop notice `Pateikite prieigos kortelę arba spauskite STOP, kad sustabdyti įkrovimą` asks to present the card or press STOP, while the English says the driver is already authorized to stop.

Findings in total: 875 (733 plus 142: 140 repeat their base scenario, 2 are D33).

## Non-popup state evidence

### State inventory (Q21, 2026-10-23)

Source: `charger-node-mono/projects/services/panel/src/app` at commit `c848354ac`, plus the sessmgr and NCM publishers. Panel paths are relative to that folder. "Screenshot mode" says whether the state renders with `screenShotMode=true`, which every capture uses.

| State | Rendered by | Shown when | Published on a charger by | Translated text | Screenshot mode | Minimum publications | Step |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Reservation, ready status | `states.reserved` status in `single-ready`, `dual-ready-layout2`, `triple-ready`, `triple-ready-middle`; `reserved` status in the top connector tab | A valid reservation (`satelliteId`, `id`, `expiryDateTime`) on the connector; checked before `available` in `dual-ready-base.component.ts` line 125 | NCM `controllers/reservation.ts` line 123 on OCPP `ReserveNow`, retained; the connector stays available (`ocpp16j/chargerstatus.ts` line 838) | `states.reserved`, only in `en` and `fi` (M12) | Works | Retained `kempower/config/reservations/<sat>/<connector>/reservation` with `satelliteId`, `connectorId`, `id`, `expiryDateTime`; `ClockCtrlr.TimeZone` for the time; clear the retained topic after the capture | Q22 |
| Reservation note | Supplementary-note slot at 20 px: `instructions.reservation_text`, `Reservation` / `<id>` / `until hh:mm` on 3 lines | Same, when `showSupplementaryNote` | Same | `instructions.reservation_text`, only in `en` and `fi` (M12) | **Blocked** only on the triple left and right (corrected in Q22; Q21 said blocked everywhere): `single-ready.component.ts` line 162 and `dual-ready-base.component.ts` line 116 set `showSupplementaryNote = showPowerRange` in screenshot mode, and only the triple fixture has `ShowPowerRange: false`. The triple middle shows the note only when a supplementary note is configured (M26) | Same; on the triple also `ShowPowerRange: true`, which a charger does not need (Q22) | Q22 |
| Reservation on the prompt | `app-active`: the EMV method is dropped (`active.component.ts` line 433) | Reservation on the focused connector | Same | No new text; the prompt shows the variant without EMV | Works | Reservation plus an EMV prompt scenario | Q22 |
| Charging start failed | `app-active` `displayCheckConnection` branch: heading `alerts.check_connection` (`.instruction-text.fail`), `image_error_<plug>.png`, raw `.fail-detail` (`.smaller` above 45 characters), optional `components.leave_feedback` QR | `active` and `checkConnection` (`active.component.ts` line 360), on page `ready` only; a CCS or AC start failure is `Stopped` and goes to the ended page instead (corrected in Q23a, M29) | Sessmgr `ccsSession.ts` line 1290 and `acSession.ts` line 405: a session that ends before `chargingStartTime` with a reason other than `DeAuthorized`, `Local`, `Remote` gets `checkConnection: true` and the end reason as `checkConnectionDetail`; also `InsulationTest:<status>` (`ccsSession.ts` line 1605, `chademoSession.ts` line 673) and `EVTimeout:SLAC` (line 2311) | `alerts.check_connection` `Could not start charging. Please unplug the cable and try again.`; the detail is `<detail> - <alarms> - <translated endReason>`, for example `Timeout - Timeout communicating with EV` | Works | Pre-charge CCS state plus `checkConnection: true`, `checkConnectionDetail`, `chargingEndReason`, `chargingEndTime`, optional `alarms`; CHAdeMO from the triple fixture | Q23 |
| AC locking failed | Same branch with `image_hold_plug_ac.png` and `instructions.ensure_cable_is_connected`; no detail line | AC and `checkConnectionDetail: LOCKING_FAILED` (`active.component.ts` line 563) | `acSession.ts` line 779 | `instructions.ensure_cable_is_connected`, missing in `bg` `de` `it` `lt` `nl` (M12); `lb` 80 characters | Works | Triple AC connector with the fields above | Q23 |
| Ended with an error reason | `app-ended` right column: `endReason.<code>` (raw code when untranslated) and `(<evErrorCodes>,<alarms>)` | `chargingEndReason`, or `seccEndReason` when the reason is empty or `DeAuthorized` (`ended.component.ts` line 250) | Sessmgr session end | 10 `endReason` keys; `ProviderStoppedCharging`, `RCM_BAD`, `UnauthorizedVehicle` have gaps (M12); longest `lb` `Timeout` and `sk` `ProviderStoppedCharging` | Works | `single-ended` with another `chargingEndReason`, `evErrorCodes`, `alarms` | Q23 |
| Factory mode | `app.component.html` line 240: red 80 px uppercase watermark with `0.3em` letter spacing over the live screen, plus an untranslated `EXIT FACTORY MODE` button | Connector `factoryMode` or charger `factoryMode` | Sessmgr `lib/factoryMode.ts`: the file `.rd_mode_enabled` exists | `states.factory_mode`; longest `es` `Configuración de fábrica`, 24 characters against 12 in `en` | Connector flag works; the charger flag is read only in the "all good" branch, which also works | `factoryMode: true` on the connector state | Q24 |
| Main-switch alert, power switch off | `app-main-switch-alert`, full screen, heading, text, and `power_switch_light.png` | `disabledReason` contains `EQUIPMENT_STOP` on a `TROLLEY` system (`app.component.ts` line 669); hides the station maintenance overlay | Sessmgr `hwMonitor.ts` line 215 | `main_switch_alerts.power_switch_off.*`; longest `bg` heading, `hr` text | Works | Single or dual scenario (both `TROLLEY`; triple is `CABINET`) with `disabled: true`, `disabledReason: EQUIPMENT_STOP` | Q24 |
| Main-switch alert, emergency stop | Same component, `EmergencyStop` variant | Never: `app.component.html` line 311 passes `mainSwitch?.type`, and the app component has no `mainSwitch` field | Not reachable (M25) | `main_switch_alerts.emergency_stop.*` never shown | Not reachable | None | None |
| Initializing | `app.component.html` line 250: Kempower logo, POST progress bar with `%` (line 299, from `kempower/system_state` `progress`), raw `initReason` bottom right (line 304) | Boot grace passed and charger `isInitializing` (sessmgr `chargerstatus.ts` line 59) | Sessmgr | None | **Blocked**: `app.component.ts` line 783 returns before the readiness branch in screenshot mode | Unavailable `kempower/chargerstatus` with `isInitializing: true`, `kempower/system_state` with `progress`, then `showInitializing` and `initReason` through `window.ng` | Q24, `en` only |
| Station maintenance, boot grace | The station maintenance overlay with `initReason` codes such as `NO_CHARGER_STATE,PANEL_NOT_READY,SATELLITE_1_NOT_FOUND` | Charger state unavailable 35 s after boot | Panel-ui itself | Heading only, already covered by `single-maintenance`; the reason codes are raw | **Blocked**, same line | Unavailable `kempower/chargerstatus`, then `showMaintenance` and `initReason` through `window.ng` | Q25, `en` only |
| Choose-side screen | `dual-panel` and `triple-panel` line 6: `instructions.choose_the_charging_side` between two arrow images, single background | `kempower/<sat>/0/panel/request/choose_side/show` with no focused connector and panel mode not `SINGLE` (`providers/display.service.ts` line 40); hidden by `.../hide` or an auth-steps overlay | Sessmgr `authorization.ts` line 1462: RFID card read with no focused connector; hidden after 10 s or a side choice | `instructions.choose_the_charging_side`, in every language; longest `is` `Veldu hvoru megin þú ætlar að hlaða` | Works, needs the request after language selection | `dual-ready` or `triple-ready` plus the request topic (payload `{ matches, timeoutMs }`, ignored by the panel) | Q27 |
| Cost on the charging and ended pages | `app-charging-stats`: payment-basis pointers, flat price, lock icon, `=` or `≈` total | `TariffCostCtrlr.Enabled`, `ShowChargingCostInPanel`, and `totalCostCents` (`charging-stats.component.ts` line 311); `paymentDetails.priceSummary` and `activeTariff` add the flat price and pointers. Not EMV specific | Sessmgr session | None: numbers, units, and currency; the format follows the currency (`tariffs.service.ts` line 314, EUR always `de_DE`), not the language | Works | `single-charging` and `single-ended` with the tariff config and `totalCostCents`, `paymentDetails` | Q26, `en` |
| Eichrecht line | `components.kWh_reading_informative` under the stats | Satellite product code contains `MH` and the energy is a payment basis or details are shown (line 319) | Product code | Missing in 16 languages (M12) | Works | `satelliteProductCode` with `MH` | Q26, 25 languages |
| Customer images | Playlist positions `readyImage`, `readyImageFreeMode`, `connectCableImage`, `appImage`, `authorizationImage`, `authToStopImage`, `infoScreenImage`, `pricingImage` | Retained `kempower/config/playlist`; a dev build loads `cloudUrl`, production `/customer_images/<url>` (`providers/playlist.service.ts` line 187) | NCM from the cloud | The panel's own texts move or narrow beside the image (M4, M6) | Works | Playlist with image positions only, `cloudUrl` pointing at a local placeholder; no text positions (decision 2026-10-06) | Q28 |
| Screensaver | `app-screensaver`: top bar with `states.charging` or `states.ended` and SoC per connector, and the playlist image | Playlist `screensaver` image, nothing disabled or unavailable, at boot or after `DisplayCtrlr.ScreensaverTimeS` | Same | `states.charging`, `states.ended` | To test | Playlist `screensaver` image | Q28 |
| Display message | `app-display-message` (`app.component.html` line 105): counter, arrows, title, message (text, HTML, or iframe), action buttons or `buttons.ok`, `mm:ss` countdown | A retained message on `kempower/<sat>/<connector>/displayMessage` that passes the transaction, start, end, and language filters; opens on arrival (`providers/display-messages.service.ts` line 71) | NCM `controllers/displayMessage.ts` line 46 from OCPP `SetDisplayMessage` | Operator text; the panel adds `buttons.ok` (`Ok` in 13 languages) | Works | Retained `displayMessage` with one UTF8 message, then one with a title and actions | Q35, `en` |
| Display message reauthorization notice | `app-please-auth` with `same_identifier_to_show_message` | Message with `authenticationRequired` on an RFID session | Same | `components.auth.same_identifier_to_show_message`, missing in 15 languages (M12) | To test | RFID charging session plus such a message | Q35, 25 languages |
| Custom view | `iframe` replacing the whole panel (`app.component.html` line 53) | `DisplayCtrlr.CustomViewURL` and a license | Operator | External content | Not tested | None | Excluded: network content |

Rendered nowhere, so no capture is needed:

| Item | Evidence |
| --- | --- |
| `app-problem` component | Declared in `problem/problem.module.ts`; no template uses `<app-problem>` |
| `alerts.auth_problem`, `components.connection_error`, `states.charging_was_stopped_by_an_error` | No code reference besides the localization files |
| `CloudPlaylist` positions `infoText`, `promoCards`, `authQrCode` | No panel code reads them |
| `maintenance_dark.png` in `panel.component.html` line 4 | Shown when the focused connector is unavailable; on a single station the station maintenance overlay covers it, on dual and triple the per-connector maintenance branch is shown instead |

Decisions (user, 2026-10-23):

| Question | Decision |
| --- | --- |
| How to capture the 3 states blocked by screenshot mode (initializing, boot-grace maintenance, reservation note) | Set the component fields through `window.ng`, as for the Q20b notices. Q22: the reservation note was blocked only on the triple left and right, and `ShowPowerRange: true` shows it there through the real inputs, so it needs no `window.ng` |
| Q25: the boot-grace reason codes are not translated and the heading is covered | One `en` capture with the longest reason string instead of 25 languages |
| Q26: the cost display is not EMV specific and has no translated text | `en` per layout, plus the Eichrecht line in 25 languages |
| Q28: operator texts are excluded (2026-10-06) | Placeholder images at the image positions and no text positions; screensaver top bar in 25 languages |
| Display messages are in no step | New step Q35: the modal in `en`, the reauthorization notice in 25 languages |

Worked example, the charging-start-failed detail for a CCS `Timeout` in `lb`:

| Part | Source | Value |
| --- | --- | --- |
| `checkConnectionDetail` | Sessmgr copies the end reason | `Timeout` |
| EV error codes | Kept only when the detail contains `LockFailed` | none |
| Alarms | `alarms.join(',')` | none |
| Translated end reason | `endReason.Timeout` in `lb`, added because it differs from the detail | `Zäitiwwerschreidung bei der Kommunikatioun mam Gefier` |
| Shown | Parts joined with ` - `; 63 characters, above 45, so `.smaller` | `Timeout - Zäitiwwerschreidung bei der Kommunikatioun mam Gefier` |

Risks for the capture steps:

| Step | Risk | Why |
| --- | --- | --- |
| Q23 | Heading wraps onto the error image | `alerts.check_connection` is a sentence, not a heading, in a box sized for `Check connection` |
| Q24 | Factory-mode watermark wraps or runs past the screen edge | 80 px uppercase with `0.3em` (24 px) extra space per letter; `es` has twice the letters of `en` |
| Q22 | English text in 23 languages | `states.reserved` and `reservation_text` exist only in `en` and `fi` |
| Q27 | Choose-side text between the arrow images | `is` is 35 characters against 24 in `en` |

### Reservation scenarios (Q22, 2026-10-23)

| Scenario | Base | Reserved connectors | Languages | Findings |
| --- | --- | --- | --- | --- |
| `single-ready-reserved` | `single-ready` | 2 | `en` `fi` | 0 |
| `dual-ready-reserved` | `dual-ready` | 1 and 2 | `en` `fi` | 0 |
| `triple-ready-reserved` | `triple-ready`, plus `ShowPowerRange: true` | 1, 2, and 3 (AC, middle) | `en` `fi` | 1 each: D34 |
| `single-auth-prompt-rfid-emv-reserved` | `single-auth-prompt-rfid-emv` | 2 | `en` | 0 |
| `single-auth-prompt-emv-reserved` | `single-auth-prompt-emv` | 2 | `en` | 0 |

Inputs (new scenario field `reservations`, `src/scenario.js` `createReservationPublications`):

| Input | Value | Source |
| --- | --- | --- |
| Topic | Retained `kempower/config/reservations/1/<connector>/reservation` | NCM `controllers/reservation.ts` `reserve` |
| Payload | `id`, `evseId`, `expiryDateTime`, `idToken`, `satelliteId`, `connectorId` | NCM `ocpp16j/reservation.ts` line 156 |
| `id` | 2147483647, 2147483646, 2147483645: the OCPP integer maximum, the longest number | OCPP 1.6 `reservationId` |
| `expiryDateTime` | `2099-12-31T23:59:00.000Z`, shown as `23:59` | Panel-ui formats it as `en-GB` `hh:mm` in `ClockCtrlr.TimeZone`, which no fixture sets, so UTC; it never checks the expiry |
| Cleanup | Retained `{}` after the capture (`clearMessage`) | The message NCM publishes when it cancels a reservation; panel-ui treats it as no reservation |
| Connector state | Unchanged base state | Sessmgr keeps a reserved connector available; only NCM's topic changes |

Screenshot mode, corrected from Q21:

| Column | Note slot in screenshot mode | On a charger | Capture |
| --- | --- | --- | --- |
| Single and dual | `showPowerRange`, `true` in `dual_ready.json` | `supplementaryNote` or a reservation | Works unchanged |
| Triple left and right | `showPowerRange`, `false` in `triple_ready.json` | Same as above | `displayController: { "ShowPowerRange": true }`: the slot then shows the reservation (or the configured note), exactly as on a charger. Checked first without it: the left and right notes were empty |
| Triple middle | `!!supplementaryNote`, also on a charger | Same | Works, because the triple scenarios configure a note (M26) |

So no `window.ng` override was needed. `src/screenshot.js` `verifyReservations` checks before the capture that panel-ui holds every reservation with the expected text, computed from the panel's localization files with the English fallback, and that the ready screen shows the status and every note in the capture language. The triple middle hides its status, reserved or available, unless `ShowConnectorNameAsBig` is set, so the check needs one visible status, not one per connector. On a prompt it checks that `app-active` received the reservation.

Language choice, the first step under "Language scope per step": the ready screens' only translated texts are `states.reserved` and `instructions.reservation_text`, which exist only in `en` and `fi`, so the other 23 languages show the English strings. The other connector texts are numbers and plug names. `single-ready-reserved` was captured in the 23 other languages without analysis and compared pixel by pixel with `en`: all 23 identical. The prompts add no text, so `en` only.

Results:

| Check | Result |
| --- | --- |
| Single and dual note | 3 lines at 20 px in the note slot below `kW`, clear of everything; `fi` `kello 23:59 asti` is the widest line |
| Triple left and right note | Same, clear |
| Triple middle note | Hidden behind `plug_type2_middle_smaller.png`: only `Reservation` (or `Varaus`) stays readable, the number and the time are covered. D34; the same cause as D1, a note slot that sits on the plug icon, now with 3 lines instead of 1 |
| Connector tabs | Every tab turns from green (0, 242, 0) to orange (255, 165, 0) |
| `rfid` plus `emv` prompt, reserved | The `rfid` prompt; pixel-identical to `single-auth-prompt-rfid` except the orange tab |
| `emv` prompt, reserved | The no-method `Authentication required` prompt; pixel-identical to `single-auth-prompt-none` except the tab (M28) |
| Reservation id 0, experiment | Panel-ui shows `Available` and the `40 kW` note (M27) |

Gap found on the way, queued as Q22b: every existing `triple-*` capture hides the left and right supplementary notes (`20 - 40 kW`) that a charger shows, for the same `ShowPowerRange: false` reason. Closed in Q22b (see "Triple supplementary notes (Q22b, 2026-10-23)").

### Triple supplementary notes (Q22b, 2026-10-23)

Decision: the 6 `triple-*` scenarios and the 2 triple `ChargingDetails` popups set `displayController: { "ShowPowerRange": true }`, as `triple-ready-reserved` already does.

| Option | Effect | Verdict |
| --- | --- | --- |
| Leave `ShowPowerRange: false` | Left and right note slots stay empty; a charger with the same config shows `20 - 40 kW` | Rejected: not what a driver sees |
| `ShowPowerRange: true` | Screenshot mode shows the slot (`dual-ready-base.component.ts` line 117), filled with the configured note | Chosen: matches a charger for every scenario, because every triple connector has a `supplementaryNote` |
| Set `showSupplementaryNote` through `window.ng` | Same result per component | Not needed |

Why the setting changes nothing else, from panel-ui at `c848354ac`:

| Component | Use of `showPowerRange` | With a configured note |
| --- | --- | --- |
| `triple-ready`, left and right (`DualReadyBaseComponent`) | Screenshot mode: `showSupplementaryNote = showPowerRange`; on a charger: `!!supplementaryNote` | The note shows, as on a charger. On a charger `ShowPowerRange` only matters without a note (`app-power-range`) |
| `triple-ready-middle` | Overrides the slot with `!!supplementaryNote`; `smallerMiddle` on `showSupplementaryNote \|\| showPowerRange` | Unchanged: the middle has a note, so it was already shown and already smaller |
| `triple-charging`, `triple-charging-middle` | `app-power-range` only when `!supplementaryNote && showPowerRange` | Unchanged: the note shows in both cases |
| `ChargingDetails` popup | None | Unchanged; the popup covers the whole screen |

`test/scenario.test.js` requires a popup scenario to publish its base scenario's `DisplayCtrlr`, so the 2 popups on `triple-charging` carry the setting too.

Languages: all 25 for the 6 scenarios, because the new notes sit below translated `Available` labels and headings ("Can other translated text on the same screen move or hit the new element? Not sure"); the 2 popups keep `en`. 152 captures in about 21 minutes, none failed.

| Check | Result |
| --- | --- |
| Findings files | None changed: 877 findings in total, the same as after Q22 |
| Pixel diff against the earlier captures, all 150 | Only the note boxes changed: left x 150 to 314, right x 710 to 874, both y 449 to 474 |
| Where the note appears | Left and right in `triple-ready` and `triple-unavailable-ac`; left only in `triple-charging` (the charging right column already showed its note), `triple-unavailable-ccs`, and both `triple-hw-failure-ccs-*` (the right column is in maintenance, and its slot has `[class.hidden]="showMaintenance"`) |
| Note layout | `20 - 40 kW` on one line, clear of the `Available` label, the power value, and the bottom buttons in every language; it holds only numbers and `kW`, so it is the same in every language |
| Popups | Identical to before; the background is covered |

### Error states on a real stack (Q23a, 2026-10-26)

Q21 listed the charging-start-failed screen (`alerts.check_connection`) as working in screenshot mode. Before the captures, reading panel-ui's routing showed a conflict: `panel.component.ts` line 209 keeps a `checkConnection` session off the ended page, but line 229, added in `f476e9ba8` (2024-10-03, "fix AC navigation"), navigates every `chargingState: 'Stopped'` session to `ended`, and `app-active`, which holds the check-connection screen, is shown only on page `ready`. On the user's choice, Q23 was split: Q23a checks on the single full stack what a driver really sees, Q23b captures.

| Step | Command or action |
| --- | --- |
| Stack | `start_all_apps_single_2.0.sh` (started by the user) |
| Config | `node src/fullstack.js backup`, then `apply --scenario single-preparing --language en` (free mode, no authorization) |
| Recording | `mosquitto_sub -t kempower/1/2/session -F '%j'` into `output/fullstack/q23-session-1-2.jsonl` |
| Failures | evsim on `kempower/1/2/evsim/run`: `var failSlacTimes 5` then `plugin`; `alarm INSULATION_TEST_RESULT_STATUS FAILED_SELFTEST_HI_RESET` then `plugin`; `alarm EV_ERROR_CODE FAILED_ChargerConnectorLockFault` then `plugin` |
| Capture | A fresh panel-ui page without screenshot mode, `en`, after the failure: which of `app-active` and `app-ended` is visible, their texts, and a screenshot (`output/fullstack/q23-full-*.png`) |
| Cleanup | `unlock`, `plugout`, the alarms back to `null`, `var failSlacTimes 0`, `node src/fullstack.js restore` (91 topics) |

Real sessmgr sessions:

| Run | Sequence | Fields when `checkConnection` is set |
| --- | --- | --- |
| SLAC failure | 3 failed SLAC attempts, 30 s each (`slacFailed$` fires above 2, `ccsSession.ts` line 855), then `Stopped` and `checkConnection` in the same publication | `chargingState: Stopped`, `active: true`, `cableIsConnected: true`, `checkConnectionDetail: EVTimeout:SLAC`, `chargingEndReason: Other`, `internalChargingEndReason: Timeout`, `seccEndReason: EVSEDisabled`, `alarms: [COMMUNICATION_ERROR]`, `chargingEndTime` set, no `chargingStartTime` |
| Insulation failure | `InsulationTest` with `checkConnection` for 0.46 s, then `Stopped` | First `chargingEndReason: GroundFault`; then `Stopped`, `chargingEndReason: Other`, `seccEndReason: InsulationTestFailed`, `checkConnectionDetail: InsulationTest:FAILED_SELFTEST_HI_RESET` |
| EV lock fault | Hung in `EVDetected`: the SECC never answered evsim's `PowerDeliveryReq` (evsim idle timeout 15 s), and the EV-side lock blocked `plugout` until `unlock` | Inconclusive. The unplug then gave `checkConnection` with `EVDisconnected` for 5 ms before `active: false` |

What the real panel showed, both failures, `en`:

| Element | Shown |
| --- | --- |
| Page | `app-ended`; `app-active` hidden, although it holds `Could not start charging. Please unplug the cable and try again.` and the detail (`EVTimeout:SLAC - COMMUNICATION_ERROR - EVSEDisabled`) |
| Heading and icon | `CHARGING ENDED` with the green check mark |
| Values | `+0.00 kWh`, `0 min`; the insulation run also `19 %` (the EV had sent its SoC) |
| Reason | `Other` and, for SLAC, `(COMMUNICATION_ERROR)`; `Other` has no `endReason` key, so it is English in every language |

Reachability of the check-connection screen, from the source at `c848354ac`:

| Path | Sessmgr | `chargingState` with `checkConnection` | Panel page | Check-connection screen shown | Evidence |
| --- | --- | --- | --- | --- | --- |
| CCS start failed (SECC stop, SLAC, PMC error, pilot change) | `chargingStartFailedDetail$` (`ccsSession.ts` line 1290) after `stopped$` (line 2329) | `Stopped` | `ended` | No (M29) | Full stack, SLAC |
| CCS insulation failure | Line 1604 | `InsulationTest`, `Stopped` 0.46 s later | `ready`, then `ended` | For about 0.5 s | Full stack |
| AC start failed | `acSession.ts` line 405, `Stopped` at line 883 | `Stopped`, same pattern as CCS | `ended` | No, as CCS | Source only |
| AC `LOCKING_FAILED` | Line 779, on `LOCKING_FAILED_BUT_TRYING_AGAIN` | Pre-charge (`CableDetected` or `EVDetected`), no `chargingEndTime` | `ready` | Yes: `image_hold_plug_ac.png` and `instructions.ensure_cable_is_connected` | Source only, no AC stack |
| CHAdeMO start not successful | `chademoSession.ts` line 605 (`STARTING` and friends, then `RELEASING`) | `WaitingCablePlugIn`, no `chargingEndTime` | `ready` | Yes: `image_error_chademo.png`, heading, detail `connectorLockFailed` or `EVNotDetected` | Source only, no CHAdeMO stack |

On dual and triple the same holds: `getConnectorStatus` (`dual-panel.component.ts` line 243, used by the triple panel too) focuses an active, plugged, not charging connector that is neither `Stopped` nor `Stopping`, so the CHAdeMO and AC failures open `app-active` without a touch, and a `Stopped` CCS connector stays an `ended` column in the overview.

Detail line rules (`active.component.ts` line 360): `checkConnectionDetail`, the EV error codes only when the detail contains `LockFailed` (so CHAdeMO `connectorLockFailed`, without `CHARGER_FAULT`), the alarms, and the translated end reason, joined with ` - `. CHAdeMO EV error codes come from `mapEVErrorCode` (`sessmgr/src/util/mapEVErrorCode.ts`); the longest is `EV_FAULT_BAT_CURRENT_DEVIATION_ERROR` (36 characters). Alarms are `ChargingSessionAlarm` values; the longest are `TRANSFORMER_OVERHEAT` and `COMMUNICATION_ERROR`.

Translated text on these screens, longest first:

| Key | Shown on | Languages | Longest |
| --- | --- | --- | --- |
| `alerts.check_connection` | Check-connection heading | 25 | `de` 105 characters, `lb` 102; `en` 64 |
| `instructions.ensure_cable_is_connected` | AC `LOCKING_FAILED` heading | 20; English in `bg` `de` `it` `lt` `nl` (M12) | `lb` 79, `ro` 70; `en` 49 |
| `endReason.*` | Ended page reason; check-connection detail | 10 keys; `ProviderStoppedCharging`, `RCM_BAD`, `UnauthorizedVehicle` have gaps (M12) | `endReason.Timeout` `lb` 53, `de` 51; `endReason.ProviderStoppedCharging` `sk` 52; `endReason.Local` `lt` 45 |
| `states.unlock_and_disconnect_cable_css`, `_chademo` | Ended page, below the reason | 25 | `et` 59, `fr` 33 |

Decisions for Q23b (user, 2026-10-26): accept the 4 scenarios below in 25 languages, plus the CCS check-connection screen in a reduced set. The user asked for one language if that is enough; it is not quite: CHAdeMO covers the heading in 25 languages, but the CCS error image is a different size, so `de` and `lb`, the two longest headings, decide whether the heading reaches it, and `en` is the reference.

Q23b plan, all synthetic:

| Scenario | Base | State | Languages | Why |
| --- | --- | --- | --- | --- |
| `single-ended-start-failed` | `single-ended` shape | The recorded SLAC failure fields above, `energyWh: 0`, no SoC; compared in `en` with `output/fullstack/q23-full-slac-failed-en.png` | 25 | What a driver sees after every CCS start failure (M29); translated heading and unlock text beside the raw `Other` |
| `triple-check-connection-chademo` | `triple-ready`, CHAdeMO connector | `active`, `cableIsConnected`, `WaitingCablePlugIn`, `checkConnection`, `checkConnectionDetail: connectorLockFailed`, the 2 longest EV error codes and one alarm, so the detail is longer than 45 characters (`.smaller`) | 25 | The reachable check-connection screen; heading length up to 105 characters |
| `triple-locking-failed-ac` | `triple-ready`, AC connector | `active`, `cableIsConnected`, `EVDetected`, `cableIsLocked: false`, `checkConnection`, `checkConnectionDetail: LOCKING_FAILED`, no alarms (otherwise the detail is no longer exactly `LOCKING_FAILED`) | 25 | `ensure_cable_is_connected` up to 79 characters over the moved image (`margin-top: -25px`) |
| `single-ended-error` | `single-ended` | `chargingEndReason: Timeout`, the 2 longest EV error codes, and 2 alarms | 25 | Longest translated reason (`lb` 53) above the raw, unbreakable code list in the right column |
| `single-check-connection-ccs` | Pre-charge CCS | `checkConnection`, `checkConnectionDetail: Timeout`, `chargingEndReason: Timeout`, `chargingState` kept out of `Stopped` | `en` `de` `lb` | Unreachable on a charger (M29); captured for when the routing is fixed; detail `Timeout - <translated>` as in the Q21 worked example |

### Error scenarios (Q23b, 2026-10-26)

The 5 planned scenarios, captured with no local stack running (the user stopped it), then a full rerun of every capture for a detector change (below).

| Scenario | Base and fields | Languages | Findings | Result |
| --- | --- | --- | --- | --- |
| `single-ended-start-failed` | `single-ended` with the recorded SLAC failure session: `chargingEndReason: Other`, `seccEndReason: EVSEDisabled`, `alarms: [COMMUNICATION_ERROR]`, `energyWh: 0`; no `chargingStartTime`, SoC, or EV limits | 25 | 0 | `en` is pixel-identical to the real panel (`q23-full-slac-failed-en.png`) except the stack's `Demo mode - Simulation` label (x 374 to 650, y 570 to 590). Every language shows `CHARGING ENDED`, the green check, `+0.00 kWh`, `0 min`, and the English `Other` (M29, M30); the unlock text fits, also the 4-line `et` and `fr` |
| `single-ended-error` | `single-ended` with `chargingEndReason: Timeout`, the 2 longest EV error codes, and 2 alarms | 25 | 51 | The code list (130 characters, broken inside words) starts under the battery's `battery_bgr.png`, which hides 3 to 5 characters at the start of 3 of its 4 lines in every language (D35); its 4 lines push the unlock text onto the plug image in 24 languages (D36); in `fi` and `lb` the battery's top edge cuts 3 px off the reason's second line (D37) |
| `triple-check-connection-chademo` | `triple-ready`; CHAdeMO connector `active`, `cableIsConnected`, `WaitingCablePlugIn`, `checkConnection`, `connectorLockFailed`, the 2 longest EV error codes, `TRANSFORMER_OVERHEAT` | 25 | 101 | Panel-ui focuses the connector without a touch, as the source said. The tall CHAdeMO image puts the 3-line detail at y 518: its second line runs under both soft buttons and its third line off the screen (D38); the `START` button's white band cuts the plug's cable end (D39); the heading takes 3 lines in `de`, `lb`, and `se` and stays 8 to 17 px above the image (`se` 16 px past its 108 px box, D40) |
| `triple-locking-failed-ac` | `triple-ready`; AC connector `active`, `cableIsConnected`, `cableIsLocked: false`, `EVDetected`, `checkConnection`, `LOCKING_FAILED` | 25 | 50 | The heading fits on 2 lines in every language (longest `lb`, `ro`), clear of the raised image; `bg` `de` `it` `lt` `nl` show English (M12). Both findings are the middle connector's `C` tab: its 82 px line box starts 6 px above the screen with the glyph intact, and the toolbar is drawn over the tab's corner, as designed (D41) |
| `single-check-connection-ccs` | `single-ev-detected` with `checkConnection`, `checkConnectionDetail: Timeout`, `chargingEndReason: Timeout`, `chargingEndTime`, `stopAvailable: false` | `en` `de` `lb` | 0 | The CCS layout moves the image down for a 3-line heading (`de`, `lb`), so nothing collides; the detail (`Timeout - Zäitiwwerschreidung bei der Kommunikatioun mam Gefier`, `.smaller`) stays between the soft buttons; `Leave feedback` is English in `de` (M12) |

Scenario mechanism: a connector's `session` object (on the scenario itself when it has no `connectors`) is merged last into its sessmgr session, as `switchTo.session` already did for overlays; `null` removes a field, because sessmgr leaves unset fields out of its JSON. Validation rejects an empty object, a scenario-level `session` next to `connectors`, and `checkConnection: true` without `checkConnectionDetail`. The connect-cable countdown due time is now set only when the cable is not connected, so the CHAdeMO session (`WaitingCablePlugIn` with a cable) gets none; no existing publication changed. 107 tests.

The CHAdeMO `START` soft button comes from the fixture's `startAvailable: true`; sessmgr's start-not-successful publication does not change it, so it is probably shown on a charger too, but no CHAdeMO stack confirmed it.

#### Detector change: decorative images over text (2026-10-26)

The first `single-ended-error` capture showed the code list cut at its start, with no finding. `img.battery-background` (`battery_bgr.png`, x 386 to 639, `z-index: 5` in the `z-index: 10` middle column) is painted over the left 45 px of the right column's detail box. Decorative images (`.background`, `_bgr`, `toolbar_`, `common_button`, `button_bottom_`, `name_bar`) are no icons, so no contact check sees them; they counted only for text spilled outside its box (`hiddenByElementIds`) and for text covered at all 9 sample points. On the user's choice the detector was extended in this step rather than queued:

| Rule | Why |
| --- | --- |
| `text-covered` also takes a visible, fully opaque, loaded decorative `<img>` painted in front of the text; a glyph pixel counts where the image's alpha is at least 200/255 | Same rule as for CSS background images |
| Only glyphs inside the text's padding box | Spilled glyphs are already part of a `text-overflow` finding; no double report |
| Only when the nearest component holding both the image and the text is not `app-panel` or `app-root` | Added after the first 1121 captures of the rerun: the authorize-to-stop popup draws its white panel as `img.background` (`notif_bgr_full.png`) in `app-please-auth`, over the edge of the charging screen in `app-charging`, which is hidden on purpose. Those captures had 1 to 3 such false findings each |

Full rerun (`node src/matrix.js`, 1818 captures in about 4 h 30 min, plus the 125 captures of the 5 `single-auth-to-stop-*` scenarios again with the final rule): no capture failed. Besides the 5 new scenarios, the only changed findings file is `reference-charging`, `hu`: 2 new `text-covered` findings, the stress connector name `Connector CCS or something` under `toolbar_top_middle.png` and `toolbar_top_right.png`, checked visually: only `ctor CCS` / `mething` shows. It joins D24. Findings in total: 1081 (877 plus 202 from the new scenarios, plus 2).

Classification of the 202 new-scenario findings:

| Group | Scenario | Languages | Count | Verdict |
| --- | --- | --- | --- | --- |
| D35 code list under `battery_bgr.png` | `single-ended-error` | All 25 | 25 | Real, truncated or clipped. Language independent: the codes are not translated |
| D36 unlock text on `image_ready_unplug_plug_ccs2.png` | `single-ended-error` | 24 (not `no`) | 24 | Real, visible collision: readable, but on the plug and its arrow |
| D37 reason's second line, 3 px under the battery's top edge | `single-ended-error` | `fi` `lb` | 2 | Real, cosmetic |
| D38 detail under the soft buttons and off the screen (`text-clipping`, `text-overflow`, contact with `image_error_chademo.png`) | `triple-check-connection-chademo` | All 25 | 75 | Real, text hidden. Language independent; the detail is the stress value (2 EV codes and an alarm), and a shorter one was not captured |
| D39 `START` band over the CHAdeMO plug's cable end | `triple-check-connection-chademo` | All 25 | 25 | Real, cosmetic; the same kind as D33 |
| D40 3-line heading 16 px below its box, no contact | `triple-check-connection-chademo` | `se` | 1 | Real, cosmetic |
| D41 `C` tab line box above the screen; toolbar over the tab corner | `triple-locking-failed-ac` | All 25 | 50 | Not visible |

## Panel-ui layout patterns

Panel-ui is not badly designed. It is a pixel-exact layout for one fixed 1024 x 600 screen, built to match design mockups, and it does not allow for translation length. It works for short strings; the longest languages (`lt`, `hu`, `bg`, `ca`, `pl`) reach its limits first.

| Pattern | Where we saw it | Why it was probably done | Why it breaks |
| --- | --- | --- | --- |
| Fixed-size text boxes | `.hint` under the mobile QR (225 x 63 px, two 30 px lines), `.maintenance-reason` (25 px), triple charging heading slot (59 px) | Fixed screen, so every element can be placed exactly | A longer string wraps to an extra line; the box does not grow |
| `overflow: visible` on those boxes | Same boxes | Text is never cut off | Extra lines spill onto whatever is below them |
| Absolute positioning | `.mobile-link` (also below the charging limitation reason, Q16e), station maintenance heading at `left: 50%` | Exact placement that matches the mockups | Nothing moves out of the way, so text runs into the QR or past the screen edge |
| Soft buttons on top of everything | `app-soft-buttons`, `z-index: 10000` | Buttons must always be visible and tappable | Anything that spills into the bottom area disappears under them |
| Opaque white band in the button image | `button_bottom_right.png`, above the visible grey button | Blends the button into the white background | Hidden text looks like empty space, so it is easy to miss (`single-charging` `lt`) |
| Headings without a width limit or shrink rule | `states.maintenance` in dual/triple unavailable | The reason line below has a shrink rule; the heading was assumed short | Clipped at the column or screen edge |
| Canvas text centred without `maxWidth` or a clamp | `ChargingDetails` limitation label on a short first segment (Q16f) | Centring over the segment matches the mockup | A long label on a segment near the canvas edge runs off the screen |

The main gap is process rather than code:

| Gap | Effect |
| --- | --- |
| Layout sized for short strings, probably English | The longest languages hit the limits first |
| No check of translations against the layout | Problems appear only when every language is reviewed, which this project now does |
| Some driver-facing text is not translated | Raw reason codes such as `RUNTIME_PMC_ERROR` appear in every language |
| A few logic bugs | `showMiddleImage` in `triple-panel.component.ts` is always false; authorization simple notifications are never rendered (see "Panel bug: simple notifications are never shown") |

## Immediate work

1. Keep `reference-charging` simulated because its reviewed Hungarian target includes the demo label and its offline QR behavior depends on simulation mode.
2. Authorization and payment (priority 10) is complete. Station maintenance is done. Add the post-unplug receipt branch separately when representative receipt configuration is available.
3. Review and classify the complete findings inventory (work queue Q13). Done 2026-10-16, see "Findings inventory (Q13, 2026-10-16)".
4. Compare `triple-ready` with an equivalent full-stack configuration when one is available. `dual-ready` was compared on 2026-10-05; the `single-ready` publication test was added on 2026-10-16 (Q12).
5. Rerun every scenario in 25 languages without the operator playlist positions and with explicit tariff config (see "Pending: rerun every scenario without the operator playlist"). Done 2026-10-16 in work queue Q9 to Q11.

The primary screens have representative coverage; popup work starts with Q14 (see "Work queue: remaining coverage (2026-10-19)").

### Next-session starting point

State on 2026-10-16: authorization and payment (priority 10) is complete. Steps 1 to 5f are done and documented in "Authorization and payment evidence" (5d in "Authorize-to-stop scenarios"); work queue Q1 to Q8 are done, except the optional Q5g and Q5h. `image-overlap` is a finding type with an allow list (see "`image-overlap` finding results"), and all 876 captures were rerun with it (see "Full rerun with `image-overlap`"): 640 findings. Q5, Q6, and Q7 matched the `rfid` prompt, `CheckingTag`, `InvalidAuth`, and the EMV prompt with the single full stack, so the full-stack comparison 5e is complete; Q8 updated COVERAGE.md, the README status line, and the priority table. Q9 (2026-10-14) changed every scenario to publish no operator playlist content and explicit tariff config, and reran the 8 single-connector main screens: only `single-ready` changed (see "Q9 results"). Q10 (2026-10-14) reran the dual and triple scenarios and `reference-charging`: only `dual-unavailable` changed, because the dual connector container moves when no customer image is shown; the `bg` heading now runs over the CSS divider, a manual finding (see "Q10 results"). The "CSS line experiment" then showed the divider contact can be detected with no false positives on the 37 surveyed captures, and Q10b (2026-10-15) made it the `text-line-intersection` finding type: on the 37 captures only `dual-unavailable` `bg` changed, gaining the divider finding (see "Q10b results"). Q10c (2026-10-15) reran the dual and triple scenarios in all 25 languages: the 6 new divider findings in `triple-unavailable-ac` were false, because the detector ignored `overflow` clipping, so image, line, and overflow contacts now use the text's clip box (`clipBounds`); rerunning the 205 captures with contacts removed only the false `ru` bank-card contact in the three `rfid` plus `emv` prompts, 635 findings. On review the user pointed out that the contact had flagged a real problem, the ellipsis; `text-clipping` now names it (`truncated with an ellipsis`, 45 `Bank card` labels in the 5 EMV prompts) (see "Q10c results"). Q11 (2026-10-16) reran all 18 authorization scenarios in 25 languages, 450 captures: no findings file changed, so the rerun without the operator playlist is complete (see "Q11 results"). Q12 (2026-10-16) added the `single-ready` publication test for structure filtering, routing, and explicit metadata; 79 tests. Q13 (2026-10-16) classified the complete inventory in "Findings inventory (Q13, 2026-10-16)": 635 detector findings in 24 groups (283 hidden or unreadable text, 68 truncated or clipped, 34 visible collisions, 185 cosmetic, 57 not visible, 8 stress fixture) and 9 manual findings; the 400 V badge contacts are cosmetic and the Dutch alpha-1 CCS2 contact is not visible. Q1 to Q13 are complete. On 2026-10-19 the user decided: findings go to the panel-ui team only after all coverage is finished, and states without a real source are captured with synthetic data instead of waiting (see "Decision: synthetic data for blocked states (2026-10-19)"). The remaining coverage is queued as Q14 to Q34 below, popups first. Q15b (2026-10-19) implemented the popup capture decided in Q15 with the `baseState` and `popup` scenario fields; `popup-info`, `popup-regulatory`, and `popup-charging-details` render in `en` with 0 findings, and the `popup-info` serial line cut by its 4-button row is a manual finding the detector misses (see "Popup capture implementation (Q15b, 2026-10-19)"). A first Q15b commit was removed from `main` after review. Q15c (2026-10-19) added the `text-covered` finding for text under an opaque CSS box (background colour or `url()` background image) painted in front of it: `popup-info` `en` now reports the serial line, and a rerun of all 876 existing captures changed no findings file, so 636 findings (see "Detector change: text under an opaque CSS box (Q15c, 2026-10-19)"). Q16a (2026-10-20) read the `ChargingDetails` popup: its translated text is the `Pin temperature:` header and 5 power-limitation labels drawn on the graph canvas, which our captures never showed because the fixture session has no history; the user chose to capture all 5 labels with a synthetic charging history, so Q16 is split into Q16a to Q16e (see "`ChargingDetails` evidence (Q16a, 2026-10-20)"). Q16b (2026-10-20) added the `chargingHistory` scenario field: after language selection the capture steps the session through fixed simulated ages (every 4 minutes and every segment start, each held 6 s) instead of the planned continuous clock, so every capture has the same graph, and it verifies the sampled history through `window.ng` before the capture. The 5 `popup-charging-details-limit-*` scenarios render their label (`Vehicle limits`, `Shared power`, `Charger max`, `Grid limits`, `Queued`) on the latest segment in `en` with 0 findings; 88 tests (see "Charging history implementation (Q16b, 2026-10-20)"). Q16c (2026-10-20) captured `ChargingDetails` on dual, triple, and triple AC in `en` (`popup-charging-details-dual`, `-triple`, `-triple-ac`, `matrixLanguages: ["en"]`): the new `popup.switchConnector` field publishes `SWITCH_CONNECTOR:<id>` as a side touch does, and every popup tap now waits out panel-ui's 1 s touch block. Dual is identical to single; triple lacks the current-demand, pin-temperature, and `min` parts because the recorded triple config has those display flags off (so `triple-charging` never shows a limitation reason, relevant to Q16e); AC shows the phase table and no translated text; 0 findings; 90 tests (see "Dual, triple, and AC `ChargingDetails` (Q16c, 2026-10-20)"). Q16d (2026-10-20) ran `popup-charging-details` and the 5 limit scenarios in 25 languages, 150 captures in 93 minutes: 0 findings; crop sheets of the canvas labels show every label on one line, clear of the axes (widest `lt` `Automobilis riboja krovimo galią`, 324 px), and the widest `Pin temperature:` header (`fr`) ends at x 984. `de` and `it` show the English limitation labels, and 5 languages (`de`, `it`, `nl`, `bg`, `lt`) the English pin header. From the source, a label is centred on its segment without a clamp, so after a touch on a short first segment the 8 labels wider than 280 px would lose up to about 20 px at the left screen edge; not captured, queued as optional Q16f (see "`ChargingDetails` in 25 languages (Q16d, 2026-10-20)"). Q16e (2026-10-20) covered the other 4 limitation reasons on the main charging screen: the new `powerLimitation` connector field and 4 `single-charging-limit-*` scenarios on `baseState: "single-charging"` (`Queue` at 0 kW, and synthetic only because sessmgr never publishes it), 100 captures in 12 minutes, 52 findings, of which 48 repeat `single-charging`. The 4 new ones are a third label line hidden under the absolutely placed mobile QR (`Charger` in `pl`, `is`, `sk`; `Grid` in `lt`), the same class as D5; findings in total 688; 91 tests (see "Limitation reasons on the main charging screen (Q16e, 2026-10-20)"). Q16f (2026-10-21) first made canvas text measurable on the user's request: a recorder wraps `fillText` and follows `drawImage` copies, and the new `canvas-text-clipping` finding reports canvas text cut by its canvas or the screen. The new `popup.touchSegment` touches a graph segment. 6 `popup-charging-details-edge-*` scenarios, 22 captures: after a touch on a short first segment, the 8 labels wider than 280 px lose 6 to 14 px at the left screen edge (`lt` `Automobilis` shows as `utomobilis`), 8 real findings; on a short latest segment the widest label ends under the `%` header without contact. Two panel-ui timing effects were found and are now checked: the battery touch's compatibility `mousedown` can focus a graph segment (popup touches are held until the touch block is up), and the first drawing after opening can use an earlier language (history captures wait for the translated label); findings in total 696; 93 tests (see "Limitation labels at the graph edges (Q16f, 2026-10-21)"). Q16 is complete. Q17 (2026-10-22) captured the info, settings, and language popups: `popup-info` in 25 languages, the new `popup-settings` (recorded `PmcCtrlr`, no operator fuse choices because no source has any) in 25, and the new `popup-language-menu` with all 25 languages available, page 1 in 25 languages and pages 2 to 4 in `en` through the new `popup.page`. The capture language is always first on page 1, because panel-ui lists `DefaultUiLanguage` first, so `selectLanguage()` never turns a page. 78 captures, 27 new findings: the `popup-info` serial `text-covered` in the other 24 languages, a cosmetic `lv` descender contact, and an invisible button-shadow contact on pages 2 and 3; settings and language menu page 1 have 0. **For the panel-ui team, not layout (manual findings M10 and M11): `Catalá` is misspelled (Catalan writes `Català`), and `Pусский` starts with a Latin `P`, in `locales.ts`.** Findings in total 723; 95 tests (see "Info, settings, and language popups (Q17, 2026-10-22)"). **On 2026-10-22 the manual findings for the panel-ui team were brought up to date: M10 to M16, including a full comparison of the localization files ("Translation gaps (M12)"): 51 of 134 keys are missing in at least one language, 20 are shown in English in our captures, and 26 of the `de` scenarios show English text.** Q18 (2026-10-22) captured the pricing, history, and system information popups: `popup-pricing` (all four price components, VAT, and a valid-until date through the new `tariff` field) and `popup-pricing-parking-periods` (two parking periods) and `popup-history` (20 synthetic ncm entries through `sessionHistory`, published while the popup is open) in 25 languages, and the 3 `SysInfoMenu` tabs in `en` from `system-information.json`. On the user's decision, a `SysInfoMenu` capture clears other stations' retained inventory, runtime status, sysmetrics, counters, and sessions before it publishes its own, and clears its own afterwards (do not run them against a running stack); `fullstack.js backup` and `restore` now also cover the inventory and PMC runtime status topics. `text-clipping` no longer reports text that a scroll area hides completely (no existing finding changed). 78 captures, 8 new findings (D29 to D32: the history `Max power` header cut in `bg`, `et`, `pl`), and manual findings M17 to M24: **`lt` shows a raw `{{data}}`, `sk` drops the date and VAT rate, and in 8 languages the parking-period label runs into its price**. 9 more pricing keys are shown in English (M12). Findings in total 731; 99 tests (see "Pricing, history, and system information popups (Q18, 2026-10-22)"). Q19 (2026-10-23) ran `popup-regulatory` in 25 languages: 0 findings, the widest line (`lv`) ends 198 px before the screen edge, and `regulatory.total_energy` is shown in English in 19 languages (moved to the first table of "Translation gaps (M12)"); findings in total still 731 (see "Regulatory popup (Q19, 2026-10-23)"). Q20a (2026-10-23) inventoried every panel-ui timer: 7 layouts are not yet captured, in 4 groups: the SLAC notices `slac_retry` (20 s after `slacBeginTimestamp`) and `slac_retrying` on `CableDetected`, the authentication countdown (our prompts set `AuthorizationTimeOut: 0`, the fixtures have 180), the connect-cable countdown on the uncaptured auth-first page, and the 3 authorize-to-stop notices. Popup and focus expiry, dimming (a hardware brightness request), and the language reset add no layout; ad mode is dead code and `charging ended N minutes ago` is never rendered. The user decided Q20b covers all four groups, and Q20 is split into Q20a to Q20c (see "Time-based transitions (Q20a, 2026-10-23)"). Q20b (2026-10-23) added the 15 scenarios and captured them in `en`: 2 SLAC notices (`slacNotice`), the authentication countdown on the 8 prompt method sets (`authorizationTimeOut`), the new auth-first `single-auth-connect-cable` base and its countdown variant (`countdownSecondsLeft`), and the 3 authorize-to-stop notices (`authorizationEvent`). Countdown due times are set again at every publication (`dueTimes`, `refreshDueTimes`), so the clocks read `2:59` and `0:58` in every capture (`expectedClock`). The `focused` concern was unfounded. The screenshot-mode card image next to a notice spilled off the popup onto the charging page (4 to 5 false findings per notice), so on the user's decision the captures turn off the popup's `screenShotMode` through `window.ng` once the notice shows, and the notices render as on a charger with 0 findings. 0 new findings (the 2 SLAC captures keep the base's progress-bar overlap), findings in total 733; 104 tests (see "Time-based transition captures (Q20b, 2026-10-23)"). Q20c (2026-10-23) ran the 15 Q20b scenarios in 25 languages, 375 captures in 39 minutes: 142 new findings, of which 140 repeat their base scenario finding by finding (the SLAC captures the progress-bar overlap D17, the EMV countdown prompts D6, D7, D19, D20); the only new one is D33, the wider `se` `STOPP` button cutting about 8 px off the connect-cable plug tip (cosmetic, 2). Every SLAC line stays on one line; the `lb` wrong-card notice fills 5 lines and ends 17 px above the popup bottom. All new keys are translated in all 24 languages. Findings in total 875 (see "Time-based transitions in 25 languages (Q20c, 2026-10-23)"). Q20 is complete. Q21 (2026-10-23) inventoried 19 non-popup states (see "State inventory (Q21, 2026-10-23)"): the initializing screen, the boot-grace maintenance, and the reservation note are blocked by screenshot mode and will be set through `window.ng` (user decision); Q25, Q26, and Q28 were re-scoped and Q35 (display messages) added; the code review found M25 (the emergency-stop alert is never shown) and M26 (the triple middle hides reservations). Q22 (2026-10-23) added the `reservations` scenario field and 5 reservation scenarios (see "Reservation scenarios (Q22, 2026-10-23)"). Q21's "blocked" was only true for the triple left and right columns, so no `window.ng` was needed: single and dual show the note in screenshot mode, and the triple gets `ShowPowerRange: true`. On the user's instruction the language count is now assessed per step (see "Language scope per step (user, 2026-10-23)"): `en` and `fi` for the ready screens, because only they have the keys, checked by 23 pixel-identical fallback captures; `en` for the prompts. 8 captures, 2 new findings (D34: the triple middle hides the reservation number and time behind the plug icon), 877 in total; manual findings M27 (reservation id 0 shown as available) and M28 (EMV-only prompt of a reserved connector), M26 corrected; 105 tests. Q22b (2026-10-23) set `ShowPowerRange: true` on the 6 `triple-*` scenarios and the 2 triple popups, so the left and right supplementary notes show as on a charger; the setting changes nothing else in panel-ui. 150 captures in 25 languages plus the 2 popups in `en`: no findings file changed, 877 in total, and only the note boxes differ from the earlier captures (see "Triple supplementary notes (Q22b, 2026-10-23)"). Q23a (2026-10-26) split Q23 after the source showed that a `Stopped` session always goes to the ended page: on the single full stack, evsim SLAC and insulation-test failures end `Stopped` with `checkConnection`, and the real panel shows `CHARGING ENDED` with a green check, `+0.00 kWh`, and the untranslated `Other`, never `Could not start charging` (M29, M30); from the source, the check-connection screen is reachable only on CHAdeMO and AC `LOCKING_FAILED`. The Q23b scenarios and languages are decided (see "Error states on a real stack (Q23a, 2026-10-26)"). Q23b (2026-10-26) added the connector `session` field (sessmgr session fields merged last; `null` removes one) and the 5 error scenarios, 103 captures. `single-ended-start-failed` is pixel-identical in `en` to the real panel apart from the stack's demo label, and clean in 25 languages. The reachable CHAdeMO check-connection screen hides its long detail under the soft buttons and off the screen (D38), and the ended page hides the start of its raw code list under the battery image (D35). The detector had missed D35, so on the user's choice `text-covered` now also reports opaque decorative images (`_bgr`, `.background`, toolbar, button, and name-bar images) painted over glyphs inside the text's box, only when image and text belong to the same screen (not a popup over another screen). A full rerun of all 1818 captures found 2 more real ones (D24) and no false positives: 1081 findings in total (see "Error scenarios (Q23b, 2026-10-26)"). The next step is Q24 (see the work queue). The user asked to stop after every completed step so they can decide whether to continue in the same session. The Q5f review sheets stay available as an option (`npm run review:sheets`); review continues with the individual PNGs. All remaining work is split into the "Work queue" below: one step per session, each ending with a commit, so any session can start from the first step whose status is not `Done`. No local stack was running on 2026-10-16; any capture overwrites retained config, so wrap captures with `node src/fullstack.js backup` and `restore` if a stack runs again.

| Date | Work | Result | Commit |
| --- | --- | --- | --- |
| 2026-10-02 | Single-connector scenarios compared with the local single full stack (see "Single-stack comparison results") | Fixed a missing plug type in `single-ready`/`single-maintenance`, a hidden dependency on the broker's online status, and a playlist-download race. Full matrix rerun: only `single-charging` changed (mobile-QR text overflows in 10 languages) | `4fb6359` |
| 2026-10-05 | Dual scenarios compared with the local dual stack (see "Dual-stack comparison results") | All three match; nothing had to change | `8e9300a` |
| 2026-10-05 | Hidden-text check for overflowing text, phases 1 to 3 (see below) | `text-overflow` reports images painted in front of the spilled text; `single-charging` `lt` is now labeled hidden behind the STOP button image | `ca5e2b0` |
| 2026-10-05 | Panel-ui layout patterns (see the section above) | Documented why the panel layout produces these findings | `931bdec` |
| 2026-10-05 | Hidden-text check, phase 4: rerun the 110 captures with a `text-overflow` | Counts unchanged; only the `triple-charging` `nl`, `ru`, `hu`, and `lb` heading gained the hidden-behind-`icon_power.png` label | `7ca98e5` |
| 2026-10-06 | Authorization and payment, step 1: panel-ui inventory | Four rendering places, 9 prompt variants, overlay lifetimes, and the capture-timing problem (see "Authorization and payment evidence") | `f2caa8e` |
| 2026-10-06 | Authorization and payment, step 2: sessmgr fields per state | Field values and source locations for every state, the event publishers, three inventory corrections, and what the local stacks can produce (see "Sessmgr fields per state") | `65bf6bd` |
| 2026-10-06 | Authorization and payment, step 3: capture mechanism | Timing experiment: overlays appear 10 to 20 ms after a state change and capture takes about 60 ms of the 2 s window. Found the simple-notification panel bug and the fixture playlist overrides (see "Capture mechanism") | `a2a0b3f` |
| 2026-10-06 | Authorization and payment, step 4: playlist decision and state sources | Authorization scenarios drop the operator's authorization playlist positions. Every state can be captured synthetically; four are compared with the single stack (see "State sources") | `f35a6d1` |
| 2026-10-06 | Authorization and payment, step 5a: nine authentication prompt variants in 25 languages | `Bank card` truncated in 9 languages in every EMV variant; found the retained `TariffCostCtrlr` dependency; vertical clipping false positive fixed. Annotated the pending rerun of every scenario without the operator playlist | `af148be` |
| 2026-10-07 | Authorization and payment, step 5b: two-phase capture | `switchTo` scenarios switch the republished state after language selection; the 2 s `ReadingTag` overlay is captured 58 to 60 ms after it appears, with verified retry (see "Two-phase capture") | `c3078f9` |
| 2026-10-07 | Authorization and payment, step 5c: seven overlay scenarios in 25 languages | `InvalidAuth` detail unreadable (black on black) in 11 languages; `ReadingTag` 4-line wrap in `es`/`ca`; `de`/`it` lack the `InvalidAuth` translation. Detector now reports text inside an image box when it lies on image pixels of its own color (see "Overlay scenarios") | `a2468d4` |
| 2026-10-08 | Work queue Q1: authorize-to-stop occlusion fix | Only background images hide the content under a popup; both authorize-to-stop `en` captures 0 findings | `19c24b5` |
| 2026-10-08 | Work queue Q2: regression for the occlusion fix | 34 captures, no findings file changed | `8f4995b` |
| 2026-10-08 | Work queue Q3: authorize-to-stop in 25 languages | 0 findings in all 50 after ignoring image contacts behind the popup panel; 160 regression captures unchanged | `a56694e` |
| 2026-10-09 | Work queue Q4: authorize-to-stop documentation | "Authorize-to-stop scenarios" section; priority row 10 updated | `63cde60` |
| 2026-10-09 | Work queue Q5: `rfid` prompt against the single full stack | Pre-charge sessions lacked `stopAvailable: true`; fixed, rerun queued as Q5b | `6c72118` |
| 2026-10-09 | Work queue Q5b: rerun the 20 pre-charge, prompt, and overlay scenarios | 19 unchanged; `single-auth-prompt-mobile-emv` gained a false `STOP` contact, fix queued as Q5d | `e315657` |
| 2026-10-09 | Work queue Q5c: glyph ink on the baseline | Visual review found clipped descenders the detector missed; fixed, full rerun queued as Q5e | `5a611e7` |
| 2026-10-12 | Work queue Q5d: opaque image between the touched image and the text | Any opaque image painted between hides the contact pixel; `single-auth-prompt-mobile-emv` `en` false `STOP` contact gone | `9084175` |
| 2026-10-12 | Work queue Q5e: full rerun, 876 captures | 469 to 515 findings; expected changes plus about 55 invisible descender contacts on near-white image pixels, kept reported | `50c3336` |
| 2026-10-12 | Work queue Q5f: language review sheets | 36 sheets cover all 876 captures, flagged or not; Q5g to Q5i queued | `5027288` |
| 2026-10-12 | Work queue Q5i: image-over-image experiment | Visa/RFID overlap found; 117 pairs in 36 `en` captures, mostly intended layers; opt-in only, findings unchanged | See git log |
| 2026-10-13 | Work queue Q5j: `image-overlap` finding with an allow list | 5 new findings in the 36 `en` captures (Visa/RFID, 4 progress bars over the plug), 93 allowed pairs; about 334 ms more per capture | See git log |
| 2026-10-13 | Matrix failure handling, before Q5k | A failed capture no longer stops the run; the matrix stops after 3 failures in a row (broker or panel-ui down), lists a rerun command per failed capture, and exits with code 1. A failed capture leaves its old findings section, so the summary is the only sign of it. 72 tests | See git log |
| 2026-10-13 | Work queue Q5k: full rerun with `image-overlap`, 876 captures | 515 to 640 findings: exactly the expected 125 `image-overlap` findings (Visa/RFID, progress bar over the plug), 2421 allowed pairs, nothing else changed | See git log |
| 2026-10-14 | Work queue Q6: `CheckingTag` and `InvalidAuth` against the single full stack | Session fields match the synthetic `switchTo`; only expected pixel differences; `screenshot:full --trigger` added; config restored | See git log |
| 2026-10-14 | Work queue Q7: EMV prompt against the single full stack | Only the demo label differs; EMV terminal removed again, config restored | See git log |
| 2026-10-14 | Work queue Q8: authorization and payment documentation (5f) | COVERAGE.md lists all 18 authorization scenarios with current counts and full-stack results, and the pre-charge `image-overlap`; README status line; priority rows 6 and 10; authorization and payment marked complete | See git log |
| 2026-10-14 | Work queue Q9: rerun without the operator playlist, single-connector main screens | Playlist reduced to `lastModified` and explicit tariff config in every scenario; 200 captures, only `single-ready` lost its ignored English-text overflow | See git log |
| 2026-10-14 | Work queue Q10: rerun without the operator playlist, dual, triple, and `reference-charging` | 226 captures; only `dual-unavailable` changed: heading clipping gone because the container moves without the customer image; `bg` heading now over the CSS divider (manual finding) | See git log |
| 2026-10-15 | Work queue Q10b: `text-line-intersection` finding type | Glyph pixels on thin CSS lines, with covered and hidden checks; `CSS_LINES` survey removed. 37 survey captures: only `dual-unavailable` `bg` gained the divider finding (166 glyph pixels). 75 tests | See git log |
| 2026-10-15 | Work queue Q10c: dual and triple in 25 languages for `text-line-intersection`, plus clip-aware contacts | First run: 6 false divider contacts in `triple-unavailable-ac` (heading clipped before the divider). Fixed: image, line, and overflow contacts use the text's clip box; 76 tests. 205 contact captures rerun: only the false `ru` bank-card contact removed in 3 EMV prompts; 638 to 635 findings (see "Q10c results") | `9d07478` |
| 2026-10-15 | Q10c follow-up: ellipsis named | `text-clipping` gets `ellipsis: true` and `(truncated with an ellipsis)` when the browser draws `...`, including sub-pixel cases; 78 tests. 250 prompt captures rerun: the 45 known truncated `Bank card` labels gained the label, nothing else changed (see "Q10c results") | See git log |
| 2026-10-16 | Work queue Q11: rerun without the operator playlist, authorization scenarios | 450 captures, all exit 0; no findings file changed (161 findings); the rerun without the operator playlist is complete (see "Q11 results") | See git log |
| 2026-10-16 | Work queue Q12: `single-ready` publication test | Structure filtering, routing, the published connector state, and explicit metadata are tested; 79 tests | See git log |
| 2026-10-16 | Work queue Q13: findings inventory | 635 detector findings in 24 groups plus 9 manual findings, one verdict each; badge contacts cosmetic, `nl` alpha-1 contact not visible (see "Findings inventory (Q13, 2026-10-16)") | See git log |
| 2026-10-19 | Work queue Q15b: popup capture | Three popup scenarios in `en`, 0 findings; the content no longer depends on retained broker data; manual finding in the `popup-info` footer; detector gap queued as Q15c (see "Popup capture implementation (Q15b, 2026-10-19)") | See git log |
| 2026-10-19 | Work queue Q15c: `text-covered` | Text under an opaque CSS box in front of it is reported; `popup-info` `en` serial line found; 876 existing captures rerun, no findings file changed, 636 findings; 84 tests (see "Detector change: text under an opaque CSS box (Q15c, 2026-10-19)") | See git log |
| 2026-10-20 | Work queue Q16a: `ChargingDetails` evidence | Translated text is `Pin temperature:` and 5 canvas limitation labels, never drawn so far (no session history); dual, triple, and AC need `en` only; `de`/`it` lack both keys; synthetic history designed, Q16 split into Q16a to Q16e (see "`ChargingDetails` evidence (Q16a, 2026-10-20)") | See git log |
| 2026-10-20 | Work queue Q16b: synthetic charging history | `chargingHistory` field with a stepped clock and a `window.ng` check; the 5 limitation labels drawn in `en`, 0 findings (see "Charging history implementation (Q16b, 2026-10-20)") | See git log |
| 2026-10-20 | Work queue Q16c: dual, triple, and AC `ChargingDetails` | Opened through `SWITCH_CONNECTOR` and the battery tap; dual identical to single, triple differs only by its recorded display flags, AC shows the phase table; 0 findings (see "Dual, triple, and AC `ChargingDetails` (Q16c, 2026-10-20)") | See git log |
| 2026-10-20 | Work queue Q16d: `ChargingDetails` in 25 languages | 150 captures, 0 findings; every limitation label and the pin header fit; `de`/`it` limitation labels and 5 languages' pin header in English; left-edge label clipping possible after a segment touch, queued as optional Q16f (see "`ChargingDetails` in 25 languages (Q16d, 2026-10-20)") | See git log |
| 2026-10-20 | Work queue Q16e: limitation reasons on the main charging screen | `powerLimitation` connector field and 4 `single-charging-limit-*` scenarios; 100 captures, 52 findings, 4 new: a third label line hidden under the mobile QR (`Charger` `pl` `is` `sk`, `Grid` `lt`), the same class as D5; `Queue` is synthetic only (sessmgr never publishes it) (see "Limitation reasons on the main charging screen (Q16e, 2026-10-20)") | See git log |
| 2026-10-21 | Work queue Q16f: limitation labels at the graph edges | Canvas text recorder and `canvas-text-clipping` finding; `popup.touchSegment`; 6 edge scenarios, 22 captures: 8 new findings, the wide `vehicle_limit`, `charger_max`, and `grid_limit` labels cut 6 to 14 px at the left screen edge when a short first segment is focused; the latest-segment labels fit. Popup touches are now held until the touch block is up, and history captures wait for the translated label (see "Limitation labels at the graph edges (Q16f, 2026-10-21)") | See git log |
| 2026-10-22 | Work queue Q17: info, settings, and language popups | `popup.page`; `popup-settings`, `popup-language-menu`, and pages 2 to 4; 78 captures, 27 new findings (see "Info, settings, and language popups (Q17, 2026-10-22)") | `b405b8e` |
| 2026-10-22 | Work queue Q18: pricing, history, and system information popups | `tariff`, `tariffCostController`, `sessionHistory`, `systemInformation`, `timezone`, `popup.tab`; scroll-hidden text no longer `text-clipping`; 78 captures, 8 new findings, manual findings M17 to M24 (see "Pricing, history, and system information popups (Q18, 2026-10-22)") | `8447455` |
| 2026-10-23 | Work queue Q19: regulatory popup in 25 languages | 25 captures, 0 findings; `regulatory.total_energy` in English in 19 languages, added to M12 (see "Regulatory popup (Q19, 2026-10-23)") | `88ca209` |
| 2026-10-23 | Work queue Q20a: time-based transitions inventory | 7 uncovered layouts in 4 groups; Q20 split into Q20a to Q20c; user decided Q20b covers all four groups (see "Time-based transitions (Q20a, 2026-10-23)") | See git log |
| 2026-10-23 | Work queue Q20b: time-based transitions in `en` | 15 scenarios: 2 SLAC notices, 8 countdown prompts, auth-first connect cable with and without its countdown, 3 authorize-to-stop notices; due times refreshed at every publication; notices rendered as on a charger through `window.ng` (user decision); 0 new findings, 104 tests (see "Time-based transition captures (Q20b, 2026-10-23)") | See git log |
| 2026-10-23 | Work queue Q20c: time-based transitions in 25 languages | 375 captures, all clocks and notices verified; 140 findings repeat the base scenarios (D6, D7, D17, D19, D20), 2 new cosmetic `se` findings (D33, `STOPP` button over the plug tip); the `lb` wrong-card notice fills 5 lines, 17 px above the popup bottom; findings in total 875 (see "Time-based transitions in 25 languages (Q20c, 2026-10-23)") | See git log |
| 2026-10-23 | Work queue Q21: non-popup state inventory | 19 states with source, trigger, translated text, and minimum publications; 3 blocked by screenshot mode, to be set through `window.ng`; Q25, Q26, Q28 re-scoped and Q35 (display messages) added by user decision; manual findings M25 (the emergency-stop alert is never shown) and M26 (the triple middle hides reservations) (see "State inventory (Q21, 2026-10-23)") | See git log |
| 2026-10-23 | Work queue Q22: reservation scenarios | `reservations` field, 5 scenarios, 8 captures in `en` and `fi` (ready) or `en` (prompts), chosen under the new per-step language rule; 2 new findings (D34, triple middle note behind the plug icon), M27 (id 0 shown as available), M28; Q21's "blocked" corrected (see "Reservation scenarios (Q22, 2026-10-23)") | See git log |
| 2026-10-23 | Work queue Q22b: triple supplementary notes | `ShowPowerRange: true` on the 6 `triple-*` scenarios and the 2 triple popups, so the left and right notes show as on a charger; 152 captures, no findings file changed, 877 in total (see "Triple supplementary notes (Q22b, 2026-10-23)") | See git log |
| 2026-10-26 | Work queue Q23a: error states on the single full stack | Q23 split; evsim SLAC and insulation failures end `Stopped`, and the real panel shows `CHARGING ENDED` instead of the check-connection screen (M29), with the untranslated `Other` (M30); reachable only on CHAdeMO and AC `LOCKING_FAILED`; Q23b scenarios and languages decided; config restored (see "Error states on a real stack (Q23a, 2026-10-26)") | See git log |
| 2026-10-26 | Work queue Q23b: error scenarios | Connector `session` field; 5 scenarios, 103 captures; `single-ended-start-failed` `en` pixel-identical to the real panel except the demo label; `text-covered` now also reports decorative images over text in the same screen; full rerun of 1818 captures: 204 new findings (D35 to D41, 2 more in D24), 1081 in total (see "Error scenarios (Q23b, 2026-10-26)") | See git log |
| 2026-10-22 | Manual findings M10 to M16 for the panel-ui team | Wrong native names `Catalá` and `Pусский` (M10, M11); full key comparison of the localization files: 51 keys missing somewhere, 20 shown in English in our captures, 26 `de` scenarios with English text (M12, "Translation gaps (M12)"); wording (M13, M14); the Q16f graph timing bugs (M15, M16) | See git log |

Authorization and payment (priority 10), complete; kept for reference:

| Step | Action | Notes |
| --- | --- | --- |
| 1 | Inventory the rendered authorization and payment states in panel-ui | Done 2026-10-06, see "Authorization and payment evidence" |
| 2 | Check which fields sessmgr really publishes for each state | Done 2026-10-06 from source, see "Sessmgr fields per state". Original task: start in `charger-node-mono/projects/services/sessmgr`. For each panel state in the evidence tables, record the sessmgr source location and the exact values of `authorized`, `authorizationMethod`, `authorizationState`, `authorizationReadingCard`, `authorizationFailedDetail`, `authorizationStartedInFreeMode`, `emvDeviceState`, `mustAuthorizeBeforeTime`, `active`, and `chargingState`, and who publishes `kempower/<sat>/0/authorizationevent` with which `type`. Also check whether evsim or the local single stack can produce RFID, pending, and failed authorization |
| 3 | Decide the capture mechanism | Done 2026-10-06, see "Capture mechanism". Prompt: static scenario. Overlays: two-phase scenario that switches the republished state after language selection. Authorize-to-stop: `forcedPage=authToStop`. Simple notifications: blocked by a panel bug. Fixture playlist overrides decided in step 4 |
| 4 | Decide which states need mocks or the full stack | Done 2026-10-06, see "State sources". All synthetic; evsim has an EMV terminal simulator; compare the `rfid` prompt, `CheckingTag`, `InvalidAuth`, and one EMV prompt with the single stack |
| 5 | Add the scenarios, run them in 25 languages, review, and compare with the local single stack where possible | Done 2026-10-14: prompt variants (see "Authentication prompt scenarios"), two-phase capture (see "Two-phase capture"), overlays (see "Overlay scenarios"), authorize-to-stop (see "Authorize-to-stop scenarios"), and the full-stack comparisons Q5 to Q7 |

Step 5 remaining work, in this order:

| Sub-step | Work | Details |
| --- | --- | --- |
| 5b | Two-phase capture in `src/screenshot.js` | Done 2026-10-07, see "Two-phase capture". Original task: a scenario declares the session fields to switch to. Publish the prompt state, select the language, wait for network idle, then put the switched state into the 500 ms republication loop. Capture, measure, and annotate as soon as the overlay is visible, then check it is still visible; retry otherwise (rules in "Capture mechanism") |
| 5c | Overlay scenarios, 25 languages each | Done 2026-10-07, see "Overlay scenarios". Original task: `single-auth-reading-tag` exists (`en`, `lt`, `hu` captured); copy its shape with a different `switchTo` and add each name to `FIXTURE_FILES` in `src/scenario.js`. `ReadingTag` (`authorizationReadingCard: true`), `CheckingTag` (`AUTHORIZATION_PENDING`, `RFID_TOKEN`), `CheckingEV` (`EVMAC`), Plug and Charge (`CONTRACT`, `pnc.png`), `Authenticated` (`AUTHORIZED`, `RFID_TOKEN`), `InvalidAuth` (`AUTHORIZATION_FAILED`, `ReservationTokenMismatch`, the longest detail), EMV declined (`CardNotAccepted`). Field values in "Sessmgr fields per state"; no `chargingStartTime`. `switchTo.overlay` is the display state: Plug and Charge uses `CheckingTag`, EMV declined uses `InvalidAuth`. `CheckingEV` has a transparent background, so the prompt underneath stays visible and measured; review its findings with that in mind |
| 5d | Authorize-to-stop | Done 2026-10-08, see "Authorize-to-stop scenarios". Original task: `forcedPage=authToStop` on a `single-charging` normalization, without the operator playlist positions; one RFID and one EMV image variant (by `authorizationMethod`) |
| 5e | Full-stack comparison on `start_all_apps_single_2.0.sh` | Done 2026-10-14 in Q5, Q6, and Q7. Original task: `rfid` prompt (static), `CheckingTag` (evsim `rfid delay20000`), `InvalidAuth` (evsim `rfid invalid`), and one EMV prompt last (evsim `emv_enable`, restart sessmgr and evsim, restore `system_structure`). Exclude the animated RFID logo and progress frames from pixel comparisons. Use `src/fullstack.js backup` first and `restore` at the end |
| 5f | Update COVERAGE.md, the priority table, and this table | Done 2026-10-14 in Q8. The pending full rerun (see "Pending: rerun every scenario without the operator playlist") runs next, as Q9 to Q11 |

#### Work queue

Rules for every step:

| Rule | Why |
| --- | --- |
| Do one step per session, then commit | The session can stop at any step boundary without losing work |
| Before committing, set the step's status to `Done` with the date and a one-line result, and record details in the matching evidence section | The next session starts from this table, not from chat history |
| Start each session with `git status` and `npm test` | Confirms the tree is clean and the detector still passes |
| If a step turns out larger than expected, split it here into `a`/`b` rows before continuing | Keeps every step resumable |
| Full-stack steps start with `node src/fullstack.js backup` and end with `restore` in the same session | The broker's retained config must not stay changed between sessions |

| Step | Work | Pass condition | Status |
| --- | --- | --- | --- |
| Q1 | `npm test`; capture `single-auth-to-stop-rfid` and `-emv` in `en` | All tests pass; the charging-screen false positives are gone | Done 2026-10-08: detector fixed to background images only, 57 tests, both `en` 0 findings |
| Q2 | Regression for the `isFullyCovered` change: one `en` capture per other scenario (34 scenarios, loop `npm run analyze:matrix -- --scenario <name> --language en`), then `git diff findings/` | Only `en` sections change, and only by dropping elements that a background image really covers; review every change visually | Done 2026-10-08: 33 scenarios in `en` plus `reference-charging` in `hu` (its only language); `git diff findings/` empty, so the change affects only the authorize-to-stop popup |
| Q3 | Both authorize-to-stop scenarios in all 25 languages (50 captures) | Flagged languages reviewed visually and classified | Done 2026-10-08: 0 findings in all 50 (`sk`, `cs`: one ignored minor overflow on the charging heading). Needed a second detector fix, see "Authorize-to-stop scenarios" |
| Q4 | Write the "Authorize-to-stop scenarios" evidence section (scenarios, inputs, findings, detector fix), update the priority table row 10 | Documentation matches the findings files | Done 2026-10-09: section written with both detector changes and worked examples; priority row 10 updated |
| Q5 | Full stack 5e, part 1: `start_all_apps_single_2.0.sh`, backup, `rfid` prompt compared in `en` | Differences explained (exclude the animated RFID logo); restore | Done 2026-10-09: found missing `stopAvailable: true` (instructions button instead of `STOP`), fixed; afterwards only the evsim demo label differs. Config restored. See "Full-stack comparison of the `rfid` prompt" |
| Q5b | Rerun the 20 scenarios built on `configurePreparingState()` (`single-cable-detected`, `single-ev-detected`, `single-insulation-test`, `single-preparing`, 9 `single-auth-prompt-*`, 7 overlay scenarios) in 25 languages, 500 captures | `git diff findings/` reviewed; changes only near the bottom-right `STOP` button, each explained | Done 2026-10-09: 19 scenarios unchanged; `single-auth-prompt-mobile-emv` gained a false `STOP`/bank-card contact in every language (see "Rerun with `STOP`"); fix queued as Q5d |
| Q5c | Detector: place glyph ink on the font baseline and measure each wrapped line from its own text | Clipped `g`/`j` descenders found in the Q5b review are reported; tests fail on the old detector | Done 2026-10-09: 60 tests; `et` `Pangakaart` now flagged; findings rerun in Q5e (see "Detector change: glyph ink sits on the baseline") |
| Q5d | Detector: ignore image contact pixels hidden by an opaque image painted between the image and the text (here `button_bottom_right.png`). Decide the rule first: any opaque image, or only soft-button images, given Q1's lesson that any opaque image as cover hid real collisions | Test covers the case; the `single-auth-prompt-mobile-emv` `en` contact is gone | Done 2026-10-12: user chose any opaque image, per pixel, only between image and text; 61 tests; `en` 0 findings (see "Detector change: opaque image between the touched image and the text") |
| Q5e | Rerun every scenario in every captured language (36 scenarios, 876 captures) for Q5c and Q5d | `git diff findings/`: new descender clippings as predicted, the 25 false `STOP` contacts gone, every other change explained and reviewed visually | Done 2026-10-12: 469 to 515 findings; `STOP` contacts gone, `hu`/`et` clippings added; about 55 invisible near-white descender contacts kept reported by decision (see "Full rerun after Q5c and Q5d") |
| Q5f | Language review sheets: per scenario the clean reference plus every region that differs by language, cropped from all languages (`npm run review:sheets`) | One sheet per scenario; language-independent problems such as the Visa/RFID overlap visible in the reference | Done 2026-10-12: 36 sheets, 67 tests (see "Language review sheets"). Kept as an option; user found it not faster than the individual PNGs |
| Q5g | Review ledger for detector findings: verdict per group (scenario, finding type, image, languages, text) with a size limit, seeded from earlier decisions; findings Markdown labels verdicts and a summary lists `PENDING` groups | Earlier verdicts survive a rerun; a new language, text, image, or larger size makes a group `PENDING` | Optional, not scheduled (2026-10-12) |
| Q5h | Approved baseline: fingerprints of reviewed captures in git, animated regions masked; after a rerun only changed captures get new sheets | A rerun with no pixel change produces nothing to review | Optional, not scheduled (2026-10-12) |
| Q5i | Image-over-image experiment on the 36 `en` captures: two content images with opaque pixels at the same place, background images and popup panels excluded | Finds the Visa/RFID overlap; keep only if the rest is low noise; `git diff findings/` stays empty | Done 2026-10-12: found, but 1 bug among 117 pairs (mostly intended icon and animation layers); kept off by default (`IMAGE_OVERLAPS=1`), user to classify (see "Image-over-image experiment results") |
| Q5j | Implement the `image-overlap` finding with the allow list (see "Plan: `image-overlap` finding with an allow list"): allow-list JSON, matching with `*` and either direction for unknown order, contrasting-pixel threshold, finding and ignored entries, findings Markdown, annotation, tests; remove the `IMAGE_OVERLAPS` switch. Check on the 36 `en` captures (`hu` for `reference-charging`) | `npm test` passes; in `git diff findings/` the only new findings are `single-auth-to-stop-emv` and the 4 progress-bar scenarios; every other change explained. Measure the extra time per capture | Done 2026-10-13: exactly those 5 new findings, otherwise only `allowed-image-pair` counts; 69 tests; on average 334 ms more per capture (see "`image-overlap` finding results") |
| Q5k | Full rerun, all 36 scenarios in every captured language (876 captures, about 1.5 hours) | The matrix exits with code 0, or every failed capture listed in its summary is rerun; `git diff findings/` matches "Expected effect of the Q5k rerun"; every other new `image-overlap` reviewed and either listed or kept | Done 2026-10-13: exit code 0, 515 to 640 findings, exactly the expected 125 new `image-overlap` findings, no other change (see "Full rerun with `image-overlap`") |
| Q6 | Full stack 5e, part 2: `CheckingTag` (evsim `rfid delay20000`) and `InvalidAuth` (evsim `rfid invalid`) in `en` | Differences explained (exclude progress frames); restore | Done 2026-10-14: session fields match; pixels differ only in the progress frames, the demo label, and the intentionally longer `InvalidAuth` detail; new `--trigger` option; config restored (see "Full-stack comparison of `CheckingTag` and `InvalidAuth`") |
| Q7 | Full stack 5e, part 3: one EMV prompt (evsim `emv_enable`, restart sessmgr and evsim) in `en` | Differences explained; `system_structure` and the rest restored | Done 2026-10-14: `single-auth-prompt-emv` differs only by the demo label; `system_structure` restored and sessmgr and evsim restarted without EMV (see "Full-stack comparison of the EMV prompt") |
| Q8 | 5f: update COVERAGE.md, README if commands changed, priority table, and the dated table above | Authorization and payment marked complete | Done 2026-10-14: COVERAGE.md has the 7 overlay and 2 authorize-to-stop scenarios, the pre-charge `image-overlap`, and the full-stack results; README commands were already current (only the status line changed); priority rows 6 and 10 updated |
| Q9 | Pending rerun without the operator playlist, part 1: single-connector main screens (`single-ready`, pre-charge states, `single-charging`, `single-ended`, `single-maintenance`) in 25 languages | `git diff findings/` reviewed; every change explained (see "Pending: rerun every scenario without the operator playlist") | Done 2026-10-14: every scenario now publishes the playlist with only `lastModified` plus explicit `TariffCostCtrlr` and tariffs; 200 captures, only `single-ready` changed (one ignored minor overflow fewer per language, the English operator text); findings counts unchanged (see "Q9 results") |
| Q10 | Pending rerun, part 2: dual and triple scenarios, `reference-charging` | Same | Done 2026-10-14: 226 captures; only `dual-unavailable` changed: without the customer image the right container moves 35 px left, so the `bg`/`pl`/`ca` heading clipping is gone, but `bg` now runs over the CSS divider (manual finding, see "Q10 results") |
| Q10b | Turn the CSS line survey into a finding type (for example `text-line-intersection`): same line rule, glyph pixels above `paintedPixelTolerance`, covered and hidden checks like image contacts, findings Markdown, annotation, tests; remove the `CSS_LINES` switch | `npm test` passes; `dual-unavailable` `bg` reports the divider; the 37 survey captures otherwise unchanged | Done 2026-10-15: `text-line-intersection`, 75 tests; of the 37 captures only `dual-unavailable` `bg` changed (166 glyph pixels on `div.panel-divider`, checked visually); see "Q10b results" |
| Q10c | Rerun the 9 dual and triple scenarios in 25 languages (225 captures) for Q10b | `git diff findings/`: only new line findings, each checked visually | Done 2026-10-15: the 6 new findings (`triple-unavailable-ac` heading on the right divider) were false, because clipping was ignored; contacts made clip-aware (user decision), 76 tests; 205 contact captures rerun, only the false `ru` bank-card contact in 3 EMV prompts removed; follow-up: ellipsis truncation is named in `text-clipping` (45 `Bank card` labels) (see "Q10c results") |
| Q11 | Pending rerun, part 3: all authorization scenarios | Same; expected unchanged because they already drop the playlist | Done 2026-10-16: 18 scenarios x 25 languages = 450 captures, all exit 0; `git diff findings/` empty, 161 findings as committed (see "Q11 results") |
| Q12 | Add the missing `single-ready` publication test (structure filtering, explicit metadata) | Test passes | Done 2026-10-16: `test/scenario.test.js` checks the single output `output_S1_C2` with one `pmc_1B` route, only `kempower/panel/state/1/2`, the ready CCS2 session at 40 kW, connector name `2`, `40 kW` note, disabled authorization and mobile QR, plug icon, language, and product code `T500P40C5CS`; the fixture's `B`, `20 - 40 kW`, and `T500P40CD5BS` would fail it. 79 tests |
| Q13 | Classify the complete findings inventory: detector findings from `findings/*.md` plus the manual findings in this roadmap ("Design review (manual)", panel bugs) | One table: finding, languages, found by (detector or manual), verdict | Done 2026-10-16: "Findings inventory (Q13, 2026-10-16)"; 24 detector groups (635 findings) and 9 manual findings classified; the badge contacts and the `nl` alpha-1 contact checked visually |

#### Decision: synthetic data for blocked states (2026-10-19)

| Previously blocked | Reason it was blocked | Plan now |
| --- | --- | --- |
| `triple-*` full-stack comparisons | No local triple stack | Check the synthetic triple payloads field by field against the sessmgr publishers instead (Q31); a real comparison is added only if a triple stack becomes available |
| Post-unplug receipt | No representative receipt configuration | Build the receipt and mobile-QR configuration from the fields panel-ui reads (Q29) |
| Mirrored or simultaneous multi-charging | No tester confirmation | Publish the combinations synthetically (Q30); findings are labeled `synthetic, hardware support unconfirmed` |
| Simple notifications | Panel bug: the notice is hidden in the same task it is shown | Synthetic MQTT cannot help, because the panel never renders the notice. Try setting the component state in the browser (Angular dev mode, `ng.getComponent`) so the real template and translations render (Q32); the panel bug stays a manual finding |

Synthetic captures are much better than no coverage: they render the real panel-ui templates, translations, and CSS. Every scenario without a real-source comparison is marked synthetic in COVERAGE.md.

#### Language scope per step (user, 2026-10-23)

Whether a step captures 1, a few, or all 25 languages is assessed for each step, not fixed in advance; the user is not sure which choice is right in general. If one `en` capture with the longest realistic value shows everything that can go wrong, no other language needs checking. Each step records its choice and the reason in its evidence section.

| Question | Answer | Languages |
| --- | --- | --- |
| Does the step add translated text? | No: only numbers, codes, operator text, or a known variant | `en`, with the longest realistic value |
| Is the new text translated in only some languages? | Yes | `en` plus those languages; the others show the English fallback |
| Can other translated text on the same screen move or hit the new element? | Yes, or not sure | All 25 |
| Is the reduced set really enough? | Check once: capture the skipped languages without `--analyze` and compare them pixel by pixel with `en` | Identical: keep the reduced set. Any difference: all 25 |

When in doubt, take all 25: a capture costs about 6 s; the review is the real cost. The reduced set goes into the scenario's `matrixLanguages`, so a matrix run repeats it. First applied in Q22 (see "Reservation scenarios (Q22, 2026-10-23)").

#### Work queue: remaining coverage (2026-10-19)

Same rules as the work queue above: one step per session, then commit; split a step into `a`/`b` rows if it grows. Choose each step's languages as described in "Language scope per step". Each "Inventory" step reads panel-ui (and sessmgr where needed) and records, per surface: where it renders, how it is opened, which MQTT topics and config it reads, how it expires, and how to capture it.

| Step | Work | Pass condition | Status |
| --- | --- | --- | --- |
| Q14 | Popup inventory: `ChargingDetails`, info, settings, language, pricing, history, system information, and the regulatory popup; the `forcedPage` allow list and every popup timer | Evidence section with one row per popup | Done 2026-10-19: 8 popups (see "Popup inventory (Q14, 2026-10-19)"); `Regulatory` is opened by input action only; timers run in screenshot mode; `forcedPage` is likely undone by our language selection, to test in Q15 |
| Q15 | Popup capture mechanism: `forcedPage` or real tap after language selection per popup; how to open the regulatory popup (not in the `forcedPage` allow list); required fixture data | Decision table; one `en` spike capture per mechanism | Done 2026-10-19 from the code: open every popup after language selection by publishing its input action with `source: "PANEL"`, `ChargingDetails` by a touch on `app-battery`; `forcedPage` not used; data needs and languages per popup decided (see "Popup capture mechanism (Q15, 2026-10-19)"). The `en` spikes moved to Q15b |
| Q15b | Implement the `popup` scenario field, extra publications, opening, and retained-topic cleanup (plan in "Popup capture mechanism (Q15, 2026-10-19)"); add `popup-info` and capture it in `en`; then one `en` capture per mechanism: `popup-charging-details` (tap) and `popup-regulatory` (action not in the `forcedPage` allow list) | `npm test` passes; the three `en` captures show the popup; every `.open` selector and the `PANEL` round trip confirmed | Done 2026-10-19: `baseState`, `popup`, `displayController`, `satelliteProductCode`, and `energyCounterWh` scenario fields; the three `en` captures show the popup with 0 findings and are verified open after the capture; 82 tests. Manual finding: the `popup-info` serial line is cut by the 4-button row, not detected (see "Popup capture implementation (Q15b, 2026-10-19)") |
| Q15c | Detector: report text painted under an opaque non-image element, such as the `app-button` box over the `popup-info` serial line; check it on all existing captures for false positives | `popup-info` `en` reports the serial line; reruns of the existing scenarios show no new false positives | Done 2026-10-19: `text-covered` finding; full rerun of 876 captures changed no findings file (see "Detector change: text under an opaque CSS box (Q15c, 2026-10-19)") |
| Q16a | `ChargingDetails` evidence: translated text, dual and triple need, why no limitation label is drawn, synthetic history design | Evidence section and decision | Done 2026-10-20: only `Pin temperature:` (DOM) and the 5 canvas limitation labels are translated; dual, triple, and AC need `en` only; labels need a synthetic history (see "`ChargingDetails` evidence (Q16a, 2026-10-20)") |
| Q16b | Implement `chargingHistory` (scenario function, clock in `src/screenshot.js`, validation) and the 5 `popup-charging-details-limit-*` scenarios; capture each in `en` | `npm test` and `npm run check` pass; each `en` capture shows its label on the latest graph segment | Done 2026-10-20: stepped clock with a `window.ng` check of the sampled history; all 5 labels drawn on the latest segment, 0 findings; 88 tests (see "Charging history implementation (Q16b, 2026-10-20)") |
| Q16c | Dual, triple, and AC `ChargingDetails` in `en` (one capture each, from the charging side) | Popup opens; differences from the single popup explained | Done 2026-10-20: `popup.switchConnector` publishes `SWITCH_CONNECTOR:<id>`, and taps wait out panel-ui's 1 s touch block; dual identical to single, triple lacks 3 blocks because its recorded config has them off, AC shows the phase table; 0 findings; 90 tests (see "Dual, triple, and AC `ChargingDetails` (Q16c, 2026-10-20)") |
| Q16d | `popup-charging-details` and the 5 limit scenarios in 25 languages, about 80 minutes; canvas labels reviewed visually (review sheets), DOM findings classified; `de`/`it` missing keys checked | Findings reviewed visually and classified | Done 2026-10-20: 150 captures, 0 findings; all canvas labels and the `Pin temperature:` header fit in every language; missing keys fall back to English (`pin_temp` is missing in 5 languages, not 2); label clipping at the left edge found in the source only, queued as Q16f (see "`ChargingDetails` in 25 languages (Q16d, 2026-10-20)") |
| Q16e | Main charging screen with the other 4 limitation reasons (`Shared`, `Charger`, `Grid`, `Queue`) in 25 languages | Findings reviewed and classified | Done 2026-10-20: `powerLimitation` connector field, 4 `single-charging-limit-*` scenarios on `baseState: "single-charging"`, 100 captures; 4 new findings, a third label line hidden under the mobile QR, the same class as D5; 91 tests (see "Limitation reasons on the main charging screen (Q16e, 2026-10-20)") |
| Q16f | Optional: limitation label at the graph edges. A popup step that touches a graph segment, and history shapes with a short focused first segment and a short latest segment at the right end of the window; capture the 8 labels wider than 280 px plus `en` | The label positions in the Q16d edge-case table confirmed or ruled out | Done 2026-10-21: new `canvas-text-clipping` finding and `popup.touchSegment`; 6 `popup-charging-details-edge-*` scenarios, 22 captures; 8 labels cut at the left edge after a touch on a short first segment (6 to 14 px), none at the right end; 696 findings; 93 tests (see "Limitation labels at the graph edges (Q16f, 2026-10-21)") |
| Q17 | Info, settings, and language popups (language menu page 1 in 25 languages, pages 2 to 4 in `en`) | Same | Done 2026-10-22: `popup-settings`, `popup-language-menu`, and `-page-2` to `-4` with the new `popup.page`; 78 captures; 27 new findings: `popup-info` `text-covered` in the other 24 languages, a cosmetic `lv` descender contact, and an invisible shadow contact on pages 2 and 3; settings and language menu page 1 0 in 25 languages; 95 tests (see "Info, settings, and language popups (Q17, 2026-10-22)") |
| Q18 | Pricing and history popups in 25 languages; system information in `en` only (3 tabs, not translated) | Same | Done 2026-10-22: `popup-pricing`, `popup-pricing-parking-periods`, and `popup-history` in 25 languages, `popup-system-information` and its `-connectors` and `-inventory` tabs in `en`; 78 captures; 8 new findings (D29 to D32) and manual findings M17 to M24 |
| Q19 | Regulatory popup in 25 languages | Same | Done 2026-10-23: 25 captures, 0 findings; the widest line (`lv`) ends 198 px before the screen edge; `regulatory.total_energy` English in 19 languages (M12); numbers use English separators in every language, a design note (see "Regulatory popup (Q19, 2026-10-23)") |
| Q20a | Popup expiry and time-based transitions: list the transitions that change the layout (navigation delays, idle reset, popup timers) | Evidence section with one row per transition and a capture plan | Done 2026-10-23: 7 uncovered layouts in 4 groups (2 SLAC notices, the authentication countdown, the connect-cable countdown, 3 authorize-to-stop notices); popup and focus expiry, dimming, and the language reset add no layout; ad mode is dead code (see "Time-based transitions (Q20a, 2026-10-23)") |
| Q20b | Implement and capture in `en`: 2 SLAC scenarios on `single-cable-detected`; the countdown on all 8 prompt method sets (`AuthorizationTimeOut: 180`, due time relative to the capture clock); the auth-first connect-cable base state and its countdown variant; the 3 authorize-to-stop notices on `single-auth-to-stop-rfid` (reading-tag artefact allow-listed). First test whether `focused` blocks the notices in screenshot mode | `npm test` and `npm run check` pass; each `en` capture shows its text or clock; open points of Q20a answered | Done 2026-10-23: 15 scenarios, every `en` capture verified (notice, `2:59`, `0:58`); `focused` does not block the events; the reading-tag artefact is turned off through `window.ng` instead of allow-listed (user decision); 0 new findings, 733 in total; 104 tests (see "Time-based transition captures (Q20b, 2026-10-23)") |
| Q20c | The Q20b scenarios in 25 languages | Findings reviewed and classified | Done 2026-10-23: 375 captures, 142 new findings, 140 repeat their base scenario and 2 are the cosmetic D33 (`se`); every notice and SLAC line fits (see "Time-based transitions in 25 languages (Q20c, 2026-10-23)") |
| Q21 | State inventory for the non-popup surfaces: reservations, error and alarm codes, initialization and factory mode, dual and triple choose-side screen, EMV payment details, playlist content, station-maintenance boot grace | Evidence section with one row per state and its minimum publications | Done 2026-10-23: 19 states in "State inventory (Q21, 2026-10-23)"; screenshot mode blocks the initializing screen, the boot-grace maintenance, and the reservation note (user: set them through `window.ng`); Q25, Q26, and Q28 re-scoped and Q35 added (user decisions); panel bugs M25 (emergency-stop alert never shown) and M26 (triple middle hides reservations) |
| Q22 | Reservation scenarios in 25 languages: ready status on single, dual sides, triple middle; the reservation note through `window.ng`; the EMV prompt without EMV when reserved | Findings reviewed and classified; English `Reserved` in 23 languages recorded under M12 | Done 2026-10-23: `reservations` field and 5 scenarios, 8 captures; no `window.ng` needed (`ShowPowerRange: true` on the triple); `en` and `fi` for the ready screens, because the other 23 languages fall back to English (23 captures pixel-identical to `en`), `en` for the prompts; D34 (triple middle note behind the plug icon, 2 findings), M27, M28, M26 corrected; 105 tests (see "Reservation scenarios (Q22, 2026-10-23)") |
| Q22b | Triple supplementary notes as on a charger: the existing `triple-*` scenarios hide the left and right notes (`20 - 40 kW`), because screenshot mode ties the note slot to `ShowPowerRange`, `false` in `triple_ready.json`. Decide whether to set `ShowPowerRange: true` on them, then rerun the 6 `triple-*` scenarios with the note slot in their languages | Decision recorded; findings diff reviewed | Done 2026-10-23: `ShowPowerRange: true` on the 6 `triple-*` scenarios and the 2 triple popups (a popup must publish its base `DisplayCtrlr`); 150 captures in 25 languages plus the 2 popups in `en`; no findings file changed, 877 in total; only the note boxes differ from the earlier captures (see "Triple supplementary notes (Q22b, 2026-10-23)") |
| Q23a | Full-stack check of the error states: does a driver see the check-connection screen after a failed start? Single stack, evsim SLAC, insulation, and lock-fault failures; reachability of every path from the source; Q23b plan | Session fields recorded, real panel captured, config restored | Done 2026-10-26: no; a CCS start failure is `Stopped` and shows `CHARGING ENDED` with a green check and `Other` (M29, M30); the screen is reachable only on CHAdeMO and AC `LOCKING_FAILED`; lock-fault run inconclusive (see "Error states on a real stack (Q23a, 2026-10-26)") |
| Q23b | Error scenarios from the Q23a plan: `single-ended-start-failed`, `triple-check-connection-chademo`, `triple-locking-failed-ac`, `single-ended-error` in 25 languages; `single-check-connection-ccs` in `en` `de` `lb`; `single-ended-start-failed` `en` compared with the Q23a full-stack capture | Findings reviewed and classified | Done 2026-10-26: 202 findings in D35 to D41; the code list hidden under the battery image needed a detector change (`text-covered` for decorative images), so every capture was rerun: 2 more findings in `reference-charging` (D24), no false positives after the popup rule; 1081 in total (see "Error scenarios (Q23b, 2026-10-26)") |
| Q24 | Factory mode and the power-switch-off alert in 25 languages; the initializing screen with POST progress in `en` through `window.ng` | Same | Pending |
| Q25 | Station-maintenance boot grace in `en` through `window.ng`, with the longest reason string (the heading is covered by `single-maintenance`, the codes are not translated) | Reason line measured; findings classified | Pending |
| Q26 | Cost display on the charging and ended pages in `en` (`ShowChargingCostInPanel`, `totalCostCents`, `paymentDetails`); the Eichrecht line (`MH` product code) in 25 languages | Same | Pending |
| Q26b | EMV declined on the single full stack (evsim alarm `EMV_DECLINE_CARD`), compared with `single-auth-emv-declined` in `en` | Differences explained; config restored | Pending |
| Q27 | Dual and triple choose-side screen in 25 languages: publish `kempower/<sat>/0/panel/request/choose_side/show` after language selection, with no focused connector | Findings reviewed and classified | Pending |
| Q28 | Customer images: placeholder images at the playlist image positions (`cloudUrl` to a local file), no text positions, on the ready, connect-cable, and prompt screens; the screensaver top bar in 25 languages | Same | Pending |
| Q29 | Post-unplug ended page, synthetic: no receipt, receipt, and mobile-QR branches in 25 languages | Same; marked synthetic | Pending |
| Q30 | Mirrored and simultaneous multi-charging, synthetic: dual left charging, dual both charging, triple other and simultaneous combinations in 25 languages | Same; marked synthetic, hardware support unconfirmed | Pending |
| Q31 | Triple payload check without a stack: compare every field of the `triple-*` publications with the sessmgr publishers and the `single`/`dual` stack results | Table of fields, source location, and match; mismatches fixed and rerun | Pending |
| Q32 | Simple notifications: experiment with setting `authSimpleNotice` through `ng.getComponent` in dev mode; if it renders, capture `AuthorizationReadingCard` and `AuthorizationNotEnabled` in 25 languages | Experiment result recorded; captures reviewed if it works | Pending |
| Q33 | Open items from COVERAGE.md: `single-charging` publication test, `single-ended` compared with a stopped evsim session on the single stack | Test passes; differences explained, config restored | Pending |
| Q34 | Final pass: update COVERAGE.md, the priority table, README, and the findings inventory (Q13 table; grouped through Q17 on 2026-10-22) with every finding not yet in it, and check its totals against `findings/*.md` | Coverage complete; inventory ready for the panel-ui team | Pending |
| Q35 | Display messages (added in Q21): the modal in `en` with one UTF8 message and one with a title and actions; the reauthorization notice `same_identifier_to_show_message` on an RFID session in 25 languages | Same | Pending |

The new scenarios use `authorizationRequired: true` in `scenarios.json`, which drops the operator authorization playlist positions and publishes `TariffCostCtrlr` and the tariff explicitly (`src/scenario.js`). A matrix run takes about 6 s per capture; panel-ui is started automatically if it is not running.

Phase 4 rerun list (captures whose report has a `text-overflow`, reported or ignored as minor; 110 captures). Ignored minor overflows are included because one hidden behind an image would now become a finding.

| Scenario | Languages |
| --- | --- |
| `single-charging` | `bg` `ca` `cs` `da` `es` `hr` `hu` `lb` `lt` `pl` `ru` `se` `sk` `sl` |
| `single-ended` | `bg` `cs` `da` `hr` `hu` `is` `no` `se` `sk` `sl` |
| `single-cable-detected` | `se` |
| `dual-charging` | `cs` `sk` |
| `dual-unavailable` | `lt` `no` `ro` |
| `triple-charging` | `hu` `lb` `nl` `ru` |
| `triple-hw-failure-ccs-medium` | all 25 |
| `triple-hw-failure-ccs-long` | all 25 |
| `reference-charging` | `hu` |

Triple scenarios cannot be compared: no local stack has the ChaDeMo, CCS2, and AC topology.

Visual review of the `single-charging` mobile-QR overflow (2026-10-05). The `.hint` text box under the QR is a fixed 225 x 63 px with 30 px lines, so it holds two lines; `.mobile-link` is absolutely positioned, so extra lines never move the QR.

| Lines | Languages | What is visible | Verdict |
| --- | --- | --- | --- |
| 3 | `bg`, `ca`, `es`, `hr`, `hu`, `lb`, `pl`, `ru`, `sl` | Third line fully readable on empty white space, just above the STOP corner | Cosmetic |
| 4 | `lt` | Fourth line `telefone` hidden behind the STOP button image; separately, the vehicle-limit line `galią` is hidden behind the QR | Real, text hidden |

Decision (2026-10-05): keep reporting every overflow, and add a hidden-text label so the real case stands out without hiding the cosmetic ones.

| Phase | Work | Result |
| --- | --- | --- |
| 1. Check | Find what covers `telefone` | Not CSS. `app-soft-buttons` (absolute, `z-index: 10000`) draws `img.button-image` = `button_bottom_right.png` (522 x 125). Its top ~22 rows are a soft shadow (alpha at most 35/255), then opaque white and light grey. The detector skipped it as decorative (`button_bottom_`), so `lt` said "reaches no other text or image" |
| 2. Implement | `text-overflow` gets `hiddenByElementIds`: images in front of the spilled text (hit-test order) with alpha at least 200/255 at sampled points, decorative images included | 49 tests pass |
| 3. Verify `lt` | Rerun `single-charging` `lt` and `hu` | `lt`: "is partly hidden behind image `button_bottom_right.png`", still 2 findings. `hu`: unchanged, its third line ends in the shadow (~7 px above the opaque band) |
| 4. Regression | Rerun every capture with a `text-overflow` (110 captures, list above) | Done 2026-10-05. No finding added or removed. Only `triple-charging` `nl`, `ru`, `hu`, and `lb` changed: the wrapped charging heading is now labeled "is partly hidden behind image `icon_power.png`" (the lightning bolt is painted over its second line, confirmed visually in `nl`). All ignored minor overflows stayed ignored |

The language menu sometimes ignores touches during long matrix runs, more often while a full stack is running. Captures retry the whole selection up to three times; during the 2026-10-02 rerun one capture still failed after three attempts and passed when run again. If this recurs, capture a screenshot at the failure to find what blocks the touch.

The non-simulated `single-ended` matrix reports zero findings in all 25 languages. The earlier simulated findings all involved the test-only label. The scenario remains fixture-dependent until an equivalent full-stack stopped session is available. Post-unplug receipt and mobile QR content remain separate future coverage.

The current `triple-charging` matrix reports two AC supplementary-note/Type2 contacts in every language. In Dutch, Russian, Hungarian, and Luxembourgish the charging heading wraps to a second line below its 59 px slot, overflows by about 40 px, and collides with the lightning icon and the power value; this is reported as `text-overflow` (labeled partly hidden behind `icon_power.png`, which is painted over the second line) plus a lightning-icon contact. Dutch, Danish, and Croatian also report an available-label/400 V badge contact, and the Hungarian heading touches the battery outline. Representative annotated screenshots confirm these as visible review candidates. The scenario remains fixture-dependent until an equivalent triple full-stack state is available.

The current `dual-charging` matrix reports zero findings in all 25 languages. Representative screenshots from Danish, Croatian, Dutch, and Slovak were reviewed because those languages had candidates under the earlier detector; the current captures are visually clean. The scenario still covers only left ready plus right charging, not mirrored or simultaneous charging.

The non-simulated, cloud-online `single-charging` matrix shows the mobile QR. Its `Follow the charging on mobile` text overflows the 63 px box by 23 to 56.5 px in `bg`, `ca`, `es`, `hr`, `hu`, `lb`, `lt`, `pl`, `ru`, and `sl`, and the Lithuanian vehicle-limit text touches the QR. The Hungarian charging heading clearly overlaps the details button. The Dutch heading does not touch the button circle; it enters only the faint outer edge of the drop shadow baked into `show_button_more.png`, which is ignored by the shadow-only rule.

The existing `triple-ready` findings contain one clear pattern: the AC supplementary note intersects hundreds of opaque Type2 pixels in every language. Dutch, Danish, and Croatian retain voltage-badge candidates for later visual review; Croatian also retains a low-opacity CCS2 contact. Keep these in the findings inventory until coverage is complete and the inventory is classified (Q13). Classified in Q13 (2026-10-16): the AC note is hidden text (D1); the badge contacts, now also `no`, are cosmetic (D18); the low-opacity contact, now in `nl`, is not visible (D23).

The scenario remains fixture-dependent. Its recorded playlist publishes the `kp_drop_in_qr.png` ready image, and its static routing maps the two DC outputs while leaving the AC output unrouted. Compare it with an equivalent triple full-stack state when suitable hardware configuration is available.
