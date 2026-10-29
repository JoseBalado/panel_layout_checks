# Findings inventory

Classified detector findings (D rows), manual findings (M rows), translation and wording findings, root causes, and panel-ui layout patterns, for the panel-ui team. Evidence sections cited by name are in [ROADMAP_EVIDENCE.md](ROADMAP_EVIDENCE.md).

## Summary (Q13, 2026-10-16, updated through Q29)


Every reported detector finding in `findings/*.md` (1268 in 127 scenarios, 2476 captures, on 2026-10-29) and every manual finding from the evidence sections, each with one verdict. Detector findings were grouped by scenario, finding type, element, and image, with the translated text removed; each group's verdict comes from the earlier evidence sections named in the table. The only groups without an earlier verdict were the 400 V badge contacts and the Dutch low-opacity CCS2 contact; both were checked visually in this step.

Q13 classified the 635 findings of 36 scenarios and 876 captures. On 2026-10-22 the 88 findings added since then (Q15c to Q17) were grouped the same way, each with the verdict of its step's evidence section: 52 extend D4, D5, D13, and D16, and 36 form the new rows D25 to D28. Q18 added 8 findings as D29 to D32. Q20b and Q20c (2026-10-23) added 144: 142 repeat their base scenario (D6, D7, D17, D19, D20) and 2 form D33. Q22 (2026-10-23) added 2 as D34. Q22b reran the 6 `triple-*` scenarios with their left and right notes shown; no finding changed. Q23b (2026-10-26) added 202 from the error scenarios as D35 to D41, and its detector change (decorative images over text) added 2 to D24. Q24 (2026-10-27) added 27 from the factory-mode watermark as D42 and D43; its detector change (letter spacing in the ink box) changed no earlier finding. Q25 (2026-10-27) added no detector finding; its one manual finding is M33. Q26 (2026-10-27) added 16 from the cost and Eichrecht scenarios: 13 repeat `single-charging` (D4, D5, D13, D16) and 3 form D44 and D45; its manual findings are M34 and M35. Q26b (2026-10-27) added no detector finding; its one manual finding is M36. Q27 (2026-10-28) added 56 from the choose-side scenarios: 6 repeat `triple-ready` (D18) and 50 form D46 and D47; its one manual finding is M37. Q28a (2026-10-28) added 52 from the customer-image scenarios: 2 repeat `triple-ready` (D1) and 50 form D48 and D49; its manual findings are M39 and M40. Q28b (2026-10-29) added 10 from the screensaver scenarios as D50 to D52; it added no manual finding. Q28c (2026-10-29) added 26 from the authorize-to-stop, Info, and pricing customer-image scenarios, all repeating their base popup (25 D25, 1 D32); its one manual finding is M41, and it corrected M39 (`pricingImage` is scaled). Q29 (2026-10-29) added no detector finding from the 4 post-unplug and mobile-QR ended scenarios; its manual findings are M42 and M43.

| Verdict | Meaning | Detector findings | At Q13 |
| --- | --- | --- | --- |
| Real, text hidden or unreadable | The driver loses information | 401 | 283 |
| Real, truncated or clipped | Text is cut by its box, a box or image in front of it, or the screen edge | 247 | 68 |
| Real, visible collision | Text or image runs into another element, still readable | 68 | 34 |
| Real, cosmetic | Wrong but harmless: spill into empty space, a touch, or a cut-off image edge | 369 | 185 |
| Not visible | Geometrically true, but ink on near-white or alpha-1 pixels, or on image pixels hidden under an opaque box; kept reported by decision (2026-10-12, 2026-10-28) | 173 | 57 |
| Stress fixture | `reference-charging` only, outside the 25-language baseline | 10 | 8 |
| Total | | 1268 | 635 |

## Detector findings

| # | Finding | Scenarios | Languages | Count | Found by | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| D1 | AC supplementary note `3.6 - 22` / `kW` covered by the middle `plug_type2_middle_smaller.png` icon; `- 22` is hidden (checked visually in Q13) | `triple-ready`, `triple-charging`, `triple-unavailable-ccs`, `triple-hw-failure-ccs-medium`, `-long`; `triple-ready-customer-image` (`en` only) | All 25 | 252 (2 per capture) | Detector | Real, text hidden. Language independent; fixture-dependent, no triple full stack to confirm |
| D2 | `InvalidAuth` `(detail)` line drawn black on the black square of `notif_image_user_invalid.png` | `single-auth-invalid`, `single-auth-emv-declined` | `bg` `ca` `es` `hr` `is` `lb` `lt` `pl` `ro` `ru` `sl` | 22 | Detector (rule added in 5c) | Real, text unreadable |
| D3 | Charging heading wraps below its 59 px slot into the power value and `icon_power.png`, partly hidden behind the icon; `hu` also touches the battery | `triple-charging` | `hu` `lb` `nl` `ru` | 9 | Detector | Real, text hidden |
| D4 | Mobile-QR hint 4th line `telefone` hidden behind `button_bottom_right.png` | `single-charging`, `single-charging-limit-shared`, `-charger`, `-grid`, `-queue`, `single-charging-eichrecht` | `lt` | 6 (1 per scenario) | Detector | Real, text hidden |
| D5 | Limitation reason's third line under the mobile QR SVG, hidden except the letters left of the QR: `Vehicle` `lt` (`galią`), `Charger` `pl` `is` `sk`, `Grid` `lt` | `single-charging`, `single-charging-limit-charger`, `-grid`, `single-charging-eichrecht` | `lt` `pl` `is` `sk` | 6 | Detector (4 since Q16e) | Real, text hidden. The label has no height limit and `.mobile-link` is absolutely placed |
| D6 | `Bank card` label truncated with an ellipsis (fixed 200 px) | 5 EMV prompts and their `-countdown` variants (Q20c) | `ca` `cs` `es` `fr` `hr` `pl` `ru` `sk` `sl` | 90 | Detector | Real, truncated |
| D7 | `Bank card` label descenders clipped (fixed 30 px box) | 5 EMV prompts and their `-countdown` variants | `hu` `et` | 20 | Manual (Q5b review), detector since Q5c | Real, clipped |
| D8 | `Maintenance` heading clipped at the middle column edge | `triple-unavailable-ac` | `bg` `ca` `da` `es` `it` `pl` `ru` | 7 | Detector | Real, clipped (`it` loses one letter) |
| D9 | `Maintenance` heading clipped at the right screen edge | `triple-unavailable-ccs`, `triple-hw-failure-ccs-medium`, `-long` | `bg` `ca` | 6 | Detector | Real, clipped |
| D10 | `Maintenance` heading `С` drawn over the CSS divider | `dual-unavailable` | `bg` | 1 | Manual (Q10), detector since Q10b | Real, visible collision |
| D11 | `ReadingTag` instruction wraps to 4 lines onto `notif_image_rfid.png` | `single-auth-reading-tag` | `es` `ca` | 4 (overflow + contact) | Detector | Real, visible collision |
| D12 | `Maintenance underway` wraps to 2 lines; the second touches the wrench | `single-maintenance` | `hu` `lt` | 2 | Detector | Real, visible collision |
| D13 | Charging heading touches the details button `show_button_more.png` | `single-charging`, `single-charging-limit-*` (4), `single-charging-eichrecht` | `hu` | 12 (contact + overflow per scenario) | Detector | Real, visible collision |
| D14 | Animated RFID logo drawn over the card logos of `notif_image_user_bankcard.png` | `single-auth-to-stop-emv` | All 25 | 25 | Manual (2026-10-12), detector since Q5j | Real, panel bug (`.animation` has no `authMethod` condition) |
| D15 | Hardware-failure reason wraps and overflows its fixed 25 px box into the empty margin | `triple-hw-failure-ccs-medium`, `-long` | All 25 | 50 | Detector | Real, cosmetic; the codes are untranslated (M2) |
| D16 | Mobile-QR hint 3rd line below its 63 px box, on empty white | `single-charging`, `single-charging-limit-*` (4), `single-charging-eichrecht` | `bg` `ca` `es` `hr` `hu` `lb` `pl` `ru` `sl` | 54 (9 per scenario) | Detector | Real, cosmetic (reviewed 2026-10-05 and 2026-10-12) |
| D17 | Progress bar's white band cuts off the plug cable end | `single-cable-detected`, `-ev-detected`, `-insulation-test`, `-preparing`, `single-cable-detected-slac-retry`, `-slac-retrying` (Q20b, Q20c) | All 25 | 150 | Detector (Q5j) | Real, cosmetic |
| D18 | `Available` label touches the `400v_side.png` badge, 0 to 2 px; `hr` on both sides where the right connector is ready | `triple-ready`, `triple-charging`, `triple-unavailable-ac`, `-ccs`, `triple-hw-failure-ccs-medium`, `-long`, `triple-choose-side` | `no` `nl` `da` `hr` | 32 | Detector | Real, cosmetic; checked visually in Q13: the label fills the column, stays readable, and has no clearance left |
| D19 | Hold text `Reservering av belopp` and translations: 1.5 px descender on opaque near-white card image | 5 EMV prompts and their `-countdown` variants | `se` `ru` `bg` `pl` `ro` `lb` `sl` | 70 | Detector | Not visible (user review 2026-10-12) |
| D20 | Prompt heading overflow 4 px onto the light terminal image | `single-auth-prompt-rfid-emv`, `-rfid-emv-terminal`, and their `-countdown` variants | `bg` | 4 | Detector | Not visible |
| D21 | `InvalidAuth` heading descender on the white rim of `notif_image_user_invalid.png` | `single-auth-invalid`, `single-auth-emv-declined` | `ru` `lt` `pl` `lb` `sl` `hr` | 12 | Detector | Not visible |
| D22 | `ReadingTag` descender on the white rim of `notif_image_rfid.png` | `single-auth-reading-tag` | `fr` `lb` `et` | 6 (overflow + contact) | Detector | Not visible (user review 2026-10-12) |
| D23 | `Beschikbaar` low-opacity-only contact with `plug_transparent_ccs2.png`, alpha 1/255 | `triple-ready`, `triple-unavailable-ac` | `nl` | 2 | Detector | Not visible (checked visually in Q13): raster noise, retained conservatively by the detector |
| D24 | Long connector name `Connector CCS or something` (clipping, overflow, `icon_limit_001_car.gif`, `icon_language.png`, and since Q23b hidden under `toolbar_top_middle.png` and `toolbar_top_right.png`), demo label on `400v_middle.png`, plus D13 and D16 in Hungarian | `reference-charging` | `hu` | 10 | Detector | Stress fixture; the two baseline classes are already counted in D13 and D16 |
| D25 | Info popup footer serial line `CHARGERSERIAL / SAT_SERIAL`: with 4 buttons, the first button's white box `div.background.smaller` (`common_button_single_thin.png`) hides its end, 67 glyph pixels (`SAT_SERIA` stays visible) | `popup-info`, `popup-info-customer-image` | All 25 | 50 | Manual (Q15b), detector since Q15c (`text-covered`) | Real, truncated or clipped. Language independent |
| D26 | `ChargingDetails` limitation label cut at the left screen edge after a touch on a short first graph segment, 6 to 14 px; each label loses its first letter or part of it (`lt` `utomobilis`) | `popup-charging-details-edge-first-vehicle`, `-charger`, `-grid` | `lt` `lv` `pl` `ca` `is` | 8 | Detector (`canvas-text-clipping`, Q16f) | Real, truncated or clipped. `drawPowerLineHeader` centres the label with no `maxWidth` and no clamp to the canvas |
| D27 | Info popup bold heading wraps to 2 lines; its descenders end 2 px into the authentication line's box | `popup-info` | `lv` | 1 | Detector (Q17) | Real, cosmetic: tight but readable |
| D28 | Language menu page number `2/` or `3/` touches the soft shadow of the page-up button `common_paging_buttons_up.png`, alpha 1/255 | `popup-language-menu-page-2`, `-3` | `en` | 2 | Detector (Q17) | Not visible |
| D29 | History `Max power` header overflows its `max-width: 125px` cell and is cut by the scroll area's right edge; the last letter is lost (`Максималн`, `Maksimaaln`) or half of it (`Maksymalna`) | `popup-history` | `bg` `et` `pl` | 3 | Detector (Q18) | Real, truncated or clipped |
| D30 | Same header, cut by 1.7 to 2.7 px: one glyph edge lost, readable | `popup-history` | `hu` `hr` | 2 | Detector (Q18) | Real, cosmetic |
| D31 | Same header, `Huipputeho` 0.2 px past the scroll area | `popup-history` | `fi` | 1 | Detector (Q18) | Not visible |
| D32 | Pricing valid-until line `Ceny platné do...` overflows its box by 2 px toward the `Štartovací poplatok` label; the glyphs stay apart | `popup-pricing`, `-parking-periods`, `popup-pricing-customer-image` | `sk` | 3 | Detector (Q18) | Real, cosmetic |
| D33 | The `STOPP` soft button is about 58 px wider than `STOP`, so the white band of `button_bottom_right.png` reaches the plug and cuts about 8 px off its tip in `image_connect_ccs2_auth.png` (279 visible pixels) | `single-auth-connect-cable`, `-countdown` | `se` | 2 | Detector (Q20c) | Real, cosmetic |
| D34 | Triple middle (AC) reservation note: its 3 lines run under `plug_type2_middle_smaller.png`, which hides the reservation number and the expiry time; only `Reservation` stays readable. The same cause as D1 | `triple-ready-reserved` | `en` `fi` (the other languages show the `en` text) | 2 | Detector (Q22) | Real, text hidden. Language independent; shown only when the middle has a supplementary note (M26) |
| D35 | Ended page code list `(EV_FAULT_BAT_VOLTAGE_DEVIATION_ERROR,...,COMMUNICATION_ERROR)`: its box starts under the battery's `battery_bgr.png`, which hides 3 to 5 characters at the start of 3 of its 4 lines | `single-ended-error` | All 25 | 25 | Detector (Q23b, `text-covered` on decorative images) | Real, truncated or clipped. Language independent |
| D36 | The 4-line code list pushes the unlock instruction onto `image_ready_unplug_plug_ccs2.png` | `single-ended-error` | 24 (not `no`) | 24 | Detector (Q23b) | Real, visible collision |
| D37 | Ended page reason's second line: the battery image's top edge cuts its bottom 3 px | `single-ended-error` | `fi` `lb` | 2 | Detector (Q23b) | Real, cosmetic |
| D38 | CHAdeMO check-connection detail starts at y 518 below the tall `image_error_chademo.png`: its second line runs under both soft buttons and its third off the screen; the first touches the plug's cable | `triple-check-connection-chademo` | All 25 | 75 (clipping, overflow, contact) | Detector (Q23b) | Real, text hidden. Language independent; stress detail (2 EV codes and an alarm) |
| D39 | The `START` button's white band cuts the CHAdeMO plug's cable end | `triple-check-connection-chademo` | All 25 | 25 | Detector (Q23b) | Real, cosmetic; the same kind as D33 |
| D40 | 3-line check-connection heading 16 px below its 108 px box, 8 px above the plug, no contact | `triple-check-connection-chademo` | `se` | 1 | Detector (Q23b) | Real, cosmetic |
| D41 | Focused middle connector: the `C` tab's 82 px line box starts 6 px above the screen (glyph intact), and the toolbar is drawn over the tab's corner | `triple-locking-failed-ac` | All 25 | 50 | Detector (Q23b) | Not visible |
| D42 | Factory-mode watermark (`states.factory_mode`, 80 px uppercase, `0.3em` spacing) wider than the screen: letters cut at both edges, `nl` shows `RIEKSINSTELLING`; `bg` wraps, and its second line `ПРОИЗВОДИТЕЛЯ` is still too wide | `single-factory-mode` | `no` `nl` `da` `bg` | 7 (clipping, overflow) | Detector (Q24) | Real, truncated or clipped |
| D43 | Factory-mode watermark across the ready screen's plug image | `single-factory-mode` | 20: all but `ru` `pl` `lv` `sl` `cs` | 20 | Detector (Q24, after the letter-spacing fix) | Real, cosmetic: the watermark is drawn over the live screen by design (19). `sk` touches only the image's transparent margin: not visible (1) |
| D44 | Eichrecht line (`components.kWh_reading_informative`, 20 px, `nowrap`, no width limit) cut at x 385.5 by the ended page's battery background `battery_bgr.png`: the middle container has the line's `z-index: 10` and comes later in the DOM. `fr` loses `informative`, `ca` shows `informat` | `single-ended-eichrecht` | `fr` `ca` | 2 | Detector (Q26) | Real, truncated or clipped |
| D45 | Eichrecht line runs past its column under the charging page's battery; the ascenders of `ti` reach the white rim of the `400 VDC` badge | `single-charging-eichrecht` | `fr` | 1 | Detector (Q26) | Real, cosmetic: fully readable |
| D46 | The choose-side bar (`div.choose-charging-side`, black, 95 px high) sits at `bottom: 95px` on the triple layout, above the soft buttons, and hides the power-range row (`20 - 40 kW`, `3.6 - 22 kW`) and the lower part of the plug images of all three columns while it is shown. Only `3.6 - 22` is reported (`text-covered`): its line box reaches above the bar; the two `20 - 40 kW` notes are fully covered and therefore skipped. On the dual layout the bar sits at `bottom: 0` between the soft buttons and hides nothing | `triple-choose-side` | All 25 | 25 | Detector (Q27) | Real, text hidden: the connector data the driver chooses by is covered while the bar asks to choose; language independent |
| D47 | `Choose the charging side` text touches `plug_type2_middle_smaller.png` (about 1400 pixels in `en`), but the image lies under the bar's opaque black background; nothing touches on screen. The Q5d rule skips only opaque images between image and text, not an opaque `background-color` box | `triple-choose-side` | All 25 | 25 | Detector (Q27) | Not visible: detector false positive, kept reported by decision (2026-10-28) |
| D48 | An opaque `connectCableImage` of the built-in image's size (650 x 336) is covered at its bottom-right corner (85 x 39 px) by the STOP button `button_bottom_right.png`. The built-in `image_connect_ccs2_auth.png` has the same size but a transparent corner, so an operator image drawn to the built-in size loses its corner | `single-auth-connect-cable-customer-image` | All 25 | 25 | Detector (Q28a) | Real, cosmetic: a cut-off image edge; language independent |
| D49 | An `authorizationImage` 720 px wide, the maximum `#authorizationImageContainer` allows (`max-width: 720px`), leaves the instruction text 272 px instead of its 580 px: in the 1024 px row the image and its 32 px margin cannot shrink, so flex shrinks the text box, and its `-37 px` margin moves the text past the left screen edge. Every language loses the start of its lines (`en` `uthenticate with`). Only images up to about 449 px wide keep the text at 580 px; the 2022 operator image (186 x 350) fits, with 0 findings in 25 languages | `single-auth-prompt-rfid-mobile-emv-customer-image` | All 25 | 25 | Detector (Q28a) | Real, truncated or clipped: the container's maximum does not fit beside the text |
| D50 | The screensaver top bar (`.top-bar`, `white-space: nowrap`, 30 px with three connectors, no width limit or shrink rule) runs past the right screen edge when all three triple connectors show `states.charging` or `states.ended` with `100%`: the third text is cut and the right arrow is off screen (`hu` `Töltés folyamatban 100%`, `nl` `Laadproces actief`, `ru` `100%`, `lt` `Įkrovimas baigtas`). With one charging connector it fits in all 25 languages | `triple-screensaver-all-charging` (`hu` `nl` `ru`), `triple-screensaver-all-ended` (`lt`) | `hu` `nl` `ru` `lt` | 4 | Detector (Q28b) | Real, truncated or clipped. Synthetic worst case: three simultaneous sessions with SoC, including AC |
| D51 | A `screensaver` image taller than its 520 px area (1024 x 600, a full-screen image) is centred by `.customizable-area` (`align-items: center`, `flex-shrink: 0`), so it starts 40 px above the area and covers the lower half of the top-bar texts (`CCS`, `40 kW`, `Charging`, `19%`) | `dual-charging-screensaver-full-screen` | `en` | 4 | Detector (Q28b) | Real, text hidden or unreadable. Language independent; synthetic operator image size |
| D52 | The same full-screen `screensaver` image covers the lower half of the top bar's `screensaver_bar_left.png` and `screensaver_bar_right.png` arrows | `dual-charging-screensaver-full-screen` | `en` | 2 | Detector (Q28b) | Real, cosmetic: a cut-off image edge |

D25 to D28 were added on 2026-10-22, D29 to D32 the same day by Q18, D33 on 2026-10-23 by Q20c, D34 the same day by Q22, D35 to D41 on 2026-10-26 by Q23b, D42 and D43 on 2026-10-27 by Q24, D44 and D45 the same day by Q26, D46 and D47 on 2026-10-28 by Q27, D48 and D49 the same day by Q28a, D50 to D52 on 2026-10-29 by Q28b. Row numbers are kept stable because the evidence sections refer to them, so the new rows are not in verdict order.

Not counted above: findings ignored by rule (minor diacritic overflow, shadow-only contact, `allowed-image-pair`), each reviewed when its rule was added.

## Manual findings

| # | Finding | Where | Languages | Found by | Verdict |
| --- | --- | --- | --- | --- | --- |
| M1 | `instructions.invalid_authentication_please_try_again` missing from `de.json` and `it.json`; English is shown | `InvalidAuth` overlay | `de` `it` | Manual (5c review), confirmed in the localization files | Real, translation gap |
| M2 | Raw internal reason codes (`REMOTE`, `PARTIALLY_OK RUNTIME_PMC_ERROR`, ...) shown to drivers untranslated | Dual and triple unavailable, hardware failure, station maintenance; since Q23b also the ended page's EV error codes and alarms and the check-connection detail (`connectorLockFailed`, `EV_FAULT_...`) | All | Manual (design review) | Design issue |
| M3 | `Maintenance` label used for every reason, including `REMOTE` (operator set Inoperative) | Dual and triple unavailable | All | Manual (design review) | Design issue |
| M4 | Operator customer image spans both sides and invites charging while one side is unavailable; its text is baked into the image | `dual-unavailable` with the operator playlist | All | Manual (design review) | Design issue; not in current captures, which publish no playlist |
| M5 | Plug-type icon hidden on the unavailable side; only the grey tab identifies the connector | Dual and triple unavailable | All | Manual (design review) | Design issue |
| M6 | `Maintenance` heading clipped at the screen edge when an operator customer image is shown | `dual-unavailable` with the operator playlist | `bg` `pl` `ca` | Detector before Q10, matched with the dual full stack 2026-10-05 | Real, clipped; same root cause as D10 (heading without width limit); not in current captures |
| M7 | `showMiddleImage` in `triple-panel.component.ts` is always false, so the triple layout never shows the customer image | Triple layout | All | Manual (code review); confirmed by capture in Q28a: `triple-ready-customer-image` is pixel-identical to `triple-ready` | Panel bug, logic |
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
| M30 | The end reason `Other` has no `endReason` key, so the ended page shows the English word `Other` in every language. Sessmgr publishes `Other` whenever the SECC gives a reason other than `Unknown` (`ccsSession.ts` line 1279), which includes every failed start in Q23a; the more specific `seccEndReason` (`EVSEDisabled`, `InsulationTestFailed`) is used only when the reason is empty | Ended page | All | Manual (Q23a full stack) | Real, untranslated text |
| M31 | **The power-switch-off alert's heading `Power switch is off` is white on white: the frame's `.frame .content ::ng-deep header { color: #fff }` (`notification-frame.component.scss`) and the alert's `.lightMode header.lightMode { color: black }` have the same specificity, and the frame's styles are injected after the alert's** | Power-switch-off alert (`app-main-switch-alert`, its only use of `app-notification-frame`) | All 25 | Manual (Q24 capture), computed color confirmed in the browser; the detector has no contrast check | **Panel bug, text invisible: the driver sees only the switch image and `Turn on the main switch to charge`. The heading would fit on one line in every language** |
| M32 | The right soft button `»` is drawn over the power-switch-off alert and stays touchable: `app.component.scss` line 164 styles `main-switch-alert` (`z-index: 99999`), which matches no element, so the alert sits at its frame's `z-index: 9999`, below `app-soft-buttons` (10000) | Power-switch-off alert | All | Manual (Q24 capture), z-order confirmed in the browser | Panel bug, CSS: a control of the hidden screen shows on the full-screen alert |
| M33 | The station maintenance reason line, once it wraps, runs into the left screen edge: `.reason-text` is placed with `right: 16px` and no `left` or `max-width`, so its box grows to 1008 px and starts at x 0; the first letters' ink is 1 to 2 px from the edge, while a one-line reason keeps 16 px from the right edge. The wrapped line is also left-aligned, where a single line ends at the right | Station maintenance overlay after the boot grace period (`app.component.html`, `app.component.scss` line 100) | All (the codes are not translated) | Manual (Q25 capture); the detector reports nothing, because the ink stays inside the screen | Real, cosmetic: readable, needs a long code list such as a hardware failure on a disabled connector (150 characters, 2 lines at 16 px) |
| M34 | The Eichrecht line never shows on Satellite V2 codes with `MEH` (meter, equipment stop, Eichrecht approved), such as `STC5ESMEH`: panel-ui checks `SatelliteProductCode?.includes('MH')`, while `parseCode` (`/ME?H|M|FE?H|F/`) reports these codes as `Eichrecht approved energy meter`; 60 of the 120 codes added in SOF-4351 | Charging and ended pages (`charging-stats.component.ts` line 316) | All | Manual (Q26 code review), `parseCode` run with ts-node | Panel bug, functional: a legally required notice is missing on Eichrecht satellites with an equipment stop |
| M35 | With a tariff that has no `ENERGY` price, such as minutes only, the collapsed charging page puts the payment pointer before the kWh and the total directly under it; the paid minutes are hidden. The collapsed view resets the stats to `defaultStats`, where the energy is always a payment basis | Charging page with `ShowChargingCostInPanel` (`charging-stats.component.ts` lines 108 and 372) | All | Manual (Q26 capture of a temporary TIME-only scenario) | Panel bug, misleading: the driver is told the price follows the energy |
| M36 | A declined EMV start, which the terminal sends when the pre-authorization is declined, changes nothing in the session: sessmgr's `handleDeclinedStart` only asks for the card again, so the panel keeps showing `Pay with card`. Only a `read_card` `NOT_OK`, which Valina sends in some error cases, shows `InvalidAuth (CardNotAccepted)` | EMV prompt (`emvPayment.ts` lines 739, 778, and 2207) | All | Manual (Q26b full stack, evsim `EMV_DECLINE_CARD` `READ` and `PREAUTH`) | Design issue: the panel gives no feedback for a declined card; only the terminal's own display can |
| M37 | `et` `instructions.choose_the_charging_side` is `Valige laadimiskaabel` (choose the charging cable), not the charging side | Choose-side bar | `et` | Manual (Q27 review), confirmed in `et.json` | Real, wording: wrong meaning |
| M38 | **Translation meaning review: in all 24 translated languages, shown texts say something different from `en`. 5 texts are wrong in 3 to 22 languages each, for example 22 languages tell a driver whose card was declined to "try again" instead of "try another method", and 13 turn `Authorization hold` into a waiting or refused status. 35 more are single texts, for example `ca` shows the invalid-authentication error instead of the tag-or-app prompt** (tables in "Wrong meaning (M21, M37, M38)" below) | Authorization prompts and overlays, charging graph limit labels, charging details, history, pricing, factory mode, cable and locking messages | All 24 but `en` | Language-model review of every captured text (2026-10-28) | Probable, wording: wrong meaning; needs a native-speaker check |
| M39 | Only `appImage` (`max-width`/`max-height: 100%`) and `pricingImage` (300 x 400) are scaled to their box with `object-fit: contain`; every other customer image position shows the operator image at its natural size, and the containers' `max-width`/`max-height` do not clip or scale it. The operator's image size alone decides whether it fits: the 2022 operator ready image (186 x 350) already exceeds the single ready slot (180 x 325) without harm, a wider `authorizationImage` clips the prompt text (D49), an opaque `connectCableImage` loses its corner under STOP (D48), and the 2022 operator `authToStopImage` (186 x 350) pushes the text to the card's lower edge (M41). `infoScreenImage` sits in a fixed 960 x 400 box; the 2022 operator image has exactly that size (Q28c) | `readyImage`, `readyImageFreeMode`, `connectCableImage`, `authorizationImage`, `screensaver` (D51, Q28b), `authToStopImage`, `infoScreenImage` (Q28c) | All | Manual (Q28a code review and captures) | Design issue: no size limit for operator content |
| M40 | With a dual ready image, the centre divider shrinks to a 50 px stub above the image (`.panel-divider` is `fxFlex` and gets only the height the image and its 123 px bottom margin leave) | `dual-ready-customer-image` | All | Manual (Q28a review) | Real, cosmetic; possibly intended |
| M41 | With the 2022 operator `authToStopImage` (186 x 350, natural size, M39), the three-line `components.auth.identify_to_stop_charging` ends at the lower edge of the authorize-to-stop card: the descenders run 2 px past the card's white area onto its shadow, 1 px above the charging page's battery image. The popup (`.please-auth-container`, 500 px) puts the image above the text with no height limit, so a taller image pushes the text off the card | Authorize-to-stop popup of a `REMOTE_AUTH` session (`please-auth.component.html` line 30) | `bg` `lb` `lt` | Manual (Q28c review; the card is a background image, not a box the detector checks) | Real, cosmetic with this image; design issue: no size limit for operator content |
| M42 | The mobile QR on the ended page is labelled with the hard-coded English `Scan for receipt` in every language: `mobile-link.component.html` line 7, under `<!-- TODO TRANSLATE AND ACTUAL TEXT -->`; no localization file has a receipt key. The QR encodes the mobile status link (`MobileQrCodeLinkUrlPrefix/<txId>?l=<language>`, default `https://kempower.io/c/`), which the charging page labels `components.follow_on_mobile`; it leads to a receipt only through the status page's receipt button (`ShowReceiptOnMobileStatus`). With `MobileQrOnEndedView` the label shows already while the cable is still connected, before the session has ended | Ended page with `MobileQrCodeEnabled` and `MobileQrOnEndedView`, cable connected and after unplug (`ended.component.html` line 72) | All | Manual (Q29 review and source) | Real, untranslated text; the wording is marked unfinished in the source |
| M43 | The receipt QR's URL label is 10 px (`.url-text`, `receipt-link.component.scss` line 8), a third of the 30 px label of the mobile QR at the same place; `receipts.chargeye.io/customer` is 141 px wide under the 157 px code | Ended page after unplug with `ReceiptCtrlr.OverrideQRWithReceiptLink` | All (the URL is not translated) | Manual (Q29 review) | Design issue: hard to read at arm's length |

D7, D10, D14, and D25 were first found manually and are now reported by the detector; they are counted once, as detector findings.

M10 to M16 were added on 2026-10-22 from the Q16d, Q16f, and Q17 reviews, and M17 to M24 the same day from the Q18 review. M25 and M26 were added on 2026-10-23 from the Q21 code review, M27 and M28 the same day by Q22, M29 and M30 on 2026-10-26 by Q23a. M31 and M32 were added on 2026-10-27 by Q24, M33 the same day by Q25, M34 and M35 the same day by Q26, M36 the same day by Q26b, M37 on 2026-10-28 by Q27, M38 the same day from a translation meaning review of the capture reports, M39 and M40 the same day by Q28a, M41 on 2026-10-29 by Q28c, M42 and M43 the same day by Q29. The detector findings of Q15c to Q17 were grouped into D rows on the same day (see the verdict table above). From Q18 on, each step adds its new findings to this inventory when it classifies them; Q34 checks the totals against `findings/*.md`.

## Translation and wording

Every translation and wording finding in one place: the overview lists each M row of "Manual findings" by problem, "Translation gaps (M12)" lists the texts shown in English, and "Wrong meaning" lists the translated texts that say something else.

| # | Problem | Languages |
| --- | --- | --- |
| M1 | `Invalid authentication, please try again` missing; English shown (part of M12) | `de` `it` |
| M2 | Raw internal reason and error codes shown untranslated | All |
| M3 | `Maintenance` shown for every unavailable reason, including `REMOTE` | All |
| M10 | Language menu: `Catalá` instead of `Català` | All |
| M11 | Language menu: `Pусский` starts with a Latin `P` | All |
| M12 | English shown for keys missing from a language ("Translation gaps (M12)" below) | All but `fi` |
| M13 | Limit labels start with a lowercase letter | `ru` |
| M14 | Trailing colon missing on `Pin temperature:` and `Power supply fuse:` | `no` `da` `ru` `sk` |
| M17 | Pricing validity and VAT texts without their date and VAT placeholders | `sk` |
| M18 | Pricing validity shows the raw placeholder `{{data}}` | `lt` |
| M19 | VAT shown as `25.5MVA`, without `%` and a space | `no` |
| M20 | `Време зазареждане`: two words written as one | `bg` |
| M21 | History energy column `Teho` means power ("Wrong meaning" below) | `fi` |
| M30 | End reason `Other` shown in English | All |
| M37 | `Valige laadimiskaabel` means "choose the charging cable" ("Wrong meaning" below) | `et` |
| M38 | Meaning review: 5 texts wrong in 3 to 22 languages each, 35 single texts ("Wrong meaning" below) | All 24 but `en` |
| M42 | Ended-page mobile QR labelled with the hard-coded English `Scan for receipt`; the QR opens the mobile status page | All |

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
| `states.charging_ended` | `Charging ended` | `de` `it` | `single-ended` and its variants, including the post-unplug pages (Q29) |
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
| `components.kWh_reading_informative` | `kWh reading is only informative` | 16: `bg` `da` `de` `es` `hu` `is` `it` `lb` `lt` `nl` `no` `pl` `ro` `ru` `se` `sk` | `single-charging-eichrecht`, `single-ended-eichrecht` (Q26). `de` shows English, although the line exists for German calibration law (Eichrecht) |

Missing, but not shown in any capture so far:

| Key | Missing in | Note |
| --- | --- | --- |
| `states.cooling_down` | All 24 | Only `en` has it |
| `instructions.reservation_text`, `states.reserved` | All but `fi` | Shown since Q22, moved to the first table |
| `components.communication_failed_retrying_soon` | 18: all but `fi`, `et`, `lv`, `sl`, `hr`, `cs` | Not inventoried yet |
| `components.auth.same_identifier_to_show_message` | 15 | Not inventoried yet |
| `endReason.UnauthorizedVehicle` | 15 | Ended reasons, not captured |
| `endReason.RCM_BAD` | `bg` `de` `it` `lt` `nl` | Ended reasons, not captured |
| `endReason.ProviderStoppedCharging` | `de` `it` `lt` `nl` | Ended reasons, not captured |
| `instructions.show_card`, `show_card_or_rfid_tag` | 14 | Not inventoried yet |
| `instructions.ensure_cable_is_connected` | `bg` `de` `it` `lt` `nl` | Not inventoried yet |
| `instructions.keep_tag_over_reader`, `reading_tag`, `states.active_oppcharge`, `active_oppcharge_waiting`, `components.leave_feedback`, `buttons.soft-buttons.STOP`, `START` | `de` `it` | `STOP` is the same word in both; the others not captured |
| `components.demand` | `bg` `de` `it` `lt` `nl` | Not used by any panel-ui template |

Later steps (Q20 to Q26) will show some of the second table in English; record them in the first table when they do. Q18 moved the 9 pricing keys to the first table, Q19 `regulatory.total_energy`, Q22 the 2 reservation keys, Q26 `components.kWh_reading_informative`.

### Wrong meaning (M21, M37, M38)

Texts that are translated but say something different from `en`. M21 (Q18) and M37 (Q27, confirmed in `et.json`) are confirmed findings; the M38 rows come from the review described under the tables.

**The same error in many languages (M38)**

| English | Shown | Means |
| --- | --- | --- |
| `Invalid authentication Try another method` (`single-auth-emv-declined`) | "... try again" in all 22 languages that translate it (`de` and `it` show English, M12), for example `fr` `Veuillez réessayer`, `nl` `Probeer het opnieuw`, `ru` `Повторите попытку` | The driver retries the declined card instead of another method |
| `Authorization hold` (amount held on the bank card) | `es` `Esperando autorización`, `ca` `Validant autorització`, `ro` `Autorizare în așteptare`, `hu` `Engedélyezési várakozás`, `da` `Afvent godkendelse`, `is` `Heimild á bið` | "Waiting for authorization", a status |
| `Authorization hold` | `pl` `Autoryzacja wstrzymana`, `ru` `Удержание авторизации`, `bg` `Задържане на разрешение`, `sl` `Zadržanje avtorizacije`, `lv` `Autorizācijas aizturēšana` | "Authorization suspended or withheld", reads as refused |
| `Authorization hold` | `et` `Reserveerimise ootel`, `sk` `Podržanie rezervácie` | "Waiting for reservation", "holding of reservation": a charger reservation |
| `Factory mode` | `es` `Configuración de fábrica`, `ca` `Configuració de fàbrica`, `lt` `Gamykliniai nustatymai`, `nl` `Fabrieksinstellingen`, `da` `Fabriksindstilling`, `no` `Fabrikksinnstilling`, `cs` `Tovární nastavené`; `is` `Núllstilling` | "Factory settings" (defaults); `is` "reset" |
| `Charger max` (limit label: the charger limits the power) | `se` `Laddar maximalt`, `lt` `Įkrovimas maksimalia galia`, `pl` `Ładowanie z maksymalną mocą` | "Charging at maximum power": the limit reads as good news |
| `Authenticated` | `da` `Godkender`, `pl` `Autoryzacja`, `sk` `Autorizácia` | "Authenticating", "authorization": in progress, not done |

**Single texts**

| # | Lang | English | Shown | Means | Confidence |
| --- | --- | --- | --- | --- | --- |
| M38 | `bg` | `Charging` (connector status) | `Зает` | "Busy, occupied" | Medium |
| M38 | `bg` | `Reading card / tag, keep over reader` | `Прочитане на карта…` | "Reading card"; keep over the reader is missing | Medium |
| M38 | `ca` | `Authenticate with tag or mobile app` | `Autentificació no vàlida. Si us plau, provi-ho de nou.` | "Invalid authentication. Please try again": the error replaces the prompt; `single-auth-prompt-rfid-mobile-ca` shows no other text | High |
| M38 | `cs` | `Follow on mobile` | `Pokračujte na mobilu` | "Continue on mobile" | Medium |
| M38 | `da` | `Charge` (history column) | `Oplader` | "Charger" | Medium |
| M37 | `et` | `Choose the charging side` | `Valige laadimiskaabel` | "Choose the charging cable" | Confirmed |
| M38 | `et` | `To stop charging, read the same identifier as at the start` | `…kasutage sama viisi, mida kasutasite laadimise alguses` | "Use the same method": another card of the same type looks acceptable | Medium |
| M21 | `fi` | `Energy` (history column) | `Teho` | "Power", next to `Huipputeho` (peak power) | Confirmed |
| M38 | `fi` | `First 1h, … Beyond 1h, 0,63 € / min` | `…Sen jälkeen 1h, 0,63 € / min` | "After that 1 h": reads as one more hour only | Medium |
| M38 | `fi` `fr` | `kWh reading is only informative` | `kWh lukema on informatiivinen`, `…est informative` | "Only" missing, which weakens the disclaimer | Medium |
| M38 | `fr` | `Reading card / tag, keep over reader` | `…maintenez le lecteur en place` | "Keep the reader in place" | High |
| M38 | `fr` `it` | `Stopping` | `Arrêter`, `Fermare` | "Stop", a command that reads like a button | Medium |
| M38 | `is` | `Ensure cable is connected properly to the charger` | `…tengdur við bílinn` | "…connected to the car" | High |
| M38 | `is` | `Waiting for vehicle... Retrying soon.` | `Biður eftir bílnum…` | Typo: `Biður` (asks) for `Bíður` (waits) | Medium |
| M38 | `it` | `Waiting for vehicle... Retrying soon.` | `…Riprovare presto.` | "Try again soon": an instruction to the driver | High |
| M38 | `it` | `Preparing to charge` | `Prepararsi a caricare` | "Get ready to charge": an instruction | Medium |
| M38 | `lb` | `To stop charging, read the same identifier as at the start` | `…muss den selwechten Benotzer sech identifizéieren ewéi am Ufank` | "The same user must identify": the user's other card fails | Medium |
| M38 | `lt` | `Authorized to stop charging, click stop to proceed` | `Pateikite prieigos kortelę arba spauskite STOP, kad sustabdyti įkrovimą` | "Present the access card or press STOP": asks for the card again after authorization | High |
| M38 | `lt` | `Invalid authentication Try another method` | `Prieigos kortelė negaliojanti. Pabandykite dar kartą` | "Access card invalid. Try again": blames an RFID card after a bank-card decline | High |
| M38 | `lt` | `Follow on mobile` | `Sekite instrukcijas mobiliajame telefone` | "Follow the instructions on your phone" | High |
| M38 | `lt` | `Reading card / tag, keep over reader` | `Nuskaitoma prieigos kortelė` | "Access card being read"; keep over the reader is missing | Medium |
| M38 | `lt` | `Power supply fuse:` | `Matinimo tinklo saugiklis:` | Typo: `Matinimo` for `Maitinimo` (power supply) | Medium |
| M38 | `lv` | `Grid limits` | `Režģa ierobežojumi` | "Lattice limits"; the power grid is `tīkls` | High |
| M38 | `lv` | `Shared power` | `Dalīta vara` | "Shared authority"; electrical power is `jauda` | High |
| M38 | `lv` | `RFID tag or card` | `RFID atzīme vai karte` | "RFID mark or card" | High |
| M38 | `lv` | `Charger max` | `Lādētājs maks` | "Charger wallet": `maks` without a dot means wallet | Medium |
| M38 | `lv` | `€ (EUR) Pricing` | `€ (EUR) Cenu noteikšana` | "Price setting", not a price list | Medium |
| M38 | `pl` | `Authenticate with mobile app or pay with card` | `Autoryzacja z aplikacją mobilną lub kartą` | "Pay" missing; the card can read as the RFID card | Medium |
| M38 | `ro` | `Timeout communicating with EV` | `Pauză de comunicare cu EV` | "Communication break" | High |
| M38 | `ru` | `Pin temperature:` | `Температура датчика` | "Sensor temperature" | High |
| M38 | `sk` | `Authenticate with tag or pay with card`, `Authenticate with tag, mobile app or pay with card` | `Overenie kartou alebo platba kartou`, `Overenie kartou, cez mobilnú aplikáciou alebo platba kartou` | "Card … or pay with card": the tag is gone | High |
| M38 | `sk` | `RFID tag or card` | `RFID karta` | "RFID card": tags not mentioned | Medium |
| M38 | `sl` | `Reading card / tag, keep over reader` | `Bralna kartica / oznaka, imejte pred čitalnikom` | "Reader card / tag": a kind of card, not "reading" | High |
| M38 | `sl` | `Charge` (history column) | `Napolni` | "Charge!", a command | Medium |
| M38 | `sl` | `Shared power` | `Skupna moč` | Usually "total power" | Medium |

Possible, not counted: `Grid limits` as "network" (`nl` `Netwerklimieten`, `da` `Netværksbegrænset`); `da` `Max kraft` and `Delt kraft` ("force" rather than electrical power); the history `Time` column as elapsed time (`es` `Tiempo`, `fr` and `ca` `Temps`, `it` `Tempo`), next to `Duration`; `Charger max` as plain "maximum power" (`ru` `максимальная мощность`, `bg` `Максимална мощност`); `hr` `Tvornički rad` ("factory work") for `Factory mode`; `is` VAT line with two translations merged into one sentence.

Method: the rendered texts of every capture report in `output/reports/` (1999 reports, every scenario captured through Q27) were aligned with `en` by scenario and DOM locator. That gave 80 translatable texts per language, leaving out numbers, codes, station data, and native language names. Four language-model reviewers, one per language family, compared each text with `en` and reported only changes of meaning, not style. The localization files were not read, and keys that no capture shows were not reviewed. High is reviewer confidence 7 to 10, Medium is 6. A native speaker has not checked them yet.

## Root causes

The 39 real detector groups (D1 to D18, D25 to D27, D29, D30, D32 to D40, D42, D43, D48 to D52) and the manual findings trace back to a few causes, most already in "Panel-ui layout patterns":

| Cause | Findings |
| --- | --- |
| Fixed-size box with `overflow: visible` | D3, D4, D11, D15, D16, D27, D29, D30, D32, D40 |
| Fixed-size box with clipping or ellipsis | D6, D7 |
| Heading without a width limit or shrink rule | D8, D9, D10, D12, D42, D50, M6, M9, M24 |
| Element placed over or near an image or button without clearance | D1, D5, D13, D17, D18, D25, D33 to D39, M23 (label and value without a gap) |
| Canvas text centred without `maxWidth` or a clamp | D26 |
| Operator image shown at its natural size, without a size limit or scaling | D48, D49, D51, D52, M39, M41 |
| Contrast not checked for text on images | D2 |
| Absolutely positioned text with a margin on one side only | M33 |
| Component styles that do not apply as intended (equal specificity decided by injection order, a selector without the `app-` prefix) | M31, M32 |
| Panel logic | D14, M7, M8, M15, M16, M22, M25, M26, M27, M29 |
| Translation and wording | M1, M2, M3, M10, M11, M12, M13, M14, M17, M18, M19, M20, M21, M30, M37, M38 |
| Product design | D43 (watermark over the live screen), M4, M5, M28, M40 |

## Panel-ui layout patterns

Panel-ui lays out one fixed 1024 x 600 screen. The longest languages (`lt`, `hu`, `bg`, `ca`, `pl`) produce most of the layout findings.

| Pattern | Where we saw it | What happens with a longer string or image |
| --- | --- | --- |
| Fixed-size text boxes | `.hint` under the mobile QR (225 x 63 px, two 30 px lines), `.maintenance-reason` (25 px), triple charging heading slot (59 px) | A longer string wraps to an extra line; the box does not grow |
| `overflow: visible` on those boxes | Same boxes | Extra lines spill onto whatever is below them |
| Absolute positioning | `.mobile-link` (also below the charging limitation reason, Q16e), station maintenance heading at `left: 50%`, station maintenance reason line at `right: 16px` (M33) | Nothing moves out of the way, so text runs into the QR or past the screen edge |
| Soft buttons on top of everything | `app-soft-buttons`, `z-index: 10000`; also over the full-screen power-switch-off alert (M32) | Anything that spills into the bottom area disappears under them |
| Opaque white band in the button image | `button_bottom_right.png`, above the visible grey button | Hidden text looks like empty space (`single-charging` `lt`) |
| Headings without a width limit or shrink rule | `states.maintenance` in dual/triple unavailable; the factory-mode watermark (D42); the screensaver top bar (D50) | Clipped at the column or screen edge |
| Customer images at their natural size | `connectCableImage`, `authorizationImage`, `readyImage`, `screensaver`, `authToStopImage`, `infoScreenImage` (only `appImage` and `pricingImage` are scaled) | An image of the container's maximum size, or opaque where the built-in image is transparent, pushes text off the screen or lies under a soft button (D48, D49); a screensaver taller than its area covers the top bar (D51); a tall authorize-to-stop image pushes the text to the card's edge (M41) |
| Canvas text centred without `maxWidth` or a clamp | `ChargingDetails` limitation label on a short first segment (Q16f) | A long label on a segment near the canvas edge runs off the screen |
