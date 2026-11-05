# Panel layout checks

This tool renders the real Kempower Angular panel with controlled MQTT input and captures 1024 x 600 screenshots for layout testing. Recorded panel-state fixtures are transformed into reproducible scenarios, so common panel states can be checked without starting the full charger stack.

The tool detects text clipping and overflow, text that collides with images, lines, or covering boxes, invisible text, images painted over other images, and image-loading failures (see [Layout detector](#layout-detector)). Its output is evidence for review, not an automatic product pass/fail decision.

Project documentation has three distinct roles:

- [README.md](README.md) explains how the tool works and how to run it.
- [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md) holds the work queue, the step rules, and the validation policy.
- [ROADMAP_EVIDENCE.md](ROADMAP_EVIDENCE.md) holds the evidence of finished steps, including full-stack comparison results.
- [FINDINGS_INVENTORY.md](FINDINGS_INVENTORY.md) classifies every finding for the panel-ui team.
- [COVERAGE.md](COVERAGE.md) records current tested and missing coverage.

The latest automatic results for a tested scenario are generated under `findings/<scenario>.md`.
A baseline scenario without that file has not completed a current analyzed capture. A baseline findings file is complete only when it contains a current section for all 25 configured languages. Targeted reference scenarios can declare a smaller `matrixLanguages` scope; `reference-charging` runs only in Hungarian because its reviewed visual target is Hungarian. Other scenarios use `matrixLanguages` when their step decided that fewer languages show everything (see "Language scope per step" in [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md)).

The latest complete rerun, on 2026-10-26, covered all 93 scenarios in 1818 captures. Through Q35 (2026-11-02) there are 144 scenarios, 2877 current captures, and 1525 detector findings, each classified in [FINDINGS_INVENTORY.md](FINDINGS_INVENTORY.md). The next steps are in [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md).

## Requirements

- The MQTT broker configured in `scenarios.json` must be running.
- The sibling charger repository defaults to `../charger-node-mono`. Override it with `CHARGER_NODE_MONO_ROOT` when necessary.
- Install this project's dependencies with `npm install`.

## Running analyses

Run one scenario in all 25 configured languages:

```bash
npm run analyze:matrix -- --scenario single-ready
```

The matrix starts panel-ui when it is unavailable, waits for it, and stops only the server process it started. If panel-ui is already running, the matrix reuses it and leaves it running.

Run every configured scenario and language:

```bash
npm run analyze:matrix
```

Preview combinations without starting panel-ui, publishing MQTT, launching Chromium, or writing artifacts:

```bash
npm run analyze:matrix -- --dry-run --scenario single-ready
```

Limit a run to one language with `--language`, alone or together with `--scenario`:

```bash
npm run analyze:matrix -- --scenario single-charging --language nl
```

Unknown options are rejected.

The matrix runs sequentially. A failed capture does not stop the run:

| Situation | Behavior |
| --- | --- |
| One capture fails | The matrix continues with the next capture; that language section in `findings/<scenario>.md` keeps its previous content |
| 3 captures fail in a row | The matrix stops, because the MQTT broker or panel-ui is probably down, and reports how many captures were not run and where it stopped |
| Any capture failed | At the end, the matrix lists one rerun command per failed capture and exits with code 1 |

Example summary after one failure:

```text
1 of 876 captures failed. Rerun each with:
  npm run analyze:matrix -- --scenario single-ended --language hu
```

## Individual captures

Individual screenshot commands require panel-ui to be started separately:

```bash
npm run panel:start
```

Then run a configured shortcut, optionally adding a language and analysis:

```bash
npm run screenshot:dual-ready -- --language hu --analyze
npm run screenshot:triple-ready -- --language en --analyze
npm run screenshot:single-charging -- --language hu --analyze
npm run screenshot:single-ended -- --language en --analyze
npm run screenshot:dual-charging -- --language hu --analyze
npm run screenshot:single-cable-detected -- --language en --analyze
npm run screenshot:single-ev-detected -- --language en --analyze
npm run screenshot:single-insulation-test -- --language en --analyze
npm run screenshot:single-preparing -- --language en --analyze
npm run screenshot:reference-charging -- --language hu --analyze
npm run screenshot:triple-charging -- --language hu --analyze
```

`screenshot:minimal` captures `single-ready`. `screenshot:full` captures the current full-stack panel without publishing synthetic MQTT. Without `--language` it leaves the language unchanged and expects Hungarian ready text; with `--language` it selects that language through the panel menu, which requires it in the stack's `AvailableUiLanguages`. For a `switchTo` overlay scenario, `--trigger '<evsim command>'` (for example `'rfid invalid'`) publishes that command to `kempower/1/2/evsim/run` after language selection and captures the overlay as soon as it appears; with `--trigger-topic <topic>`, the `--trigger` value is published as it is to that topic instead, for example a terminal's `read_card` response on `kempower/1/2/emv/response/read_card`. Its output is `output/screenshots/full-<scenario>-<language>.png`.

## Generated artifacts

An analyzed capture writes:

```text
output/screenshots/<scenario>-<language>.png
output/screenshots/<scenario>-<language>-annotated.png   (only when there are findings)
output/reports/<scenario>-<language>.json
findings/<scenario>.md
```

The clean and annotated screenshots and detailed JSON reports are gitignored. The scenario Markdown file is source-controlled and contains one generated section per successfully analyzed language. A later capture replaces only that language section, including replacing stale findings with `No automatic findings.` It contains detector output only; see "Reviewing a rerun" for how the committed files serve as the reviewed baseline.

A successful analyzed rerun overwrites the clean PNG for that scenario and language. It writes the annotated PNG only when there are findings and deletes any older annotated PNG otherwise; the findings Markdown then links the clean screenshot.

## Reviewing a rerun

The committed `findings/*.md` files are the reviewed baseline. After a rerun, git shows only what differs from the last commit, so unchanged findings need no second look.

| What you want | How |
| --- | --- |
| Which scenarios changed | VS Code Source Control panel lists only the changed `findings/*.md` files; or `git diff --stat findings/` |
| What changed | Open the file's diff. A green finding line is new, a red one is gone, and a changed number (for example `1189` -> `1500` painted pixels) shows as one red and one green line |
| Nothing changed | No `findings/` file is listed |
| See the picture | The changed language section links its annotated screenshot (or the clean one when it has no findings) |
| Run again before reviewing | The diff is still against the last commit, so it shows the same changes plus any new ones |
| Accept the result | Commit `findings/` after the review; it becomes the next baseline |

Worked example:

| Step | Action | Diff of `findings/triple-charging.md` |
| --- | --- | --- |
| 1 | Commit the reviewed state | Empty |
| 2 | Rerun `triple-charging`; the `de` heading now overflows | The `de` section loses `No automatic findings.` (red) and gains a `text-overflow` line (green) |
| 3 | Rerun again without committing | Same diff as step 2 |
| 4 | Review the `de` annotated screenshot, then commit | Empty |

Commit `findings/` only after reviewing: committing unreviewed results makes them the baseline and removes them from the diff. `git diff <older commit> -- findings/` compares with any earlier baseline.

## Language review sheets

The detector reports only the findings in [Layout detector](#layout-detector). Problems it was never built for (a missing or wrong icon, a fallback font) and contacts of canvas text with other text and images need a human look. To make that possible without opening every PNG:

```bash
npm run review:sheets                                # every scenario, from the existing clean captures
npm run review:sheets -- --scenario single-charging  # one scenario
```

| Output | Content |
| --- | --- |
| `output/review/<scenario>.png` | Top: the reference capture (`en`, or the only language) clean, and again with numbered regions. Below: each region cropped from every language. Grey language codes are identical to the reference in that region |
| `output/review/index.md` | One row per scenario with links to the reference capture and the sheet, the region count, and missing captures |

A region is every 8 x 8 px cell where any language differs from the reference by more than 8 in a colour channel, merged across gaps of up to 16 px and padded by 8 px. The sheets read the existing clean PNGs; they do not capture. Review the clean reference for language-independent problems and the crops for language-dependent ones.

`references/reference-charging-hu.png` is a source-controlled 720 x 422 visual target, not a pixel-exact golden file. The tool captures at 1024 x 600, and the QR payload is intentionally nondeterministic. A current Hungarian capture has been reviewed against it; the validation result is recorded in [COVERAGE.md](COVERAGE.md).

## Capture flow

For each synthetic capture, the tool:

1. Loads a recorded fixture and applies explicit scenario transformations. A connector's `session` object (on the scenario itself when it has no `connectors`) is merged last into that connector's sessmgr session, for states such as the check-connection screen; a `null` value removes the field, as sessmgr leaves unset fields out.
2. Publishes retained configuration and repeatedly publishes transient connector states and the scenario's cloud online status (`kempower/onlinestatus/0`, online unless the scenario sets `"online": false`) through MQTT. A countdown's due time (`mustAuthorizeBeforeTime`, `mustConnectCableBeforeTime`) is set again from the clock at every publication, because panel-ui counts it down against its own clock; the countdown then shows the same value in every capture, and `expectedClock` fails the capture unless it does.
3. Opens panel-ui in its supported `screenShotMode=true` path.
4. Waits for the expected component and visible state.
5. Selects the requested language through the real panel controls, retrying up to three times because touches are occasionally ignored.
6. Waits until HTTP traffic is idle (playlist images are inserted only after their download finishes), waits for images, validates scenario-specific geometry, and saves the clean screenshot. A scenario's `customerImages` field (`{ "<playlist image position>": "<width>x<height>" }`) publishes those playlist positions with a `cloudUrl` on the reserved domain `customer-images.invalid`; the capture answers these requests with a generated opaque placeholder SVG of that size (`src/customer-images.js`), and before the capture (a static capture, or a popup capture once the popup is open) verifies that exactly the positions in `expectedCustomerImages` are shown. A shown `screensaver` also needs `displayController.ScreensaverTimeS` of 1 to 3 s: language selection hides the screensaver and restarts its timer (30 s by default), and the capture waits up to 5 s for the image. A popup scenario (`popup` field) builds and waits for the screen of its `baseState` scenario, opens the popup after the language selection, by publishing its input action with `source: "PANEL"` or by a touch on the `tap` element, and verifies that the popup's `selector` still matches after the capture. On a dual or triple base, `switchConnector` first publishes `SWITCH_CONNECTOR:<id>`, as a touch on that side does, so panel-ui shows the connector's single view. A touch waits until the `tap` element is the one under the touch point, because panel-ui blocks touch for 1 s after every input event, and is held until that block (`.screen-overlay`) is up: Chrome sends a `mousedown` when a touch ends, and on the `ChargingDetails` graph a `mousedown` that arrives before the block would focus the segment under the battery. A popup scenario with a `chargingHistory` first steps its charging session through simulated ages (every 4 simulated minutes and every segment start, each held 6 s so panel-ui's 5 s sampler records it), so the `ChargingDetails` graph has a history with power-limitation segments; after the tap it reads the sampled history from the popup component (`window.ng`, development build) and fails unless it matches the published segments. With `popup.touchSegment`, it then touches the middle of that segment's limitation bar, as a driver would, and fails unless panel-ui focused that segment, which moves the limitation label onto it. With `popup.page` (language menu only), it touches the menu's next-page button until that page shows, and fails if the page changes during the capture. With `sessionHistory` (history popup only), it publishes the entries, not retained, on all 20 ncm history slots once the popup is open, until the popup lists exactly the newest 15, and fails if the list changes during the capture. With `systemInformation` (system information popup only), it clears every retained inventory, runtime status, sysmetrics, counter, and session topic of other stations on the broker, publishes the scenario's own retained, touches the `popup.tab` button (Cabinets by default), and clears its own topics after the capture. `timezone` sets the browser time zone for scenarios that show a date. Before the capture it waits until the focused label is drawn in the current translation, because the graph's first drawing after the popup opens can use an earlier language's labels. Canvas text is checked only for clipping (`canvas-text-clipping`); its contacts with other text and images are reviewed visually. An `authorizationEvent` scenario (on the authorize-to-stop popup) publishes the sessmgr authorization event once after the language selection. Once the notice shows, it turns off the popup's screenshot-mode flag through `window.ng`, which in screenshot mode also draws the card image next to the notice, so the notice renders as on a charger. If the notice expires during the capture (4 s for a wrong card), it publishes the event again and retries. A `reservations` scenario publishes NCM's retained reservation for each listed connector before panel-ui loads, waits until panel-ui holds each one and the ready screen shows the status and every note in the capture language (on a prompt, until `app-active` has the reservation), and after the capture publishes `{}`, the message NCM uses to cancel a reservation. `expectedTranslations` lists `{ selector, key }` pairs; before a static capture it waits until a visible element of each selector shows the key's text in the capture language. `factoryMode: true` sets `factoryMode` on every connector status, as sessmgr does when the charger is in factory mode. An `initializing` scenario (`{ step, steps }`, over `single-ready`) publishes, after the language selection and not retained, the power-on self test `kempower/system_state` with that progress and the matching unavailable `kempower/chargerstatus`; once panel-ui has both, it sets `showInitializing` and `initReason` (`POWER_ON_SELF_TEST`) through `window.ng`, because panel-ui skips its initializing branch in screenshot mode, and verifies the logo, the percentage, and the reason before and after the capture. A `bootGraceMaintenance` scenario (over `single-maintenance`) publishes, the same way, the unavailable `kempower/chargerstatus` that sessmgr derives from its connector faults (`disabledReason`, `commNotReadyReasons`, `hwFailureReasons`); once panel-ui has it, it sets `showMaintenance` and `initReason` through `window.ng`, and verifies the reason line that panel-ui builds from them and the connector codes. A `chooseSide` scenario (over `dual-ready` or `triple-ready`) publishes, not retained, the `kempower/<sat>/0/panel/request/choose_side/show` request that sessmgr sends when a card is read with no connector focused, and waits for the choose-side bar. A `simpleNotice` scenario (`{ event, text }`) publishes, after the language selection and not retained, the card-read event sessmgr sends on `kempower/<sat>/0/authorizationevent` (`AuthorizationNotEnabled` with authorization disabled, `AuthorizationReadingCard` with RFID enabled). Panel-ui hides its simple notice in the same task that shows it (M8 in FINDINGS_INVENTORY.md), so before publishing it makes the app component's `authSimpleNotice` ignore the `{ visible: false }` that follows a shown notice (`window.ng`); panel-ui's own filter and text choice still run. It fails unless panel-ui chose `text` for `event`, and verifies the notice in the capture language before and after the capture. A `displayMessage` scenario (`{ messages, then }`) publishes, after the language selection, the retained `kempower/<sat>/<connector>/displayMessage` list that NCM publishes on OCPP `SetDisplayMessage`, because the modal opens on arrival and would cover the language button. Each message gets NCM's `display.evse`; `endInSeconds` becomes an `endDateTime` set again at publication, and `ofSession` sets `transactionId` to the connector's session id. It waits for the modal and, when the shown message (the highest id) has an end time, for its `mm:ss` countdown. `then: "close"` touches the modal's close button and captures the top-bar button that reopens it; `then: "reopen"` (over `single-auth-to-stop-rfid`) then touches that button, which on an RFID session asks for the start identifier when a message has `authenticationRequired`, and verifies the translated `same_identifier_to_show_message` notice before and after the capture, retrying if panel-ui's 8 s timeout hides it. After the capture it publishes `{"messages":[]}`, NCM's empty list; an empty payload would break panel-ui's `JSON.parse`.
7. Takes a second screenshot of the same frame with every text transparent (`text-invisible` compares the two), measures the rendered DOM, writes the JSON report, and, when there are findings, draws annotations and saves the annotated screenshot.
8. Updates only that language in the generated scenario findings file.

MQTT determines the state rendered by panel-ui. Puppeteer controls the temporary Chromium browser that displays and measures that state.

## Layout detector

The detector (`measureLayout` in `src/layout.js`) examines visible direct text nodes, `img`/`svg` elements, thin CSS lines, opaque CSS boxes and decorative images painted over text, and recorded canvas text. The JSON report lists every element with its locator, bounds, clip box (`clipBounds`), and typography, every finding, and under `ignoredFindings` every candidate ignored by rule with its `ignoredReason`; each language section in `findings/<scenario>.md` ends with an `Ignored by rule` count. Paint order always comes from the browser hit test (`elementsFromPoint`). "Opaque" means alpha at least 200/255, and a pixel contact needs more than eight pixels.

| Finding | Reports | Rules |
| --- | --- | --- |
| `text-clipping` | Text hidden by an `overflow` other than `visible` or cut by the viewport | With an ellipsis (`text-overflow: ellipsis`): `ellipsis: true`, Markdown `(truncated with an ellipsis)` |
| `text-overflow` | Text ink beyond its element's padding box | At most a quarter of the font size, reaching no other text or painted image pixels: ignored as `minor-overflow`. `touchedElementIds` (`reaches ...`) and `hiddenByElementIds` (opaque image in front, `is partly hidden behind ...`) only help triage; an overflow hidden behind an image is never ignored. Overflow contacts skip CSS borders, dividers, and backgrounds |
| Text/image intersection | Glyph pixels on opaque image pixels | False-positive rules below. Text inside an image's box is an intended label unless its glyphs lie on opaque pixels within 64 per channel of the text colour: `unreadableOnImage` |
| `image-overlap` | A content image painted over another where both are opaque | Background images (class `background`, `_bgr`) and covered pixels skipped; pixels must differ by more than 32 in a colour channel. Intended layers in [image-overlap-allowlist.json](image-overlap-allowlist.json) (`front`/`back` globs, `reason`; either direction when one image has `pointer-events: none`) become `allowed-image-pair` |
| `text-line-intersection` | Glyphs on a thin CSS line: an opaque `background-color` (element without own text) or border, 1 to 12 px thick and at least 30 px long | Only glyphs inside the text's clip box, not covered, and with no opaque image or `background-color` element between line and text. Listed as `line` elements |
| `text-covered` | Glyphs under an opaque CSS box (`background-color`, or a single-layer `url()` image placed with its size, position, repeat, origin, and clip) or a decorative image (class `background`, or `_bgr`, `toolbar_`, `common_button`, `button_bottom_`, `name_bar` in the source) painted in front | Decorative images count only inside the text's padding box and only when image and text share a component below `app-panel`/`app-root`, so popups over another screen are not reported. The same component rule applies to a CSS box inside a full-screen translucent backdrop (a modal such as `app-display-message`), so the dimmed screen behind the modal is not reported but text the modal hides of its own is. Nothing is reported when either element is missing from the hit test. A CSS line in front of text is reported here. Listed as `box` elements |
| `text-invisible` | Text drawn in its background's color, such as white text on a white page (M31) or a wrapped line that runs out of its dark box onto a white page (M46). The capture is taken a second time with every text transparent (`setTextHidden`); each character is rasterized at its own DOM box (`Range`), and a glyph pixel counts when the screen shows the text color there (each channel within 40) and removing the text changes no pixel within 1 px by more than 32 | Skipped: transparent or `background-clip: text` text, glyph pixels of another color (dimmed behind a modal, covered, anti-aliased), pixels where the hit test finds an image, canvas, SVG, video, or an element with a background between the point and the text (or misses the text), and pixels in a `text-icon-intersection` of the same text. Animation between the two screenshots can only hide a finding. Reported above 8 pixels with the glyph pixel count and the text color |
| `canvas-text-clipping` | Canvas text past its canvas, an ancestor's clip box, or the screen | `installCanvasTextRecorder` wraps `fillText` before panel-ui loads and follows `drawImage` copies (`copy` empties the target). `cut` gives the px per edge. Clip paths, `strokeText`, and canvas contacts are not checked |

Text drawn over other text is not compared directly.

To reduce known geometric false positives without hiding real contacts, it:

- Uses measured font ink, including the element's letter spacing, instead of the full CSS line box, and compares single-line image contacts against rasterized glyph pixels.
- Limits image, line, and overflow contacts to the text's clip box: its own padding box and those of ancestors with an `overflow` other than `visible` (recorded as `clipBounds` in the JSON report). Glyphs cut off by clipping or an ellipsis are never painted, so they cannot touch anything; the "inside an image's box" test below also uses the clipped text box. Absolutely and fixed positioned text escapes clipping ancestors outside its containing block.
- Ignores hidden, zero-area, fully off-screen, contained, and known decorative elements. The power (lightning) icon is not treated as decorative; pixel inspection decides its contacts.
- Text whose box lies completely inside an image's box is treated as an intended label on the image, unless more than eight of its single-line glyph pixels lie on opaque image pixels (alpha at least 200/255) within 64 per channel of the text color. Then the text cannot be read and is reported with `unreadableOnImage` (the `InvalidAuth` failure detail, black on the black user image).
- Ignores elements that are completely covered by an unrelated fully opaque layer, such as the ready screen that stays in the DOM under the station maintenance overlay. An element is excluded only when an opaque layer is on top at all nine points of a 3 x 3 sample grid: a solid `background-color` element, an opaque CSS `url()` background image (read as for `text-covered`), or an opaque background `img` (class `background` or `_bgr` in the file name), each without reduced opacity. Partially covered elements, elements under translucent layers, and elements with `pointer-events: none` remain measured.
- Checks raster alpha values so transparent image margins do not count as collisions.
- Ignores uniform opaque white image padding when all four corners establish that background, while retaining differently colored foreground pixels.
- Ignores contacts of eight or fewer coincident glyph/image pixels to remove isolated raster-edge noise.
- Records the painted-pixel count and maximum alpha for image intersections. Larger contacts made only by low-opacity pixels remain findings but are labeled for conservative review.
- Records the maximum color contrast against the white background of opaque white-background images. Contacts no more than 32/255 darker than that background, such as a baked-in drop shadow, are not findings; they are recorded under `ignoredFindings` with `ignoredReason: "shadow-only"`.
- Conservatively reports the bounds overlap when image pixels cannot be inspected.

### Remote playlist images

Playlist images can be loaded from remote URLs such as S3 rather than from `http://localhost:4200/assets`. Chromium can display such an image while normal browser CORS rules prevent canvas from reading its pixels.

The temporary Puppeteer browser therefore runs with `--disable-web-security`. This is limited to the isolated analysis browser; it does not change panel-ui or the developer's normal browser. It allows the detector to inspect the actual rendered pixels of remote images.

This behavior was verified against `kp_drop_in_qr.png` in `dual-ready`. The image contains opaque white padding below its visible QR artwork. Bounds-only and alpha-only checks reported the instruction text as intersecting that padding in every language. The current corner-derived white-background check removes those false positives while regression tests retain intersections with actual foreground pixels.

Implemented scenario status and language results belong in [COVERAGE.md](COVERAGE.md). The fixture-reuse policy is in [ROADMAP_EVIDENCE.md](ROADMAP_EVIDENCE.md) ("Risk and policy for fixture reuse").

## Full-stack comparison

`src/fullstack.js` compares a synthetic scenario with the real charger services on a local stack:

```bash
node src/fullstack.js backup                                        # save retained kempower/config/#
node src/fullstack.js apply --scenario single-ready --language en   # publish the scenario's settings
npm run screenshot:full -- --scenario single-ready --language en    # real stack capture
node src/screenshot.js --scenario single-ready --language en --analyze
node src/fullstack.js compare --scenario single-ready --language en # pixel diff + diff image
node src/fullstack.js restore                                       # put the stack config back
```

The step-by-step procedure and the local stacks are in [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md) ("Concepts"); the results are in [ROADMAP_EVIDENCE.md](ROADMAP_EVIDENCE.md).

## Automated tests

Run all tests with:

```bash
npm test
```

The suite covers detector behavior, findings-file replacement, matrix filtering, and selected scenario transformations. It includes regression cases for transparent image margins, opaque white padding, painted foreground pixels, glyph gaps, single-digit raster contacts, text ink bounds, image-load failures, and unavailable pixel inspection.

Run configuration validation with:

```bash
npm run check
```

## Relationship to `panel-screenshot`

`charger-node-mono/projects/tools/panel-screenshot` is the existing recorder and replay tool from which this project reuses recorded fixtures and the established `screenShotMode=true` path. This project remains separate because it adds scenario transformation, language matrices, generic layout detection, annotated screenshots, generated findings, and synthetic-to-full-stack comparison.
