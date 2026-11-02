import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { customerImageResponse, customerImageUrl } from './customer-images.js';
import { updateScenarioFindings } from './findings.js';
import { drawLayoutAnnotations, installCanvasTextRecorder, measureLayout, setTextHidden } from './layout.js';
import { publishMessage, readRetainedMessages } from './mqtt.js';
import { chargingHistoryTimeline, createScenarioPublications, refreshDueTimes, SYSTEM_INFORMATION_TOPIC_FILTERS } from './scenario.js';

const projectDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultRepositoryRoot = '/home/jose/development/kempower/charger-node-mono';
const findingsDirectory = path.join(projectDirectory, 'findings');
const screenshotDirectory = path.join(projectDirectory, 'output', 'screenshots');
const reportDirectory = path.join(projectDirectory, 'output', 'reports');
const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
const allowedImagePairs = JSON.parse(await readFile(path.join(projectDirectory, 'image-overlap-allowlist.json'), 'utf8'));
const scenarioIndex = process.argv.indexOf('--scenario');
const languageIndex = process.argv.indexOf('--language');
const triggerIndex = process.argv.indexOf('--trigger');
const scenarioName = scenarioIndex === -1 ? 'single-ready' : process.argv[scenarioIndex + 1];
const scenario = configuration.scenarios.find(({ name }) => name === scenarioName);
const captureOnly = process.argv.includes('--capture-only');
const analyze = process.argv.includes('--analyze');
const language = languageIndex === -1 ? 'hu' : process.argv[languageIndex + 1];
const triggerTopicIndex = process.argv.indexOf('--trigger-topic');
const evsimTrigger = triggerIndex === -1 ? undefined : process.argv[triggerIndex + 1];
// With --trigger-topic, --trigger is published to that topic as it is instead of as an evsim command.
const triggerTopic = triggerTopicIndex === -1 ? undefined : process.argv[triggerTopicIndex + 1];
const evsimTopic = 'kempower/1/2/evsim/run';
const popupInputTopic = 'kempower/1/0/input/event';
const selectsLanguage = !captureOnly || languageIndex !== -1;
const panelUrl = new URL(configuration.panelUrl);
const repositoryRoot = process.env.CHARGER_NODE_MONO_ROOT || defaultRepositoryRoot;

if (!captureOnly) {
    panelUrl.searchParams.set('screenShotMode', 'true');
    if (scenario?.forcedPage) {
        panelUrl.searchParams.set('forcedPage', scenario.forcedPage);
    }
    if (scenario?.satelliteProductCode) {
        panelUrl.searchParams.set('satProductCode', scenario.satelliteProductCode);
    }
}

if (!scenario) {
    throw new Error(`scenario not found: ${scenarioName}`);
}
if (!language || !configuration.languages.includes(language)) {
    throw new Error(`language is not configured: ${language || '(missing)'}`);
}
if (evsimTrigger && (!captureOnly || !scenario.switchTo)) {
    throw new Error('--trigger needs --capture-only and a scenario with switchTo');
}
if (triggerTopic && !evsimTrigger) {
    throw new Error('--trigger-topic needs --trigger');
}
// The screen the scenario starts on: a popup scenario waits for its base scenario first.
const screenName = scenario.baseState || scenario.name;

const publications = captureOnly
    ? []
    : await createScenarioPublications({
          language,
          repositoryRoot,
          scenario,
      });
const retainedPublications = publications.filter(({ retain }) => retain);
const clearedAfterCapture = retainedPublications.filter(({ clearAfterCapture }) => clearAfterCapture);
const initialTransientPublications = publications.filter(({ retain, phase }) => !retain && !phase);
const switchedPublications = publications.filter(({ phase }) => phase === 'switched');
const switchedTopics = new Set(switchedPublications.map(({ topic }) => topic));
const historyPublications = publications.filter(({ phase }) => phase === 'history');
const sessionHistoryPublications = publications.filter(({ phase }) => phase === 'sessionHistory');
const authorizationEventPublications = publications.filter(({ phase }) => phase === 'authorizationEvent');
const initializingPublications = publications.filter(({ phase }) => phase === 'initializing');
const bootGraceMaintenancePublications = publications.filter(({ phase }) => phase === 'bootGraceMaintenance');
const chooseSidePublications = publications.filter(({ phase }) => phase === 'chooseSide');
const simpleNoticePublications = publications.filter(({ phase }) => phase === 'simpleNotice');
const displayMessagePublications = publications.filter(({ phase }) => phase === 'displayMessage');
// log-box.component.ts shows the newest 15 entries, sorted by chargingStartTime as charger-state.ts does.
const HISTORY_LOG_ROWS = 15;
const expectedHistorySessionIds = (scenario?.sessionHistory ?? [])
    .toSorted((a, b) => -a.chargingStartTime.localeCompare(b.chargingStartTime))
    .slice(0, HISTORY_LOG_ROWS)
    .map(({ sessionId }) => sessionId);
let transientPublications = initialTransientPublications;
// Panel-ui samples the session every 5 s, so every history step is held long enough for at least one sample.
const HISTORY_STEP_HOLD_MILLISECONDS = 6_000;

const AUTH_STEPS_OVERLAYS = {
    Authenticated: '.authenticated',
    CheckingEV: '.checking-ev',
    CheckingTag: '.checking-tag',
    InvalidAuth: '.invalid-auth',
    ReadingTag: '.reading-tag',
};
const switchesState = switchedPublications.length > 0;
const overlaySelector = scenario.switchTo
    ? `app-auth-steps .auth-outer-container:not(.hidden) ${AUTH_STEPS_OVERLAYS[scenario.switchTo.overlay]}:not(.hidden)`
    : undefined;
if (scenario.switchTo && !AUTH_STEPS_OVERLAYS[scenario.switchTo.overlay]) {
    throw new Error(`${scenario.name}: unknown switchTo.overlay ${scenario.switchTo.overlay}`);
}
// The notice please-auth.component.html shows for each authorization event; the heading is shown only while stopping.
const AUTHORIZATION_EVENT_NOTICES = {
    WrongAuthorizationToken: "img[src$='notif_image_user_invalid.png']",
    AuthorizationRefreshed: ".please-auth-container:has(.text-instructions.hidden) img[src$='notif_image_user_ok.png']",
    AuthorizedAndStopping: ".please-auth-container:has(.text-instructions:not(.hidden)) img[src$='notif_image_user_ok.png']",
};
const noticeSelector = scenario.authorizationEvent
    ? `app-please-auth:not(.hidden) ${AUTHORIZATION_EVENT_NOTICES[scenario.authorizationEvent]}`
    : undefined;

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const TOUCH_HOLD_MILLISECONDS = 100;

// Chrome sends compatibility mouse events at the release. A touch that opens a popup is released only once panel-ui's touch
// block (.screen-overlay, raised when its own input event comes back over MQTT) is up; otherwise the mousedown reaches the
// popup, and on the ChargingDetails graph it focuses the segment under the finger.
async function touch(page, x, y, { untilTouchBlock = false } = {}) {
    await page.touchscreen.touchStart(x, y);
    await delay(TOUCH_HOLD_MILLISECONDS);
    if (untilTouchBlock) {
        await page.waitForSelector('.screen-overlay', { timeout: 1_000 }).catch(() => {
            console.warn('No touch block within 1 s of the popup touch');
        });
    }
    await page.touchscreen.touchEnd();
}

async function verifyPanelIsAvailable() {
    try {
        const response = await fetch(panelUrl, { signal: AbortSignal.timeout(3_000) });
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
    } catch (error) {
        throw new Error(
            `panel-ui is not available at ${configuration.panelUrl} (${error.message}). ` +
                `Start it with: cd ${path.join(repositoryRoot, 'projects/services/panel')} && npm start`
        );
    }
}

function publishTransientMessages() {
    for (const publication of transientPublications) {
        publishMessage({ ...configuration.mqtt, ...refreshDueTimes(publication) });
    }
}

async function waitForScenario(page) {
    for (let attempt = 0; attempt < 30; attempt += 1) {
        if (!captureOnly) {
            publishTransientMessages();
        }

        await delay(500);
        const scenarioIsVisible = await page.evaluate(({ name, expectedProgressStep, expectedSelector, expectedVisibleText = [] }) => {
            if (name === 'single-ready' && !expectedSelector) {
                return document.querySelector('#kp-logoScreen')?.classList.contains('app-ready');
            }
            const selector = expectedSelector || (name.startsWith('dual-')
                ? name === 'dual-ready'
                    ? 'app-dual-ready'
                    : 'app-dual-charging'
                : name.startsWith('triple-')
                  ? 'app-triple-panel'
                  : 'app-charging');
            return [...document.querySelectorAll(selector)].some((element) => {
                const isVisible = !element.classList.contains('hidden');
                const progressStepIsVisible = !expectedProgressStep || [...element.querySelectorAll('app-charging-progress img')].some(
                    (image) => image.src.endsWith(`progress_step_0${expectedProgressStep}.png`) && !image.classList.contains('hidden')
                );
                return isVisible && progressStepIsVisible && expectedVisibleText.every((text) => element.innerText.includes(text));
            });
        }, captureOnly ? { ...scenario, name: screenName, expectedVisibleText: [] } : { ...scenario, name: screenName });
        if (scenarioIsVisible) {
            return;
        }
    }

    const renderedText = await page.evaluate(() => document.body.innerText.trim());
    throw new Error(`${scenario.name} did not render. Current text: ${JSON.stringify(renderedText.slice(0, 500))}`);
}

function waitForVisibleHungarian(page) {
    return page.waitForFunction(
        (name) => {
            const panel =
                name === 'single-ready'
                    ? document.querySelector('app-single-ready')
                    : document.querySelector(name === 'dual-charging' ? 'app-dual-panel' : 'app-panel');
            return /Töltés folyamatban|Elérhető/i.test(panel?.innerText || '');
        },
        { timeout: 15_000 },
        screenName
    );
}

async function selectLanguage(page) {
    const nativeName = configuration.languageNativeNames?.[language];
    if (!nativeName) {
        throw new Error(`language selection is not implemented: ${language}`);
    }

    await delay(1_100);
    // Touches are occasionally ignored while the panel is still settling, so retry the whole selection.
    for (let attempt = 1; ; attempt += 1) {
        try {
            const menuIsOpen = await page.evaluate(() => Boolean(document.querySelector('app-language-menu.open')));
            if (!menuIsOpen) {
                const languageButtonFound = await page.evaluate(() => {
                    const languageIcon = document.querySelector('app-top-buttons img.icon[src*="icon_language.png"]');
                    const clickArea = languageIcon?.closest('.button')?.querySelector('.click-area');
                    clickArea?.dispatchEvent(new Event('touchstart', { bubbles: true }));
                    return Boolean(clickArea);
                });
                if (!languageButtonFound) {
                    return;
                }
                await page.waitForSelector('app-language-menu.open', { timeout: 5_000 });
            }
            await delay(300);
            const languageNames = await page.evaluate((name) => {
                const elements = [...document.querySelectorAll('.language-with-text')];
                const option = elements.find((element) => element.textContent.trim() === name);
                option?.dispatchEvent(new Event('touchstart', { bubbles: true }));
                return elements.map((element) => element.textContent.trim());
            }, nativeName);
            if (!languageNames.includes(nativeName)) {
                throw new Error(`${nativeName} language option was not found. Available options: ${languageNames.join(', ')}`);
            }
            await page.waitForFunction(() => !document.querySelector('app-language-menu.open'), { timeout: 5_000 });
            return;
        } catch (error) {
            if (attempt === 3 || error.message.includes('language option was not found')) {
                throw error;
            }
            console.warn(`Language selection failed (attempt ${attempt}): ${error.message}; retrying`);
        }
    }
}

async function validateScenarioLayout(page) {
    if (scenario.expectedProgressStep) {
        console.log(`Preparing progress step verified: ${scenario.expectedProgressStep}`);
    }
    if (scenario.expectedClock !== undefined) {
        const clock = await page.$eval('app-active:not(.hidden) app-timeout-clock', (element) => element.textContent.trim());
        if (clock !== scenario.expectedClock) {
            throw new Error(`expected the countdown ${JSON.stringify(scenario.expectedClock)}, rendered ${JSON.stringify(clock)}`);
        }
        console.log(`Countdown verified: ${JSON.stringify(clock)}`);
    }
    if (!scenario.expectedQrSize) {
        return;
    }

    const qrBounds = await page.evaluate(() => {
        const bounds = document.querySelector('app-charging app-mobile-link svg')?.getBoundingClientRect();
        return bounds ? { height: Math.round(bounds.height), width: Math.round(bounds.width) } : undefined;
    });
    const expectedSize = scenario.expectedQrSize;
    if (!qrBounds || qrBounds.width !== expectedSize || qrBounds.height !== expectedSize) {
        throw new Error(
            `expected a ${expectedSize}x${expectedSize} QR code, rendered ${qrBounds ? `${qrBounds.width}x${qrBounds.height}` : 'none'}`
        );
    }
    console.log(`QR geometry verified: ${qrBounds.width}x${qrBounds.height}`);
}

const localizationDirectory = path.join(repositoryRoot, 'projects/services/panel/src/assets/localizations');

// Panel-ui falls back to English for a key missing in the capture language (language.service.ts setDefaultLang).
async function translate(key, parameters = {}) {
    const lookup = async (code) => {
        const translations = JSON.parse(await readFile(path.join(localizationDirectory, `${code}.json`), 'utf8'));
        return key.split('.').reduce((value, part) => value?.[part], translations)?.text;
    };
    const text = (await lookup(language)) ?? (await lookup('en'));
    return Object.entries(parameters).reduce((result, [name, value]) => result.replaceAll(`{{${name}}}`, value), text);
}

// The status and note panel-ui shows for each reservation (updateReservation in app.component.ts): the expiry as en-GB hh:mm
// in ClockCtrlr.TimeZone, which no fixture sets, so UTC. Panel-ui translates the note asynchronously after a language change.
async function verifyReservations(page) {
    const status = await translate('states.reserved');
    const expected = await Promise.all(
        scenario.reservations.map(async ({ connectorId, expiryDateTime, id }) => {
            const until = new Date(expiryDateTime).toLocaleTimeString(['en-GB'], { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
            return { connectorId, id, note: await translate('instructions.reservation_text', { reservationId: `${id}`, until }) };
        })
    );
    // A prompt shows no reservation text; the reservation only removes the EMV method (updateInstructions in active.component.ts).
    const onReadyScreen = !scenario.authorizationRequired;
    try {
        await page.waitForFunction(
            (reservations, statusText, checkScreen) => {
                const app = window.ng?.getComponent?.(document.querySelector('app-root'));
                if (!reservations.every(({ connectorId, note }) => app?.reservations?.[connectorId]?.reservationText === note)) {
                    return false;
                }
                if (!checkScreen) {
                    return window.ng.getComponent(document.querySelector('app-active'))?.reservation?.id === reservations[0].id;
                }
                const visible = (selector) =>
                    [...document.querySelectorAll(selector)].filter((element) => element.checkVisibility({ visibilityProperty: true }));
                const normalize = (text) => text.replace(/\s+/g, ' ').trim();
                const statuses = visible('.status.reserved').map(({ textContent }) => normalize(textContent));
                const notes = visible('.reservationNote app-supplementary-note').map(({ innerText }) => normalize(innerText));
                // The triple middle hides its status, reserved or not, unless ShowConnectorNameAsBig (triple-ready-middle.component.html).
                return (
                    statuses.length > 0 &&
                    statuses.every((text) => text === normalize(statusText)) &&
                    notes.length === reservations.length &&
                    reservations.every(({ note }) => notes.includes(normalize(note)))
                );
            },
            { timeout: 5_000 },
            expected,
            status,
            onReadyScreen
        );
    } catch {
        const actual = await page.evaluate(() => {
            const app = window.ng?.getComponent?.(document.querySelector('app-root'));
            const shown = (selector) =>
                [...document.querySelectorAll(selector)]
                    .filter((element) => element.checkVisibility({ visibilityProperty: true }))
                    .map(({ innerText }) => innerText);
            return {
                reservations: app && Object.fromEntries(Object.entries(app.reservations ?? {}).map(([id, { reservationText }]) => [id, reservationText])),
                statuses: shown('.status'),
                notes: shown('.supplementary-note'),
            };
        });
        throw new Error(
            `the reservations were not rendered as expected: ${JSON.stringify(expected)}, panel-ui shows ${JSON.stringify(actual)}; ` +
                'panel-ui must be the development build (window.ng)'
        );
    }
    console.log(
        onReadyScreen
            ? `Reservations verified: ${expected.length} ${expected.length === 1 ? 'note' : 'notes'}, status ${JSON.stringify(status)}, ${expected.map(({ note }) => JSON.stringify(note)).join(', ')}`
            : `Reservation ${expected[0].id} verified on the prompt`
    );
}

// Each expected element shows its key in the capture language; panel-ui translates asynchronously after a language change.
async function verifyTranslations(page) {
    const expected = await Promise.all(scenario.expectedTranslations.map(async ({ selector, key }) => ({ selector, text: await translate(key) })));
    const normalize = (text) => text.replace(/\s+/g, ' ').trim();
    try {
        await page.waitForFunction(
            (entries) =>
                entries.every(({ selector, text }) =>
                    [...document.querySelectorAll(selector)].some(
                        (element) =>
                            element.checkVisibility({ visibilityProperty: true }) &&
                            element.textContent.replace(/\s+/g, ' ').trim() === text.replace(/\s+/g, ' ').trim()
                    )
                ),
            { timeout: 5_000 },
            expected
        );
    } catch {
        const actual = await page.evaluate(
            (selectors) => selectors.map((selector) => [...document.querySelectorAll(selector)].map(({ textContent }) => textContent.trim())),
            expected.map(({ selector }) => selector)
        );
        throw new Error(`expected ${JSON.stringify(expected)}, rendered ${JSON.stringify(actual)}`);
    }
    console.log(`Translations verified: ${expected.map(({ text }) => JSON.stringify(normalize(text))).join(', ')}`);
}

// The app subscribed first, so its readiness branch has run before this subscriber sees the status.
async function recordChargerState(page) {
    const subscribed = await page.evaluate(() => {
        const app = window.ng?.getComponent?.(document.querySelector('app-root'));
        app?.chargerStateService.state$.subscribe((state) => {
            window.panelLayoutCheckChargerState = state;
        });
        return Boolean(app);
    });
    if (!subscribed) {
        throw new Error('the app component is not reachable; panel-ui must be the development build (window.ng)');
    }
}

// Panel-ui returns before its initializing branch in screenshot mode (app.component.ts), so this publishes the POST charger
// status, which moves panel-ui off its "all good" branch, and then makes that branch's assignments through window.ng.
async function captureInitializing(page) {
    const { step, steps } = scenario.initializing;
    const percentage = (step / steps) * 100;
    const progressText = `${Math.round(percentage)} %`;
    const initReason = 'POWER_ON_SELF_TEST';
    await recordChargerState(page);
    for (const publication of initializingPublications) {
        publishMessage({ ...configuration.mqtt, ...publication });
    }
    await page.waitForFunction(
        (expectedPercentage) => {
            const app = window.ng.getComponent(document.querySelector('app-root'));
            return (
                window.panelLayoutCheckChargerState?.isInitializing === true &&
                app.chargerStateService.powerOnSelfTestProgressPercentage$.value === expectedPercentage
            );
        },
        { timeout: 5_000 },
        percentage
    );
    await page.evaluate((reason) => {
        const app = window.ng.getComponent(document.querySelector('app-root'));
        app.showInitializing = true;
        app.initReason$.next(reason);
        window.ng.applyChanges(app);
    }, initReason);
    const isShown = () =>
        page.evaluate(
            ({ text, reason }) =>
                Boolean(document.querySelector('.maintenance .kempower-logo')) &&
                document.querySelector('.post-progress .p')?.textContent.trim() === text &&
                document.querySelector('.initReason')?.textContent.trim() === reason,
            { text: progressText, reason: initReason }
        );
    if (!(await isShown())) {
        throw new Error(`the initializing screen with ${JSON.stringify(progressText)} and ${initReason} did not render`);
    }
    await waitForImagesToSettle(page);
    const result = await capture(page);
    if (!(await isShown())) {
        throw new Error('the initializing screen changed during the capture');
    }
    console.log(`Initializing screen verified: progress ${JSON.stringify(progressText)}, reason ${initReason}`);
    return result;
}

// Panel-ui returns before its maintenance branch in screenshot mode as well. The unavailable charger status moves it off the
// "all good" branch; window.ng then sets showMaintenance and initReason, from which panel-ui builds the reason line itself.
async function captureBootGraceMaintenance(page) {
    const publication = bootGraceMaintenancePublications[0];
    const { initReason, maintenanceReason } = publication;
    await recordChargerState(page);
    publishMessage({ ...configuration.mqtt, ...publication });
    await page.waitForFunction(
        (expected) => JSON.stringify(window.panelLayoutCheckChargerState?.connectorsUnavailableReasons) === expected,
        { timeout: 5_000 },
        JSON.stringify(JSON.parse(publication.message).connectorsUnavailableReasons)
    );
    await page.evaluate((reason) => {
        const app = window.ng.getComponent(document.querySelector('app-root'));
        app.showMaintenance = true;
        app.initReason$.next(reason);
        window.ng.applyChanges(app);
    }, initReason);
    const isShown = () =>
        page.evaluate(
            (reason) =>
                Boolean(document.querySelector('.maintenance .maintenance-wrench')) &&
                document.querySelector('.maintenance .reason-text')?.textContent.trim() === reason &&
                !document.querySelector('.initReason'),
            maintenanceReason
        );
    if (!(await isShown())) {
        const rendered = await page.evaluate(() => document.querySelector('.maintenance .reason-text')?.textContent.trim());
        throw new Error(`the maintenance reason ${JSON.stringify(maintenanceReason)} did not render; rendered ${JSON.stringify(rendered)}`);
    }
    await waitForImagesToSettle(page);
    const result = await capture(page);
    if (!(await isShown())) {
        throw new Error('the boot-grace maintenance screen changed during the capture');
    }
    console.log(`Boot-grace maintenance verified: initReason ${initReason}, reason line ${JSON.stringify(maintenanceReason)}`);
    return result;
}

async function showChooseSide(page) {
    for (const publication of chooseSidePublications) {
        publishMessage({ ...configuration.mqtt, ...publication });
    }
    await page.waitForSelector('.choose-charging-side:not(.hidden)', { visible: true, timeout: 5_000 });
    console.log('Choose-side screen shown');
}

// Panel-ui hides a simple notice in the same task that shows it (M8: its switchMap(async ...) emits the timer Observable instead
// of waiting for it). The real event still goes through panel-ui's filter and text choice; window.ng only makes
// authSimpleNotice ignore the { visible: false } that follows, which panel-ui would assign 5 or 10 s later without the bug.
async function captureSimpleNotice(page) {
    const { event, text: key } = scenario.simpleNotice;
    const text = await translate(key);
    const held = await page.evaluate(() => {
        const app = window.ng?.getComponent?.(document.querySelector('app-root'));
        if (!app) {
            return false;
        }
        let notice = app.authSimpleNotice;
        window.panelLayoutCheckHiddenNotices = [];
        Object.defineProperty(app, 'authSimpleNotice', {
            configurable: true,
            enumerable: true,
            get: () => notice,
            set: (value) => {
                if (notice?.visible && value?.visible === false) {
                    window.panelLayoutCheckHiddenNotices.push(performance.now() - window.panelLayoutCheckNoticeShownAt);
                    return;
                }
                notice = value;
                if (value?.visible) {
                    window.panelLayoutCheckNoticeShownAt = performance.now();
                }
            },
        });
        return true;
    });
    if (!held) {
        throw new Error('the app component is not reachable; panel-ui must be the development build (window.ng)');
    }
    for (const publication of simpleNoticePublications) {
        publishMessage({ ...configuration.mqtt, ...publication });
    }
    await page.waitForFunction(() => window.panelLayoutCheckNoticeShownAt !== undefined, { timeout: 5_000 });
    const shown = await page.evaluate(() => {
        const app = window.ng.getComponent(document.querySelector('app-root'));
        window.ng.applyChanges(app);
        return app.authSimpleNotice;
    });
    if (shown.type !== event || shown.text !== key) {
        throw new Error(`panel-ui chose ${JSON.stringify(shown)} for ${event}, expected ${key}`);
    }
    const isShown = () =>
        page.evaluate(
            (expected) =>
                [...document.querySelectorAll('app-simple-notification .simple-notification-text')].some(
                    (element) =>
                        element.checkVisibility({ visibilityProperty: true }) &&
                        element.textContent.replace(/\s+/g, ' ').trim() === expected.replace(/\s+/g, ' ').trim()
                ),
            text
        );
    if (!(await isShown())) {
        throw new Error(`the simple notice ${JSON.stringify(text)} did not render`);
    }
    await waitForImagesToSettle(page);
    const result = await capture(page);
    if (!(await isShown())) {
        throw new Error('the simple notice disappeared during the capture');
    }
    const hidden = await page.evaluate(() => window.panelLayoutCheckHiddenNotices);
    console.log(
        `Simple notice verified: ${event} shows ${key} ${JSON.stringify(text)}; panel-ui tried to hide it ${
            hidden.length > 0 ? `${hidden.length} time(s), first after ${hidden[0].toFixed(1)} ms` : 'never'
        }`
    );
    return result;
}

// Every expected position shows its placeholder; every other configured position is not shown.
async function verifyCustomerImages(page) {
    const positions = Object.keys(scenario.customerImages);
    const urls = Object.fromEntries(positions.map((position) => [position, customerImageUrl(position, scenario.customerImages[position])]));
    const expected = scenario.expectedCustomerImages;
    const shown = () =>
        page.evaluate(
            (entries) =>
                entries
                    .filter(([, url]) =>
                        [...document.images].some(
                            (image) =>
                                image.getAttribute('src') === url &&
                                image.complete &&
                                image.naturalWidth > 0 &&
                                image.checkVisibility({ visibilityProperty: true, opacityProperty: true })
                        )
                    )
                    .map(([position]) => position),
            Object.entries(urls)
        );
    const matches = (actual) => actual.length === expected.length && expected.every((position) => actual.includes(position));
    let actual = await shown();
    // Panel-ui inserts an image only after its download, and the prompt updates its instructions with a 1 s audit time.
    for (let attempt = 0; !matches(actual) && attempt < 20; attempt += 1) {
        await delay(250);
        actual = await shown();
    }
    if (!matches(actual)) {
        throw new Error(`expected customer images ${JSON.stringify(expected)}, shown ${JSON.stringify(actual)}`);
    }
    console.log(`Customer images verified: shown ${JSON.stringify(actual)} of ${JSON.stringify(positions)}`);
}

async function waitForImagesToSettle(page) {
    try {
        await page.waitForFunction(() => [...document.images].every((image) => image.complete), { timeout: 5_000 });
    } catch {
        console.warn('Some images did not settle before layout analysis; they will be reported as asset-loading failures.');
    }
}

// The same frame with every text transparent: `text-invisible` compares it with the capture.
async function captureWithoutText(page, clip) {
    await page.evaluate(setTextHidden, true);
    try {
        return await page.screenshot({ clip });
    } finally {
        await page.evaluate(setTextHidden, false);
    }
}

async function capture(page) {
    const clip = { x: 0, y: 0, ...configuration.viewport };
    const screenshot = await page.screenshot({ clip });
    if (!analyze) {
        return { screenshot };
    }
    const textlessScreenshot = await captureWithoutText(page, clip);
    const measurement = await page.evaluate(measureLayout, {
        allowedImagePairs,
        screenshot: `data:image/png;base64,${Buffer.from(screenshot).toString('base64')}`,
        textlessScreenshot: `data:image/png;base64,${Buffer.from(textlessScreenshot).toString('base64')}`,
    });
    let annotatedScreenshot;
    if (measurement.findings.length > 0) {
        await page.evaluate(drawLayoutAnnotations, measurement.findings);
        annotatedScreenshot = await page.screenshot({ clip });
        await page.evaluate(() => document.getElementById('panel-layout-check-annotations')?.remove());
    }
    return { screenshot, measurement, annotatedScreenshot };
}

function switchTransientPublications(publicationsToUse) {
    transientPublications = publicationsToUse;
    publishTransientMessages();
}

// Auth-steps reacts only to a state change and hides most overlays after 2 s, so capture right after the switch.
async function captureSwitchedOverlay(page) {
    const switchedTransientPublications = [
        ...initialTransientPublications.filter(({ topic }) => !switchedTopics.has(topic)),
        ...switchedPublications,
    ];
    const { overlay } = scenario.switchTo;

    for (let attempt = 1; ; attempt += 1) {
        switchTransientPublications(switchedTransientPublications);
        await page.waitForSelector(overlaySelector, { timeout: 5_000 });
        const overlayVisibleAt = Date.now();
        await waitForImagesToSettle(page);
        await validateScenarioLayout(page);
        const result = await capture(page);
        const elapsed = Date.now() - overlayVisibleAt;
        if (await page.$(overlaySelector)) {
            console.log(`${overlay} overlay verified visible for the whole capture (${elapsed} ms)`);
            return result;
        }
        if (attempt === 3) {
            throw new Error(`${overlay} overlay disappeared during the capture in 3 attempts (last ${elapsed} ms)`);
        }
        console.warn(`${overlay} overlay disappeared during the capture (attempt ${attempt}, ${elapsed} ms); retrying`);
        switchTransientPublications(initialTransientPublications);
        await page.waitForSelector(overlaySelector, { hidden: true, timeout: 35_000 });
    }
}

// With forcedPage=authToStop, please-auth.component.html also draws the .reading-tag card image next to a notice, a row wider
// than the popup that spills onto the charging page. On a charger a notice replaces that image, so the flag that adds it is
// turned off once the notice is shown; window.ng exists in the development build that npm start serves.
async function renderNoticeAsOnCharger(page) {
    const rendered = await page.evaluate(() => {
        const component = window.ng?.getComponent?.(document.querySelector('app-please-auth'));
        if (!component) {
            return false;
        }
        component.screenShotMode = false;
        window.ng.applyChanges(component);
        return true;
    });
    if (!rendered) {
        throw new Error('the authorize-to-stop popup is not reachable; panel-ui must be the development build (window.ng)');
    }
    await page.waitForSelector('app-please-auth .reading-tag', { hidden: true, timeout: 2_000 });
}

// Panel-ui hides the WrongAuthorizationToken notice after 4 s and the AuthorizationRefreshed notice at its
// authorizationValidUntil (10 s); a repeated event restarts the notice, so a capture that outlasts it is retried.
async function captureAuthorizationEvent(page) {
    for (let attempt = 1; ; attempt += 1) {
        for (const publication of authorizationEventPublications) {
            publishMessage({ ...configuration.mqtt, ...refreshDueTimes(publication) });
        }
        await page.waitForSelector(noticeSelector, { timeout: 5_000 });
        await renderNoticeAsOnCharger(page);
        const noticeVisibleAt = Date.now();
        await waitForImagesToSettle(page);
        const result = await capture(page);
        const elapsed = Date.now() - noticeVisibleAt;
        if (await page.$(noticeSelector)) {
            console.log(`${scenario.authorizationEvent} notice verified visible for the whole capture (${elapsed} ms)`);
            return result;
        }
        if (attempt === 3) {
            throw new Error(`${scenario.authorizationEvent} notice disappeared during the capture in 3 attempts (last ${elapsed} ms)`);
        }
        console.warn(`${scenario.authorizationEvent} notice disappeared during the capture (attempt ${attempt}, ${elapsed} ms); retrying`);
    }
}

const DISPLAY_MESSAGE_SELECTOR = 'app-display-message .background';
const DISPLAY_MESSAGE_BUTTON_SELECTOR = 'app-show-display-message-button .click-area';
const REAUTHORIZATION_NOTICE_KEY = 'components.auth.same_identifier_to_show_message';

// Runs in the browser.
function reauthorizationNoticeShown(expected) {
    const element = document.querySelector('app-please-auth:not(.hidden) #authToStopText');
    return element?.textContent.trim() === expected && element.checkVisibility();
}

// The message is published after the language selection, because the modal opens on arrival and covers the language button.
// 'close' touches the modal's close button and captures the top-bar button left behind; 'reopen' then touches that button,
// which on an RFID session asks for the start identifier (panel.component.ts hides that notice after 8 s, so it is retried).
async function captureDisplayMessage(page) {
    for (const publication of displayMessagePublications) {
        publishMessage({ ...configuration.mqtt, ...refreshDueTimes(publication) });
    }
    await page.waitForSelector(DISPLAY_MESSAGE_SELECTOR, { visible: true, timeout: 5_000 });
    const { messages, then } = scenario.displayMessage;
    if (!then) {
        // display-message.component.ts shows the highest id first and starts its mm:ss countdown at the first 1 s timer tick.
        const shown = messages.reduce((highest, message) => (message.id > highest.id ? message : highest));
        if (shown.endInSeconds) {
            await page.waitForSelector('app-display-message .countdown p', { visible: true, timeout: 3_000 });
        }
        await waitForImagesToSettle(page);
        return capture(page);
    }
    await touchElement(page, 'app-display-message .close-button');
    await page.waitForSelector(DISPLAY_MESSAGE_SELECTOR, { hidden: true, timeout: 5_000 });
    await page.waitForSelector(DISPLAY_MESSAGE_BUTTON_SELECTOR, { visible: true, timeout: 5_000 });
    if (then === 'close') {
        await waitForImagesToSettle(page);
        return capture(page);
    }
    const text = await translate(REAUTHORIZATION_NOTICE_KEY);
    for (let attempt = 1; ; attempt += 1) {
        await touchElement(page, DISPLAY_MESSAGE_BUTTON_SELECTOR);
        await page.waitForFunction(reauthorizationNoticeShown, { timeout: 5_000 }, text);
        const noticeVisibleAt = Date.now();
        await waitForImagesToSettle(page);
        const result = await capture(page);
        const elapsed = Date.now() - noticeVisibleAt;
        if ((await page.evaluate(reauthorizationNoticeShown, text)) && !(await page.$(DISPLAY_MESSAGE_SELECTOR))) {
            console.log(`Reauthorization notice verified visible for the whole capture (${elapsed} ms)`);
            return result;
        }
        if (attempt === 3) {
            throw new Error(`the reauthorization notice disappeared during the capture in 3 attempts (last ${elapsed} ms)`);
        }
        console.warn(`the reauthorization notice disappeared during the capture (attempt ${attempt}, ${elapsed} ms); retrying`);
        await page.waitForFunction(
            (expected) => document.querySelector('app-please-auth #authToStopText')?.textContent.trim() !== expected,
            { timeout: 10_000 },
            text
        );
    }
}

// The real stack shows the overlay once per trigger, so there is no retry.
async function captureTriggeredOverlay(page) {
    if (triggerTopic) {
        publishMessage({ ...configuration.mqtt, topic: triggerTopic, message: evsimTrigger });
        console.log(`Published to ${triggerTopic}: ${evsimTrigger}`);
    } else {
        publishMessage({ ...configuration.mqtt, topic: evsimTopic, message: JSON.stringify({ command: evsimTrigger }) });
        console.log(`Published evsim command: ${evsimTrigger}`);
    }
    await page.waitForSelector(overlaySelector, { timeout: 35_000 });
    const overlayVisibleAt = Date.now();
    await waitForImagesToSettle(page);
    const result = await capture(page);
    const elapsed = Date.now() - overlayVisibleAt;
    if (!(await page.$(overlaySelector))) {
        throw new Error(`${scenario.switchTo.overlay} overlay disappeared during the capture (${elapsed} ms)`);
    }
    console.log(`${scenario.switchTo.overlay} overlay verified visible for the whole capture (${elapsed} ms)`);
    return result;
}

// The synthetic clock: each step replaces the charging session with its state at a later simulated age.
async function playChargingHistory() {
    const historyTopics = new Set(historyPublications.map(({ topic }) => topic));
    const otherPublications = initialTransientPublications.filter(({ topic }) => !historyTopics.has(topic));
    const ages = [...new Set(historyPublications.map(({ ageSeconds }) => ageSeconds))];
    for (const ageSeconds of ages) {
        switchTransientPublications([
            ...otherPublications,
            ...historyPublications.filter((publication) => publication.ageSeconds === ageSeconds),
        ]);
        await delay(HISTORY_STEP_HOLD_MILLISECONDS);
    }
    console.log(`Charging history played: ${ages.length} steps to ${ages.at(-1) / 60} simulated minutes`);
}

// Reads the samples the popup graph is drawn from; window.ng exists in the development build that npm start serves.
async function verifyChargingHistory(page) {
    const { segments, totalSeconds } = chargingHistoryTimeline(scenario.chargingHistory);
    const details = await page.evaluate(() => {
        const element = document.querySelector('app-charging-details');
        const componentDetails = element && window.ng?.getComponent?.(element)?.details;
        return componentDetails && {
            currentSeconds: componentDetails.powerSamples.at(-1)?.x,
            powerLimitationSamples: componentDetails.powerLimitationSamples,
            focusedIndex: window.ng.getComponent(element).graph?.focusedPowerLimitationIndex,
        };
    });
    if (!details) {
        throw new Error('the popup charging details are not readable; panel-ui must be the development build (window.ng)');
    }
    // The first sample is taken at the fixture's session age, not at 0.
    const actual = {
        currentSeconds: details.currentSeconds,
        powerLimitationSamples: details.powerLimitationSamples.map(({ x, powerLimitation }, index) => ({
            x: index === 0 ? 0 : x,
            powerLimitation,
        })),
    };
    const expected = {
        currentSeconds: totalSeconds,
        powerLimitationSamples: segments
            .filter((segment, index) => index === 0 || segment.powerLimitation !== segments[index - 1].powerLimitation)
            .map(({ startSeconds, powerLimitation }) => ({ x: startSeconds, powerLimitation })),
    };
    // -1 focuses the latest segment; any other index means a touch reached the graph while the popup opened.
    if (details.focusedIndex !== -1) {
        throw new Error(`graph segment ${details.focusedIndex} was focused when the popup opened, not the latest segment`);
    }
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new Error(`charging history was not sampled as published: ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
    }
    const limitations = expected.powerLimitationSamples.map(({ x, powerLimitation }) => `${powerLimitation} from ${x / 60} min`);
    console.log(`Charging history verified: ${limitations.join(', ')}; current position ${totalSeconds / 60} min`);
}

// The graph requests its labels in every update but draws with the result of the previous one (update in
// charging-details-graph.ts), and it is not updated while the popup is closed, so the first drawing after the popup opens
// can show the labels of an earlier language. Waits until the focused label is drawn in the current translation.
async function waitForTranslatedGraphLabel(page) {
    const startedAt = Date.now();
    // Returns the expected label once it is drawn, otherwise false.
    const translatedLabel = () => {
        const keys = { Vehicle: 'vehicle_limit', Shared: 'shared_power', Charger: 'charger_max', Grid: 'grid_limit', Queue: 'queued' };
        const graph = window.ng.getComponent(document.querySelector('app-charging-details')).graph;
        const segments = graph.powerLimitationsForClickCheck;
        const focused = segments[graph.focusedPowerLimitationIndex] ?? segments.at(-1);
        const expected = graph.translations?.[keys[focused?.limitation]];
        const drawn = (globalThis.__panelLayoutCanvasText.get(graph.canvasElem) ?? []).map(({ text }) => text);
        return Boolean(expected) && drawn.includes(expected) && expected;
    };
    let label;
    try {
        label = await (await page.waitForFunction(translatedLabel, { timeout: 10_000 })).jsonValue();
    } catch {
        throw new Error('the graph label was not drawn in the current translation within 10 s');
    }
    console.log(`Graph label ${JSON.stringify(label)} drawn in the current translation after ${Date.now() - startedAt} ms`);
}

// A touch on the popup graph focuses the limitation segment under it (getCursorPosition in charging-details-graph.ts).
async function touchGraphSegment(page, segmentIndex) {
    const readGraph = (index) => {
        const graph = window.ng?.getComponent?.(document.querySelector('app-charging-details'))?.graph;
        const segment = graph?.powerLimitationsForClickCheck?.[index];
        if (!segment) {
            return { segmentCount: graph?.powerLimitationsForClickCheck?.length };
        }
        const rect = graph.canvasElem.getBoundingClientRect();
        const scale = rect.width / graph.canvasElem.width;
        return {
            focusedIndex: graph.focusedPowerLimitationIndex,
            // Inside the limitation bars, which the graph draws 13 px above offsetY and 90 px high.
            x: rect.left + ((segment.startX + segment.endX) / 2) * scale,
            y: rect.top + (graph.offsetY + 30) * scale,
        };
    };
    for (let attempt = 1; ; attempt += 1) {
        const point = await page.evaluate(readGraph, segmentIndex);
        if (point.x === undefined) {
            throw new Error(`graph segment ${segmentIndex} does not exist; the graph has ${point.segmentCount ?? 'no'} segments`);
        }
        const position = `${Math.round(point.x)}, ${Math.round(point.y)}`;
        await page.waitForFunction(
            (pointX, pointY) => document.elementFromPoint(pointX, pointY)?.localName === 'canvas',
            { timeout: 5_000 },
            point.x,
            point.y
        );
        await touch(page, point.x, point.y);
        try {
            await page.waitForFunction(
                (index) => window.ng.getComponent(document.querySelector('app-charging-details')).graph.focusedPowerLimitationIndex === index,
                { timeout: 2_000 },
                segmentIndex
            );
            console.log(`Graph segment ${segmentIndex} focused by a touch at ${position}`);
            return;
        } catch {
            const { focusedIndex } = await page.evaluate(readGraph, segmentIndex);
            const message = `a touch at ${position} focused graph segment ${focusedIndex}, not ${segmentIndex}`;
            if (attempt === 3) {
                throw new Error(`${message} in 3 attempts`);
            }
            console.warn(`${message} (attempt ${attempt}); retrying`);
        }
    }
}

function publishPanelInput(action) {
    // Panel-ui throttles TOUCHPANEL and KEYBOARD input events only, so a PANEL input is handled at once.
    publishMessage({
        ...configuration.mqtt,
        topic: popupInputTopic,
        message: JSON.stringify({ source: 'PANEL', action }),
        retain: false,
    });
}

async function openPopup(page) {
    const { action, switchConnector, tap } = scenario.popup;
    if (switchConnector !== undefined) {
        // A tap on a dual or triple side sends this input; panel-ui itself then shows that connector's single view.
        publishPanelInput(`SWITCH_CONNECTOR:${switchConnector}`);
        await page.waitForSelector(tap, { visible: true, timeout: 5_000 });
        console.log(`Switched to connector ${switchConnector}`);
    }
    if (action) {
        publishPanelInput(action);
        return;
    }
    await touchElement(page, tap, { untilTouchBlock: true });
}

async function touchElement(page, selector, options) {
    const target = await page.$(selector);
    const box = await target?.boundingBox();
    if (!box || box.width === 0 || box.height === 0) {
        throw new Error(`${scenario.name}: touch target ${selector} is not rendered`);
    }
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    // Panel-ui blocks touch for 1 s after every input event with a full-screen overlay (screen-disabler.service.ts).
    await page.waitForFunction(
        (element, pointX, pointY) => element.contains(document.elementFromPoint(pointX, pointY)),
        { timeout: 5_000 },
        target,
        x,
        y
    );
    await touch(page, x, y, options);
}

const LANGUAGE_PAGE_SELECTOR = 'app-language-menu .current-page-number';

function languageMenuPage(page) {
    return page.$eval(LANGUAGE_PAGE_SELECTOR, (element) => Number.parseInt(element.textContent, 10)).catch(() => undefined);
}

// The language menu opens on its first page of 8 languages; the next-page button shows the following 8.
async function showLanguageMenuPage(page, pageNumber) {
    for (let current = await languageMenuPage(page); current < pageNumber; current += 1) {
        await touchElement(page, 'app-language-menu .next-page');
        await page.waitForFunction(
            (selector, expected) => Number.parseInt(document.querySelector(selector)?.textContent, 10) === expected,
            { timeout: 2_000 },
            LANGUAGE_PAGE_SELECTOR,
            current + 1
        );
    }
    const shown = await languageMenuPage(page);
    if (shown !== pageNumber) {
        throw new Error(`the language menu shows page ${shown ?? '(none)'}, not page ${pageNumber}`);
    }
    console.log(`Language menu page ${pageNumber} shown`);
}

function shownHistorySessionIds(page) {
    return page.evaluate(() => {
        const logBox = document.querySelector('app-log-box');
        const rows = document.querySelectorAll('app-log-box tr.entry, app-log-box tr.entry-even').length;
        const history = logBox && window.ng.getComponent(logBox).history;
        return history?.length === rows ? history.map(({ sessionId }) => sessionId) : undefined;
    });
}

// The history popup subscribes to the history topics only while it is open. Retained entries left on the broker by a real
// stack arrive first and are replaced by the synthetic ones on the same slots, so publish until the table shows exactly those.
async function publishSessionHistory(page) {
    const expected = JSON.stringify(expectedHistorySessionIds);
    for (let attempt = 1; attempt <= 10; attempt += 1) {
        for (const publication of sessionHistoryPublications) {
            publishMessage({ ...configuration.mqtt, ...publication });
        }
        await delay(500);
        if (JSON.stringify(await shownHistorySessionIds(page)) === expected) {
            console.log(`History shows the ${expectedHistorySessionIds.length} newest synthetic entries (attempt ${attempt})`);
            return;
        }
    }
    throw new Error(`the history popup does not show the synthetic entries: ${JSON.stringify(await shownHistorySessionIds(page))}`);
}

// The system information tabs and the element that shows each tab's content once panel-ui has combined its data.
const SYSTEM_INFORMATION_TABS = {
    Cabinets: 'app-system-information app-cabinet .channel',
    Connectors: 'app-system-information .connectors tr:not(.header-row)',
    Inventory: 'app-system-information .inventory tr:not(.header-row)',
};
const SYSTEM_INFORMATION_TAB_SELECTOR = 'app-system-information .navigation .btn';

function focusedSystemInformationTab(page) {
    return page.$eval(`${SYSTEM_INFORMATION_TAB_SELECTOR}.focused-tab`, (element) => element.textContent.trim()).catch(() => undefined);
}

async function showSystemInformationTab(page, tab) {
    if ((await focusedSystemInformationTab(page)) !== tab) {
        const index = await page.$$eval(SYSTEM_INFORMATION_TAB_SELECTOR, (elements, label) =>
            elements.findIndex((element) => element.textContent.trim() === label), tab);
        await touchElement(page, `${SYSTEM_INFORMATION_TAB_SELECTOR}:nth-child(${index + 1})`);
    }
    await page.waitForSelector(SYSTEM_INFORMATION_TABS[tab], { visible: true, timeout: 5_000 });
    if ((await focusedSystemInformationTab(page)) !== tab) {
        throw new Error(`the system information popup shows ${await focusedSystemInformationTab(page)}, not ${tab}`);
    }
    console.log(`System information tab ${tab} shown`);
}

// Retained data of another station would add rows to the system information popup; the scenario's own data replaces it.
function clearForeignSystemInformation() {
    const own = new Set(clearedAfterCapture.map(({ topic }) => topic));
    const foreign = readRetainedMessages(configuration.mqtt, SYSTEM_INFORMATION_TOPIC_FILTERS).filter(({ topic }) => !own.has(topic));
    for (const { topic } of foreign) {
        publishMessage({ ...configuration.mqtt, topic, message: '', retain: true });
    }
    if (foreign.length > 0) {
        console.log(`Cleared ${foreign.length} retained system information topics of other stations`);
    }
}

// A popup is opened after the language selection, which would otherwise replace it with the language menu.
async function capturePopup(page) {
    const { selector } = scenario.popup;
    if (scenario.chargingHistory) {
        await playChargingHistory();
    }
    await openPopup(page);
    await page.waitForSelector(selector, { timeout: 5_000 });
    const popupOpenedAt = Date.now();
    if (scenario.chargingHistory) {
        await verifyChargingHistory(page);
    }
    if (sessionHistoryPublications.length > 0) {
        await publishSessionHistory(page);
    }
    if (scenario.popup.touchSegment !== undefined) {
        await touchGraphSegment(page, scenario.popup.touchSegment);
    }
    if (scenario.popup.page !== undefined) {
        await showLanguageMenuPage(page, scenario.popup.page);
    }
    if (scenario.popup.action === 'SYS_INFO') {
        await showSystemInformationTab(page, scenario.popup.tab ?? 'Cabinets');
    }
    if (scenario.chargingHistory) {
        await waitForTranslatedGraphLabel(page);
    }
    await waitForImagesToSettle(page);
    if (scenario.customerImages) {
        await verifyCustomerImages(page);
    }
    const result = await capture(page);
    const elapsed = Date.now() - popupOpenedAt;
    if (!(await page.$(selector))) {
        throw new Error(`${selector} closed during the capture (${elapsed} ms)`);
    }
    if (scenario.popup.touchSegment !== undefined) {
        const focusedIndex = await page.evaluate(
            () => window.ng.getComponent(document.querySelector('app-charging-details')).graph.focusedPowerLimitationIndex
        );
        if (focusedIndex !== scenario.popup.touchSegment) {
            throw new Error(`graph segment ${scenario.popup.touchSegment} lost its focus during the capture (now ${focusedIndex})`);
        }
    }
    if (scenario.popup.page !== undefined && (await languageMenuPage(page)) !== scenario.popup.page) {
        throw new Error(`language menu page ${scenario.popup.page} changed during the capture`);
    }
    if (
        sessionHistoryPublications.length > 0 &&
        JSON.stringify(await shownHistorySessionIds(page)) !== JSON.stringify(expectedHistorySessionIds)
    ) {
        throw new Error('the history entries changed during the capture');
    }
    if (scenario.popup.action === 'SYS_INFO' && (await focusedSystemInformationTab(page)) !== (scenario.popup.tab ?? 'Cabinets')) {
        throw new Error('the system information tab changed during the capture');
    }
    console.log(`${selector} verified open for the whole capture (${elapsed} ms)`);
    return result;
}

await verifyPanelIsAvailable();

const screenshotName = captureOnly ? `full-${scenario.name}-${language}.png` : `${scenario.name}-${language}.png`;
const outputPath = path.join(screenshotDirectory, screenshotName);
let transientPublicationInterval;
let browser;

// Everything after the first retained publication runs inside try, so the finally block clears the scenario's own data.
try {
    if (!captureOnly) {
        if (scenario.systemInformation) {
            clearForeignSystemInformation();
        }
        for (const publication of retainedPublications) {
            if (publication.phase !== 'displayMessage') {
                publishMessage({ ...configuration.mqtt, ...publication });
            }
        }
        transientPublicationInterval = setInterval(publishTransientMessages, 500);
    }

    browser = await puppeteer.launch({
        headless: true,
        args: ['--disable-web-security'],
    });
    await mkdir(screenshotDirectory, { recursive: true });
    const page = await browser.newPage();
    if (process.env.DEBUG_PANEL) {
        page.on('console', (message) => console.log(`panel: ${message.text()}`));
    }
    await page.setViewport({ ...configuration.viewport, deviceScaleFactor: 1 });
    if (scenario.timezone) {
        // Panel-ui formats dates in the browser's time zone; a fixed zone keeps the dates the same on every host.
        await page.emulateTimezone(scenario.timezone);
    }
    await page.evaluateOnNewDocument(installCanvasTextRecorder);
    if (scenario.customerImages) {
        // The playlist's cloudUrl points at a reserved domain; answer it with the generated placeholder.
        await page.setRequestInterception(true);
        page.on('request', (request) => {
            const response = customerImageResponse(request.url());
            if (response) {
                request.respond({ ...response, headers: { 'Access-Control-Allow-Origin': '*' } });
            } else {
                request.continue();
            }
        });
    }
    await page.goto(panelUrl.toString(), { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForFunction(() => document.body?.innerText.trim().length > 0, { timeout: 15_000 });

    await waitForScenario(page);
    if (selectsLanguage) {
        await selectLanguage(page);
    } else {
        await waitForVisibleHungarian(page);
    }
    // Playlist images are inserted only after their download finishes, so wait for HTTP traffic to stop.
    await page.waitForNetworkIdle({ idleTime: 1_000, timeout: 20_000 });
    await delay(1_100);
    let result;
    if (switchesState && !captureOnly) {
        result = await captureSwitchedOverlay(page);
    } else if (evsimTrigger) {
        result = await captureTriggeredOverlay(page);
    } else if (authorizationEventPublications.length > 0) {
        result = await captureAuthorizationEvent(page);
    } else if (scenario.popup && !captureOnly) {
        result = await capturePopup(page);
    } else if (initializingPublications.length > 0) {
        result = await captureInitializing(page);
    } else if (bootGraceMaintenancePublications.length > 0) {
        result = await captureBootGraceMaintenance(page);
    } else if (simpleNoticePublications.length > 0) {
        result = await captureSimpleNotice(page);
    } else if (displayMessagePublications.length > 0) {
        result = await captureDisplayMessage(page);
    } else {
        if (chooseSidePublications.length > 0) {
            await showChooseSide(page);
        }
        await waitForImagesToSettle(page);
        await validateScenarioLayout(page);
        if (scenario.customerImages && !captureOnly) {
            await verifyCustomerImages(page);
        }
        if (scenario.reservations && !captureOnly) {
            await verifyReservations(page);
        }
        if (scenario.expectedTranslations && !captureOnly) {
            await verifyTranslations(page);
        }
        result = await capture(page);
    }
    await writeFile(outputPath, result.screenshot);
    console.log(`Screenshot saved: ${outputPath}`);

    if (analyze) {
        const { measurement } = result;
        const report = {
            schemaVersion: 2,
            scenario: scenario.name,
            language,
            viewport: configuration.viewport,
            ...measurement,
        };
        const reportPath = path.join(reportDirectory, `${scenario.name}-${language}.json`);
        const annotatedPath = path.join(screenshotDirectory, `${scenario.name}-${language}-annotated.png`);
        await mkdir(reportDirectory, { recursive: true });
        await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
        if (result.annotatedScreenshot) {
            await writeFile(annotatedPath, result.annotatedScreenshot);
        } else {
            await rm(annotatedPath, { force: true });
        }
        const findingsPath = await updateScenarioFindings(report, findingsDirectory);
        console.log(`Layout report saved: ${reportPath} (${measurement.findings.length} findings)`);
        if (measurement.findings.length > 0) {
            console.log(`Annotated screenshot saved: ${annotatedPath}`);
        }
        console.log(`Findings summary updated: ${findingsPath} (${language})`);
    }
} finally {
    clearInterval(transientPublicationInterval);
    await browser?.close();
    if (!captureOnly) {
        for (const { topic, clearMessage = '' } of clearedAfterCapture) {
            publishMessage({ ...configuration.mqtt, topic, message: clearMessage, retain: true });
        }
    }
}
