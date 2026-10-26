# Panel layout checks

This tool renders the real Kempower Angular panel with controlled MQTT input and captures 1024 x 600 screenshots for layout testing. Recorded panel-state fixtures are transformed into reproducible scenarios, so common panel states can be checked without starting the full charger stack.

The tool detects text clipping, suspicious text/image intersections, and image-loading failures. Its output is evidence for review, not an automatic product pass/fail decision.

Project documentation has three distinct roles:

- [README.md](README.md) explains how the tool works and how to run it.
- [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md) defines implementation order and validation policy.
- [COVERAGE.md](COVERAGE.md) records current tested and missing coverage.

The latest automatic results for a tested scenario are generated under `findings/<scenario>.md`.
A baseline scenario without that file has not completed a current analyzed capture. A baseline findings file is complete only when it contains a current section for all 25 configured languages. Targeted reference scenarios can declare a smaller `matrixLanguages` scope; `reference-charging` runs only in Hungarian because its reviewed visual target is Hungarian. Other scenarios use `matrixLanguages` when their step decided that fewer languages show everything (see "Language scope per step" in [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md)).

Current baseline findings are complete in all 25 languages for all 35 baseline scenarios, from a complete 876-capture rerun on 2026-10-13 (including the 18 authorization and payment scenarios). Full-stack comparison results and the next steps are in [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md).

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

`screenshot:minimal` captures `single-ready`. `screenshot:full` captures the current full-stack panel without publishing synthetic MQTT. Without `--language` it leaves the language unchanged and expects Hungarian ready text; with `--language` it selects that language through the panel menu, which requires it in the stack's `AvailableUiLanguages`. For a `switchTo` overlay scenario, `--trigger '<evsim command>'` (for example `'rfid invalid'`) publishes that command to `kempower/1/2/evsim/run` after language selection and captures the overlay as soon as it appears. Its output is `output/screenshots/full-<scenario>-<language>.png`.

## Generated artifacts

An analyzed capture writes:

```text
output/screenshots/<scenario>-<language>.png
output/screenshots/<scenario>-<language>-annotated.png   (only when there are findings)
output/reports/<scenario>-<language>.json
findings/<scenario>.md
```

The clean and annotated screenshots and detailed JSON reports are gitignored. The scenario Markdown file is source-controlled and contains one generated section per successfully analyzed language. A later capture replaces only that language section, including replacing stale findings with `No automatic findings.` It contains detector output only; human review can be recorded separately if a durable review ledger becomes useful.

A successful analyzed rerun overwrites the clean PNG for that scenario and language. It writes the annotated PNG only when there are findings and deletes any older annotated PNG otherwise; the findings Markdown then links the clean screenshot.

## Language review sheets

The detector only sees text against images. Problems that look the same in every language (an image over another image, a missing icon) and problems it was never built for (a fallback font) need a human look. To make that possible without opening every PNG:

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
6. Waits until HTTP traffic is idle (playlist images are inserted only after their download finishes), waits for images, validates scenario-specific geometry, and saves the clean screenshot. A popup scenario (`popup` field) builds and waits for the screen of its `baseState` scenario, opens the popup after the language selection, by publishing its input action with `source: "PANEL"` or by a touch on the `tap` element, and verifies that the popup's `selector` still matches after the capture. On a dual or triple base, `switchConnector` first publishes `SWITCH_CONNECTOR:<id>`, as a touch on that side does, so panel-ui shows the connector's single view. A touch waits until the `tap` element is the one under the touch point, because panel-ui blocks touch for 1 s after every input event, and is held until that block (`.screen-overlay`) is up: Chrome sends a `mousedown` when a touch ends, and on the `ChargingDetails` graph a `mousedown` that arrives before the block would focus the segment under the battery. A popup scenario with a `chargingHistory` first steps its charging session through simulated ages (every 4 simulated minutes and every segment start, each held 6 s so panel-ui's 5 s sampler records it), so the `ChargingDetails` graph has a history with power-limitation segments; after the tap it reads the sampled history from the popup component (`window.ng`, development build) and fails unless it matches the published segments. With `popup.touchSegment`, it then touches the middle of that segment's limitation bar, as a driver would, and fails unless panel-ui focused that segment, which moves the limitation label onto it. With `popup.page` (language menu only), it touches the menu's next-page button until that page shows, and fails if the page changes during the capture. With `sessionHistory` (history popup only), it publishes the entries, not retained, on all 20 ncm history slots once the popup is open, until the popup lists exactly the newest 15, and fails if the list changes during the capture. With `systemInformation` (system information popup only), it clears every retained inventory, runtime status, sysmetrics, counter, and session topic of other stations on the broker, publishes the scenario's own retained, touches the `popup.tab` button (Cabinets by default), and clears its own topics after the capture. `timezone` sets the browser time zone for scenarios that show a date. Before the capture it waits until the focused label is drawn in the current translation, because the graph's first drawing after the popup opens can use an earlier language's labels. Canvas text is checked only for clipping (`canvas-text-clipping`); its contacts with other text and images are reviewed visually. An `authorizationEvent` scenario (on the authorize-to-stop popup) publishes the sessmgr authorization event once after the language selection. Once the notice shows, it turns off the popup's screenshot-mode flag through `window.ng`, which in screenshot mode also draws the card image next to the notice, so the notice renders as on a charger. If the notice expires during the capture (4 s for a wrong card), it publishes the event again and retries. A `reservations` scenario publishes NCM's retained reservation for each listed connector before panel-ui loads, waits until panel-ui holds each one and the ready screen shows the status and every note in the capture language (on a prompt, until `app-active` has the reservation), and after the capture publishes `{}`, the message NCM uses to cancel a reservation.
7. Measures the rendered DOM, writes the JSON report, and, when there are findings, draws annotations and saves the annotated screenshot.
8. Updates only that language in the generated scenario findings file.

MQTT determines the state rendered by panel-ui. Puppeteer controls the temporary Chromium browser that displays and measures that state.

## Layout detector

The detector examines visible direct text nodes, semantic `img`/`svg` elements, thin CSS-painted lines, and opaque CSS boxes and decorative images painted over text. Reports include text, DOM locators, bounds, client and scroll sizes, overflow, typography, and each detected intersection, clipping, or overflow condition.

`text-clipping` reports text hidden by an `overflow` other than `visible` or cut by the viewport. When the browser replaces the cut-off text with an ellipsis (`text-overflow: ellipsis` and text wider than its content box, even by a fraction of a pixel), the finding has `ellipsis: true` and the Markdown says `(truncated with an ellipsis)`, as for the `Bank card` label in nine languages. `text-overflow` reports visible text ink that extends beyond its element's padding box, such as a heading that wraps below a fixed-height slot and spills onto neighboring content. Overflow of at most a quarter of the font size, typically a diacritic above a tight line box, is not a finding when the spilled ink reaches no other text or painted image pixels; it is recorded under `ignoredFindings` in the JSON report with `ignoredReason: "minor-overflow"`. A small overflow that does reach another element stays a finding and lists it in `touchedElementIds`. Larger overflows are always findings. Their `touchedElementIds` and the Markdown label (`reaches ...` or `reaches no other text or image`) only help triage. The label does not mean the area is empty, because overflow contacts skip CSS borders, dividers, and backgrounds (glyphs on a thin CSS line are reported separately as `text-line-intersection`, glyphs under an opaque CSS box in front of the text as `text-covered`), and other states or longer strings can put content there. `hiddenByElementIds` lists images painted in front of the spilled text with opaque pixels (alpha at least 200/255) at sampled points on its lines, including decorative images such as `button_bottom_right.png` that are otherwise skipped; the Markdown then says `is partly hidden behind ...`. Paint order comes from the browser hit test (`elementsFromPoint`), so text with `pointer-events: none` is never labeled hidden. Like `touchedElementIds`, this label never suppresses a finding; an overflow hidden behind an image is never ignored as minor. Each language section in `findings/<scenario>.md` ends with an `Ignored by rule` count when any candidates were ignored. Text drawn over other text is not compared directly.

`image-overlap` reports one content image painted over another where both have opaque pixels (alpha at least 200/255), such as the RFID logo animation over the VISA card in `single-auth-to-stop-emv`. Background images (class `background` or `_bgr` in the file name) and pixels under an opaque cover are skipped. Paint order comes from `elementsFromPoint`. When one image has `pointer-events: none`, the order is unknown and the Markdown says `paint order unknown`. A pair is reported only when more than eight overlapping pixels differ by more than 32 in a colour channel, so white on white is not reported. Intended layers, such as icons on toolbar buttons and animation frames on their base image, are listed in [image-overlap-allowlist.json](image-overlap-allowlist.json). Each entry has `front` and `back` file-name globs (`*` matches any characters) and a `reason`. A pair of unknown order matches an entry in either direction. Allowed pairs are recorded under `ignoredFindings` with `ignoredReason: "allowed-image-pair"`. Only which images overlap is checked, not where they overlap.

`text-line-intersection` reports text glyphs drawn on a thin CSS-painted line, such as the Bulgarian `Maintenance` heading over the vertical panel divider in `dual-unavailable`. A line is a visible, fully opaque element (not an image or SVG) whose opaque `background-color` (elements without their own text only) or one of whose opaque borders is 1 to 12 px thick and at least 30 px long. Lines are listed in the JSON report as `line` elements with their `kind` (`background` or `border-<side>`). The text is rasterized line by line, and a glyph pixel counts only when no opaque layer covers the text there and no opaque image or `background-color` element is painted between the line and the text, such as a popup panel over the divider. More than eight counted pixels make a finding. Glyphs outside the text's clip box are not counted, so a heading clipped before the divider is not reported. Text inside the line's element, such as a label and its own border, is skipped, and rounded line corners count as part of the line.

`text-covered` reports text glyphs hidden behind an opaque CSS box or decorative image painted in front of the text, such as the `CHARGERSERIAL / SAT_SERIAL` line in `popup-info` whose last letter is under the white box of the regulatory button, or the raw end-reason codes in `single-ended-error` whose line starts are under the white area of the battery's `battery_bgr.png`. A box is a visible, fully opaque element (not an image or SVG) with an opaque `background-color`, or with a single-layer `url()` background image; the image is decoded again and placed with the element's `background-size` (`auto`, lengths, percentages, `cover`, `contain`), `background-position` (lengths, percentages, `calc()` of both), `background-repeat` (`repeat`, `no-repeat`, `repeat-x`, `repeat-y`), `background-origin`, and `background-clip`. Other repeat modes, gradients, and multiple layers are not read, so such boxes never cover. The box is limited to its ancestors' `overflow` clip box. Paint order comes from `elementsFromPoint` where the text's line boxes overlap the box; when either element is missing from the hit test, such as with `pointer-events: none`, nothing is reported. The text is rasterized line by line within its clip box, and a glyph pixel counts when the box paints there: anywhere in the box for a background color, or where the background image has alpha at least 200/255, so the transparent margin and soft shadow of a button image do not count. More than eight counted pixels make a finding. A decorative image is an `img` that is not checked as an icon: class `background`, or a source containing `_bgr`, `toolbar_`, `common_button`, `button_bottom_`, or `name_bar`; its own pixels count where their alpha is at least 200/255, and only for glyphs inside the text's padding box, because glyphs outside the box are already part of a `text-overflow` finding. It counts only when the nearest component holding both the image and the text is not `app-panel` or `app-root`, so a popup such as the authorize-to-stop panel (`notif_bgr_full.png`) over the edge of another screen is not reported. Boxes are listed in the JSON report as `box` elements with their `kind` (`background-color`, `background-image`, or `image`) and, for an image, its `source`. A thin CSS line painted in front of text is reported here, because its glyph pixels are covered and so never count for `text-line-intersection`. Text inside the box's element is skipped, and content images in front of text are left to the image checks.

`canvas-text-clipping` reports text drawn on a canvas that runs past the canvas edge, past an ancestor's `overflow` clip box, or off the screen, such as a power-limitation label centred on a narrow first segment of the `ChargingDetails` graph. Canvas text is not in the DOM, so `screenshot.js` installs a recorder (`installCanvasTextRecorder` in `src/layout.js`) before panel-ui loads. It wraps `fillText` to keep each text with its ink box from `measureText` under the current transform, and starts a new list when the whole canvas is cleared. A `drawImage` copy from a canvas carries the source's texts to the target, scaled and limited to the copied area; a copy with the `copy` composite operation first empties the target's list, as panel-ui's double buffer does. Every text of a visible canvas's latest drawing is listed in the JSON report as a `canvas-text` element with its `bounds` and the `clipBounds` it can show in. A finding lists the px cut at each edge (`cut`), and the Markdown says, for example, `(14 px cut at the left)`. Clip paths (`ctx.clip()`), `strokeText`, and canvas text over other text or images are not checked.

To reduce known geometric false positives without hiding real contacts, it:

- Uses measured font ink instead of the full CSS line box, and compares single-line image contacts against rasterized glyph pixels.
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

Implemented scenario status and language results belong in [COVERAGE.md](COVERAGE.md). Fixture-reuse policy and the order for adding `triple-ready` and later main screens belong in [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md).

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

The step-by-step procedure, the local stacks, and the results are in [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md).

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
