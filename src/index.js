import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CUSTOMER_IMAGE_POSITIONS, parseCustomerImageSize } from './customer-images.js';
import { formatPublishCommand, publishMessage } from './mqtt.js';
import {
    AUTHORIZATION_EVENTS,
    SIMPLE_NOTICE_EVENTS,
    SIMPLE_NOTICE_TEXTS,
    COMM_NOT_READY_REASONS,
    createScenarioPublications,
    DISPLAY_MESSAGE_FORMATS,
    POWER_LIMITATIONS,
    SESSION_HISTORY_SLOTS,
    SLAC_NOTICES,
} from './scenario.js';

const DEFAULT_REPOSITORY_ROOT = '/home/jose/development/kempower/charger-node-mono';
const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectDirectory = path.resolve(scriptDirectory, '..');

function parseArguments(arguments_) {
    const configIndex = arguments_.indexOf('--config');
    const topicIndex = arguments_.indexOf('--mqtt-topic');
    const messageIndex = arguments_.indexOf('--mqtt-message');
    const scenarioIndex = arguments_.indexOf('--scenario');
    const languageIndex = arguments_.indexOf('--language');
    const configPath =
        configIndex === -1 ? path.join(projectDirectory, 'scenarios.json') : path.resolve(arguments_[configIndex + 1]);

    if (configIndex !== -1 && !arguments_[configIndex + 1]) {
        throw new Error('--config requires a file path');
    }
    if ((topicIndex === -1) !== (messageIndex === -1)) {
        throw new Error('--mqtt-topic and --mqtt-message must be used together');
    }
    if (topicIndex !== -1 && (!arguments_[topicIndex + 1] || !arguments_[messageIndex + 1])) {
        throw new Error('--mqtt-topic and --mqtt-message require values');
    }
    if (scenarioIndex !== -1 && !arguments_[scenarioIndex + 1]) {
        throw new Error('--scenario requires a scenario name');
    }
    if (languageIndex !== -1 && !arguments_[languageIndex + 1]) {
        throw new Error('--language requires a language code');
    }

    return {
        configPath,
        language: languageIndex === -1 ? 'en' : arguments_[languageIndex + 1],
        list: arguments_.includes('--list'),
        mqttMessage:
            topicIndex === -1
                ? undefined
                : {
                      topic: arguments_[topicIndex + 1],
                      message: arguments_[messageIndex + 1],
                      retain: arguments_.includes('--retain'),
                  },
        publish: arguments_.includes('--publish'),
        scenarioName: scenarioIndex === -1 ? undefined : arguments_[scenarioIndex + 1],
    };
}

function validateConfiguration(configuration) {
    if (!configuration.panelUrl || typeof configuration.panelUrl !== 'string') {
        throw new Error('panelUrl must be a non-empty string');
    }
    if (!configuration.mqtt?.host || typeof configuration.mqtt.host !== 'string') {
        throw new Error('mqtt.host must be a non-empty string');
    }
    if (!Number.isInteger(configuration.mqtt.port)) {
        throw new Error('mqtt.port must be an integer');
    }
    if (!Number.isInteger(configuration.viewport?.width) || !Number.isInteger(configuration.viewport?.height)) {
        throw new Error('viewport width and height must be integers');
    }
    if (!Array.isArray(configuration.languages) || configuration.languages.length === 0) {
        throw new Error('languages must contain at least one language code');
    }
    for (const language of configuration.languages) {
        if (!configuration.languageNativeNames?.[language]) {
            throw new Error(`native language name is not configured: ${language}`);
        }
    }
    if (!Array.isArray(configuration.scenarios) || configuration.scenarios.length === 0) {
        throw new Error('scenarios must contain at least one scenario');
    }

    const scenarioNames = new Set();
    for (const scenario of configuration.scenarios) {
        if (!scenario.name || scenarioNames.has(scenario.name)) {
            throw new Error(`scenario names must be non-empty and unique: ${scenario.name}`);
        }
        if (!Array.isArray(scenario.authorizationMethods)) {
            throw new Error(`${scenario.name}: authorizationMethods must be an array`);
        }
        if (
            scenario.matrixLanguages &&
            (!Array.isArray(scenario.matrixLanguages) ||
                scenario.matrixLanguages.length === 0 ||
                scenario.matrixLanguages.some((language) => !configuration.languages.includes(language)))
        ) {
            throw new Error(`${scenario.name}: matrixLanguages must contain configured language codes`);
        }
        if (
            scenario.switchTo &&
            (typeof scenario.switchTo.overlay !== 'string' ||
                typeof scenario.switchTo.session !== 'object' ||
                Object.keys(scenario.switchTo.session ?? {}).length === 0)
        ) {
            throw new Error(`${scenario.name}: switchTo needs an overlay name and non-empty session fields`);
        }
        if (
            scenario.baseState !== undefined &&
            !configuration.scenarios.some(({ name, baseState }) => name === scenario.baseState && !baseState)
        ) {
            throw new Error(`${scenario.name}: baseState must name a scenario without its own baseState`);
        }
        if (
            scenario.popup &&
            (typeof scenario.popup.selector !== 'string' ||
                typeof (scenario.popup.action ?? scenario.popup.tap) !== 'string' ||
                (scenario.popup.action !== undefined && scenario.popup.tap !== undefined))
        ) {
            throw new Error(`${scenario.name}: popup needs a selector and either an action or a tap selector`);
        }
        if (
            scenario.popup?.switchConnector !== undefined &&
            (!Number.isInteger(scenario.popup.switchConnector) ||
                typeof scenario.popup.tap !== 'string' ||
                !configuration.scenarios
                    .find(({ name }) => name === scenario.baseState)
                    ?.connectors?.some(({ connectorId }) => connectorId === scenario.popup.switchConnector))
        ) {
            throw new Error(`${scenario.name}: popup.switchConnector must be a connector id of a multi-connector baseState, used with a tap`);
        }
        if (scenario.chargingHistory !== undefined) {
            validateChargingHistory(scenario);
        }
        if (scenario.sessionHistory !== undefined) {
            validateSessionHistory(scenario);
        }
        if (scenario.tariff !== undefined) {
            validateTariff(scenario);
        }
        if (
            scenario.tariffCostController !== undefined &&
            (typeof scenario.tariffCostController !== 'object' || Array.isArray(scenario.tariffCostController))
        ) {
            throw new Error(`${scenario.name}: tariffCostController must be an object of TariffCostCtrlr fields`);
        }
        if (scenario.timezone !== undefined && !isTimeZone(scenario.timezone)) {
            throw new Error(`${scenario.name}: timezone must be an IANA time zone name`);
        }
        if (
            scenario.popup?.touchSegment !== undefined &&
            (!Number.isInteger(scenario.popup.touchSegment) ||
                scenario.popup.touchSegment < 0 ||
                scenario.popup.touchSegment >= (scenario.chargingHistory?.segments.length ?? 0))
        ) {
            // Segments differ in limitation, so each history segment is one graph segment.
            throw new Error(`${scenario.name}: popup.touchSegment must be the index of a chargingHistory segment`);
        }
        if (
            scenario.popup?.page !== undefined &&
            (!Number.isInteger(scenario.popup.page) ||
                scenario.popup.page < 2 ||
                scenario.popup.action !== 'LANGUAGE_MENU' ||
                !scenario.matrixLanguages)
        ) {
            // Later pages add only native language names, which are not translated, so they need no language matrix.
            throw new Error(`${scenario.name}: popup.page must be a language menu page from 2, with matrixLanguages`);
        }
        if ((scenario.popup?.action === 'SYS_INFO') !== (typeof scenario.systemInformation === 'string')) {
            // Panel-ui combines inventory, runtime status, and metrics before it renders any tab.
            throw new Error(`${scenario.name}: systemInformation names the data file of a popup with action SYS_INFO, and only of one`);
        }
        if (
            scenario.popup?.tab !== undefined &&
            (scenario.popup.action !== 'SYS_INFO' || !['Cabinets', 'Connectors', 'Inventory'].includes(scenario.popup.tab))
        ) {
            throw new Error(`${scenario.name}: popup.tab must be Cabinets, Connectors, or Inventory of the SYS_INFO popup`);
        }
        if (scenario.popup?.action === 'SYS_INFO' && !scenario.matrixLanguages) {
            throw new Error(`${scenario.name}: the system information popup is not translated, so it needs matrixLanguages`);
        }
        for (const connector of scenario.connectors ?? []) {
            if (connector.chargingEnded !== undefined && (connector.chargingEnded !== true || connector.chargingPowerKw === undefined)) {
                // The ended session is built from the connector's charging session.
                throw new Error(`${scenario.name}: connector ${connector.connectorId} chargingEnded must be true, on a connector with a chargingPowerKw`);
            }
            if (
                connector.powerLimitation !== undefined &&
                (!POWER_LIMITATIONS.includes(connector.powerLimitation) ||
                    connector.chargingPowerKw === undefined ||
                    connector.plugType === 'AC')
            ) {
                // sessmgr sets powerLimitation only on CCS and CHAdeMO sessions.
                throw new Error(
                    `${scenario.name}: connector ${connector.connectorId} powerLimitation must be one of ${POWER_LIMITATIONS.join(', ')}, on a charging DC connector`
                );
            }
        }
        if (scenario.reservations !== undefined) {
            validateReservations(scenario, configuration);
        }
        validateSessionFields(scenario);
        validateTimedState(scenario);
        validateStationState(scenario);
        scenarioNames.add(scenario.name);
    }
}

// The Q24 fields: station-wide states drawn over the whole screen, and the translated texts a capture must show.
function validateStationState(scenario) {
    const { name } = scenario;
    if (scenario.factoryMode !== undefined && scenario.factoryMode !== true) {
        throw new Error(`${name}: factoryMode must be true, or left out`);
    }
    if (scenario.initializing !== undefined) {
        const { step, steps } = scenario.initializing ?? {};
        if (!Number.isInteger(step) || !Number.isInteger(steps) || steps <= 0 || step < 0 || step > steps) {
            throw new Error(`${name}: initializing needs the POST progress as integers 0 <= step <= steps, steps > 0`);
        }
        // Panel-ui keeps its own screens under the initializing screen; screenshot.js sets it on a static capture only.
        if (scenario.baseState !== 'single-ready' || scenario.popup || scenario.switchTo || scenario.authorizationEvent || scenario.reservations) {
            throw new Error(`${name}: initializing is captured over single-ready, without popup, switchTo, authorizationEvent, or reservations`);
        }
    }
    if (scenario.bootGraceMaintenance !== undefined) {
        // Panel-ui keeps the connector-disabled overlay underneath; screenshot.js adds the boot-grace reasons on a static capture.
        if (
            scenario.bootGraceMaintenance !== true ||
            scenario.baseState !== 'single-maintenance' ||
            scenario.popup ||
            scenario.switchTo ||
            scenario.authorizationEvent ||
            scenario.reservations ||
            scenario.initializing
        ) {
            throw new Error(
                `${name}: bootGraceMaintenance must be true, over single-maintenance, without popup, switchTo, authorizationEvent, reservations, or initializing`
            );
        }
    }
    if (scenario.chooseSide !== undefined) {
        // display.service.ts shows choose-side only on a dual or triple panel with no focused connector.
        if (
            scenario.chooseSide !== true ||
            !['dual-ready', 'triple-ready'].includes(scenario.baseState) ||
            scenario.popup ||
            scenario.switchTo ||
            scenario.authorizationEvent ||
            scenario.reservations ||
            scenario.initializing ||
            scenario.bootGraceMaintenance
        ) {
            throw new Error(
                `${name}: chooseSide must be true, over dual-ready or triple-ready, without popup, switchTo, authorizationEvent, reservations, initializing, or bootGraceMaintenance`
            );
        }
    }
    validateSimpleNotice(scenario);
    validateDisplayMessage(scenario);
    for (const connector of scenario.connectors ?? [scenario]) {
        const { commNotReadyReasons } = connector;
        if (
            commNotReadyReasons !== undefined &&
            (!Array.isArray(commNotReadyReasons) ||
                commNotReadyReasons.length !== 1 ||
                !COMM_NOT_READY_REASONS.includes(commNotReadyReasons[0]))
        ) {
            // ccsSession.ts and acSession.ts publish exactly one of these.
            throw new Error(`${name}: commNotReadyReasons must be [${COMM_NOT_READY_REASONS.map((reason) => `'${reason}'`).join(' or ')}]`);
        }
    }
    if (
        scenario.expectedTranslations !== undefined &&
        (!Array.isArray(scenario.expectedTranslations) ||
            scenario.expectedTranslations.length === 0 ||
            scenario.expectedTranslations.some(({ selector, key } = {}) => typeof selector !== 'string' || typeof key !== 'string'))
    ) {
        throw new Error(`${name}: expectedTranslations must be a non-empty array of { selector, key }`);
    }
    if (
        scenario.expectedTranslations &&
        (scenario.popup || scenario.switchTo || scenario.authorizationEvent || scenario.initializing || scenario.bootGraceMaintenance)
    ) {
        throw new Error(`${name}: expectedTranslations are verified on a static capture only`);
    }
    validateCustomerImages(scenario);
}

// Q32: sessmgr sends AuthorizationReadingCard only while authorization is enabled and AuthorizationNotEnabled only while it is
// not; panel-ui picks the text from the event and its own state, and screenshot.js verifies that choice against text.
function validateSimpleNotice(scenario) {
    const { simpleNotice, name } = scenario;
    if (simpleNotice === undefined) {
        return;
    }
    const { event, text } = simpleNotice ?? {};
    const rfidEnabled = scenario.authorizationMethods.some((method) => method.toLowerCase() === 'rfid');
    if (
        !SIMPLE_NOTICE_EVENTS.includes(event) ||
        !SIMPLE_NOTICE_TEXTS.includes(text) ||
        (event === 'AuthorizationReadingCard' && !rfidEnabled) ||
        (event === 'AuthorizationNotEnabled' && scenario.authorizationMethods.length > 0)
    ) {
        throw new Error(
            `${name}: simpleNotice needs an event (${SIMPLE_NOTICE_EVENTS.join(', ')}; AuthorizationReadingCard with rfid authorization, AuthorizationNotEnabled without authorization) and a text (${SIMPLE_NOTICE_TEXTS.join(', ')})`
        );
    }
    if (
        scenario.popup ||
        scenario.switchTo ||
        scenario.authorizationEvent ||
        scenario.reservations ||
        scenario.initializing ||
        scenario.bootGraceMaintenance ||
        scenario.chooseSide ||
        scenario.expectedTranslations ||
        scenario.customerImages
    ) {
        throw new Error(
            `${name}: simpleNotice is captured on its own, without popup, switchTo, authorizationEvent, reservations, initializing, bootGraceMaintenance, chooseSide, expectedTranslations, or customerImages`
        );
    }
}

// Q35: display messages as NCM publishes them. After the modal, 'close' shows the top-bar button that reopens it, and 'reopen'
// presses that button, which on an RFID session asks for the start identifier when a message requires authentication.
function validateDisplayMessage(scenario) {
    const { displayMessage, name } = scenario;
    if (displayMessage === undefined) {
        return;
    }
    const { messages, then } = displayMessage ?? {};
    if (
        !Array.isArray(messages) ||
        messages.length === 0 ||
        messages.some(
            ({ id, message, endInSeconds } = {}) =>
                !Number.isInteger(id) ||
                !DISPLAY_MESSAGE_FORMATS.includes(message?.format) ||
                typeof message?.content !== 'string' ||
                (endInSeconds !== undefined && !(endInSeconds > 0))
        ) ||
        new Set(messages.map(({ id }) => id)).size !== messages.length
    ) {
        throw new Error(
            `${name}: displayMessage.messages must be a non-empty array of messages with unique integer ids, a message of format ${DISPLAY_MESSAGE_FORMATS.join(' or ')} with string content, and an optional positive endInSeconds`
        );
    }
    if (then !== undefined && !['close', 'reopen'].includes(then)) {
        throw new Error(`${name}: displayMessage.then must be close or reopen, or left out`);
    }
    if (
        then === 'reopen' &&
        (scenario.forcedPage !== 'authToStop' ||
            scenario.sessionAuthorizationMethod !== 'RFID_TOKEN' ||
            !messages.some(({ authenticationRequired, ofSession }) => authenticationRequired === true && ofSession === true))
    ) {
        // panel.component.ts shows please-auth in screenshot mode only with forcedPage=authToStop.
        throw new Error(
            `${name}: displayMessage.then reopen needs forcedPage authToStop, an RFID_TOKEN session, and a message with authenticationRequired and ofSession`
        );
    }
    if (
        scenario.popup ||
        scenario.switchTo ||
        scenario.authorizationEvent ||
        scenario.reservations ||
        scenario.initializing ||
        scenario.bootGraceMaintenance ||
        scenario.chooseSide ||
        scenario.simpleNotice ||
        scenario.expectedTranslations ||
        scenario.customerImages
    ) {
        throw new Error(
            `${name}: displayMessage is captured on its own, without popup, switchTo, authorizationEvent, reservations, initializing, bootGraceMaintenance, chooseSide, simpleNotice, expectedTranslations, or customerImages`
        );
    }
}

// Q28: placeholder images at playlist image positions; screenshot.js verifies which of them are shown.
function validateCustomerImages(scenario) {
    const { customerImages, expectedCustomerImages, name } = scenario;
    if (customerImages === undefined && expectedCustomerImages === undefined) {
        return;
    }
    if (
        typeof customerImages !== 'object' ||
        customerImages === null ||
        Array.isArray(customerImages) ||
        Object.keys(customerImages).length === 0 ||
        Object.entries(customerImages).some(
            ([position, size]) => !CUSTOMER_IMAGE_POSITIONS.includes(position) || !parseCustomerImageSize(size)
        )
    ) {
        throw new Error(`${name}: customerImages must map playlist image positions (${CUSTOMER_IMAGE_POSITIONS.join(', ')}) to sizes such as "180x325"`);
    }
    if (
        !Array.isArray(expectedCustomerImages) ||
        new Set(expectedCustomerImages).size !== expectedCustomerImages.length ||
        expectedCustomerImages.some((position) => customerImages[position] === undefined)
    ) {
        throw new Error(`${name}: expectedCustomerImages must list the customerImages positions the capture shows, possibly none`);
    }
    if (scenario.switchTo || scenario.authorizationEvent || scenario.initializing || scenario.bootGraceMaintenance) {
        throw new Error(`${name}: customerImages are verified on a static or popup capture only`);
    }
    const screensaverTimeS = scenario.displayController?.ScreensaverTimeS;
    if (expectedCustomerImages.includes('screensaver') && !(Number.isInteger(screensaverTimeS) && screensaverTimeS >= 1 && screensaverTimeS <= 3)) {
        // Language selection hides the screensaver and restarts its timer (default 30 s); the capture waits up to 5 s.
        throw new Error(`${name}: a shown screensaver needs displayController.ScreensaverTimeS of 1 to 3 seconds`);
    }
}

// The Q20 fields: states that panel-ui shows only after a time or with a countdown.
function validateTimedState(scenario) {
    const { name } = scenario;
    if (scenario.slacNotice !== undefined && (!SLAC_NOTICES.includes(scenario.slacNotice) || scenario.chargingState !== 'CableDetected')) {
        throw new Error(`${name}: slacNotice must be one of ${SLAC_NOTICES.join(', ')}, with chargingState CableDetected`);
    }
    if (
        scenario.authorizationTimeOut !== undefined &&
        (!Number.isInteger(scenario.authorizationTimeOut) ||
            scenario.authorizationTimeOut <= 0 ||
            !scenario.authorizationRequired ||
            scenario.chargingState !== 'CableDetected')
    ) {
        throw new Error(`${name}: authorizationTimeOut must be a positive number of seconds on an authentication prompt`);
    }
    if (scenario.chargingState === 'WaitingCablePlugIn' && typeof scenario.sessionAuthorizationMethod !== 'string') {
        throw new Error(`${name}: chargingState WaitingCablePlugIn is an authorized session, so it needs sessionAuthorizationMethod`);
    }
    if (
        scenario.countdownSecondsLeft !== undefined &&
        (!Number.isInteger(scenario.countdownSecondsLeft) ||
            scenario.countdownSecondsLeft <= 0 ||
            !(scenario.chargingState === 'WaitingCablePlugIn' || scenario.countdownSecondsLeft <= scenario.authorizationTimeOut))
    ) {
        throw new Error(`${name}: countdownSecondsLeft must be positive and at most authorizationTimeOut, or on chargingState WaitingCablePlugIn`);
    }
    if (scenario.expectedClock !== undefined && !/^(\d+:\d\d)?$/.test(scenario.expectedClock)) {
        throw new Error(`${name}: expectedClock must be m:ss, or empty for a hidden countdown`);
    }
    if (
        scenario.authorizationEvent !== undefined &&
        (!AUTHORIZATION_EVENTS.includes(scenario.authorizationEvent) || scenario.forcedPage !== 'authToStop')
    ) {
        throw new Error(`${name}: authorizationEvent must be one of ${AUTHORIZATION_EVENTS.join(', ')}, with forcedPage authToStop`);
    }
}

// The connector `session` field: sessmgr session fields merged over the built state (on the flat scenario for one connector).
function validateSessionFields(scenario) {
    const { name } = scenario;
    if (scenario.connectors && scenario.session !== undefined) {
        throw new Error(`${name}: session belongs on a connector when the scenario has connectors`);
    }
    for (const { connectorId, session } of scenario.connectors ?? [scenario]) {
        if (session === undefined) {
            continue;
        }
        const target = connectorId === undefined ? name : `${name} connector ${connectorId}`;
        if (typeof session !== 'object' || session === null || Array.isArray(session) || Object.keys(session).length === 0) {
            throw new Error(`${target}: session must be a non-empty object of sessmgr session fields`);
        }
        // Panel-ui active.component.ts builds the check-connection detail line from it.
        if (session.checkConnection === true && typeof session.checkConnectionDetail !== 'string') {
            throw new Error(`${target}: a checkConnection session needs checkConnectionDetail, as sessmgr always sets it`);
        }
    }
}

function validateReservations(scenario, configuration) {
    const { name, reservations } = scenario;
    const base = configuration.scenarios.find(({ name: baseName }) => baseName === scenario.baseState) ?? scenario;
    const connectorIds = base.connectors ? base.connectors.map(({ connectorId }) => connectorId) : [2];
    if (!Array.isArray(reservations) || reservations.length === 0) {
        throw new Error(`${name}: reservations must contain at least one reservation`);
    }
    if (scenario.popup || scenario.switchTo || scenario.authorizationEvent) {
        throw new Error(`${name}: reservations are verified on a static capture, so they cannot be combined with popup, switchTo, or authorizationEvent`);
    }
    const reserved = new Set();
    for (const [index, { connectorId, expiryDateTime, id }] of reservations.entries()) {
        if (!connectorIds.includes(connectorId) || reserved.has(connectorId)) {
            throw new Error(`${name}: reservation ${index} connectorId must be a connector of the scenario, reserved once`);
        }
        // Panel-ui app.component.ts treats id 0 as no reservation, although NCM accepts it.
        if (!Number.isInteger(id) || id <= 0) {
            throw new Error(`${name}: reservation ${index} id must be a positive integer, the OCPP reservationId`);
        }
        if (typeof expiryDateTime !== 'string' || Number.isNaN(Date.parse(expiryDateTime))) {
            throw new Error(`${name}: reservation ${index} expiryDateTime must be an ISO date`);
        }
        reserved.add(connectorId);
    }
}

function isTimeZone(value) {
    try {
        return typeof value === 'string' && Boolean(new Intl.DateTimeFormat('en', { timeZone: value }));
    } catch {
        return false;
    }
}

function validateSessionHistory({ name, popup, sessionHistory }) {
    if (popup?.action !== 'HISTORY_LOG') {
        throw new Error(`${name}: sessionHistory is published while the history popup is open, so it needs popup.action HISTORY_LOG`);
    }
    if (!Array.isArray(sessionHistory) || sessionHistory.length === 0 || sessionHistory.length > SESSION_HISTORY_SLOTS) {
        throw new Error(`${name}: sessionHistory must contain 1 to ${SESSION_HISTORY_SLOTS} entries, one per ncm history slot`);
    }
    const sessionIds = new Set();
    for (const [index, entry] of sessionHistory.entries()) {
        const { chargingStartTime, energykWh, maxPowerkW, sessionId, timeSpentChargingMs } = entry ?? {};
        if (typeof sessionId !== 'string' || sessionIds.has(sessionId)) {
            throw new Error(`${name}: sessionHistory entry ${index} needs a unique sessionId`);
        }
        if (typeof chargingStartTime !== 'string' || Number.isNaN(Date.parse(chargingStartTime))) {
            throw new Error(`${name}: sessionHistory entry ${index} chargingStartTime must be an ISO date`);
        }
        if (![energykWh, maxPowerkW, timeSpentChargingMs].every((value) => Number.isFinite(value) && value >= 0)) {
            throw new Error(`${name}: sessionHistory entry ${index} energykWh, maxPowerkW, and timeSpentChargingMs must be non-negative numbers`);
        }
        sessionIds.add(sessionId);
    }
}

function validateTariff({ name, tariff, tariffCurrency }) {
    if (tariffCurrency !== undefined) {
        throw new Error(`${name}: tariff already contains its currency, so it cannot be combined with tariffCurrency`);
    }
    if (
        typeof tariff?.currency !== 'string' ||
        !Array.isArray(tariff.elements) ||
        tariff.elements.length === 0 ||
        tariff.elements.some(({ price_components: components }) => !Array.isArray(components) || components.length === 0)
    ) {
        throw new Error(`${name}: tariff needs a currency and elements with price_components`);
    }
}

function validateChargingHistory({ chargingHistory, name, popup }) {
    const { endSoc, segments } = chargingHistory ?? {};
    if (!popup) {
        throw new Error(`${name}: chargingHistory is played before a popup opens, so it needs a popup`);
    }
    if (!Number.isFinite(endSoc) || endSoc < 0 || endSoc > 100) {
        throw new Error(`${name}: chargingHistory.endSoc must be a number from 0 to 100`);
    }
    if (!Array.isArray(segments) || segments.length === 0) {
        throw new Error(`${name}: chargingHistory.segments must contain at least one segment`);
    }
    for (const [index, { minutes, powerKw, powerLimitation }] of segments.entries()) {
        if (!Number.isInteger(minutes) || minutes <= 0) {
            throw new Error(`${name}: chargingHistory segment ${index} minutes must be a positive integer`);
        }
        if (!Number.isFinite(powerKw) || powerKw < 0) {
            throw new Error(`${name}: chargingHistory segment ${index} powerKw must be a non-negative number`);
        }
        if (!POWER_LIMITATIONS.includes(powerLimitation)) {
            throw new Error(`${name}: chargingHistory segment ${index} powerLimitation must be one of ${POWER_LIMITATIONS.join(', ')}`);
        }
        if (index > 0 && powerLimitation === segments[index - 1].powerLimitation) {
            throw new Error(`${name}: chargingHistory segment ${index} must change the powerLimitation of the segment before it`);
        }
    }
}

async function main() {
    const options = parseArguments(process.argv.slice(2));
    const configuration = JSON.parse(await readFile(options.configPath, 'utf8'));
    validateConfiguration(configuration);

    const repositoryRoot = process.env.CHARGER_NODE_MONO_ROOT || DEFAULT_REPOSITORY_ROOT;
    console.log(`Configuration: ${options.configPath}`);
    console.log(`Charger repository: ${repositoryRoot}`);
    console.log(`Panel: ${configuration.panelUrl} (${configuration.viewport.width}x${configuration.viewport.height})`);
    console.log(`MQTT: ${configuration.mqtt.host}:${configuration.mqtt.port}`);
    console.log(`Languages: ${configuration.languages.join(', ')}`);
    console.log(`Scenarios: ${configuration.scenarios.length}`);

    if (options.list) {
        for (const scenario of configuration.scenarios) {
            console.log(`- ${scenario.name}`);
        }
    }

    if (options.mqttMessage && options.scenarioName) {
        throw new Error('--scenario cannot be combined with --mqtt-topic');
    }
    if (options.publish && !options.mqttMessage && !options.scenarioName) {
        throw new Error('--publish requires --scenario or --mqtt-topic and --mqtt-message');
    }

    if (options.mqttMessage) {
        const publication = {
            ...configuration.mqtt,
            ...options.mqttMessage,
        };

        if (options.publish) {
            publishMessage(publication);
            console.log(`Published MQTT message to ${publication.topic}`);
        } else {
            console.log('Dry run. Add --publish to execute:');
            console.log(formatPublishCommand(publication));
        }
    }

    if (options.scenarioName) {
        if (!configuration.languages.includes(options.language)) {
            throw new Error(`language is not configured: ${options.language}`);
        }

        const scenario = configuration.scenarios.find(({ name }) => name === options.scenarioName);
        if (!scenario) {
            throw new Error(`scenario not found: ${options.scenarioName}`);
        }

        const publications = await createScenarioPublications({
            language: options.language,
            repositoryRoot,
            scenario,
        });

        console.log(`${options.publish ? 'Publishing' : 'Dry run for'} ${scenario.name} (${options.language}):`);
        for (const publication of publications) {
            const mqttPublication = { ...configuration.mqtt, ...publication };
            if (options.publish) {
                publishMessage(mqttPublication);
            }
            const phases = {
                authorizationEvent: ', published after language selection',
                bootGraceMaintenance: `, published after language selection; then initReason ${publication.initReason} through window.ng`,
                chooseSide: ', published after language selection',
                displayMessage: ', published after language selection',
                simpleNotice: ', published after language selection; the notice is held through window.ng',
                history: `, history step at ${publication.ageSeconds / 60} simulated minutes after language selection`,
                initializing: ', published after language selection',
                sessionHistory: ', published after the popup opens',
                switched: ', switched to after language selection',
            };
            const dueTimes = Object.entries(publication.dueTimes ?? {}).map(([field, seconds]) => `${field} ${seconds} s ahead`);
            console.log(
                `- ${publication.topic} (${Buffer.byteLength(publication.message)} bytes, ${
                    publication.retain ? 'retained' : 'not retained'
                }${publication.clearAfterCapture ? ', cleared after the capture' : ''}${phases[publication.phase] ?? ''}${
                    dueTimes.length > 0 ? `, ${dueTimes.join(', ')} at every publication` : ''
                })`
            );
        }
        if (!options.publish) {
            console.log('No MQTT messages were published. Add --publish to execute this plan.');
        }
    }
}

main().catch((error) => {
    console.error(`panel-layout-checks: ${error.message}`);
    process.exitCode = 1;
});
