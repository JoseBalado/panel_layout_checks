# Main-screen coverage roadmap

Open work, the rules for each step, and the concepts the steps rely on. Start every session at "Next-session starting point".

| File | Contents |
| --- | --- |
| [ROADMAP_EVIDENCE.md](ROADMAP_EVIDENCE.md) | Evidence, decisions, and results of finished steps. Large: search it for the section a step cites (`grep -n "^#" ROADMAP_EVIDENCE.md`); do not read it whole |
| [FINDINGS_INVENTORY.md](FINDINGS_INVENTORY.md) | Classified detector findings (D rows), manual findings (M rows), translation and wording findings, root causes, and panel-ui layout patterns |
| [COVERAGE.md](COVERAGE.md) | Tested and missing coverage |

A section cited by name that is not in this file is in ROADMAP_EVIDENCE.md.

## Next-session starting point

Replace this section at the end of every step; do not append to it.

| Item | State |
| --- | --- |
| Last completed step | Q28b (2026-10-29): the screensaver over a 1024 x 520 placeholder (`ScreensaverTimeS: 1`), with the new connector `chargingEnded` field and DC charging on the triple CHAdeMO connector; 7 scenarios, 127 captures. One charging or ended side fits in all 25 languages; all three triple connectors with SoC overflow the right edge in `hu` `nl` `ru` `lt` (D50); a 1024 x 600 image covers the top bar (D51, D52). The triple fixture's `ChaDeMo` plug type was added to Q31. 119 scenarios, 2276 captures, 1242 findings (see "Screensaver (Q28b, 2026-10-29)") |
| Next step | Q28c, the first row of the work queue; synthetic, no stack needed |
| Findings | Grouped through Q28b: D1 to D52 and M1 to M40 in FINDINGS_INVENTORY.md |
| Working mode | Stop after every completed step; the user decides whether to continue in the same session. Review with the individual PNGs; `npm run review:sheets` stays available |
| Broker | Captures overwrite retained `kempower/config/*`. If a local stack runs, wrap captures with `node src/fullstack.js backup` and `restore`. The broker holds the last stack's retained `kempower/chargerstatus` (`available: true`), which every capture relies on; no step may clear it. No local stack is running |

## Work queue

Rules for every step:

| Rule | Why |
| --- | --- |
| Do one step per session, then commit | The session can stop at any step boundary without losing work |
| Before committing, remove the step's row from the queue, append its evidence section to [ROADMAP_EVIDENCE.md](ROADMAP_EVIDENCE.md), add new findings to [FINDINGS_INVENTORY.md](FINDINGS_INVENTORY.md), and rewrite "Next-session starting point" | The next session starts from this file, not from chat history |
| Start each session with `git status` and `npm test` | Confirms the tree is clean and the detector still passes |
| If a step turns out larger than expected, split it here into `a`/`b` rows before continuing | Keeps every step resumable |
| Full-stack steps start with `node src/fullstack.js backup` and end with `restore` in the same session | The broker's retained config must not stay changed between sessions |
| Choose each step's languages as described in "Language scope per step" | A capture is cheap; the review is the real cost |

| Step | Work | Pass condition | Status |
| --- | --- | --- | --- |
| Q28c | Remaining customer images, synthetic: `authToStopImage` on a `REMOTE_AUTH` (mobile) session asked to authorize the stop (on a charger the image shows only there, `please-auth.component.html` line 30; no size limit, built-in slot image 372 x 256, 2022 operator image 186 x 350, message `components.auth.identify_to_stop_charging`), `infoScreenImage` over the Info popup (fixed 960 x 400 box at top 72, replaces the translated text; 2022 operator image 960 x 400), `pricingImage` beside the pricing popup (scaled into 300 x 400). `verifyCustomerImages` runs on static captures only, so the popup capture needs it; the Q28a test that a customer-image scenario equals its base except the playlist does not hold for a new `REMOTE_AUTH` base | Findings reviewed and classified; marked synthetic | Pending |
| Q29 | Post-unplug ended page, synthetic: no receipt, receipt, and mobile-QR branches in 25 languages | Findings reviewed and classified; marked synthetic | Pending |
| Q30 | Mirrored and simultaneous multi-charging, synthetic: dual left charging, dual both charging, triple other and simultaneous combinations in 25 languages; with dual both charging, also the screensaver top bar (two 40 px `states.charging` texts, about 1150 px in `hu`, Q28b) | Findings reviewed and classified; marked synthetic, hardware support unconfirmed | Pending |
| Q31 | Triple payload check without a stack: compare every field of the `triple-*` publications with the sessmgr publishers and the `single`/`dual` stack results. Known from Q25: `triple-hw-failure-ccs-*` lack the `SYSTEMSTATE` disable that `disabler.ts` adds to a hardware failure. Known from Q28b: `triple_ready.json` and the `triple-*` scenarios use `plugType` `ChaDeMo` (an old `CombinedState` type); current sessmgr publishes `CHAdeMO` (`chademoSession.ts` line 1171), and panel-ui compares with `CHAdeMO` only (`single-ready`, `active`, `ended`, screensaver), so no triple capture has run panel-ui's CHAdeMO branches; the screensaver shows `ChaDeMo 40 kW` | Table of fields, source location, and match; mismatches fixed and rerun | Pending |
| Q32 | Simple notifications: experiment with setting `authSimpleNotice` through `ng.getComponent` in dev mode; if it renders, capture `AuthorizationReadingCard` and `AuthorizationNotEnabled` in 25 languages | Experiment result recorded; captures reviewed if it works | Pending |
| Q33 | Open items from COVERAGE.md: `single-charging` publication test, `single-ended` compared with a stopped evsim session on the single stack; with connector 1/2 `REMOTE`-disabled, record `kempower/chargerstatus` and capture the panel after 35 s (Q25 open question: the 2026-10-02 match with the reason `REMOTE` alone fits only an available charger status) | Test passes; differences explained, config restored | Pending |
| Q34 | Final pass: update COVERAGE.md, README, and FINDINGS_INVENTORY.md (grouped through Q28b) with every finding not yet in it, and check its totals against `findings/*.md`. Translation meaning: align the capture reports' texts with `en` again and review only texts not reviewed in M38 (2026-10-28), with the same method; add the results to "Wrong meaning (M21, M37, M38)" | Coverage complete; inventory ready for the panel-ui team | Pending |
| Q35 | Display messages (added in Q21): the modal in `en` with one UTF8 message and one with a title and actions; the reauthorization notice `same_identifier_to_show_message` on an RFID session in 25 languages | Findings reviewed and classified | Pending |
| Q5g | Review ledger for detector findings: verdict per group (scenario, finding type, image, languages, text) with a size limit, seeded from earlier decisions; findings Markdown labels verdicts and a summary lists `PENDING` groups | Earlier verdicts survive a rerun; a new language, text, image, or larger size makes a group `PENDING` | Optional, not scheduled (2026-10-12) |
| Q5h | Approved baseline: fingerprints of reviewed captures in git, animated regions masked; after a rerun only changed captures get new sheets | A rerun with no pixel change produces nothing to review | Optional, not scheduled (2026-10-12) |
| Q24b | Detector check for text drawn in its background's color (the white-on-white power-switch-off heading, M31, has no finding); thresholds must keep the near-white `Not visible` findings from multiplying | M31 reported; no new finding elsewhere without a visual check | Optional, not scheduled (2026-10-27) |

### Language scope per step (user, 2026-10-23)

Whether a step captures 1, a few, or all 25 languages is assessed for each step, not fixed in advance; the user is not sure which choice is right in general. If one `en` capture with the longest realistic value shows everything that can go wrong, no other language needs checking. Each step records its choice and the reason in its evidence section.

| Question | Answer | Languages |
| --- | --- | --- |
| Does the step add translated text? | No: only numbers, codes, operator text, or a known variant | `en`, with the longest realistic value |
| Is the new text translated in only some languages? | Yes | `en` plus those languages; the others show the English fallback |
| Can other translated text on the same screen move or hit the new element? | Yes, or not sure | All 25 |
| Is the reduced set really enough? | Check once: capture the skipped languages without `--analyze` and compare them pixel by pixel with `en` | Identical: keep the reduced set. Any difference: all 25 |

When in doubt, take all 25: a capture costs about 6 s; the review is the real cost. The reduced set goes into the scenario's `matrixLanguages`, so a matrix run repeats it. First applied in Q22 (see "Reservation scenarios (Q22, 2026-10-23)").

### Decision: synthetic data for blocked states (2026-10-19)

| Previously blocked | Reason it was blocked | Plan now |
| --- | --- | --- |
| `triple-*` full-stack comparisons | No local triple stack | Check the synthetic triple payloads field by field against the sessmgr publishers instead (Q31); a real comparison is added only if a triple stack becomes available |
| Post-unplug receipt | No representative receipt configuration | Build the receipt and mobile-QR configuration from the fields panel-ui reads (Q29) |
| Mirrored or simultaneous multi-charging | No tester confirmation | Publish the combinations synthetically (Q30); findings are labeled `synthetic, hardware support unconfirmed` |
| Simple notifications | Panel bug: the notice is hidden in the same task it is shown | Synthetic MQTT cannot help, because the panel never renders the notice. Try setting the component state in the browser (Angular dev mode, `ng.getComponent`) so the real template and translations render (Q32); the panel bug stays a manual finding |

Synthetic captures are much better than no coverage: they render the real panel-ui templates, translations, and CSS. Every scenario without a real-source comparison is marked synthetic in COVERAGE.md.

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
| `start_all_apps_single_2.0.sh` | `defaultMovableStructure.sh` | One CCS2, `1/2` | Single ready, maintenance (compared), charging, ended, and pre-charge states through evsim. EMV payments need a forwarder: its NCM (OCPP 2.0.1) does not pass sessmgr's `emv/queue/request/*` to the terminal, so republish them to `emv/request/*` (see "EMV declined on the full stack (Q26b, 2026-10-27)") |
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
| 5 | `npm run screenshot:full -- --scenario <name> --language <code>`; for a `switchTo` overlay add `--trigger '<evsim command>'`, or `--trigger '<payload>' --trigger-topic <topic>` for a raw message | Full-stack capture `output/screenshots/full-<name>-<code>.png`. With `--trigger`, the evsim command is published to `kempower/1/2/evsim/run` (or the payload to `--trigger-topic`) after language selection and the overlay is captured as soon as it appears |
| 6 | `node src/screenshot.js --scenario <name> --language <code> --analyze` | Synthetic capture on the same panel build |
| 7 | `node src/fullstack.js compare --scenario <name> --language <code>` | Counts differing decoded pixels and writes `diff-<name>-<code>.png` with differences in red |
| 8 | Undo step 4, then `node src/fullstack.js restore` | Republishes the backup, clears topics that did not exist before, verifies every topic, and deletes the backup |

To compare session fields instead of pixels, record sessmgr while the stack runs: `mosquitto_sub -t kempower/1/2/session -F '%j' > output/fullstack/session-1-2.jsonl`.
