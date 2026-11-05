# AGENTS.md

Guidance for AI coding assistants working in this repository.

## What this repo is

Layout checks for the Kempower charger panel UI. It renders the real Angular panel-ui with synthetic MQTT input, captures 1024 x 600 screenshots in 25 languages, and reports text clipping, overflow, text/image and text/line intersections, covered or invisible text, image/image overlaps, and image-loading failures.

| File | Role |
| --- | --- |
| [README.md](README.md) | How the tool works and how to run it |
| [MAIN_SCREEN_ROADMAP.md](MAIN_SCREEN_ROADMAP.md) | Work queue, step rules, concepts, and the **"Next-session starting point"** section. Start every session there |
| [ROADMAP_EVIDENCE.md](ROADMAP_EVIDENCE.md) | Evidence of finished steps (about 270 KB). Never read it whole: `grep -n "^#"` it and read only the section a step cites |
| [FINDINGS_INVENTORY.md](FINDINGS_INVENTORY.md) | Classified findings (D and M rows) for the panel-ui team |
| [COVERAGE.md](COVERAGE.md) | Current tested and missing coverage |
| `findings/<scenario>.md` | Generated detector output per language; source-controlled |
| `scenarios.json` | Scenario definitions, languages, MQTT and panel URL |
| `system-information.json` | Synthetic station data (inventory, PMC runtime status, sysmetrics, counters) for the `popup-system-information*` scenarios |

## Sibling repository

The sibling `../charger-node-mono` (override with `CHARGER_NODE_MONO_ROOT`) provides the code under test and the recorded fixtures. Do not edit it from here unless asked.

| Path in `../charger-node-mono` | Used for |
| --- | --- |
| `projects/services/panel` | panel-ui source; started by `npm run analyze:matrix` or `npm run panel:start` |
| `projects/services/sessmgr` | Which session fields sessmgr really publishes for each state |
| `projects/tools/panel-screenshot/recordedStates` | Recorded fixtures (`dual_ready.json`, `dual_charging.json`, `triple_ready.json`) |
| `projects/tools/evsim`, `projects/tools/ocpp-backend-simulator` | Full-stack reproduction of states |

Local full-stack start scripts live in `~/Documents/Documentation/Kempower/charger_applications/general_start_scripts/` (see "Local full stacks" in the roadmap).

## Commands

```bash
npm test                                                  # node --test, all unit tests
npm run check                                             # validate scenarios.json
node src/index.js --scenario <name>                       # dry run of the MQTT publications
npm run analyze:matrix -- --scenario <name>               # all 25 languages; starts panel-ui if needed
npm run analyze:matrix -- --scenario <name> --language en # one capture
node src/screenshot.js --scenario <name> --language <code> --analyze  # needs panel-ui already running
npm run review:sheets                                     # per-scenario language review sheets from existing captures
```

The MQTT broker in `scenarios.json` (`localhost:1883`) must be running. Captures overwrite retained `kempower/config/*` topics on the broker; use `node src/fullstack.js backup`/`restore` around work on a running local stack.

Long runs (a matrix of more than a few captures): start them in the background with the log redirected to `output/`, then end the turn. The runtime notifies you when the command finishes. Do not poll with `sleep`, `read_bash` delays, or log checks: every wake-up after more than 5 minutes resends the whole conversation uncached, which cost about 78% of the Q23b session.

## Code layout

| File | Purpose |
| --- | --- |
| `src/scenario.js` | Builds MQTT publications from a fixture and a scenario. New scenario names must be added to `FIXTURE_FILES`, except scenarios with a `baseState` (popups and variants such as `single-charging-limit-*`), which reuse the fixture and state of their base scenario. A connector's `session` object (on the scenario when it has no `connectors`) is merged last into its sessmgr session; `null` removes a field. A connector with `chargingEnded: true` and a `chargingPowerKw` gets the ended session fields of `single-ended`; on a `triple-charging` base every connector with a `chargingPowerKw` charges. `factoryMode: true` sets `factoryMode` on every connector status |
| `src/screenshot.js` | One capture: publish, open panel-ui in `screenShotMode=true`, select language, capture, analyze. Two-phase `switchTo` scenarios switch the state after language selection; `popup` scenarios open their popup after language selection, after stepping through their `chargingHistory` if they have one, and after a `switchConnector` input on a dual or triple base; `touchSegment` then touches one graph segment of the open popup. `sessionHistory` is published while the history popup is open; `systemInformation` scenarios clear other stations' retained data before the capture and their own after it. `authorizationEvent` scenarios publish their event after language selection and turn off the authorize-to-stop popup's screenshot-mode card image through `window.ng`. Countdown due times are set again at every publication (`refreshDueTimes`). `reservations` scenarios publish NCM's retained reservation, verify the rendered status and notes, and cancel it with `{}` after the capture. `initializing` scenarios publish the POST `system_state` and charger status (not retained) after language selection and set `showInitializing` and `initReason` through `window.ng`. `bootGraceMaintenance` scenarios publish the unavailable charger status the same way and set `showMaintenance` and `initReason`. `chooseSide` scenarios publish sessmgr's `choose_side/show` request (not retained) after language selection. `simpleNotice` scenarios publish sessmgr's card-read `authorizationevent` after language selection and hold the simple notice that panel-ui hides at once (M8) through `window.ng`. `displayMessage` scenarios publish NCM's retained `displayMessage` list after language selection, optionally close the modal (`then: close`) and reopen it for the reauthorization notice (`then: reopen`), and restore `{"messages":[]}` after the capture. `expectedTranslations` are verified in the capture language before a static capture. `customerImages` scenarios answer the playlist's placeholder `cloudUrl`s through request interception and verify `expectedCustomerImages` before a static or popup capture. With `--analyze`, a second screenshot with every text transparent goes to the detector with the first. Installs the canvas text recorder before panel-ui loads |
| `src/customer-images.js` | Placeholder customer images: playlist items for a scenario's `customerImages` and the generated opaque SVG served for their `cloudUrl` |
| `src/layout.js` | Detector (`measureLayout`), canvas text recorder (`installCanvasTextRecorder`), text hiding for the second capture of `text-invisible` (`setTextHidden`), and annotations; runs inside the browser |
| `src/findings.js` | Updates one language section of `findings/<scenario>.md` |
| `src/matrix.js` | Runs scenario x language combinations sequentially |
| `src/fullstack.js` | Backup, apply, compare, and restore against a real local stack; the backup covers `kempower/config/#`, inventory, and PMC runtime status. Do not run the `popup-system-information*` scenarios against a running stack: they clear its retained sessions and sysmetrics. The same applies to the `*-reserved` scenarios: a running NCM acts on their reservations |
| `src/review.js` | Language review sheets: regions that differ from `en`, cropped from every language, in `output/review/` |

## Conventions

- Node.js ES modules, no build step, no dependencies besides Puppeteer. 4-space indent, single quotes, semicolons.
- Documentation in English, tables first, then explanatory text.
- At the end of a step, follow the work-queue rules in the roadmap: append the step's evidence section (decisions, experiment results, findings) to ROADMAP_EVIDENCE.md, add new findings to FINDINGS_INVENTORY.md, remove the step's row, and replace the "Next-session starting point" table. Keep the roadmap short; never append history to it.
- Keep context small: everything read stays in every later request of the session. Grep for the function or section first and read only that range; do not read whole `src/` files, `scenarios.json`, or the evidence archive.
- Decide each step's languages (`en` only, a few, or all 25) from what the step adds, and record the reason; when unsure, use all 25. See "Language scope per step" in the roadmap.
- Commit messages: plain descriptive title without a conventional-commit prefix or Jira ID, for example `Authorization step 5b: two-phase capture for auth-steps overlays`, with an optional short body.
