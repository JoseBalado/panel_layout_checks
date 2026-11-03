# Roadmap evidence

Evidence, decisions, and results of finished steps, moved out of [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md) on 2026-10-27. The file is large: list its sections with `grep -n "^#" ROADMAP_EVIDENCE.md` and read only the section a step cites. Each finished step appends its evidence section at the end. The classified findings are in [FINDINGS_INVENTORY.md](FINDINGS_INVENTORY.md).

## Full-stack comparison results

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
| Cost on the charging and ended pages | `app-charging-stats`: payment-basis pointers, flat price, lock icon, `=` or `≈` total | `TariffCostCtrlr.Enabled`, `ShowChargingCostInPanel`, and `totalCostCents` (`charging-stats.component.ts` line 311); `paymentDetails.priceSummary` and `activeTariff` add the flat price and pointers. Not EMV specific | Sessmgr session | None: numbers, units, and currency; the format follows the currency (`tariffs.service.ts` line 314, EUR always `de_DE`), not the language (corrected in Q26: only for the 13 mapped currencies; any other follows the language) | Works | `single-charging` and `single-ended` with the tariff config and `totalCostCents`, `paymentDetails` | Q26, `en` |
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

### Station states (Q24, 2026-10-27)

Factory mode, the power-switch-off alert, and the initializing screen with POST progress, from panel-ui at `c848354ac` (`app.component.html` lines 240 to 311, `app.component.ts` lines 616 and 668 to 825). No local stack was running; the broker still held the last stack's retained `kempower/chargerstatus` (`available: true`), which is what puts every capture on panel-ui's "all good" branch.

| Scenario | Base and fields | What sessmgr publishes on a charger | Languages | Why |
| --- | --- | --- | --- | --- |
| `single-factory-mode` | `single-ready` plus `factoryMode: true`, which sets `factoryMode` on the connector status (the fixtures record `false` there) | `lib/factoryMode.ts`: the file `.rd_mode_enabled` makes `factoryMode` true on every connector status (`ccsSession.ts` line 2553, `acSession.ts`, `chademoSession.ts`) and on `kempower/chargerstatus`. Panel-ui shows the watermark for either; the connector flag is enough | 25 | `states.factory_mode` is translated in all 25, `es` 24 characters against 12 in `en`, in 80 px uppercase with `0.3em` spacing |
| `single-power-switch-off` | `single-maintenance` with `disabledReason: EQUIPMENT_STOP`; the fixture's system is `TROLLEY` | `hwMonitor.ts` line 215: `requestDisable('EQUIPMENT_STOP')`, so the connector is `disabled` with that reason and unavailable `DISABLED` | 25 | Heading and text translated in all 25; longest heading `bg` 42 characters, text `hr` 63 |
| `single-initializing` | `single-ready` plus `initializing: { step: 2, steps: 3 }` | `connectorstatus.ts` line 109: `system_state` `POWER_ON_SELF_TEST` makes every connector `hwInitializing` with the failure reason `POWER_ON_SELF_TEST`; `chargerstatus.ts` then publishes `available: false`, `isInitializing: true`, `unavailableReason` and `connectorsUnavailableReasons` `[POWER_ON_SELF_TEST]`, so panel-ui's `initReason` is exactly `POWER_ON_SELF_TEST` and the progress bar shows | `en` | No translated text: logo, `67 %`, raw `POWER_ON_SELF_TEST`; the white overlay covers the whole screen. Checked: the other 24 languages captured without `--analyze` are pixel-identical to `en` |

Mechanisms added:

| Field | Effect | Why |
| --- | --- | --- |
| `factoryMode` | Sets `factoryMode: true` on every connector status, after the `session` field merge | The flag is on the connector status, not in the sessmgr session that `session` merges into |
| `initializing` | After language selection, publishes `system_state` with `progress` and the POST charger status, both not retained; waits until panel-ui has the status and the percentage; then sets `showInitializing` and `initReason$` through `window.ng` and verifies logo, percentage, and reason before and after the capture | Panel-ui returns before its initializing branch in screenshot mode (`app.component.ts` line 783). The unavailable status moves it off the "all good" branch, which would otherwise reset both fields when the 35 s boot grace ends. Not retained, so the broker keeps the last stack's retained topics |
| `expectedTranslations` | `{ selector, key }` pairs: before a static capture, waits until a visible element of each selector shows the key's text in the capture language (English fallback as panel-ui) | The watermark and the alert have no other check that the capture language is shown |
| `expectedSelector` on a `single-ready` variant | `waitForScenario` waits for it instead of the logo screen | No existing `single-ready` variant sets one |

#### Detector change: letter spacing in the ink box (2026-10-27)

The first factory-mode capture in `en` had no finding, although the watermark's `E` lies on the plug image. `textInkBounds` in `layout.js` measured the text on a canvas without `context.letterSpacing`, so the `0.3em` spacing was missing: the ink box ended at x 678, the rendered text at about x 945. The two other canvas measurements in `layout.js` already set it. Panel-ui uses letter spacing in 2 places: the watermark (`0.3em`) and the ready screens' power number `.max-power` (`-3px`, where the fix narrows the ink box by a few pixels). No existing finding involves the power number, so the change can only add findings for the watermark; rerunning `single-ready`, `dual-ready`, and `triple-ready` in 25 languages left their findings files unchanged. New layout test: a letter-spaced line whose last letters reach an image.

Results, 51 captures:

| Scenario | Findings | Result |
| --- | --- | --- |
| `single-factory-mode` | 27 in 20 languages | The watermark is centered over the live ready screen, 80 px red at opacity 0.8, with the untranslated `EXIT FACTORY MODE` button top left (fits). In `no`, `nl`, and `da` the one long word is wider than the screen and loses letters at both edges (`nl` shows `RIEKSINSTELLING`); `bg` wraps, and its second line `ПРОИЗВОДИТЕЛЯ` is still cut at both edges. A wrapped watermark (`es`, `ca`, `bg`, `sk`, `it`, `lt`, ...) is left-aligned from x 0, not centered. The watermark crosses the plug image in 20 languages; `ru`, `pl`, `lv`, `sl`, `cs` wrap into lines short enough to miss it |
| `single-power-switch-off` | 0 | Full-screen white alert with the switch image (its `OFF` and `ON` labels are part of the image) and the text, one line in every language. **The heading is not visible in any language** (M31), and the right soft button `»` is drawn over the alert (M32). The detector cannot see either: it has no contrast check, and the button is an image without text |
| `single-initializing` | 0 | Kempower logo, an 800 px progress bar at `67 %`, raw `POWER_ON_SELF_TEST` bottom right; nothing of the screen below shows |

Power-switch-off heading, measured in the browser: computed color `rgb(255, 255, 255)` on the white `section.notification-light`. Two rules match it with the same specificity (0,4,1): `main-switch-alert.component.scss` `.lightMode header.lightMode { color: black }` and `notification-frame.component.scss` `.frame .content ::ng-deep header { color: #fff }`. Angular injects a component's styles when it first renders, the frame after its parent alert, so the frame's white wins. `app-main-switch-alert` is the only user of `app-notification-frame`, so this holds on every charger. The heading box is in place (y 129 to 171) and would fit on one line in every language (`bg` 775 of 874 px). The frame's white header predates the monorepo move; `1c83384e4` (2024-09-23, SOF-2721) made the frame background opaque white instead of 95 % white.

Soft button over the alert: `app.component.scss` line 164 styles `main-switch-alert` (`z-index: 99999`, white, full screen), which matches no element; the element is `app-main-switch-alert`, whose z-index stays `auto`. The alert is drawn only by its frame's host (`z-index: 9999`), below `app-soft-buttons` (`z-index: 10000`). The button is visible and touchable during the alert; the frame stops touches only on itself.

Classification of the 27 findings:

| Group | Scenario | Languages | Count | Verdict |
| --- | --- | --- | --- | --- |
| D42 watermark wider than the screen, letters cut at both edges (`text-clipping`, `text-overflow`) | `single-factory-mode` | `no` `nl` `da` (one word), `bg` (second line) | 7 | Real, truncated or clipped |
| D43 watermark across the plug image (`text-icon-intersection`) | `single-factory-mode` | 20: all but `ru` `pl` `lv` `sl` `cs` | 20 | Real, cosmetic: the watermark is drawn over the live screen by design; 19 visible contacts. `sk` touches only the image's transparent margin (max alpha 16/255): not visible |

### Boot-grace station maintenance (Q25, 2026-10-27)

Panel-ui at `c848354ac`, `app.component.ts` lines 668 to 717 (reason line) and 727 to 825 (boot grace); sessmgr `chargerstatus.ts`, `connectorstatus.ts` line 197, `disabler.ts` line 276. No local stack was running; the broker kept the last stack's retained `kempower/chargerstatus` (`available: true`).

How the reason line is built:

| Source | Codes | Where |
| --- | --- | --- |
| Charger status, 35 s after the panel started, while not available | `unavailableReason` and `connectorsUnavailableReasons` joined with `,` as `initReason`; `NO_CHARGER_STATE` without a status; `,PANEL_NOT_READY` and `,SATELLITE_<id>_NOT_FOUND` when the system structure lacks the satellite; `NO_BUS` without MQTT | `app.component.ts` line 790. With `isInitializing` the initializing screen is shown instead (Q24) |
| Every connector disabled with a reason panel-ui does not ignore | Each connector's `commNotReadyReasons`, `hwFailureReasons`, and `disabledReason` codes, after the `initReason` codes | Line 701; duplicates removed, `WAITING_AUTH` `SLAC_RETRY` `BUDGET_RESUME_BEB` `RESERVED` `FLEX_COOLING_PHASE` dropped, joined with spaces |
| Sessmgr connector status | `unavailableReason` in the order `DISABLED`, `MAIN_SWITCH_OFF`, `NOT_REGISTERED`, `COMM_NOT_READY`, `HW_FAILURE`; `NOT_REGISTERED` needs a connector id below 1, `MAIN_SWITCH_OFF` takes panel-ui's main-switch branch instead | `connectorstatus.ts` line 197 |
| Sessmgr disabler | `requestDisable('SYSTEMSTATE')` whenever the connector is `hwInitializing` or `hwFailure`, so a hardware failure is always also `DISABLED`; `REMOTE` survives a reboot | `disabler.ts` line 276 |

Field evidence: a panto satellite log from 2026-06-18 (`charger_applications/panto/remote_testing_panto/old-logs/logs/satellite/`) shows connector 1/2 `UNAVAILABLE due to HW_FAILURE` at boot, then `DISABLED,HW_FAILURE` after the `SYSTEMSTATE` disable, later `DISABLED,COMM_NOT_READY,HW_FAILURE`, and panel-ui logging `Panel state: MaintenanceMode CONNECTORS_UNAVAILABLE,DISABLED,HW_FAILURE`.

Longest realistic line, chosen from that evidence: one disabled connector with every code sessmgr can publish together, the longest of each kind. A PMC finding's `problem` is free text, so the line has no hard upper bound; the 3 `hwFailureReasons` are the ones of `triple-hw-failure-ccs-long` ("Hardware-failure reason length"). `PANEL_NOT_READY` and `SATELLITE_1_NOT_FOUND` occur only when the satellite has no connector states, which contribute no codes, so `NO_CHARGER_STATE PANEL_NOT_READY SATELLITE_1_NOT_FOUND` (54 characters) is shorter.

| Scenario | Fields | Reason line | Languages | Why |
| --- | --- | --- | --- | --- |
| `single-maintenance-boot-grace` | `single-maintenance` with `disabledReason: REMOTE,SYSTEMSTATE`, `commNotReadyReasons: [PILOT_INIT]`, `hwFailureReasons: [PARTIALLY_OK, RUNTIME_PMC_ERROR, RT_PMC_TEMPERATURE_SENSOR_BROKEN]`; connector `unavailableReason` `[DISABLED, COMM_NOT_READY, HW_FAILURE]` | `CONNECTORS_UNAVAILABLE DISABLED COMM_NOT_READY HW_FAILURE PILOT_INIT PARTIALLY_OK RUNTIME_PMC_ERROR RT_PMC_TEMPERATURE_SENSOR_BROKEN REMOTE SYSTEMSTATE`, 150 characters | `en` | The codes are not translated, and the translated heading is covered by `single-maintenance`. Checked: the other 24 languages, captured without `--analyze`, are pixel-identical to `en` below y 400; they differ only in the date and the heading (y 14 to 184) |

Mechanisms added:

| Field | Effect | Why |
| --- | --- | --- |
| `commNotReadyReasons` | Sets `commNotReady` and the reasons (`PILOT` or `PILOT_INIT`, as `ccsSession.ts` line 1396) | No earlier scenario had a communication fault |
| Combined connector faults | `disabledReason`, `commNotReadyReasons`, and `hwFailureReasons` now build one `unavailableReason` in sessmgr's order; before, `hwFailureReasons` replaced `['DISABLED']`. No existing scenario sets two of them, so every earlier publication is unchanged | The scenario needs all three |
| `bootGraceMaintenance` | After language selection, publishes the charger status sessmgr derives (`available: false`, `CONNECTORS_UNAVAILABLE`, the connectors' reasons), not retained; waits until panel-ui has it; then sets `showMaintenance` and `initReason$` through `window.ng`, and verifies the wrench, the absent `.initReason`, and the reason line as `bootGraceMaintenanceReasons()` in `scenario.js` computes it from panel-ui's code, before and after the capture | Panel-ui returns before its maintenance branch in screenshot mode (line 783), as for the initializing screen. Panel-ui builds the reason line itself from `initReason`, so the capture tests its code, not ours |

Result, 1 capture, 0 findings: the line wraps to 2 lines at 16 px (the `.reason-text` font) and stays far below the wrench (y 540 to 584 against the wrench's bottom at 390); about 8 lines would be needed to reach it. Manual finding M33: `.reason-text` has `right: 16px` and no `left` or `max-width`, so a wrapped line takes the full 1008 px from x 0; the ink starts 1 to 2 px from the left screen edge, and the lines are left-aligned, while a one-line reason ends 16 px from the right edge.

Open question for the single full stack (added to Q33): on a real panel, a disabled single connector makes the charger status unavailable, so for 35 s the black index.html logo screen (`#kp-logoScreen`, `z-index: 1000001`) should cover everything, and after that the reason line should be `CONNECTORS_UNAVAILABLE DISABLED REMOTE`. The full-stack comparison of 2026-10-02 instead matched `single-maintenance` with the reason `REMOTE` alone ("Full-stack comparison (2026-10-02)"), which fits only an available charger status. Which one the stack published was not recorded.

Related, for Q31: `triple-hw-failure-ccs-medium` and `-long` ("Hardware-failure reason length") mark the connector `hwFailure` without the `SYSTEMSTATE` disable that `disabler.ts` adds, so on a charger the connector would also be `DISABLED` with `disabledReason: SYSTEMSTATE`. The per-connector maintenance branch shows `disabledReason` codes too, so the real reason line there is longer than captured.

### Cost and Eichrecht line (Q26, 2026-10-27)

Panel-ui at `c848354ac`: `charging-stats/charging-stats.component.ts` lines 238 to 323 and its template; `providers/tariffs.service.ts` lines 129 and 314; sessmgr `controllers/tariffs.ts` lines 345 to 372 (`activeTariff`) and 470 to 482 (final `priceSummary`). `app-charging-stats` is used only by the charging and ended page templates; the dual and triple overviews do not show it. No local stack was running.

How the cost column is built:

| Part | Shown when | Source |
| --- | --- | --- |
| Total `= <price>` under a divider | `TariffCostCtrlr.Enabled`, `ShowChargingCostInPanel`, and `totalCostCents` set (or Californian pricing) | `totalCostCents`, formatted in `paymentDetails.activeTariff.currency`; without `activeTariff` the price is empty |
| Payment pointer `▶` | Before the energy, time, and flat rows that are a tariff dimension with a price above 0 (`parseTariffDimensionTypes`) | `paymentDetails.activeTariff` |
| Flat price with lock icon | `priceSummary.flatPrice` above 0; lock after the price when the tariff has more than one dimension, before it otherwise | `paymentDetails.priceSummary` |
| Minutes | Details shown (always on the ended page); counted in the steps of the config tariff's `TIME` component | Retained `kempower/config/tariffs`, not the session's tariff, so the scenarios publish the same tariff in both |
| `≈` instead of `=` | `SampledDataCtrlr.SignReadings` and an EMV session; charging page only | Not captured: one glyph of the same width |
| Eichrecht line `components.kWh_reading_informative` | URL parameter `satProductCode` contains `MH`, and the energy is a payment basis or details are shown | 20 px, `position: absolute; bottom: 8px; white-space: nowrap`, no width limit |

The collapsed charging page resets the stats to `defaultStats`, in which the energy is always a payment basis. So with `MH` the Eichrecht line shows on every charging and ended page, with or without the cost.

Correction to the Q21 inventory ("the format follows the currency, not the language"): that holds only for the 13 currencies in `CURRENCY_TO_LOCALE_MAP` (`EUR` `de_DE`, `HUF` `hu_HU`, ...). Any other currency, for example `DKK` or `RON`, is formatted in the panel language's locale. Not captured: the width differs by a few characters at most.

Scenarios, all `baseState` variants with the same fixture and state as their base:

| Scenario | Base and fields | Languages | Why |
| --- | --- | --- | --- |
| `single-charging-cost` | `single-charging` with 45.67 kWh, SoC 68 %, 75 min, `ShowChargingCostInPanel: true`, a HUF tariff (start fee 300, 250 per kWh, 25 per min, 27 % VAT) as `tariff` and `paymentDetails.activeTariff`, a consistent `priceSummary`, `totalCostCents` 1726248 | `en` | No translated text in the cost column. HUF is the widest realistic amount: 5 integer digits with a group space, 2 decimals, and `Ft` (`17 262,48 Ft`) |
| `single-charging-cost-details` | Same plus `DisplayCtrlr.ShowAdditionalChargingInfoAlways: true` | `en` | All rows: SoC at 100 px, energy, minutes, flat price, total |
| `single-ended-cost` | `single-ended` with 61.23 kWh, SoC 21 to 82 %, 115 min, the same tariff, `totalCostCents` 2347278 | `en` | The ended page always shows the details |
| `single-charging-eichrecht` | `single-charging-cost` with an EUR tariff (1.00 start fee, 0.59 per kWh, 0.10 per min, 19 % VAT) and `satelliteProductCode: STC5ESMH` (Satellite V2, Eichrecht meter, SOF-4351) | 25 | The line is translated in only 9 languages, but it runs past its column into the battery, and the cost column above it is also covered in 25 languages this way. `expectedTranslations` checks the line in the capture language |
| `single-ended-eichrecht` | `single-ended-cost` with the EUR tariff and `STC5ESMH` | 25 | Same |

`paymentDetails` carries only `activeTariff` and `priceSummary`: sessmgr also keeps `readyTariff`, which panel-ui never reads. Every scenario's `expectedVisibleText` includes digits of the total, so a capture without the cost fails.

Results, 53 captures, 16 findings:

| Scenario | Findings | Result |
| --- | --- | --- |
| `single-charging-cost`, `-details`, `single-ended-cost` | 0 | Pointers before energy (and minutes with details), `381,00 Ft` with the lock after it, divider, `= 17 262,48 Ft` or `= 23 472,78 Ft`; the widest total ends at x 298, 124 px before the battery. With details, SoC drops to 100 px and everything fits above y 460 |
| `single-charging-eichrecht` | 14 in 11 languages | 13 repeat `single-charging` at the same positions (D4, D5, D13, D16). New: `fr` (47 characters, ink to x 502) runs under the battery, and the ascenders of `ti` reach the white rim of the `400 VDC` badge (D45) |
| `single-ended-eichrecht` | 2 | `fr` and `ca` are cut at x 385.5 by the ended page's battery background `battery_bgr.png` (D44): `fr` shows `La lecture de l'énergie en kW.h est`, `ca` `Lectura de kWh només és informat`. The ended page's `.middle-container` has `z-index: 10`, the same as the line, and comes later in the DOM; the charging page's has none, so there the line is drawn over the battery |

Line widths (ink right edge, the column ends at x 401): `fr` 502, `ca` 415, `sl` 374, `cs` 369, `lv` 368, `et` 364; the English fallback, shown in 16 languages including `de`, ends at about 355.

Experiment, TIME-only tariff (temporary scenario, removed after the capture): `single-charging-cost` with only `TIME` 25 Ft per min and `totalCostCents` 238125. The collapsed charging page puts the payment pointer before `+45.67 kWh` and the total `= 2 381,25 Ft` directly under it; the minutes, which are what the driver pays for, are hidden (M35). With details shown, `calculateOrdersOfStats` moves the pointer to the minutes (from the code; not captured).

Manual findings:

| # | Finding | Evidence |
| --- | --- | --- |
| M34 | The Eichrecht check `SatelliteProductCode?.includes('MH')` misses the `MEH` codes (meter, equipment stop, Eichrecht), which `parseCode` reports as `Eichrecht approved energy meter`: 60 of the 120 Satellite V2 codes of SOF-4351, such as `STC5ESMEH` | `charging-stats.component.ts` line 316; `productcode/src/parseCode.ts` line 325 (`/ME?H|M|FE?H|F/`), spec lines 242 to 365; `parseCode('STC5ESMEH').eMeter` run with ts-node |
| M35 | Collapsed charging page with a tariff without an `ENERGY` price: the payment pointer marks the energy, and the paid minutes are hidden | `defaultStats.chargedEnergy.paymentBasis: true`; TIME-only capture above |
| Translation gap | `components.kWh_reading_informative` is missing in 16 languages, `de` among them, although Eichrecht is German calibration law | M12 table |

### EMV declined on the full stack (Q26b, 2026-10-27)

Stack: `start_all_apps_single_2.0.sh`, started from a VS Code task so the user could type the `sudo` password. Scenario: `single-auth-emv-declined` (`InvalidAuth` with `CardNotAccepted` over the `single-auth-prompt-emv` state). Language: `en` only. The comparison checks the trigger and the session fields; the overlay's translated text is already captured in 25 languages synthetically, and the real stack adds no text.

Source reading before the run, at `c848354ac`:

| Path | Sessmgr | Session patch | Evidence |
| --- | --- | --- | --- |
| Terminal answers `read_card` with `result: NOT_OK` | `Card read declined`, then re-ask | `authorized: false`, `AUTHORIZATION_FAILED`, `authorizationFailedDetail: CardNotAccepted`, `waitingForPaymentReservation: false`: the only source of `CardNotAccepted` | `emvPayment.ts` lines 829 to 851; `NOT_OK only in some Valina error cases` (`modelsEmv.ts` line 9) |
| Terminal answers `start` with `result: declined`, before or after a card read | `handleDeclinedStart`: re-ask, or back to the main view for `Stop - Cardholder` without a cable | None | `emvPayment.ts` lines 739 and 778, `handleDeclinedStart` line 2207 |
| evsim alarm `EMV_DECLINE_CARD READ` or `PREAUTH` | Both send `{"result":"declined"}` on `emv/response/start` 2 s after the start or the authorize | None | evsim `emv.ts` lines 196 and 231; evsim never sends `read_card` `NOT_OK` |

So the alarm the roadmap named cannot produce the overlay. The run checks that, then publishes the terminal's `NOT_OK` by hand.

Two stack gaps had to be bridged:

| Gap | Evidence | Workaround |
| --- | --- | --- |
| Sessmgr sends terminal requests to `kempower/1/2/emv/queue/request/<action>`. Only NCM's `EmvTxManager` forwards them to `emv/request/<action>`, and only `Ocpp20CEControllerFactory` creates it; this stack's NCM runs `Ocpp201ControllerFactory` (OCPP 2.0.1), so the first start request never reached evsim | Recording: `queue/request/start` at 13:58:37, no `request/start`; `controllerFactory20ce.ts` line 249 is the only `new EmvTxManager` | A shell loop republished every `queue/request/<action>` payload unchanged to `request/<action>`, which is what `EmvTxManager` does after its database entry (`emvTxManager.ts` lines 238 and 271) |
| After `emv_enable`, sessmgr restarted 3 s before evsim, its `emv/request/enable` was lost, and the terminal stayed `DISABLED` | `emv/response/status` `DISABLED` at 13:56:03 | Restart sessmgr again after evsim is up; then `ENABLED` at 13:56:32. Restart evsim first, as in Q7 |

`src/screenshot.js` got `--trigger-topic <topic>`: `--trigger` is then published as it is to that topic instead of as an evsim command.

| Step | Command or action |
| --- | --- |
| 1 | `node src/fullstack.js backup` (92 topics), `apply --scenario single-auth-emv-declined --language en` |
| 2 | Record `kempower/1/2/session` into `output/fullstack/q26b-session-1-2.jsonl`, and the EMV, evsim alarm, and input topics into `output/fullstack/q26b-emv.log` |
| 3 | evsim `emv_enable`; restart evsim, then sessmgr (twice, see above) |
| 4 | A real panel page kept open in Puppeteer, without screenshot mode: panel-ui sends `PAY_EMV:1000` on entering the ready page with a focused connector (`emv.service.ts` line 72), which starts the terminal session. Without a page, no terminal session starts |
| A | evsim `alarm EMV_DECLINE_CARD READ`, `plugin` |
| B | `alarm EMV_DECLINE_CARD false`, then `PREAUTH` (a second value is ignored while the alarm is active), `plugin`, `emv_read_card` after 8 s |
| C | `alarm EMV_DECLINE_CARD false`, `plugin`, then `npm run screenshot:full -- --scenario single-auth-emv-declined --language en --trigger-topic kempower/1/2/emv/response/read_card --trigger '{"result":"NOT_OK","reference":0,...}'` |
| 5 | Synthetic capture, `node src/fullstack.js compare` |
| 6 | evsim `stop`, `plugout`; stop the bridge; `node src/fullstack.js restore` (92 topics, `system_structure` back to `rfid`, `ledcontrol`); restart evsim, then sessmgr (`EMV is disabled in configuration`, no `emvDeviceState` in the session); clear the retained `kempower/evsim/emvState` |

Results:

| Run | Terminal traffic | Session | Panel |
| --- | --- | --- | --- |
| A, `READ` | `start` 14:02:22.2, `{"result":"declined"}` 14:02:24.2 | No change: `waitingForPaymentReservation: true`, no `authorizationState`. No re-ask followed (no `Reasking for card` in the log; the re-ask needs `cs.isFocusedOnPanel`, not investigated) | `Pay with card` for the whole 64 s observed after the decline |
| B, `PREAUTH` | `start` 14:04:41.5, card read OK 14:04:49.4, `authorize`, `declined` 14:04:51.4 | No change; re-ask after 6 s with a new `paymentReference` and a new `start` at 14:04:57.4 | `Pay with card` throughout, no feedback |
| C, `read_card` `NOT_OK` | `start` 14:06:53.2 (from the capture's page load), `NOT_OK` 14:06:56.7 | `AUTHORIZATION_FAILED` and `CardNotAccepted` 100 ms later; re-ask at 14:07:02.8 with a new reference and `waitingForPaymentReservation: true`, while `AUTHORIZATION_FAILED` and `CardNotAccepted` stay set | `InvalidAuth` overlay, captured 53 ms after it appeared |

Real sessmgr session fields while the overlay was shown, compared with the synthetic `switchTo`:

| Field | Real | Synthetic | Effect |
| --- | --- | --- | --- |
| `authorized` | `false` | `false` | Same |
| `authorizationState` | `AUTHORIZATION_FAILED` | `AUTHORIZATION_FAILED` | Same |
| `authorizationFailedDetail` | `CardNotAccepted` | `CardNotAccepted` | Same |
| `waitingForPaymentReservation` | `false` | `false` | Same |
| `emvDeviceState` | `ENABLED` | `ENABLED` | Same |
| `paymentReference`, `maxCostCents` | set | unset | None: panel-ui reads neither |
| `chargingState`, `cableIsLocked`, `simulated` | `EVDetected`, set, `true` | `CableDetected`, `false`, unset | As in Q7: only the `Demo mode - Simulation` label |

| Capture | Differing decoded pixels | Bounding box | Cause |
| --- | --- | --- | --- |
| `single-auth-emv-declined` `en` | 2501 | x 374-649, y 570-589 | Only the `Demo mode - Simulation` label, the same box as in Q7 |

Nothing in the scenario changed; `git diff findings/` is empty after the synthetic `en` capture (0 findings). The scenario is now compared with the real stack; the `CardNotAccepted` trigger is a hand-published terminal message, because neither evsim nor this stack's NCM produces it.

Manual finding:

| # | Finding | Evidence |
| --- | --- | --- |
| M36 | A declined EMV start, which is what a terminal sends when the pre-authorization is declined, changes nothing in the session, so the panel keeps showing `Pay with card` with no feedback; only a `read_card` `NOT_OK` shows `InvalidAuth (CardNotAccepted)` | Runs A and B; `handleDeclinedStart` (`// TODO: List all the reasons here to get declined`) |

Correction to "State sources (step 4, 2026-10-06)": the row "EMV declined" names evsim `EMV_DECLINE_CARD` as the full-stack reproduction; it reproduces the declined start of M36, not the overlay.

### Choose-side screen (Q27, 2026-10-28)

Source reading at the checked-out charger-node-mono:

| Question | Answer | Evidence |
| --- | --- | --- |
| Who shows the screen | Sessmgr, when an RFID card is read on connector 0 and the panel state has no `focusedConnectorId`: it publishes `kempower/<sat>/0/panel/request/choose_side/show` with `{ matches, timeoutMs: 10000 }`, then `choose_side/hide` after a side is chosen or after 10 s | `authorization.ts` `_handleConnector0RfidEvent` and `showChooseSideScreen` |
| `matches` | One entry per connector; `ALLOWED` for every unauthorized session, so `ALLOWED` for all ready connectors | `getMatchesForToken` |
| What panel-ui checks | Only the topic: it shows the bar when `panelMode` is not `SINGLE` and no connector is focused; it ignores the payload and never hides the bar on its own | `display.service.ts` `subscribeToMqtt` |
| What it renders | `div.choose-charging-side`: black, 95 px high, full width, `z-index: 20`, two arrow images and `instructions.choose_the_charging_side` (30 px, 500 px wide). The panel background switches to `single-bg`; the middle customer image and ready text hide | `dual-panel.component.html` and `.scss`, `triple-panel.component.html` and `.scss` |
| Bar position | Dual `bottom: 0`, between the soft buttons; triple `bottom: 95px`, above them | The two `.scss` files |
| Does the auth setting change the ready screen | Only the operator playlist's ready image and text, which the scenarios drop | `dual-panel.component.ts` lines 79 to 83 and 219 |

Scenarios: `dual-choose-side` and `triple-choose-side`, each a copy of `dual-ready` or `triple-ready` with `baseState`, `authorizationMethods: ["RFID"]` (a choose-side only follows a card read), `chooseSide: true`, and `expectedTranslations` for the bar text. The new `chooseSide` field (`src/scenario.js`, validated in `src/index.js`) adds the sessmgr request as a `chooseSide` phase publication; `src/screenshot.js` publishes it after language selection on a static capture and waits for the visible bar. One unit test checks topic, retain flag, and payload.

Language scope: all 25. The bar text is new translated text, 13 (`da`, `no`) to 35 (`is`) characters in a 500 px box.

| Scenario | Captures | Findings | Per language |
| --- | --- | --- | --- |
| `dual-choose-side` | 25 | 0 | 0 in every language |
| `triple-choose-side` | 25 | 56 | 2 in every language (D46, D47); plus the `triple-ready` badge contacts: `no` 1, `da` 1, `hr` 2, `nl` 2 (D18) |

| Check | Result |
| --- | --- |
| Wrapping | `is` and `sk` wrap to 2 lines (82 px of the 95 px bar), the others stay on 1; checked visually in `is` on both layouts: readable, arrows clear |
| `triple-ready` findings under the bar | D1 (`3.6 - 22` and `kW` on the Type2 plug) disappears: the bar covers that row. `3.6 - 22` is reported as `text-covered` instead (D46); `20 - 40 kW` is fully covered and skipped by the occlusion rule |
| Bar text on `plug_type2_middle_smaller.png` | The image lies under the bar's black background; the contact is not visible. The Q5d rule (`isHiddenBetween`) skips only opaque `img` layers between image and text, not an opaque `background-color` box. User decision (2026-10-28): keep it reported, no detector change (D47) |
| Bar hiding the triple power range | User decision (2026-10-28): reported as it is (D46) |

Manual finding:

| # | Finding | Evidence |
| --- | --- | --- |
| M37 | `et` bar text `Valige laadimiskaabel` means "choose the charging cable" | `et.json` `instructions.choose_the_charging_side` |

Totals: 104 scenarios, 1973 captures, 1180 findings (56 new).

### Customer images (Q28a, 2026-10-28)

Q28 was split (user, 2026-10-28): Q28a covers the image positions of the ready, connect-cable, and prompt screens; Q28b the screensaver top bar and the remaining positions. User decisions the same day: placeholders of each position's slot size plus one capture with the real operator image size, and a synthetic triple worst case for the screensaver (Q28b).

Source reading at the checked-out charger-node-mono:

| Question | Answer | Evidence |
| --- | --- | --- |
| Where the image comes from | Retained `kempower/config/playlist`; a dev build loads `cloudUrl`, production `/customer_images/<url>`. An image is inserted only after `new Image()` has loaded it | `providers/playlist.service.ts` `getImageForPosition$`, `handlePreloadForCustomImages` |
| Which ready image | `readyImage` when `AuthCtrlr.Enabled`, else `readyImageFreeMode`; both ready scenarios run without authorization, so `readyImageFreeMode` | `single-ready.component.ts` `readyImageSrc`, `dual-panel.component.ts` lines 78 to 85 |
| Triple | `showMiddleImage` requires `AuthCtrlr.Enabled` and its negation, so it is always false (M7) | `triple-panel.component.ts` line 93 |
| Prompt | `authorizationImage` replaces the built-in images, the `app-hint-arrow`, and the phone with `appImage`; the instruction text stays translated and gets `.custom-instruction-text` (580 px); `.auth-container.custom` becomes a 1024 x 400 row | `active.component.html` lines 56 to 103, `.scss` lines 9 to 13, 174, 281 |
| Connect cable | `connectCableImage` replaces `image_connect_<plug>[_auth].png` (650 x 336) | `active.component.ts` line 482 |
| Size limits | Containers: single ready 180 x 325, dual `max-width: 140px`, triple 181 x 120, `#authorizationImageContainer` `max-width: 720px`, `max-height: 354px`, `appImage` box 180 x 283. Only `appImage` scales its `img` (`object-fit: contain`); the others show the natural size (M39) | The component `.scss` files |
| Real operator image sizes | The 2022 fixture playlist's `kp_drop_in_qr.png` (used as `readyImage`, `readyImageFreeMode`, and `authorizationImage`) is 186 x 350; `kp_info.png` (`infoScreenImage`) 960 x 400. Read from the PNG headers at the fixture's `cloudUrl` | `recordedStates/dual_ready.json` |

Implementation:

| Part | Change |
| --- | --- |
| `customerImages` scenario field | `{ "<position>": "<width>x<height>" }`; `src/scenario.js` adds the positions to the published playlist with `cloudUrl` `https://customer-images.invalid/<position>-<size>.svg` (reserved domain, never resolved) |
| Placeholder | `src/customer-images.js` generates an opaque SVG of that size: grey fill, diagonals, border, the position and size as a label. Opaque is the worst case: any text over it is reported |
| Serving | `src/screenshot.js` turns on Puppeteer request interception for these scenarios and answers the placeholder URLs; every other request continues. No file server, and charger-node-mono stays untouched |
| Verification | `expectedCustomerImages` lists the positions the capture must show; before a static capture every listed placeholder must be a loaded, visible `img` and every other configured one absent, else the capture fails |
| Validation | `src/index.js`: known positions, valid sizes, `expectedCustomerImages` a subset, static capture only |
| Tests | `test/customer-images.test.js` (4 tests); every customer-image scenario publishes exactly the messages of its base scenario except the playlist; the playlist test checks the image items. 120 tests |

Scenarios, each a `baseState` copy of its base:

| Scenario | Images | Shown | Languages | Why |
| --- | --- | --- | --- | --- |
| `single-ready-customer-image` | `readyImage`, `readyImageFreeMode` 180 x 325 | `readyImageFreeMode` | 25 | The image narrows the space beside the translated status |
| `single-ready-customer-image-real-size` | Both 186 x 350 | `readyImageFreeMode` | 25 | Real operator size, larger than the slot |
| `dual-ready-customer-image` | Both 140 x 325 | `readyImageFreeMode` | 25 | Layout2 moves the columns and shrinks the font when the image is shown |
| `triple-ready-customer-image` | Both 181 x 120 | None | `en` | Never shown (M7); the capture is pixel-identical to `triple-ready` `en` (0 differing pixels) |
| `single-auth-connect-cable-customer-image` | `connectCableImage` 650 x 336 | It | 25 | Heading above the image |
| `single-auth-prompt-rfid-mobile-emv-customer-image` | `authorizationImage` 720 x 354, `appImage` 180 x 283 | `authorizationImage` | 25 | Container maximum; the longest prompt text (`auth_with_tag_or_mobile_app_or_credit_card`) beside it |
| `single-auth-prompt-rfid-mobile-emv-customer-image-real-size` | `authorizationImage` 186 x 350, `appImage` | `authorizationImage` | 25 | Added after the 720 px capture clipped the text in `en`: tests the translated text at its intended 580 px |
| `single-auth-prompt-mobile-customer-image` | `appImage` 180 x 283 | It | 25 | Inside the phone image |

Results: 176 captures, every placeholder verified, 52 findings.

| Scenario | Findings | Review |
| --- | --- | --- |
| Single ready, both sizes | 0 | Status word fits beside the image in every language; the 186 x 350 image overflows its slot by 6 x 25 px without touching anything |
| Dual ready | 0 | Status words fit; the divider shrinks to a 50 px stub above the image (M40). The plug images are cut at the screen edges as in `dual-ready` |
| Triple ready | 2 (`en`) | The `triple-ready` D1 pair |
| Connect cable | 25 | `image-overlap` of the STOP button over the image corner (D48); `Connect cable` stays on one line in every language (`fi` longest) |
| Prompt, 720 px | 25 | `text-clipping` at the left screen edge in every language (D49) |
| Prompt, 186 x 350 | 0 | All 25 texts fit the 580 px box; `ru` uses 4 lines. `de` `it` show English (M12) |
| Mobile prompt | 0 | Same text layout as `single-auth-prompt-mobile`; the image is scaled into the phone |

Manual findings: M39 (only `appImage` is scaled; the operator's image size decides the fit) and M40 (dual divider stub).

### Screensaver (Q28b, 2026-10-29)

Q28b was split from the remaining customer-image work (2026-10-29): Q28b covers the screensaver and its top bar; `authToStopImage`, `infoScreenImage`, and `pricingImage` moved to Q28c, because they need verification on popup captures and, for `authToStopImage`, a new `REMOTE_AUTH` base state.

Source reading at the checked-out charger-node-mono:

| Question | Answer | Evidence |
| --- | --- | --- |
| When it shows | `app-screensaver` needs `showScreensaver`, a playlist `screensaver` image, and no maintenance, disabled or unavailable connector, or equipment stop. `showScreensaver` starts `true`; a popup or a page other than the main page (`currentPage` unset or `instructions`) hides it, and returning restarts a `DisplayCtrlr.ScreensaverTimeS` timer (30 s if unset or 0) | `app.component.html` lines 313 to 342, `app.component.ts` `checkScreenSaver`, `startScreenSaverTimer` |
| Timer in the capture | The language menu is a popup, so selection hides the screensaver; the scenarios set `ScreensaverTimeS: 1`, and the static capture's `verifyCustomerImages` (up to 5 s) waits for the image. No change to `screenshot.js` was needed | Captures |
| Settings source | `this.settings` is the connector state's `settings`, so the existing `displayController` field sets it | `app.component.ts` line 613 |
| Top bar | One entry per left, middle, right connector: `states.charging` or `states.ended` plus `SoC %` when set, else `<plug type> <max kW> kW`; an absent connector is an empty span. 40 px, 30 px when all three connectors exist; `white-space: nowrap`, `justify-content: space-between`, 24 px side padding, no width limit or shrink rule; arrows only beside the left and right entries | `screensaver.component.html`, `.ts`, `.scss` |
| Image | `.customizable-area` 1024 x 520 below the 80 px bar, `align-items: center`, `img` `flex-shrink: 0`, natural size (M39) | `screensaver.component.scss` |
| Single | Charging leaves the main page, so the screensaver can show only over the ready page; the single connector is on the right | `app.component.ts` lines 600 to 608 |
| CHAdeMO | The template prints `CHAdeMO` for `plugType === 'CHAdeMO'`; the triple fixture has `ChaDeMo` (an old `CombinedState` type, `ncm/build/.../combinedState.d.ts` line 88), while current sessmgr publishes `CHAdeMO` (`chademoSession.ts` line 1171). The captures show `ChaDeMo 40 kW`. Every panel-ui `CHAdeMO` branch (`single-ready`, `active`, `ended`) is skipped in the triple scenarios; recorded for Q31 | `combinedState.ts` line 266 |

Longest top-bar texts: `states.charging` `hu` `Töltés folyamatban`, `nl` `Laadproces actief`, `ru` `Идет зарядка`; `states.ended` `lt` `Įkrovimas baigtas`. `bg` `Зает` ("occupied") for `states.charging` is already M38.

Implementation:

| Part | Change |
| --- | --- |
| Connector `chargingEnded` | `src/scenario.js` `endSession`: the ended fields `configureEndedState` already set (`Stopped`, `chargingEndTime`, `isCharging: false`, power 0, `endSoC`), now also applied to a connector with `chargingEnded: true` (end reason `Local`); `src/index.js` requires a `chargingPowerKw` on that connector |
| Triple DC charging | On a `triple-charging` base, any connector with a `chargingPowerKw` charges: the CHAdeMO connector gets the recorded CCS session with its DC fields (`createChargingStateOn`), the AC connector the same without them. Before, a charging power on connector 1 was rejected |
| Validation | A shown `screensaver` needs `displayController.ScreensaverTimeS` of 1 to 3 |
| Tests | The rejection test was replaced by one for all-charging and all-ended triple sessions; the customer-image test compares a screensaver scenario with itself without images (it changes the timer and may add sessions), the Q28a scenarios still with their base. 120 tests |

Scenarios:

| Scenario | Base | Image | Languages | Why |
| --- | --- | --- | --- | --- |
| `single-ready-screensaver` | `single-ready` | 1024 x 520 | `en` | Only `CCS 40 kW`, no translated text |
| `dual-charging-screensaver` | `dual-charging` | 1024 x 520 | 25 | `states.charging` at 40 px beside the other side's plug and power |
| `dual-charging-screensaver-full-screen` | `dual-charging` | 1024 x 600 | `en` | An operator image made for the whole screen; geometric, language independent |
| `dual-ended-screensaver` | `dual-charging`, connector 2 `chargingEnded`, SoC 82 | 1024 x 520 | 25 | `states.ended` (`expectedSelector` `app-dual-ended`) |
| `triple-charging-screensaver` | `triple-charging` | 1024 x 520 | 25 | 30 px, one charging connector |
| `triple-screensaver-all-charging` | `triple-charging`, all three charging, SoC 100 | 1024 x 520 | 25 | Synthetic worst case (user, 2026-10-28); SoC on AC is not realistic for IEC 61851 AC |
| `triple-screensaver-all-ended` | `triple-charging`, all three ended, SoC 100 | 1024 x 520 | 25 | Same, with `states.ended`; per language the longer of the two is the worst case |

Results: 127 captures, every placeholder verified, 10 findings. The page under the screensaver produced no finding.

| Scenario | Findings | Review |
| --- | --- | --- |
| Single, dual charging, dual ended, triple charging | 0 | Every text fits; widest `hu` `Töltés folyamatban 19%` (477 px at 40 px on dual), `lt` `Įkrovimas baigtas 82%` |
| Triple all charging | 3 (`hu` `nl` `ru`) | The bar runs past the right edge; the third text is cut and the right arrow is off screen (D50) |
| Triple all ended | 1 (`lt`) | Same (D50) |
| Full screen | 6 (`en`) | The image starts 40 px above its area and covers the lower half of the four top-bar texts (D51) and both arrows (D52) |

Two charging sides on dual (Q30) put two 40 px `states.charging` texts in the bar; `hu` would need about 1150 px, so Q30 should add a screensaver capture.

### Remaining customer images (Q28c, 2026-10-29)

The `authToStopImage`, `infoScreenImage`, and `pricingImage` positions, split from Q28b. Source reading at the checked-out charger-node-mono:

| Question | Answer | Evidence |
| --- | --- | --- |
| When the authorize-to-stop image shows | On a charger only for a `REMOTE_AUTH` session with no notice; the RFID and EMV card images otherwise. In screenshot mode with `forcedPage=authToStop`, a configured image also replaces the `.reading-tag` card, so the image capture renders as on a charger | `please-auth.component.html` lines 9 to 33 |
| Does sessmgr ask a remote session | Yes: STOP on an authorized `REMOTE_AUTH` session after `authorizationValidUntil` sets `stopWaitingForAuthentication`, unless `AuthRequiredToStopRemoteStartedSessions` is false (default true), the session started in free mode, or the charger is offline with `AllowStopForRemoteStartedSessionsWhenOffline` | `sessmgr` `chargingstop.ts` lines 225 to 275, `charger-config` `defaults.ts` line 31 |
| Authorize-to-stop layout | `.please-auth-container` 45 % wide, 500 px high, at left 281; the image row above `components.auth.identify_to_stop_charging` (30 px, bold), no size limit; the card is the background image `notif_bgr_full.png` (565 x 572). Built-in card images are 372 x 256 | `.scss`, PNG headers |
| Info image | Replaces the translated content (`components.info.title`, the authentication list, the operator `InfoText`, the QR link); the title `components.info.charger` stays. `.customer-image` is a fixed 960 x 400 box at top 72, left 32; the `img` keeps its natural size | `info-box.component.html` lines 8 to 34, `.scss` lines 52 to 58 |
| Pricing image | `#pricingImage` `max-width: 300px`, `max-height: 400px`, `object-fit: contain`, in a bottom-aligned column beside the price list; `.content` is a 930 px row with a 32 px gap and `.price-container` a fixed 625 px | `pricing-menu.component.html` line 94, `.scss` lines 42 to 70 |
| Operator sizes | The 2022 fixture playlist uses `kp_drop_in_qr.png` (186 x 350) as `authToStopImage` and `kp_info.png` (960 x 400) as `infoScreenImage`; no fixture has a `pricingImage` | `recordedStates/dual_ready.json` top-level `playlist` |

Implementation:

| Part | Change |
| --- | --- |
| Popup verification | `verifyCustomerImages` also runs in `capturePopup`, after the popup is open and its images settled; `src/index.js` now allows `customerImages` on `popup` scenarios |
| `REMOTE_AUTH` state | `single-auth-to-stop-mobile-customer-image` copies `single-auth-to-stop-rfid` with `sessionAuthorizationMethod: REMOTE_AUTH` and `authorizationMethods: ["mobile"]`; no image-less mobile base was added: its text is the RFID scenario's, and without an image screenshot mode draws the RFID animation where a charger shows an empty image |
| Tests | The base-comparison test compares an `authToStopImage` scenario with itself without images (a new state, like the screensaver) and a popup scenario with the scenario of the same name without `-customer-image`; the authorize-to-stop test covers `REMOTE_AUTH` and checks that `AuthRequiredToStopRemoteStartedSessions` is not false; the popup and pricing tests list the new scenarios. 120 tests |

Scenarios:

| Scenario | Image | Languages | Why |
| --- | --- | --- | --- |
| `single-auth-to-stop-mobile-customer-image` | `authToStopImage` 372 x 256 | 25 | The image decides where the translated text starts |
| `single-auth-to-stop-mobile-customer-image-real-size` | `authToStopImage` 186 x 350 | 25 | The 2022 operator image, 94 px taller |
| `popup-info-customer-image` | `infoScreenImage` 960 x 400 | 25 | The translated title wraps above the image in long languages |
| `popup-pricing-customer-image` | `pricingImage` 300 x 400 | 25 | The image narrows the column of the translated valid-until line |

Results: 100 captures, every placeholder verified, 26 findings.

| Scenario | Findings | Review |
| --- | --- | --- |
| Authorize to stop, 372 x 256 | 0 | Image at top 48; the text ends at y 425 at most (3 lines in `bg` `lb` `lt`) |
| Authorize to stop, 186 x 350 | 0 | The text ends at y 519 in `bg` `lb` `lt`: the descenders cross the card's lower edge (about y 517) by 2 px onto its shadow, 1 px above the battery image (top 520). The card is a background image, so the detector has no box to check against (M41) |
| Info | 25 | The base's D25 serial line under the first button. The image fills 32 to 992 x 72 to 472; every title ends above it, `bg` wraps to 2 lines and ends at y 64 |
| Pricing | 1 | The base's D32 (`sk`), its box now 625 px instead of 898. The image column gets 273 px, not 300 (930 − 32 − 625), so the 300 x 400 image shows at 273 x 364. The valid-until line wraps to 2 lines in `es` `fi` `fr` `lb` `ro` (one line in the base) and moves the price rows down 33 px; price text ends at x 688, the image starts at x 721 |

Manual finding M41; M39 corrected (`pricingImage` is scaled too).

### Post-unplug ended page (Q29, 2026-10-29)

The ended page after the cable is removed, with no QR, the receipt QR, and the mobile QR; synthetic, no stack. Source reading at the checked-out charger-node-mono:

| Question | Answer | Evidence |
| --- | --- | --- |
| What sessmgr publishes at unplug | `cableIsConnected: false`, `cableDisconnectedTimestamp`, `isCharging: false`; `chargingEndTime` and `internalChargingEndReason` only if not set yet | `ccsSession.ts` lines 2210 to 2236 |
| What follows | `sessionEnded$` (`EVDisconnected` on unplug) publishes `ended: true`, then `endTime` and `endReason`, then `active: false` with `id: null`, which clears the session | `ccsSession.ts` lines 1196 to 1202 and 2369 to 2488; `authorization.ts` lines 1372 to 1384 |
| Which state the page shows | The last active one, with `ended`, `endTime`, and `endReason`: app-component keeps the focused state when a new session is neither active nor preparing and the page is `ended`, and returns to the main view after `ENDED_VIEW_FOCUS_TIMEOUT_MS` (30 s), reset at unplug | `app.component.ts` lines 495 to 540, `checkFocusTimeout.ts`, `constants.ts` line 5 |
| What changes on the page | The end reason and the unlock text get `hidden`; the vehicle image becomes `image_ready_unplug_<type>_no_lock.png`; the plug image is hidden | `ended.component.html` lines 84 to 117 |
| Receipt QR | `ReceiptCtrlr.Enabled`, `OverrideQRWithReceiptLink`, a `ReceiptUrl`, and `cableDisconnectedTimestamp`; it replaces the battery and the mobile QR. `{{txId}}` is replaced in the code; the label strips templates, empty parameters, the scheme, and trailing slashes and is 10 px | `ended.component.ts` lines 239 to 243, `receipt-link.utils.ts`, `.scss` |
| Mobile QR | `MobileQrCodeEnabled`, `MobileQrOnEndedView`, and online (or simulated); independent of unplug, so it also shows with the cable connected. The label is the hard-coded `Scan for receipt` (`TODO TRANSLATE AND ACTUAL TEXT`); the code is the mobile status link with `?l=<language>` | `ended.component.ts` line 86, `mobile-link.component.html` lines 6 and 7, `.ts` lines 70 to 90 |
| Receipt URL | `https://receipts.chargeye.io/customer/{{txId}}`, the most frequent form in charger-node-mono; shown as `receipts.chargeye.io/customer` | charger-node-mono search |
| Not covered | The Californian pricing branch (`org.openchargealliance.costmsg`): its final-cost message and QR come from the tariff service's final cost, not from configuration | `ended.component.html` lines 27 to 47 |

Implementation:

| Part | Change |
| --- | --- |
| Receipt settings | `configureEndedState` reads `receiptUrl` and `overrideQrWithReceiptLink` from the scenario (default `''` and `false`, as before) |
| Scenarios | `baseState: single-ended` copies; the unplugged ones add the connector `session` fields `cableDisconnectedTimestamp`, `cableIsConnected: false`, `ended: true`, `endTime`, `endReason: EVDisconnected`. The fixture's session `id` is kept for the QR. The QR scenarios are verified with `expectedVisibleText` inside `app-ended` (`Scan for receipt`, the receipt label), because the selector check looks only at the element's own `hidden` class |
| Tests | One test checks the unplug fields and the QR settings panel-ui reads for the 4 scenarios; the session-field test lists the 3 unplugged ones. 121 tests |

Scenarios:

| Scenario | Content | Languages | Why |
| --- | --- | --- | --- |
| `single-ended-mobile-qr` | Mobile QR, cable connected | 25 | The QR column sits between the translated summary and the end-reason and unlock text |
| `single-ended-unplugged` | No QR | 25 | The translated summary beside the battery |
| `single-ended-unplugged-receipt` | Receipt QR (mobile QR also enabled, overridden) | 25 | Untranslated label, but beside the translated summary; not sure enough to reduce |
| `single-ended-unplugged-mobile-qr` | Mobile QR | 25 | As above |

Results: 100 captures, 0 detector findings. Reviewed on 5 x 5 contact sheets and `en` at full size.

| Scenario | Review |
| --- | --- |
| Mobile QR, connected | The QR (157 px) and its 2-line label `Scan for receipt` (30 px, 121 px wide) fit between the summary and the right column in all 25; the label is English everywhere and says receipt while the session is still open (M42) |
| Unplugged | End reason, unlock text, connector badge, and plug gone; the back button and the unlocked vehicle show. Only the left summary is translated; no overlap in any language (`bg` longest) |
| Receipt | The receipt QR replaces battery and mobile QR; the label `receipts.chargeye.io/customer` is 141 px wide and 10 px high under the code (M43) |
| Mobile QR, unplugged | As the connected one without the right-hand text; the code differs per language (`l=` parameter) |

`de` and `it` show the English `CHARGING ENDED` here as in `single-ended` (M12). Manual findings M42 and M43.

### Mirrored and simultaneous dual charging (Q30a, 2026-10-29)

Q30 was split on 2026-10-29 (user, about 2 hours available): Q30a covers the dual combinations and the dual screensaver, Q30b the triple combinations. All of Q30a is synthetic; no tester has confirmed that a dual charger runs a session on the left connector alone or on both connectors at once, so its findings are labelled `synthetic, hardware support unconfirmed`.

Source reading at the checked-out charger-node-mono:

| Question | Answer | Evidence |
| --- | --- | --- |
| Does the dual panel support each combination | Yes: each side has its own `app-dual-charging` and `app-dual-ended`, hidden unless `leftState` or `rightState` is `charging` or `ended` | `dual-panel.component.html` lines 56 to 82 and 144 to 170 |
| Fixture | `dual_charging.json` has connector 1 ready (`ChaDeMo`, configured as CCS2 by the scenarios) and connector 2 the recorded CCS charging session; `dual_ready.json` has both ready | `recordedStates` |
| Screensaver arrows | Decorative: the whole `#screensaver-background` closes the screensaver on `touchstart` | `screensaver.component.html` lines 1, 4, 34 |

Implementation:

| Part | Change |
| --- | --- |
| Dual charging | `src/scenario.js`: on a `dual-charging` base, each connector with a `chargingPowerKw` charges. A charging left connector gets the recorded CCS session (`createChargingStateOn`, no fields removed, as on the triple's CHAdeMO); a right connector without one gets `dual_ready.json`'s connector 2 ready state. Publications of the 5 existing `dual-charging`-based scenarios are unchanged in `en` and `hu` (compared field by field, apart from the generation timestamp) |
| `expectedVisibleText` | Checked inside one `app-dual-charging`, so `dual-charging-both` checks the synthetic left side (`38`, `19`); the right side is checked by the unit test and the review |
| Tests | One test for left-only and both-charging sessions. 122 tests |

Scenarios:

| Scenario | Connectors | Languages | Why |
| --- | --- | --- | --- |
| `dual-charging-left` | Left 38 kW, SoC 19; right ready | 25 | `states.charging` and the ready texts on the other sides than in `dual-charging` |
| `dual-charging-both` | Left 38 kW, SoC 19; right 21 kW, SoC 87 | 25 | Two charging sides side by side |
| `dual-charging-both-screensaver` | As `dual-charging-both`, `screensaver` 1024 x 520, `ScreensaverTimeS: 1` | 25 | Two 40 px `states.charging` texts in the top bar; Q28b estimated about 1150 px in `hu` |

Results: 75 captures, every placeholder verified, 1 detector finding. Reviewed `en` of each, `hu` and `lt` of the main page, and every language's top-bar text and icon bounds from the reports.

| Scenario | Findings | Review |
| --- | --- | --- |
| Left charging, both charging | 0 | Each side renders as the right side does in `dual-charging`; the `hu` heading wraps to two lines on both sides without touching the power line. The left top-bar badge has no number because the fixture's connector 1 `Number` is empty, as in `dual-charging` |
| Both-charging screensaver | 1 (`hu`) | `Töltés folyamatban 87%` ends at x = 1070, so `87%` is cut and the right arrow is off screen (D53; about 1160 px needed with the arrows and 24 px padding). In `nl` the texts end at x = 1000 but the right arrow is at x = 1010 to 1067, 14 px visible (M44). In the other 23 languages the right arrow ends at x = 1000, inside the 24 px padding |

### Mirrored and simultaneous triple charging (Q30b, 2026-10-29)

All of Q30b is synthetic; no tester has confirmed that a triple charger runs these combinations, so its findings are labelled `synthetic, hardware support unconfirmed`.

Source reading at the checked-out charger-node-mono:

| Question | Answer | Evidence |
| --- | --- | --- |
| Screen positions | Left A (connector 1, ChaDeMo), middle C (connector 3, AC), right B (connector 2, CCS). The existing `triple-charging` therefore covers the right side only, and the middle had been captured only behind the AC charging-details popup. The roadmap row's "right only" was already done; the missing single combination was the middle | First `triple-charging-all` capture; `triple-panel.component.html` |
| Components | Left and right: `app-triple-charging` (heading 40 px); middle: `app-triple-charging-middle` (heading 35 px). Each position hides its ready, charging, and ended components independently (`leftState`, `middleState`, `rightState`) | `triple-panel.component.html` lines 21 to 214 |
| Middle heading | `.status`: 35 px, fixed 59 px height, no width limit, so as wide as the 270 px middle column (`.middle`, x = 377 to 647). The `.panel-divider`s (8 px, absolute) sit 12 px inside that column and are drawn in front of it, leaving 230 px | `triple-charging-middle.component.scss` lines 14 to 20; `triple-panel.component.scss` lines 24 to 31 and 122 to 127 |
| Code change | None: the `triple-charging` branch of `src/scenario.js` already charges every connector with a `chargingPowerKw` (CCS session on A, AC session without the DC-only fields on C) | `src/scenario.js` |

Scenarios, all with `baseState: triple-charging`, 25 languages (new translated texts in `app-triple-charging` on the left and `app-triple-charging-middle`, next to other translated texts):

| Scenario | Charging (A 38 kW SoC 19, C 11 kW, B 21 kW SoC 87) | `expectedVisibleText` |
| --- | --- | --- |
| `triple-charging-left` | A | `38`, `19` |
| `triple-charging-middle` | C | `11` |
| `triple-charging-left-middle` | A, C | `38`, `19`, `11` |
| `triple-charging-left-right` | A, B | `38`, `19`, `21`, `87` |
| `triple-charging-middle-right` | C, B | `21`, `87`, `11` |
| `triple-charging-all` | A, C, B | all five |

For `triple-*` scenarios `expectedVisibleText` is checked against the whole visible `app-triple-panel`, so the distinct values verify each charging position. One unit test checks that exactly the configured connectors charge, with their power and SoC: 123 tests.

Results: 150 captures, every placeholder verified, 217 detector findings, all reviewed with the reports and the `hu`, `ru`, `nl`, `lb`, and `en` captures of `triple-charging-all` plus a zoomed crop of the middle heading in those four languages.

| Group | Findings | Review |
| --- | --- | --- |
| D1, middle ready | 100 (`-left`, `-left-right`, 2 per capture) | As in `triple-ready`. When the middle charges, its plug image is gone and `3.6 - 22 kW` is fully visible |
| D3, side heading | 63 (9 per charging side) | The left heading mirrors the right one: `hu` `lb` `nl` `ru` wrap under the power icon; `hu` also touches the left battery |
| D18, D23, ready side | 11 and 3 | As in `triple-ready` on the positions that stay ready |
| D54, middle heading wraps | 24 (`hu` `lb` `nl`) | Second line under `icon_power.png`: `FOLYA_ATBAN`, `AC__EF`, `GELU_DEN` |
| D55, middle heading under the dividers | 16 (`hu` `ru`) | `ru` stays on one line (its measured text box, 272 px, is about the 270 px column width, so it does not wrap) and loses part of `И` and `А`; `hu` wraps and loses part of `F` and `N` |

Middle heading width in the other languages (M45): `nl` `LAADPROCES` 228 px, 1 px from each divider; `pl` 216 px, `ca` and `lt` 7 to 12 px clear; all others narrower.

### Triple payload check (Q31a, 2026-10-30)

Q31 was split on 2026-10-30: the payload fixes changed the left connector of almost every triple capture, so the 455-capture rerun moved to Q31b. Q31a compared every field of the 22 `triple-*` scenarios' publications with the sessmgr publishers, fixed the mismatches, and checked all 22 in `en`. Charger-node-mono at `c848354ac`; no stack running.

Method: the 22 scenarios' `kempower/panel/state/1/<connector>` messages were generated in `en` and deduplicated into 23 distinct connector payloads (ready, charging, ended, unavailable, hardware failure, check connection, per plug type). For each field, sessmgr `src` was searched for its publisher and panel-ui `src/app` for its readers.

Fields that differed from sessmgr:

| Field | Published before | Sessmgr | Panel-ui effect | Action |
| --- | --- | --- | --- | --- |
| `plugType` of connector 1 | `ChaDeMo` (fixture spelling, kept by every scenario) | `CHAdeMO`: `getConnectorType()` maps the system structure type `chademo` (`controllers/lib/getConnectorType.ts` line 7; `chademoSession.ts` line 1171) | `triple-ready.component.html` line 76 prints the default branch `ChaDeMo` instead of `CHAdeMO`; `plug-icon.component.html` line 18 shows no plug image at all, so the left column had no `plug_transparent_chademo.png`; line 8 (voltage badge from `voltageCategory`) was skipped for the line 24 branch (same `400v_side.png` here); screensaver text `ChaDeMo 40 kW`; `active.component.ts` lines 521 and 558 (CHAdeMO instruction texts) were skipped | All 22 scenarios use `CHAdeMO` |
| `disabled`, `disabledReason` on a hardware failure | `false`, absent; `unavailableReason` `[HW_FAILURE]` | `disabler.ts` line 289 requests the `SYSTEMSTATE` disable whenever the connector is `hwFailure` or `hwInitializing`; line 366 joins the reasons with `,` | The reason line (`dual-ready-base.component.ts` line 147) lists `disabledReason` codes first: `SYSTEMSTATE PARTIALLY_OK RUNTIME_PMC_ERROR` (42 characters, 20 px) and `SYSTEMSTATE PARTIALLY_OK RUNTIME_PMC_ERROR RT_PMC_TEMPERATURE_SENSOR_BROKEN` (75 characters, 16 px) | `triple-hw-failure-ccs-medium` and `-long` set `disabledReason: SYSTEMSTATE`; `unavailableReason` is now `[DISABLED, HW_FAILURE]` as `connectorstatus.ts` orders it |
| `isPreparing`, top level and in the session | Fixture values: AC ready `session.isPreparing: true`; check-connection CHAdeMO `false` | `connectorstatus.ts` line 145 (`mapIsPreparing`) publishes the same value in both places: active and (not authorized, not deauthorized, not unplugged, or a preparing `chargingState`) | Read for focus and navigation only (`app.component.ts` line 521, `utils/checkFocusTimeout.ts` line 22); no change in the `en` captures | Triple states derive both from the merged session (`withSessmgrIsPreparing` in `src/scenario.js`): AC ready `false`, CHAdeMO check connection and AC locking failed `true` |
| CCS-only fields on the CHAdeMO and AC charging copies | `pin1temp` `pin2temp` `voltageCategory` `vehicleMacAddress` `vehicleRunId` `isTlsSession` `requestedTls` `pmcId` `pluggedIntoDummySocket` (AC already lacked the pins and `voltageCategory`), `evPresent` on CHAdeMO | Only `ccsSession.ts` publishes them (pin temperatures line 1815, `voltageCategory` line 1892, SECC fields); `evPresent` also `acSession.ts`, not `chademoSession.ts` | None on the triple overview: `app-triple-charging` and `app-triple-ended` (`triple-panel.component.html` lines 54 to 80) take only power, times, SoC, plug type, and cable state | Removed (`CHADEMO_REMOVED_SESSION_FIELDS`, `AC_REMOVED_SESSION_FIELDS`) |

Fields that match or have no effect, unchanged:

| Field | Finding |
| --- | --- |
| CHAdeMO ready `startAvailable: true` | Matches: `chademoSession.ts` line 211 sets it when the CHAdeMO status is `READY` (the idle status of `lib/chademo.ts`), no session has started, and `authorizedToPrecharge` |
| `actualEVSEId` | Matches: sessmgr uses the output id of the connector (`index.ts` line 186); the triple structure's outputs 1, 2, 3 hold connectors 1, 2, 3. Not read by panel-ui |
| `plugTypeDetail` `CCS2` on connector 2 of the ready scenarios | Sessmgr copies `plug_type_detail` from the system structure (`connectorstatus.ts` line 222), which the triple fixture lacks, so a charger with this structure publishes none. Panel-ui renders an absent value as `CCS2` text and `plug_transparent_ccs2.png`, so the capture is the same; the `triple-charging` scenarios already leave it out |
| `evMaximumVoltage` `evMaximumCurrent` `evMaximumPower` `targetVoltage` `targetCurrent` `timeToFull` `timeToBulk` `energyCapacity` `evCommunicationStandard` `evCommunicationready` in charging sessions | No current sessmgr file publishes them; they come from the 2023 recording in `dual_charging.json` and are in every CCS charging scenario. Panel-ui takes `timeToFull` from `evDataService`, not the session. Left as recorded |
| Recorded metadata (`timestamp`, `seqNo`, `bootId`, `controller`, `publishReason`, `publishSource`, `tbc`, `environmentalTemperature`, `maxPowerkW*Actual`, `disabledDescription`) | Not read by panel-ui (`controller` only in the settings box) |
| AC charging `SoC` 100 in `triple-screensaver-all-charging` and `-all-ended` | Not published by `acSession.ts`; kept as the synthetic worst case the user chose in Q28b |
| CCS connector | The charging session is `dual_charging.json`'s, which matched the dual stack (2026-10-05); the ready state is the triple fixture's, with the same fields as the dual ready states |

`en` check, 22 captures: the left column now shows `CHAdeMO` and the CHAdeMO plug image, cut at the left screen edge as the CCS2 image is at the right one; the screensaver shows `CHAdeMO 40 kW`. Detector findings changed only in the two hardware-failure scenarios: D15's reason text now starts with `SYSTEMSTATE`; the long one wraps to 3 lines (ink 47 px high, 24 px beyond the 25 px box, was 8 px), the medium one to 2 lines (285 px wide, was 220 px). The `en` left plug image touches nothing. Other languages can reach it with a longer `Available` label or connector name, so all 455 captures are rerun in Q31b.

Tests: the hardware-failure tests expect the `SYSTEMSTATE` disable, the triple tests `CHAdeMO`, a new test checks the derived `isPreparing`, and the session-field merge test ignores the derived `isPreparing` on triple scenarios. 124 tests.

### Triple rerun after the payload fixes (Q31b, 2026-10-30)

All 22 triple scenarios (the 20 `triple-*` plus `popup-charging-details-triple` and `-triple-ac`) were rerun with the Q31a payloads: 455 captures, one panel-ui instance, no failure. Languages: each scenario's own matrix set (25, or `en` for the customer-image and popup scenarios, `en` `fi` for the reserved one); all 25 because a longer `Available` label or connector name could reach the new CHAdeMO plug image. No stack running.

Detector result against the committed findings:

| Scenario | Change |
| --- | --- |
| `triple-hw-failure-ccs-medium`, `-long` | D15's reason text in the 24 languages not done in Q31a: `SYSTEMSTATE PARTIALLY_OK RUNTIME_PMC_ERROR` (ink 285 x 38 px, was 220 x 38) and `SYSTEMSTATE ... RT_PMC_TEMPERATURE_SENSOR_BROKEN` (ink 326 x 47 px, 24 px beyond the box, was 31 px and 8 px). Same as `en`; 48 lines, no finding added or removed |
| The other 20 | Identical in all languages: the CHAdeMO plug image, the `CHAdeMO` name, and the derived `isPreparing` add or remove no finding |

Visual review (one crop sheet per region, 25 languages each):

| Region | Result |
| --- | --- |
| Left column of `triple-ready` (x 0 to 390) | `plug_transparent_chademo.png` sits at the left edge, cut by the screen as the CCS2 image is on the right, clear of `CHAdeMO`, `40 kW`, and `20 - 40 kW` in every language. `Available` in `no` `nl` `da` `hr` touches the 400 VDC badge as before (D18). The same column is pixel-identical in `triple-charging`, `-unavailable-ac`, `-unavailable-ccs`, both hardware-failure scenarios, and `-ready-customer-image`. `triple-charging-middle` and `-middle-right` differ only at x 379 or more in `ru` and `hu`, the middle heading (D55) |
| `triple-choose-side` | The banner covers the plug image's lower edge as it covers the other columns (D46); nothing new |
| `triple-ready-reserved` (`en`, `fi`) | `RESERVED`/`VARATTU`, the name, and the 3 reservation lines clear of the plug image |
| `triple-charging-screensaver` top bar | `CHAdeMO 40 kW` in all 25; the longest right text (`hu` `Töltés folyamatban 19%`) still leaves a gap to `AC 22 kW` |
| `triple-check-connection-chademo` | Unchanged: the same generic heading and `image_error_chademo.png`; D38 to D40 as before in every language |
| Hardware-failure reason lines | Untranslated codes, identical in all 25; 2 and 3 centred lines above the wrench icon, touching neither it nor the `Maintenance` heading |

Inventory check: summing the D rows against `findings/*.md` showed D18 at 43 but 42 badge contacts in the findings, and D23 at 5 but 6. Q27 had counted `triple-choose-side`'s `nl` `Beschikbaar` contact with `plug_transparent_ccs2.png` (alpha 1/255) as D18. Corrected: D18 42, D23 6 (with `triple-choose-side`), verdict totals `Real, cosmetic` 379 and `Not visible` 177; the total stays 1486 findings in 136 files. D1 (352) and D15 (50) recounted and unchanged. COVERAGE.md now spells `CHAdeMO` and gives the hardware-failure reasons as 42 and 75 characters.

### Simple notifications through window.ng (Q32, 2026-10-30)

Panel-ui never shows its simple notice (M8, "Panel bug: simple notifications are never shown"). This step renders the real `app-simple-notification` template, CSS, and translations anyway. No stack running.

What can reach the notice, from the current source (`app.component.ts` lines 925 to 998, sessmgr `lib/authorization-events.ts`):

| Event, as sessmgr sends it | Panel state | Text | Scenario (base) |
| --- | --- | --- | --- |
| `{ type: AuthorizationNotEnabled }`: RFID read while `AuthCtrlr.Enabled` is false | Single, connector focused | `instructions.start_charging` | `single-notice-start-charging` (`single-ready`) |
| Same | Dual or triple, no connector focused | `instructions.choose_connector` | `dual-notice-choose-connector` (`dual-ready`) |
| `{ type: AuthorizationReadingCard, kpConId }`: card read without `validated`, authorization enabled, not authorized | Not ended | `instructions.reading_card` | `single-notice-reading-card` (`single-auth-prompt-rfid`) |
| Any event that passes the filter | Focused session has `chargingEndTime` | `instructions.disconnect_plug` | `single-notice-disconnect-plug` (`single-ended`, `AuthorizationNotEnabled`) |
| `AuthorizationChooseConnector` | Would show `choose_connector` | Never sent (no caller) | None |

Triple without focus gives the same `choose_connector` text in the same fixed box at the top of the screen, so no triple scenario was added. `AuthorizationNotEnabled` also sets `showRfidIndicator` for 3 s; it feeds the `showSideNotice` input of the dual and triple panels, which neither template uses, so nothing renders. The touch block that `disableScreen(0, true)` raises (`.screen-overlay`) is transparent.

Experiment and method:

| Question | Result |
| --- | --- |
| Can `window.ng` show the notice? | Yes. Before publishing the event, the capture replaces the app component's `authSimpleNotice` with an accessor that ignores a `{ visible: false }` assignment while a notice is shown. The real event then runs panel-ui's filter and text choice, and the notice stays. Setting the text directly was rejected: it would skip panel-ui's choice of text |
| Is M8 still in the current source? | Yes: in every one of the 100 captures, panel-ui's hide followed the show by about 0.1 ms, in the same task |
| Is panel-ui's text choice checked? | The capture fails unless `authSimpleNotice` has the scenario's `event` and `text`, and verifies the translated text in the DOM before and after the capture. All 100 passed on the first attempt |
| Is a held notice realistic? | Yes, for 5 s (10 s for `choose_connector`) on a charger without the bug. For `reading_card` the same card read also shows the `ReadingTag` overlay for 2 s (see "Sessmgr fields per state (step 2, 2026-10-06)"); the capture shows the notice after that overlay, over the prompt |

Languages: all 25 for every scenario, because each adds a translated text in a fixed 650 x 40 px box (28 px font). 100 captures, no failure.

Detector result: no finding in any of the 100 captures. Ignored by rule only, as on the base screens (`allowed-image-pair`, `minor-overflow`).

Visual review (the notice band, y 0 to 125, cropped from each PNG and stacked per scenario; full captures for `en` of each scenario and the wrapped `ca`, `hu`, `fr`, and `et`):

| Scenario | Result |
| --- | --- |
| `single-notice-start-charging` | One line in all 25; longest `is` `Vinsamlegast settu hleðslu í gang` (450 px of 626). The dark box covers the top-centre button and the left part of the connector tab, not the `2` |
| `dual-notice-choose-connector` | One line in all 25; longest `de` (441 px). The box covers both connector tabs' inner ends; the left tab's empty name and the right `2` stay clear |
| `single-notice-reading-card` | Wraps to 2 lines (76 px) in 11 languages: `it` `fr` `es` `ru` `ro` `hu` `lb` `ca` `et` `sl` `hr`. `.simple-notification-container` has a fixed `height: 40px` with `overflow: visible`, so the dark box ends at y 90 and the second line's ink runs on to y 102 (`ca` `es` `hr` `hu` `it` `ro` `ru` `sl`) or 109 (`et` `fr` `lb`): white text on the white page, readable only where it crosses the top-centre button's shadow. It does not reach the prompt heading below. New manual finding M46 |
| `single-notice-disconnect-plug` | One line in all 25; longest `is` (558 px) |

Why the detector misses M46: the text element (`.simple-notification-text`) has no fixed height and grows to 76 px, so there is no `text-overflow`; only its parent paints the dark background. This is the case Q24b describes (text in its background's colour); the Q24b row now names M46.

Translation meaning: `reading_card` was reviewed in M38 (from `single-auth-reading-tag`). `start_charging`, `choose_connector`, and `disconnect_plug` appear in no earlier capture; Q34's review of texts not reviewed in M38 includes them. Seen in passing, not classified: `se` `laddningshandske` (choose connector, disconnect plug) and `bg` `адаптера` (disconnect plug).

Code: `simpleNotice` (`{ event, text }`) in `scenarios.json`; `createSimpleNoticePublication` in `src/scenario.js`; `validateSimpleNotice` in `src/index.js` (event and text lists, `AuthorizationReadingCard` only with RFID authorization, `AuthorizationNotEnabled` only without authorization, no other capture phase); `captureSimpleNotice` in `src/screenshot.js`; a publication test in `test/scenario.test.js`.

### Single-stack checks (Q33, 2026-10-30)

Stack: `start_all_apps_single_2.0.sh`, started by the user through a VS Code task (for the `sudo` password). `node src/fullstack.js backup` saved 91 topics before the work and `restore` republished and verified them at the end. Panel-ui and sessmgr at `c848354ac`. Languages: `en` only; the step adds no translated text and checks sessmgr data, and the translated text of these pages is already captured in 25 languages. Recordings and probe screenshots: `output/fullstack/q33-*`.

#### `single-charging` publication test

| Item | Result |
| --- | --- |
| Test | `filters single charging to the recorded CCS session on connector 2 ...` replaces the test that checked only `simulated: false`: one `output_S1_C2` CCS output, the `pmc_1B` route, one not retained `kempower/panel/state/1/2`, connector fields, the charging session (`active`, `authorized`, `cableIsConnected`, `isCharging`, `Charging`, 38 kW, SoC 19, `Vehicle`), connector name and note, language, product code |
| Fixture value found | The reviewed baseline shows the mobile QR (`Follow on mobile`) only because the fixture has `MobileQrCodeEnabled: true`; `configureChargingState` never set it (rule 3 of "Risk and policy for fixture reuse") |
| Change | `single-charging` has `"mobileQrCode": true`; `configureChargingState` applies a scenario's `mobileQrCode` when it is defined. A second test checks that `false` is applied and that an undefined value keeps the fixture's |
| Check | The publications of all 140 scenarios (`en`, timestamps masked) are identical before and after the change |

#### `single-ended` against a stopped session

| Step | Action |
| --- | --- |
| Config | `node src/fullstack.js apply --scenario single-ended --language en` |
| Recording | `kempower/1/2/session` and `kempower/chargerstatus` into `q33-ended-session.log` |
| Session | evsim `plugin`; about 2 min at 38 kW (evsim keeps SoC 19); then the panel's STOP input `{"source":"PANEL","action":"STOP:2"}` on `kempower/1/0/input/event`, sessmgr's hard-key stop (`chargingstop.ts` line 149, reason `Local`) |
| Captures | `npm run screenshot:full -- --scenario single-ended --language en`, the synthetic capture with `--analyze` (0 findings, findings file unchanged), `compare` |

Result: 42 869 differing pixels, x 42 to 665, y 187 to 589. Only the live values differ (energy, duration, SoC, the start-SoC marker), plus the stack's `Demo mode - Simulation` label (its sessions are `simulated: true`). Heading, check mark, the reason `STOP button pressed on Charger`, the unplug guidance, and the illustration are identical. A temporary scenario (removed afterwards) with the stack's values (`energyWh` 1045, SoC and start SoC 19, its start and end times, `simulated: true`) gave 0 differing pixels.

Session fields panel-ui reads that still differ, none visible:

| Field | Stack | Synthetic | Why it is not visible |
| --- | --- | --- | --- |
| `authorized`, `authorizationState` | `false`, `NOT_AUTHORIZED` (free mode) | `true`, `AUTHORIZED` (recording) | The ended page does not read them |
| `cableIsLocked` | `false` | `true` | Read only by `app-active` |
| `chargingEndSource`, `seccEndReason` | `sessionmanager.chargingStop`, `LocalStopRequested` | `panel`, none | Read only when `chargingEndReason` is missing or `DeAuthorized` (`ended.component.ts` line 252) |
| `estimatedAddedRangeKm` | 5 | 0 | Shown only with `showDetails` and a mileage forecast |
| `paymentDetails`, `totalCostCents` | Empty summary, 0 | Recorded tariff, 5 | `ShowChargingCostInPanel` is false |

Decision: the synthetic session stays unchanged; the comparison is the missing validation of `single-ended`.

#### `REMOTE`-disabled connector and the boot grace period (Q25 open question)

| Run | Observation |
| --- | --- |
| Disable `kempower/1/2/request/disable` `{"reason":"REMOTE"}` at 11:29:25.94 | 2.1 s later sessmgr published, retained, `available: false`, `unavailableReason: [CONNECTORS_UNAVAILABLE]`, `connectorsUnavailableReasons: [DISABLED]` (`q33-remote-disable.log`) |
| Fresh page (no screenshot mode) 5 s after the disable, sampled at 3 to 60 s | Up to 34 s the logo screen (`#kp-logoScreen` without `app-ready`) covers the maintenance page, which is already rendered beneath with `REMOTE`. From 37 s: `MAINTENANCE UNDERWAY`, the wrench, and `CONNECTORS_UNAVAILABLE DISABLED REMOTE` on one line (`q33-remote-30s.png`, `q33-remote-40s.png`) |
| Panel already running 40 s, then the disable | +1.12 s: wrench and `REMOTE`; +2.19 s: `CONNECTORS_UNAVAILABLE DISABLED REMOTE`; no logo screen |
| The 2026-10-02 command today: `npm run screenshot:full -- --scenario single-maintenance --language en` | Captures the logo screen after 5 s: `waitForScenario` accepts the maintenance element beneath it. Disable and capture chained in one command: also the logo screen |

Cause of the 2026-10-02 result: sessmgr's charger status takes every `kempower/+/+/session` on the broker, retained ones included, with no check against `system_structure` (`chargerstatus.ts` line 28). With a retained `kempower/1/1/session` copied from 1/2 with `available: true`, the charger status stayed `available: true` (`connectorsUnavailableReasons: [DISABLED]`), a fresh page showed no logo screen and `REMOTE` alone, and the 2026-10-02 comparison repeated exactly: `full-single-maintenance-en` against `single-maintenance-en`, 87 differing pixels at x 902 to 912, y 15 to 28 (the date's seconds). What the broker held on 2026-10-02 cannot be recovered; the `popup-system-information*` scenarios, added later, now clear foreign retained sessions. New manual finding M47.

Cleanup: the fake retained `kempower/1/1/session` was cleared (`mosquitto_pub -r -n`), 1/2 re-enabled, the charger status is `available: true`, and only `kempower/1/2/session` is retained. Sessmgr keeps the 1/1 entry in memory until it restarts (its `scan` never removes a connector), so restart the stack before another charger-status check.

Consequences:

| Item | Result |
| --- | --- |
| `single-maintenance` | Shows what a running single station shows for about 1 s after the disable. The steady state is the boot-grace branch with `CONNECTORS_UNAVAILABLE DISABLED REMOTE`; the heading is the same, and the 38-character line fits on one line, so `single-maintenance-boot-grace` (150 characters, 2 lines) bounds its layout. No new scenario |
| `single-maintenance-boot-grace` | Its trigger, an unavailable charger status after 35 s, is confirmed on the real stack |
| `dual-unavailable` (2026-10-05) | Not affected: the other connector stays available, so the charger status is legitimately available |
| Procedure | Before a charger-status check on a stack, list foreign retained sessions: `mosquitto_sub -t 'kempower/+/+/session' --retained-only -W 2 -F '%t'` |

### Final pass (Q34, 2026-11-02)

No capture was taken: the step reads the existing reports in `output/reports/` and the committed `findings/*.md`. Language scope therefore does not apply. The broker was not touched.

#### Inventory totals against `findings/*.md`

| Check | Work | Result |
| --- | --- | --- |
| Finding lines | Count `- \`<type>\`:` lines in `findings/*.md` | 1486 in 68 of 140 files; 2801 language sections |
| Per type | Group the same lines by finding type | 612 `text-icon-intersection`, 281 `text-overflow`, 254 `image-overlap`, 208 `text-clipping`, 122 `text-covered`, 8 `canvas-text-clipping`, 1 `text-line-intersection`; 612 + 281 + 254 + 208 + 122 + 8 + 1 = 1486 |
| D rows | Sum the Count column of D1 to D55 | 1486, equal to the finding lines |
| Verdicts | Sum the rows by the first words of their verdict | Hidden 588, clipped 264, collision 68 (D14 counts here), stress 10 as in the summary. Cosmetic rows sum to 380 and not-visible rows to 176; D43 splits 19 cosmetic and 1 not visible, so 380 − 1 = 379 and 176 + 1 = 177, the summary's totals |
| Row counts | `git diff 656644f HEAD -- findings/` (Q31b, the last row check, to now) | Only Q32's 4 notice files, without a finding; no row count can have changed |
| M rows | List the M numbers in the inventory and in this file | M1 to M47 in both |
| Scenarios in COVERAGE.md | Each `findings/` name, in full or as a `-suffix` or `*` family | All 140 listed |

COVERAGE.md and README.md gave totals only through Q27 and Q22; both now give 140 scenarios, 2801 captures, and 1486 findings, and COVERAGE.md a table by finding type.

#### Translation gaps recount (M12)

The M12 search was repeated over the 2801 current reports (each scenario only in the languages of its findings file; `reference-charging` left out). Missing keys come from panel-ui's localization files (`charger-node-mono`, last changed 2026-06-11): 51 of the 134 texts are missing from at least one language, as in M12. Search string: the longest line of the English text without placeholders, so texts with a line break are found too.

| Key | Shown in English | Already in the "Shown" table | Change |
| --- | --- | --- | --- |
| `instructions.ensure_cable_is_connected` | `bg` `de` `it` `lt` `nl` in `triple-locking-failed-ac` | No; noted in Q23b's evidence only | Moved to the "Shown" table |
| `components.leave_feedback` | `de` in `single-check-connection-ccs` (captured in `en` `de` `lb`; `it` also lacks the key) | No; noted in Q23b's evidence only | Moved to the "Shown" table |
| `states.charging_ended` | `de` `it` also in `single-notice-disconnect-plug` (the notice over the ended screen) | Yes | Q32's scenario added to "Seen in" |
| `instructions.reservation_text` | Matched `(ReservationTokenMismatch)` in `single-auth-invalid` | False match known from M12 | Left out |

Result: 35 keys shown in English (33 + 2). Scenarios with English text: `de` 55, `it` 54, `lt` 31, `nl` 27, `bg` 25, `hu` 7, `es` and `ro` 6, 8 languages 4, `ca` and `et` 2, `fr` 1. The earlier COVERAGE.md figure, 31 `de` scenarios, dated from before Q28a.

#### Translation meaning: texts not reviewed in M38

M38 (commit `fda1eae`, after Q27) covered the 104 scenarios that existed then; no text list was saved, so the reviewed set was rebuilt from the current reports of those 104 scenarios (1997 reports; M38 had 1999). That gave 90 English texts translated in at least one language, close to M38's 80 once numbers and native language names are left out.

| Step | Work | Result |
| --- | --- | --- |
| 1 | Align each scenario's texts with its `en` report by DOM locator and element type | Pairs of English text, language, shown text |
| 2 | Mask digits, so `19%` and `20%` count as one text | |
| 3 | Leave out every pair that occurs in the 104 M38 scenarios | Only texts of the 36 later scenarios remain |
| 4 | Leave out texts identical in every language (codes, names, station data, `Scan for receipt`, which is M42) | 4 English texts, 96 translations |
| 5 | Four language-model reviewers, one per family, as in M38; meaning changes only, confidence 1 to 10; localization files not read | 14 reports |

| English | First scenario | Reported |
| --- | --- | --- |
| `Ended` (screensaver top bar) | `triple-screensaver-all-ended` (Q28b) | `lv` `Beigās` "at the end" (6); `lt` `Įkrovimas baigtas` "charging ended" (2, harmless) |
| `Please choose a connector` | `dual-notice-choose-connector` (Q32) | `se` `laddningshandske` "charging glove" (7); `hu` `Kérjem` typo for `Kérem` (8); `no` `tilkobling` "connection" (4); `et` `laadimiskaabel`, `lt` `krovimo laidą` "charging cable" (3 each) |
| `Please disconnect plug` | `single-notice-disconnect-plug` (Q32) | `bg` `адаптера` "the adapter" (8); `se` `laddningshandsken` "the charging glove" (7); `no` `koble fra lader` "disconnect the charger" (6); `fi` `Irroita` typo for `Irrota` (5); `es` `enchufe` can read as the wall socket (3); `is` adds "from the car" (3, harmless) |
| `Please start charging` | `single-notice-start-charging` (Q32) | `hu` `Kérjem` typo (8) |

Classified with M38's thresholds (High 7 to 10, Medium 6, lower "Possible, not counted"): 5 rows `M38 (Q34)` in "Wrong meaning" (`bg`, `hu`, `lv`, `no`, `se`; High 3, Medium 2), 5 items under "Possible, not counted", 2 harmless reports left out. Q32's passing notes (`se` `laddningshandske`, `bg` `адаптера`) are now classified. The `et` text for `Please choose a connector` is the one M37 confirmed for `choose_the_charging_side`; as a connector name it got confidence 3 and is not counted.

### Display messages (Q35, 2026-11-02)

Display messages from OCPP `SetDisplayMessage`, inventoried in Q21 ("State inventory (Q21, 2026-10-23)"). No stack running; panel-ui development build.

What reaches the display-message UI, from the current source:

| Element | Source | Behaviour |
| --- | --- | --- |
| Message list | NCM `controllers/displayMessage.ts` publishes `{ messages: MessageInfoType[] }` retained on `kempower/<sat>/<connector>/displayMessage` for each EVSE, and `{"messages":[]}` when none is set | `providers/display-messages.service.ts` reads `kempower/<sat>/+/displayMessage` directly from MQTT (also in screenshot mode) and every 1 s filters by `transactionId` (an active session's `id` or `remoteTransactionId`), `startDateTime`, `endDateTime`, and `message.language` |
| Modal (`app-display-message`) | `app.component.html` | Opens when a new active message arrives (highest id first). Full-screen `#000000dd` backdrop, white 900 x 560 px panel from y 20 (the same for every message length), counter at `top: 10px`, arrows with more than one message, title (`customData.title`, then HTML through `innerHTML`; without a title HTML goes into an iframe), operator actions (`customData.actions`) or `buttons.ok`, `mm:ss` countdown to `closeDateTime` or `endDateTime`, close button |
| Top-bar button (`app-show-display-message-button`) | `top-buttons.component.html` | Shown while messages are active: `customData.shortTitle` when exactly one message is active, otherwise the hard-coded `Messages (n)` (M49). A touch reopens the modal with an authorization check |
| Reauthorization notice | `panel.component.ts` lines 114 to 130, `please-auth.component.ts` | Reopening a message with `authenticationRequired` and a `transactionId` of an RFID session hides the modal and shows `components.auth.same_identifier_to_show_message` with the RFID card image for 8 s. On arrival the same message opens without a check (M50) |

Scenarios (`displayMessage: { messages, then }`):

| Scenario | Base | Messages | Capture | Languages |
| --- | --- | --- | --- | --- |
| `single-display-message` | `single-charging` | 1 UTF8 message of 493 characters (OCPP 2.0.1 allows 512), `endDateTime` 600 s ahead | Modal with `Ok` and countdown `09:59` | All 25 |
| `single-display-message-actions` | `single-charging` | The OCPP backend simulator's lounge message (HTML, `title` `Your lounge access code`, `shortTitle`, actions `Close` and primary `Send the code to my phone`) as id 2, a short UTF8 message as id 1 | Modal with title, actions, and arrows | `en` |
| `single-display-message-button` | `single-charging` | 1 UTF8 message without `customData` | Close button touched; top-bar `Messages (1)` | All 25 |
| `single-display-message-reauth` | `single-auth-to-stop-rfid` | The lounge message with `authenticationRequired` and the RFID session's `transactionId` | Close, then the top-bar button touched; notice verified in the capture language before and after the capture | All 25 |

Questions and experiments:

| Question | Result |
| --- | --- |
| When is the message published? | After the language selection: the modal opens on arrival and covers the language button. It is retained, as NCM publishes it, and cleared after the capture |
| What does the capture restore? | `{"messages":[]}`, NCM's own empty list, which every retained `displayMessage` topic on the broker held before Q35. An empty payload would make panel-ui's `JSON.parse` throw |
| Why did the first capture show no countdown? | The component starts the countdown at its first 1 s timer tick; the capture now waits for `.countdown p` when the shown message has an end time |
| Does the reauthorization notice render as on a charger? | Yes. In screenshot mode `panel.component.ts` shows please-auth only with `forcedPage=authToStop` (`hidePleaseAuth`); outside it shows because `reauthorization` is set. The notice, text choice (`authorizationKind` `displaymessage`), and card image are panel-ui's own; nothing is set through `window.ng`. All 25 captures verified the notice within 0.63 s, no retry |
| Is the counter ever visible? | No. A one-line message (temporary text, not kept) gives the same 560 px panel from y 20, so the counter (ink y 19 to 39) is always behind it (D56). It reads `0 / n` (M48) |
| Does a message with `authenticationRequired` ask for the identifier when it arrives? | No: `display-message.component.ts` lines 105 to 110 open a new message as authorized (M50) |

Detector change: the panel is the first popup drawn as a CSS box (`div.container`, `background-color`); the rule that skips popups over another screen covered only decorative images. A CSS box inside a full-screen translucent backdrop (an ancestor covering the viewport with a background alpha between 0 and 1) now gets the same component rule (`isInModalBackdrop` in `src/layout.js`): the dimmed charging page behind the modal (6 findings per capture before the change) is not reported, but the modal's own counter is. Checked: the 3 existing CSS-box rows give the same findings after the change (`triple-choose-side` `cs` for D46, `triple-charging-all` `hu` for D55, `popup-info-customer-image` `cs` for D25), and every earlier `div.container` finding came from the new scenarios. New unit test in `test/layout.test.js`.

Languages: `single-display-message` all 25, because `buttons.ok` is translated (`Okei` `et`, `Labi` `lv`, `OK` or `ОК` elsewhere) and the dimmed charging page shows beside the panel. `-button` and `-reauth` all 25: the button sits in the top bar with translated buttons, and the notice is translated in 10 languages. `-actions` `en` only (`matrixLanguages`), because it has only operator text; checked once: the other 24 captured without `--analyze` are pixel-identical to `en` inside the panel (x 63 to 961, y 21 to 579), except 6 pixels of `bg` in the anti-aliased bottom-right corner where the translated `STOP` behind shows through; the rest of each difference is the dimmed charging page. The 24 check captures were deleted.

Detector result: 39 findings in 76 captures. `single-display-message` (25) and `-actions` (1): the counter behind the panel, D56. `-button`: the 13 findings of `single-charging` in the same languages (1 D4, 1 D5, 2 D13, 9 D16; compared after normalizing sizes). `-reauth`: none.

Visual review (the modal's bottom band, the top bar, and the notice text cropped from all 25 PNGs; full captures in `en`):

| Scenario | Result |
| --- | --- |
| `single-display-message` | The 493-character text takes 8 lines (36 px) and fits; nothing clipped. `Ok` fits in all 25, longest `et` `Okei` and `lv` `Labi`. Countdown `09:59` in all 25 |
| `single-display-message-actions` | Title, two HTML paragraphs, and both action buttons fit; the arrows sit at the screen edges over the backdrop. The counter is hidden (D56) |
| `single-display-message-button` | `Messages (1)` in English in all 25 (M49); it fits left of the top-centre buttons. No new collision |
| `single-display-message-reauth` | 10 translated (`fi` `se` `fr` `es` `et` `lv` `sl` `hr` `cs` and `en`), English in the 15 listed in M12. 3 lines in most languages, 4 in `et`; nothing reaches the popup edge. The popup covers the end of the top-bar `Lounge access` button behind it, as any popup covers the page |

Translation meaning (method of M38): the 9 translations say what `en` says; `es` `realice la autentificación como al principio` and `et` `kasutage sama viisi` ("use the same way") are less specific than "read the same identifier" but correct. `fr` alone ends with a period. No M38 row.

Not captured: an HTML message without a title (rendered in an iframe), a format other than UTF8 or HTML (`Message format ... not supported!`), the loader after a primary action (10 s), and the counter after an arrow touch. They add no translated text; the counter stays hidden by D56.

Run note: two background matrix jobs were restarted by the runtime after this session's turn ended and ran at the same time as later captures, so some captures found no modal. Both were stopped, the broker's `kempower/1/2/displayMessage` was checked (`{"messages":[]}`), and all 76 captures were taken again one after another.

Code: `displayMessage` in `scenarios.json`; `createDisplayMessagePublication` and `DISPLAY_MESSAGE_FORMATS` in `src/scenario.js`; `validateDisplayMessage` in `src/index.js` (unique integer ids, UTF8 or HTML content, positive `endInSeconds`, `then` `close` or `reopen`, `reopen` only over `forcedPage` `authToStop` with an RFID session and an `authenticationRequired` message of the session, no other capture phase); `captureDisplayMessage` in `src/screenshot.js`; `isInModalBackdrop` in `src/layout.js`; a publication test in `test/scenario.test.js` and a detector test in `test/layout.test.js`.

### Text drawn in its background's color (Q24b, 2026-11-02)

Session start: Q35's run note reported overlapping background jobs, so its 76 captures were taken again one after another; all four `findings/single-display-message*.md` files came out byte-identical to the Q35 commit.

New finding type `text-invisible` for text drawn in its background's color: M31 (white heading on the white alert frame) and M46 (the wrapped second line of the simple notice below its dark box) had no detector finding.

| Attempt | Method | Result |
| --- | --- | --- |
| 1 | The capture's screenshot passed to `measureLayout`; a canvas glyph mask of each text element, and a glyph pixel counted when it shows the text color and every non-glyph pixel within 2 px has that color too | M31 and M46 reported, but about 2000 false findings in the full rerun (578 black `kW`, 575 blue `kW`, 174 `%`, 125 `/ min`, countdowns, `STOP`, `€ (EUR)` headings). Cause: the element's line mask is drawn at the line box's left edge with the text trimmed, so `kW` after a leading space landed about 10 px left of the real glyphs, inside the thick strokes of `38` and `kW`. No earlier finding changed |
| 2 | A second screenshot with every text transparent; a character whose `Range` box changes no pixel was invisible | False findings gone in a 12-scenario `en` sample; M31 reported, but M46 missed in `it` and `fr`: every character of the second line reaches the dark box with its top, where it changes pixels. The long `connectorLockFailed` error text in `triple-check-connection-chademo` was reported where it runs under the `START` button image |
| 3 (kept) | The text-free screenshot, each character rasterized at its own `Range` box (baseline from the font ascent, as `inkTopIn`), and a glyph pixel counted when the screen shows the text color there (each channel within 40) and no pixel within 1 px changes by more than 32 when the text is removed. Skipped: pixels where the hit test finds an image, canvas, SVG, video, or an element with a background between the point and the text (or misses the text), and pixels in a `text-icon-intersection` of the same text. Reported above 8 pixels | The sample gave M31, M46 in `it` (83 px) and `fr` (290 px), and one black-on-black cable-image contact in `single-ended-error` `en`, which `text-icon-intersection` already reports and is now skipped |

The text-free capture uses `setTextHidden` (`src/layout.js`): a style sheet with transparent `color`, `-webkit-text-fill-color`, text stroke, and SVG text fill, no `text-shadow`, and no transitions, removed right after the screenshot. Animation between the two screenshots can only make text look visible, never invisible. Transparent and `background-clip: text` text is skipped, because removing it changes nothing anyway. Unit tests: white on white and a wrapped line spilling out of a dark box reported; legible text, white on `#ccc`, `38` with ` kW` after a space, a transparent placeholder, text under a white box, and text under an image not reported. Each of the two cover exclusions was removed once to confirm the test fails.

Languages: all 25 for every scenario (2877 captures, the full matrix). The check depends on wrapping and spill, which differ by language, and the pass condition asks for no new finding anywhere without a visual check. The full rerun took about 5.6 hours; a lock directory in `output/` kept a restarted job from overlapping it (the Q35 problem).

Result: no earlier finding changed; 37 new findings.

| Scenario | Languages | Count | Visual check | Row |
| --- | --- | --- | --- | --- |
| `single-power-switch-off` | All 25 | 25 | Every glyph pixel of the heading counted in every language (for example 2174 of 2174 in `en`) | D57 (M31) |
| `single-notice-reading-card` | `it` `fr` `es` `ru` `ro` `hu` `lb` `ca` `et` `sl` `hr`, exactly M46's 11 | 11 | The second line below the dark box; in `it` only `lettore`, partly over the top-centre button's shadow, which is not counted | D58 (M46) |
| `reference-charging` | `hu` (its only language) | 1 | The long connector name `Connector CCS or something` wraps, and the bottom 3 px of `something` run below the blue toolbar onto the white page (258 of 11312 glyph pixels) | D24 (stress fixture) |

No near-white `Not visible` finding multiplied: dark text on light pixels never shows the background in the text color.

Code: `src/layout.js` (`setTextHidden`, `inspectInvisibleGlyphs`, `characterBoxes`, `isUnderOtherPaint`), `src/screenshot.js` (`captureWithoutText`), `src/findings.js`, tests in `test/layout.test.js` and `test/findings.test.js`, README finding-type table.

### Review ledger and approved baseline dropped (Q5g, Q5h, 2026-11-03)

No capture; the broker was not touched. The user's need for future reruns: see only new findings, nothing that stayed the same.

| Option | What it would add | Decision |
| --- | --- | --- |
| Q5g review ledger | 204 groups (scenario, type, DOM locator, image file name; counted from the 1562 current findings), each with a D row verdict and a size limit; labels in `findings/*.md` and a `PENDING` list | Dropped: more than needed |
| "New since baseline" report | `output/new-findings.md` with new, grown, and gone findings against the committed `findings/*.md` | Dropped: `git diff findings/` already shows the same |
| `git diff findings/` against the last commit | Nothing to build; the committed findings files are the reviewed baseline | Chosen; README "Reviewing a rerun" |
| Q5h approved pixel baseline | Shows screens that look different without a detector finding; needs masks for animations, the clock, and the demo label | Dropped: a moved icon or text that matters gives a new or removed finding and annotated screenshot, which is enough |

| Rerun result | Seen in the diff |
| --- | --- |
| Nothing changed | No `findings/` file changed |
| New finding | Green line; the language section links the new annotated screenshot |
| Finding gone | Red line; the section links the clean screenshot |
| Size changed (for example `1189` -> `1500` painted pixels) | One red and one green line |
| Second rerun before a commit | Same diff, plus any further changes |

The explanation sheet `output/q5g-examples.png` (D1 note under the Type2 plug; `triple-charging` heading overflow in `nl` `ru` `hu` `lb`) was built from existing screenshots by the throwaway `output/q5g-examples.mjs`; the group count came from `output/q5g-groups.mjs`.

## Early notes (2026-10-05 to 2026-10-07)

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
