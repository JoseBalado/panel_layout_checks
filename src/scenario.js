import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { customerImagePlaylistItems } from './customer-images.js';

const FIXTURE_DIRECTORY = 'projects/tools/panel-screenshot/recordedStates';
const FIXTURE_FILES = {
    'dual-charging': 'dual_charging.json',
    'dual-ready': 'dual_ready.json',
    'dual-unavailable': 'dual_ready.json',
    'reference-charging': 'dual_charging.json',
    'single-cable-detected': 'dual_ready.json',
    'single-charging': 'dual_charging.json',
    'single-ended': 'dual_charging.json',
    'single-ev-detected': 'dual_ready.json',
    'single-insulation-test': 'dual_ready.json',
    'single-maintenance': 'dual_ready.json',
    'single-preparing': 'dual_ready.json',
    'single-ready': 'dual_ready.json',
    'single-auth-prompt-rfid': 'dual_ready.json',
    'single-auth-prompt-mobile': 'dual_ready.json',
    'single-auth-prompt-rfid-mobile': 'dual_ready.json',
    'single-auth-prompt-emv': 'dual_ready.json',
    'single-auth-prompt-rfid-emv': 'dual_ready.json',
    'single-auth-prompt-rfid-emv-terminal': 'dual_ready.json',
    'single-auth-prompt-mobile-emv': 'dual_ready.json',
    'single-auth-prompt-rfid-mobile-emv': 'dual_ready.json',
    'single-auth-prompt-none': 'dual_ready.json',
    'single-auth-reading-tag': 'dual_ready.json',
    'single-auth-checking-tag': 'dual_ready.json',
    'single-auth-checking-ev': 'dual_ready.json',
    'single-auth-checking-pnc': 'dual_ready.json',
    'single-auth-authenticated': 'dual_ready.json',
    'single-auth-invalid': 'dual_ready.json',
    'single-auth-emv-declined': 'dual_ready.json',
    'single-auth-to-stop-rfid': 'dual_charging.json',
    'single-auth-to-stop-emv': 'dual_charging.json',
    'single-auth-connect-cable': 'dual_ready.json',
    'triple-charging': 'triple_ready.json',
    'triple-ready': 'triple_ready.json',
    'triple-unavailable-ac': 'triple_ready.json',
    'triple-unavailable-ccs': 'triple_ready.json',
    'triple-hw-failure-ccs-medium': 'triple_ready.json',
    'triple-hw-failure-ccs-long': 'triple_ready.json',
};
const READY_SCENARIOS = [
    'dual-ready',
    'dual-unavailable',
    'triple-ready',
    'triple-unavailable-ac',
    'triple-unavailable-ccs',
    'triple-hw-failure-ccs-medium',
    'triple-hw-failure-ccs-long',
];
const PREPARING_STATE_DETAILS = {
    CableDetected: { cableIsLocked: false, insulationTestStatus: 'NOT_STARTED' },
    EVDetected: { cableIsLocked: true, insulationTestStatus: 'NOT_STARTED' },
    InsulationTest: { cableIsLocked: true, insulationTestStatus: 'IN_PROGRESS' },
    PrepareToCharge: { cableIsLocked: true, insulationTestStatus: 'PASSED' },
};
const TARIFF_FIXTURE_FILE = 'dual_charging.json';
const PLAYLIST_TOPIC = 'kempower/config/playlist';
const SYSTEM_STRUCTURE_TOPIC = 'kempower/config/system_structure';
const PRODUCT_CODE_TOPIC = 'kempower/config/productcode';
const DISPLAY_CONTROLLER_TOPIC = 'kempower/config/DisplayCtrlr';
const TARIFFS_TOPIC = 'kempower/config/tariffs';
const TARIFF_COST_CONTROLLER_TOPIC = 'kempower/config/TariffCostCtrlr';
const CHARGER_SERIAL_TOPIC = 'kempower/config/external_serialnumber';
const ONLINE_STATUS_TOPIC = 'kempower/onlinestatus/0';
const CHARGER_STATUS_TOPIC = 'kempower/chargerstatus';
const SYSTEM_STATE_TOPIC = 'kempower/system_state';
// ncm sessionHistory.ts publishes up to 20 entries per satellite on connector 0, slot n = 0 to 19.
export const SESSION_HISTORY_SLOTS = 20;
// Retained topics system-information.service.ts reads with wildcards: rows from any other station on the broker would show.
export const SYSTEM_INFORMATION_TOPIC_FILTERS = [
    'kempower/inventory',
    'kempower/inventory/lastModified',
    'kempower/pmc/runtime_status',
    'kempower/+/0/sysmetrics',
    'kempower/+/+/session',
    'kempower/config/+/+/counters',
];
const projectDirectory = path.resolve(import.meta.dirname, '..');
export const POWER_LIMITATIONS = ['Vehicle', 'Shared', 'Charger', 'Grid', 'Queue'];
// Simulated session ages between history steps; screenshot.js holds each step past one 5 s panel sample.
const CHARGING_HISTORY_STEP_SECONDS = 240;
// CCS fixture session fields that sessmgr acSession.ts never publishes: SoC, DC measurements, pin temperatures, limitation.
const DC_ONLY_SESSION_FIELDS = [
    'SoC',
    'startSoC',
    'voltage',
    'current',
    'pin1temp',
    'pin2temp',
    'powerLimitation',
    'voltageCategory',
    'targetVoltage',
    'targetCurrent',
    'evMaximumVoltage',
    'evMaximumCurrent',
    'evMaximumPower',
    'timeToFull',
    'timeToBulk',
    'pmc',
];
// CCS fixture session fields that only sessmgr ccsSession.ts publishes (SECC session, PMC pin temperatures, voltage category).
const CCS_ONLY_SESSION_FIELDS = [
    'pin1temp',
    'pin2temp',
    'voltageCategory',
    'vehicleMacAddress',
    'vehicleRunId',
    'isTlsSession',
    'requestedTls',
    'pmcId',
    'pluggedIntoDummySocket',
];
// chademoSession.ts publishes no evPresent; acSession.ts does.
const CHADEMO_REMOVED_SESSION_FIELDS = [...CCS_ONLY_SESSION_FIELDS, 'evPresent'];
const AC_REMOVED_SESSION_FIELDS = [...new Set([...DC_ONLY_SESSION_FIELDS, ...CCS_ONLY_SESSION_FIELDS])];
// Sessmgr connectorstatus.ts mapIsPreparing.
const PREPARING_CHARGING_STATES = [
    'CableDetected',
    'CheckingCableConnection',
    'EVDetected',
    'InsulationTest',
    'PrepareToCharge',
    'WaitingCablePlugIn',
];
const AC_PHASE_VOLTAGE = 230;
export const SLAC_NOTICES = ['retry', 'retrying'];
export const COMM_NOT_READY_REASONS = ['PILOT', 'PILOT_INIT'];
// Sessmgr authorization-events.ts payloads; the panel shows each event as a notice on the authorize-to-stop popup.
export const AUTHORIZATION_EVENTS = ['WrongAuthorizationToken', 'AuthorizationRefreshed', 'AuthorizedAndStopping'];
// The card-read events sessmgr sends, and the texts app.component.ts shows for them in app-simple-notification.
export const SIMPLE_NOTICE_EVENTS = ['AuthorizationReadingCard', 'AuthorizationNotEnabled'];
export const SIMPLE_NOTICE_TEXTS = ['instructions.reading_card', 'instructions.start_charging', 'instructions.choose_connector', 'instructions.disconnect_plug'];
// The message formats message.component.ts renders; it shows any other format as "not supported".
export const DISPLAY_MESSAGE_FORMATS = ['UTF8', 'HTML'];
// Sessmgr authorization.ts AUTHORIZATION_VALID_GRACE_PERIOD_MS: a refreshed authorization is valid for 10 s.
const AUTHORIZATION_VALID_GRACE_PERIOD_SECONDS = 10;

function setPath(target, fieldPath, value) {
    const keys = fieldPath.split('.');
    const parent = keys.slice(0, -1).reduce((object, key) => object[key], target);
    parent[keys.at(-1)] = value;
}

// Panel-ui counts a due time down against its own clock, so a publication carries its due times as seconds from the moment
// it is published; screenshot.js refreshes them on every republication, and the countdown shows the same value in every capture.
export function refreshDueTimes(publication, now = Date.now()) {
    if (!publication.dueTimes) {
        return publication;
    }
    const message = JSON.parse(publication.message);
    for (const [fieldPath, seconds] of Object.entries(publication.dueTimes)) {
        setPath(message, fieldPath, new Date(now + seconds * 1000).toISOString());
    }
    return { ...publication, message: JSON.stringify(message) };
}

export function chargingHistoryTimeline({ segments }) {
    let startSeconds = 0;
    const timeline = segments.map((segment) => {
        const item = { ...segment, startSeconds, endSeconds: startSeconds + segment.minutes * 60 };
        startSeconds = item.endSeconds;
        return item;
    });
    return { segments: timeline, totalSeconds: startSeconds };
}

// The session as sessmgr would publish it at the given age; panel-ui places its graph samples at timestamp - chargingStartTime.
export function chargingStateAtAge(state, chargingHistory, ageSeconds) {
    const { segments, totalSeconds } = chargingHistoryTimeline(chargingHistory);
    const age = Math.min(ageSeconds, totalSeconds);
    const segment = segments.find(({ endSeconds }) => age < endSeconds) ?? segments.at(-1);
    const historyState = structuredClone(state);
    const session = historyState.session.session;

    historyState.session.timestamp = new Date(Date.parse(session.chargingStartTime) + Math.round(age * 1000)).toISOString();
    session.powerW = segment.powerKw * 1000;
    session.powerkW = segment.powerKw;
    session.powerLimitation = segment.powerLimitation;
    session.SoC = Math.round(session.startSoC + ((chargingHistory.endSoc - session.startSoC) * age) / totalSeconds);
    return historyState;
}

// Every step age plus every segment start, so each limitation change is sampled at its exact start.
export function chargingHistoryStepAges(chargingHistory) {
    const { segments, totalSeconds } = chargingHistoryTimeline(chargingHistory);
    const ages = new Set(segments.slice(1).map(({ startSeconds }) => startSeconds));
    for (let age = CHARGING_HISTORY_STEP_SECONDS; age < totalSeconds; age += CHARGING_HISTORY_STEP_SECONDS) {
        ages.add(age);
    }
    ages.add(totalSeconds);
    return [...ages].sort((a, b) => a - b);
}

function sessionAgeSeconds(state) {
    return (Date.parse(state.session.timestamp) - Date.parse(state.session.session.chargingStartTime)) / 1000;
}

function panelStateTopic(state) {
    return `kempower/panel/state/${state.session.satelliteId}/${state.session.connectorId}`;
}

function connectorConfiguration(scenario, connectorId) {
    return scenario.connectors ? scenario.connectors.find((connector) => connector.connectorId === connectorId) : scenario;
}

// The regulatory popup reads the energy counter and the connector name from these retained topics (system-information.service.ts).
function createRegulatoryPublications(states, scenario) {
    const publications = [];
    for (const { session, settings } of states) {
        const connector = connectorConfiguration(scenario, session.connectorId);
        if (connector?.energyCounterWh === undefined) {
            continue;
        }
        const { satelliteId, connectorId } = session;
        publications.push(
            {
                topic: `kempower/config/${satelliteId}/${connectorId}/counters`,
                message: JSON.stringify({
                    satelliteId,
                    connectorId,
                    energyWh: connector.energyCounterWh,
                    energykWh: connector.energyCounterWh / 1000,
                }),
                retain: true,
            },
            {
                topic: `kempower/config/evse/${satelliteId}${connectorId}/DisplayMessageCtrlr`,
                message: JSON.stringify(settings.DisplayMessageCtrlr),
                retain: true,
            }
        );
    }
    return publications;
}

// The retained station data the system information popup reads, as sessmgr, the PMC service, and the inventory scan publish it.
// Each publication is cleared after the capture, because the popup would show it on every later station on the broker.
async function createSystemInformationPublications(fileName, states) {
    const data = JSON.parse(await readFile(path.join(projectDirectory, fileName), 'utf8'));
    const lastScanned = new Date(Date.now() - data.inventoryLastScannedSecondsAgo * 1000).toISOString();
    const retained = (topic, message) => ({ topic, message, retain: true, clearAfterCapture: true });
    return [
        retained('kempower/inventory', JSON.stringify(data.inventory)),
        retained('kempower/inventory/lastModified', lastScanned),
        retained('kempower/pmc/runtime_status', JSON.stringify(data.runtimeStatus)),
        ...data.sysmetrics.map((metrics) => retained(`kempower/${metrics.satId}/0/sysmetrics`, JSON.stringify(metrics))),
        ...data.counters.map((counters) =>
            retained(`kempower/config/${counters.satelliteId}/${counters.connectorId}/counters`, JSON.stringify(counters))
        ),
        ...states.map(({ session }) => retained(`kempower/${session.satelliteId}/${session.connectorId}/session`, JSON.stringify(session))),
    ];
}

// The retained reservation NCM ocpp16j/reservation.ts publishes on ReserveNow; panel-ui shows it on the ready screen. Cleared
// after the capture with '{}', as NCM cancels a reservation, because panel-ui would show it in every later scenario.
function createReservationPublications(scenario) {
    return (scenario.reservations ?? []).map(({ connectorId, expiryDateTime, id }) => ({
        topic: `kempower/config/reservations/1/${connectorId}/reservation`,
        message: JSON.stringify({
            id,
            evseId: connectorId,
            expiryDateTime,
            idToken: { idToken: 'RESERVED-TAG' },
            satelliteId: 1,
            connectorId,
        }),
        retain: true,
        clearAfterCapture: true,
        clearMessage: '{}',
    }));
}

// The sessmgr session fields a connector configures (`session`, on the flat scenario for a single connector), merged last over
// the built state. Sessmgr leaves unset fields out of its JSON, so null removes a field of the fixture or the built state.
export function applySessionFields(state, scenario) {
    const fields = connectorConfiguration(scenario, state.session.connectorId)?.session;
    if (!fields) {
        return state;
    }
    const configuredState = structuredClone(state);
    const session = configuredState.session.session;
    for (const [field, value] of Object.entries(fields)) {
        if (value === null) {
            delete session[field];
        } else {
            session[field] = structuredClone(value);
        }
    }
    return configuredState;
}

function findSingleCcsState(fixture) {
    return fixture.states.find(
        (state) => state.session?.satelliteId === 1 && state.session?.connectorId === 2
    );
}

// A charging session on another recorded connector (AC, or the triple's CHAdeMO), built from the recorded CCS charging
// session without the fields that connector's session type does not publish.
function createChargingStateOn(readyState, ccsChargingState, removedFields) {
    const chargingState = structuredClone(readyState);
    chargingState.session.timestamp = ccsChargingState.session.timestamp;
    chargingState.session.session = structuredClone(ccsChargingState.session.session);
    for (const field of removedFields) {
        delete chargingState.session.session[field];
    }
    return chargingState;
}

// Sessmgr connectorstatus.ts publishes the same isPreparing in the connector status and in its session.
function withSessmgrIsPreparing(state) {
    const session = state.session.session;
    const isPreparing =
        !!session.active &&
        ((!session.authorized && !session.deauthorizedReason && !session.cableDisconnectedTimestamp) ||
            PREPARING_CHARGING_STATES.includes(session.chargingState));
    return {
        ...state,
        session: { ...state.session, isPreparing, session: { ...session, isPreparing } },
    };
}

// Balanced three-phase meter values as sessmgr emeterAC.ts publishes them; currentReservation is the offered current.
function configureAcPhases(session, powerKw) {
    const phasePowerW = Math.round((powerKw * 1000) / 3);
    const current = Math.round(phasePowerW / AC_PHASE_VOLTAGE);
    session.phases = [1, 2, 3].map((number) => ({ number, current, voltage: AC_PHASE_VOLTAGE, powerW: phasePowerW }));
    session.currentReservation = current;
}

function createSingleSystemStructure(systemStructure) {
    const structure = structuredClone(systemStructure);
    structure.outputs = structure.outputs.filter((output) =>
        output.connectors?.some((connector) => connector.satellite === 1 && connector.connector === 2)
    );

    const outputSymbols = new Set(structure.outputs.map(({ symbol }) => symbol));
    if (structure.static_routing?.data) {
        structure.static_routing.data = structure.static_routing.data.filter(({ to }) => outputSymbols.has(to));
    }
    return structure;
}

function configureLanguage(displayController, language) {
    const availableLanguages = displayController.AvailableUiLanguages.split(',').map((value) => value.trim());
    displayController.DefaultUiLanguage = language;
    if (!availableLanguages.includes(language)) {
        displayController.AvailableUiLanguages = [...availableLanguages, language].join(',');
    }
}

function configureReadyState(state, scenario, language) {
    const configuredState = structuredClone(state);
    const settings = configuredState.settings;
    const session = configuredState.session;
    const connector = connectorConfiguration(scenario, session.connectorId);

    if (!connector) {
        throw new Error(`ready connector configuration was not found: ${session.connectorId}`);
    }
    if (!connector.plugType) {
        throw new Error(`plugType is not configured for ${scenario.name} connector ${session.connectorId}`);
    }

    configureLanguage(settings.DisplayCtrlr, language);
    settings.DisplayCtrlr.MobileQrCodeEnabled = scenario.mobileQrCode;
    settings.DisplayCtrlr.ShowPlugTypeIcon = scenario.plugTypeIcon;
    settings.AuthCtrlr.Enabled = scenario.authorizationMethods.length > 0;
    settings.AuthCtrlr.AllowedAuthenticationMethods = scenario.authorizationMethods.join(', ');
    settings.DisplayMessageCtrlr.Number = connector.connectorName;
    settings.DisplayMessageCtrlr.SupplementaryNote = connector.supplementaryNote;

    session.actualEVSEId = connector.connectorId;
    session.plugType = connector.plugType;
    session.plugTypeDetail = connector.plugTypeDetail;
    session.maxPowerkW = connector.maxPowerKw;
    session.maxPowerkWPresent = connector.maxPowerKw;
    session.maxPowerKwWithoutDynamicLimit = connector.maxPowerKw;

    // Mirrors sessmgr connectorstatus.ts: unavailableReason lists DISABLED, COMM_NOT_READY, and HW_FAILURE in this order.
    const unavailableReason = [];
    if (connector.disabledReason) {
        Object.assign(session, { disabled: true, disabledReason: connector.disabledReason });
        unavailableReason.push('DISABLED');
    }
    if (connector.commNotReadyReasons) {
        // ccsSession.ts: PILOT when the pilot does not work, PILOT_INIT while the satellite test starts.
        Object.assign(session, { commNotReady: true, commNotReadyReasons: connector.commNotReadyReasons });
        unavailableReason.push('COMM_NOT_READY');
    }
    if (connector.hwFailureReasons) {
        // The system state followed by the problems of the connector's findings, for example PARTIALLY_OK with a BROKEN finding.
        Object.assign(session, { hwFailure: true, hwFailureReasons: connector.hwFailureReasons });
        unavailableReason.push('HW_FAILURE');
    }
    if (unavailableReason.length > 0) {
        Object.assign(session, { available: false, unavailableReason });
    }

    return configuredState;
}

function configureReadySystemStructure(systemStructure, scenario) {
    const structure = structuredClone(systemStructure);
    for (const output of structure.outputs) {
        for (const connector of output.connectors || []) {
            const configuredConnector = scenario.connectors.find(
                ({ connectorId }) => connectorId === connector.connector && connector.satellite === 1
            );
            if (!configuredConnector) {
                throw new Error(`system structure connector configuration was not found: ${connector.connector}`);
            }
            connector.type = configuredConnector.plugType.toLowerCase();
        }
    }
    return structure;
}

function configurePreparingState(state, scenario, language) {
    const configuredState = configureReadyState(state, scenario, language);
    const stateDetails = PREPARING_STATE_DETAILS[scenario.chargingState];
    if (!stateDetails) {
        throw new Error(`unsupported preparing charging state: ${scenario.chargingState}`);
    }

    Object.assign(configuredState.session.session, {
        active: true,
        alarms: [],
        authorizationMethod: 'IMPLICIT',
        authorizationStartedInFreeMode: true,
        authorizationState: 'AUTHORIZED',
        authorized: true,
        cableConnectedTimestamp: '2026-01-01T00:00:00.000Z',
        cableIsConnected: true,
        chargingState: scenario.chargingState,
        chargingStateChangeTimestamp: '2026-01-01T00:00:01.000Z',
        checkConnection: false,
        evPresent: true,
        id: '00000000-0000-4000-8000-000000000001',
        insulationTestFailed: false,
        isCharging: false,
        isPreparing: true,
        parentId: '00000000-0000-4000-8000-000000000001',
        startReason: 'CablePluggedIn',
        startTime: '2026-01-01T00:00:00.000Z',
        // Sessmgr chargingstop.ts: active && (!chargingEndTime || isCharging); selects STOP over the instructions button.
        stopAvailable: true,
        ...stateDetails,
    });
    if (scenario.slacNotice) {
        configureSlacNotice(configuredState, scenario);
    }
    return configuredState;
}

// Sessmgr ccsSession.ts: slacBeginTimestamp when SLAC begins; after a failed attempt the counter, and SLAC_RETRY disables
// the connector for 5 s, which connectorstatus.ts still reports as available.
function configureSlacNotice(state, scenario) {
    const session = state.session.session;
    if (session.chargingState !== 'CableDetected') {
        throw new Error(`${scenario.name}: panel-ui shows the SLAC notice only in chargingState CableDetected`);
    }
    // Panel-ui active.component.ts shows slac_retry 20 s after SLAC began; this is long past at any capture.
    session.slacBeginTimestamp = '2026-01-01T00:00:01.000Z';
    session.slacAttemptFailedCounter = 0;
    session.slacRetryInProgress = false;
    if (scenario.slacNotice === 'retrying') {
        session.slacAttemptFailedCounter = 1;
        session.slacRetryInProgress = true;
        Object.assign(state.session, {
            available: true,
            disabled: true,
            disabledReason: 'SLAC_RETRY',
            unavailableReason: ['DISABLED'],
        });
    }
}

function configureAuthorizationPromptState(state, scenario, language) {
    const configuredState = configurePreparingState(state, scenario, language);
    const settings = configuredState.settings;
    const session = configuredState.session.session;

    settings.AuthCtrlr.Enabled = true;
    // Sessmgr default 0: a CCS session then waits before pre-charge without a countdown. Above 0, sessmgr authorization.ts
    // lets the session pre-charge and sets mustAuthorizeBeforeTime, which panel-ui counts down under the prompt.
    settings.AuthCtrlr.AuthorizationTimeOut = scenario.authorizationTimeOut ?? 0;
    if (scenario.emvPreAuthorizationCents !== undefined) {
        settings.TariffCostCtrlr.EmvPreAuthorizationCents = scenario.emvPreAuthorizationCents;
    }

    // Sessmgr leaves these unset until a token is presented (ccsSession.ts cable-first session).
    for (const field of ['authorizationMethod', 'authorizationStartedInFreeMode', 'authorizationState', 'authorized']) {
        delete session[field];
    }
    session.authorizedToPrecharge = settings.AuthCtrlr.AuthorizationTimeOut > 0;
    session.emvDeviceState = scenario.emvDeviceState || 'UNKNOWN';
    return configuredState;
}

// Sessmgr authorization.ts: a token presented before the cable starts an authorized session in WaitingCablePlugIn, and
// mustConnectCableBeforeTime is set TxCtrlr.EVConnectionTimeOut ahead; panel-ui shows "Connect the cable" and, in the last
// 60 s, the countdown.
function configureConnectCableState(state, scenario, language) {
    const configuredState = configureReadyState(state, scenario, language);
    const settings = configuredState.settings;

    settings.AuthCtrlr.Enabled = true;
    Object.assign(configuredState.session.session, {
        active: true,
        alarms: [],
        authId: '00000000-0000-4000-8000-000000000001',
        authorizationMethod: scenario.sessionAuthorizationMethod,
        authorizationStartedInFreeMode: false,
        authorizationState: 'AUTHORIZED',
        authorizationValidUntil: '2026-01-01T00:00:10.000Z',
        authorized: true,
        authorizedTime: '2026-01-01T00:00:00.000Z',
        authorizedToPrecharge: true,
        cableIsConnected: false,
        cableIsLocked: false,
        chargingState: 'WaitingCablePlugIn',
        chargingStateChangeTimestamp: '2026-01-01T00:00:00.000Z',
        evPresent: false,
        id: '00000000-0000-4000-8000-000000000001',
        isCharging: false,
        isPreparing: true,
        lastAuthorizedTime: '2026-01-01T00:00:00.000Z',
        parentId: '00000000-0000-4000-8000-000000000001',
        startReason: 'Authorized',
        startTime: '2026-01-01T00:00:00.000Z',
        stopAvailable: true,
    });
    return configuredState;
}

// The countdowns panel-ui shows, as seconds left at the capture: refreshDueTimes turns them into due times.
function countdownDueTimes(state, scenario) {
    const session = state.session.session;
    if (session.chargingState === 'WaitingCablePlugIn' && session.authorized && !session.cableIsConnected) {
        return {
            'session.session.mustConnectCableBeforeTime':
                scenario.countdownSecondsLeft ?? state.settings.TxCtrlr.EVConnectionTimeOut,
        };
    }
    if (scenario.authorizationTimeOut > 0 && !session.authorized) {
        return { 'session.session.mustAuthorizeBeforeTime': scenario.countdownSecondsLeft ?? scenario.authorizationTimeOut };
    }
    return undefined;
}

// The event sessmgr publishes on kempower/<sat>/0/authorizationevent when a card is presented on the authorize-to-stop popup.
function createAuthorizationEventPublication(state, scenario) {
    const { satelliteId, connectorId } = state.session;
    const type = scenario.authorizationEvent;
    const events = {
        WrongAuthorizationToken: { type, kpConId: connectorId, authorizationMethod: state.session.session.authorizationMethod },
        AuthorizationRefreshed: { type, authorizationValidUntil: undefined, txId: state.session.session.id },
        AuthorizedAndStopping: { type, kpConId: connectorId },
    };
    return refreshDueTimes({
        topic: `kempower/${satelliteId}/0/authorizationevent`,
        message: JSON.stringify(events[type]),
        retain: false,
        phase: 'authorizationEvent',
        ...(type === 'AuthorizationRefreshed' && {
            dueTimes: { authorizationValidUntil: AUTHORIZATION_VALID_GRACE_PERIOD_SECONDS },
        }),
    });
}

// What sessmgr publishes during the power-on self test: system_state from the PMC, and the charger status that
// chargerstatus.ts derives from connectors with hwInitializing and the POWER_ON_SELF_TEST failure reason.
function createInitializingPublications({ step, steps }) {
    const timestamp = new Date().toISOString();
    return [
        {
            topic: SYSTEM_STATE_TOPIC,
            message: JSON.stringify({ state: 'POWER_ON_SELF_TEST', ts: timestamp, findings: [], progress: { step, steps } }),
            retain: false,
            phase: 'initializing',
        },
        {
            topic: CHARGER_STATUS_TOPIC,
            message: JSON.stringify({
                available: false,
                unavailableReason: ['POWER_ON_SELF_TEST'],
                isInitializing: true,
                connectorsUnavailableReasons: ['POWER_ON_SELF_TEST'],
                timestamp,
                factoryMode: false,
            }),
            retain: false,
            phase: 'initializing',
        },
    ];
}

const MAINTENANCE_IGNORED_REASONS = ['WAITING_AUTH', 'SLAC_RETRY', 'BUDGET_RESUME_BEB', 'RESERVED', 'FLEX_COOLING_PHASE'];

// The charger status sessmgr chargerstatus.ts derives from unavailable connectors that are not initializing.
function createBootGraceMaintenancePublication(states) {
    const sessions = states.map(({ session }) => session);
    if (sessions.some(({ available }) => available !== false)) {
        throw new Error('bootGraceMaintenance needs every connector unavailable, as the charger status is then unavailable');
    }
    const chargerStatus = {
        available: false,
        unavailableReason: ['CONNECTORS_UNAVAILABLE'],
        isInitializing: false,
        connectorsUnavailableReasons: [...new Set(sessions.flatMap(({ unavailableReason }) => unavailableReason ?? []))],
        timestamp: new Date().toISOString(),
        factoryMode: false,
    };
    return {
        topic: CHARGER_STATUS_TOPIC,
        message: JSON.stringify(chargerStatus),
        retain: false,
        phase: 'bootGraceMaintenance',
        ...bootGraceMaintenanceReasons(chargerStatus, sessions),
    };
}

// app.component.ts: initReason from the boot-grace branch, and the overlay's maintenanceReason, which adds the connector
// codes when every connector is disabled.
export function bootGraceMaintenanceReasons(chargerStatus, sessions) {
    const isMaintenanceReason = (reason) => reason && !MAINTENANCE_IGNORED_REASONS.includes(reason);
    const splitReasons = (reasons) => (reasons ?? '').split(',').map((reason) => reason.trim());
    const initReason =
        [...new Set([...(chargerStatus.unavailableReason ?? []), ...(chargerStatus.connectorsUnavailableReasons ?? [])])].join(',') ||
        'UNKNOWN';
    const connectorsDisabled = sessions.every(
        ({ disabled, disabledReason }) => disabled && disabledReason && splitReasons(disabledReason).some(isMaintenanceReason)
    );
    const connectorReasons = connectorsDisabled
        ? sessions.flatMap(({ commNotReadyReasons, hwFailureReasons, disabledReason }) => [
              ...(commNotReadyReasons ?? []),
              ...(hwFailureReasons ?? []),
              ...splitReasons(disabledReason),
          ])
        : [];
    const maintenanceReason = [...new Set([...splitReasons(initReason), ...connectorReasons])].filter(isMaintenanceReason).join(' ');
    return { initReason, maintenanceReason };
}

// What sessmgr authorization.ts publishes for a card read on connector 0 while no connector is focused; an unauthorized
// session matches every card.
function createChooseSidePublication(states) {
    const { satelliteId } = states[0].session;
    const matches = states.map(({ session }) => ({ kpConnectorId: session.connectorId, matchType: 'ALLOWED' }));
    return {
        topic: `kempower/${satelliteId}/0/panel/request/choose_side/show`,
        message: JSON.stringify({ matches, timeoutMs: 10_000 }),
        retain: false,
        phase: 'chooseSide',
    };
}

// What sessmgr lib/authorization-events.ts publishes for a card read: AuthorizationReadingCard from the connector that read it,
// AuthorizationNotEnabled without a connector.
function createSimpleNoticePublication(states, { event }) {
    const { satelliteId, connectorId } = states[0].session;
    return {
        topic: `kempower/${satelliteId}/0/authorizationevent`,
        message: JSON.stringify(event === 'AuthorizationReadingCard' ? { type: event, kpConId: connectorId } : { type: event }),
        retain: false,
        phase: 'simpleNotice',
    };
}

// The retained message list NCM controllers/displayMessage.ts publishes per EVSE on OCPP SetDisplayMessage. An empty list is
// what NCM publishes when no message is set, so the capture restores it instead of an empty payload, which panel-ui cannot parse.
// endInSeconds becomes endDateTime, refreshed at publication; ofSession ties the message to the connector's session.
function createDisplayMessagePublication(states, { displayMessage }) {
    const { satelliteId, connectorId, session } = states[0].session;
    const dueTimes = {};
    const messages = displayMessage.messages.map(({ endInSeconds, ofSession, ...message }, index) => {
        if (endInSeconds !== undefined) {
            dueTimes[`messages.${index}.endDateTime`] = endInSeconds;
        }
        if (ofSession && !session.id) {
            throw new Error('displayMessage: ofSession needs a connector session with an id');
        }
        return {
            display: { name: '', evse: { id: satelliteId * 10 + connectorId } },
            ...(ofSession && { transactionId: session.id }),
            ...message,
        };
    });
    return refreshDueTimes({
        topic: `kempower/${satelliteId}/${connectorId}/displayMessage`,
        message: JSON.stringify({ messages }),
        retain: true,
        clearAfterCapture: true,
        clearMessage: JSON.stringify({ messages: [] }),
        phase: 'displayMessage',
        ...(Object.keys(dueTimes).length > 0 && { dueTimes }),
    });
}

function configureSwitchedState(state, scenario) {
    const { session: switchedFields } = scenario.switchTo;
    if (!switchedFields || Object.keys(switchedFields).length === 0) {
        throw new Error(`${scenario.name}: switchTo.session must contain the session fields to switch to`);
    }
    const switchedState = structuredClone(state);
    Object.assign(switchedState.session.session, switchedFields);
    if (switchedState.session.session.chargingStartTime || switchedState.session.session.chargingEndTime) {
        // Auth-steps skips its overlay once charging has started or ended.
        throw new Error(`${scenario.name}: a switched session must not have chargingStartTime or chargingEndTime`);
    }
    return switchedState;
}

function configureChargingState(state, scenario, language) {
    const configuredState = structuredClone(state);
    const displayController = configuredState.settings.DisplayCtrlr;
    const connector = scenario.connectors.find(({ connectorId }) => connectorId === configuredState.session.connectorId);

    configureLanguage(displayController, language);

    if (!connector) {
        throw new Error(`charging connector configuration was not found: ${configuredState.session.connectorId}`);
    }

    configuredState.settings.DisplayMessageCtrlr.Number = connector.connectorName;
    configuredState.settings.DisplayMessageCtrlr.SupplementaryNote = connector.supplementaryNote;
    if (scenario.showTariffsInPanel !== undefined) {
        configuredState.settings.TariffCostCtrlr.ShowTariffsInPanel = scenario.showTariffsInPanel;
    }
    if (scenario.mobileQrCode !== undefined) {
        displayController.MobileQrCodeEnabled = scenario.mobileQrCode;
    }
    configuredState.session.actualEVSEId = connector.connectorId;
    configuredState.session.plugType = connector.plugType;
    configuredState.session.plugTypeDetail = connector.plugTypeDetail;
    configuredState.session.maxPowerkW = connector.maxPowerKw;
    configuredState.session.maxPowerkWPresent = connector.maxPowerKw;
    configuredState.session.maxPowerKwWithoutDynamicLimit = connector.maxPowerKw;

    if (connector.chargingPowerKw !== undefined) {
        configuredState.session.session.powerkW = connector.chargingPowerKw;
        configuredState.session.session.powerW = connector.chargingPowerKw * 1000;
        configuredState.session.session.maxPowerkW = connector.chargingPowerKw;
        if (connector.plugType === 'AC') {
            configureAcPhases(configuredState.session.session, connector.chargingPowerKw);
        }
    }
    if (connector.soc !== undefined) {
        configuredState.session.session.SoC = connector.soc;
        configuredState.session.session.startSoC = connector.soc;
    }
    if (connector.energyWh !== undefined) {
        configuredState.session.session.energyWh = connector.energyWh;
    }
    if (connector.powerLimitation !== undefined) {
        configuredState.session.session.powerLimitation = connector.powerLimitation;
    }
    if (scenario.simulated !== undefined) {
        configuredState.session.session.simulated = scenario.simulated;
    }
    if (connector.chargingEnded) {
        endSession(configuredState.session.session, 'Local', configuredState.session.session.startSoC);
    }
    if (configuredState.session.session.isCharging && configuredState.session.session.active === undefined) {
        configuredState.session.session.active = true;
    }
    return configuredState;
}

function configureEndedState(state, scenario, language) {
    const configuredState = configureChargingState(state, scenario, language);
    const settings = configuredState.settings;

    settings.DisplayCtrlr.MobileQrCodeEnabled = scenario.mobileQrCode;
    settings.DisplayCtrlr.MobileQrOnEndedView = scenario.mobileQrOnEndedView;
    settings.TariffCostCtrlr.ShowChargingCostInPanel = scenario.showChargingCostInPanel;
    settings.ReceiptCtrlr = {
        ...settings.ReceiptCtrlr,
        Enabled: scenario.receiptEnabled,
        OverrideQRWithReceiptLink: scenario.overrideQrWithReceiptLink ?? false,
        ReceiptUrl: scenario.receiptUrl ?? '',
        ShowReceiptOnMobileStatus: false,
    };

    endSession(configuredState.session.session, scenario.chargingEndReason, scenario.startSoc);
    return configuredState;
}

// A session stopped from the panel with the cable still connected, as sessmgr publishes it.
function endSession(session, chargingEndReason, startSoC) {
    Object.assign(session, {
        active: true,
        alarms: [],
        cableDisconnectedTimestamp: undefined,
        cableIsConnected: true,
        chargingEndReason,
        chargingEndSource: 'panel',
        chargingEndTime: '2026-01-01T12:25:00.000Z',
        chargingStartTime: '2026-01-01T12:00:00.000Z',
        chargingState: 'Stopped',
        chargingStateChangeTimestamp: '2026-01-01T12:25:00.000Z',
        endSoC: session.SoC,
        endTime: undefined,
        internalChargingEndReason: chargingEndReason,
        isCharging: false,
        isPreparing: false,
        powerkW: 0,
        powerW: 0,
        startSoC,
        stopAvailable: false,
    });
}

function configureAuthorizeToStopState(state, scenario, language) {
    const configuredState = configureChargingState(state, scenario, language);
    const settings = configuredState.settings;

    settings.DisplayCtrlr.MobileQrCodeEnabled = scenario.mobileQrCode;
    settings.AuthCtrlr.Enabled = true;
    settings.AuthCtrlr.AllowedAuthenticationMethods = scenario.authorizationMethods.join(', ');
    // Sessmgr asks for the card again only when local stop is not allowed for the session's method.
    settings.AuthCtrlr.RfidAllowLocalStop = false;
    settings.AuthCtrlr.EMVAllowLocalStop = false;
    if (scenario.emvPreAuthorizationCents !== undefined) {
        settings.TariffCostCtrlr.EmvPreAuthorizationCents = scenario.emvPreAuthorizationCents;
    }

    // Sessmgr chargingstop.ts: STOP pressed after authorizationValidUntil on an authorized session.
    Object.assign(configuredState.session.session, {
        authorizationMethod: scenario.sessionAuthorizationMethod,
        authorizationStartedInFreeMode: false,
        authorizationState: 'AUTHORIZED',
        authorizationValidUntil: '2026-01-01T12:00:10.000Z',
        authorized: true,
        authorizedTime: '2026-01-01T12:00:00.000Z',
        emvDeviceState: scenario.emvDeviceState || 'UNKNOWN',
        lastAuthorizedTime: '2026-01-01T12:00:00.000Z',
        stopWaitingForAuthentication: true,
    });
    // Sessmgr chargingstop.ts clears the stop wait before AuthorizedAndStopping; AuthorizationRefreshed alone, which asks the
    // driver to press STOP, comes from a card presented without STOP, so STOP is shown.
    if (['AuthorizationRefreshed', 'AuthorizedAndStopping'].includes(scenario.authorizationEvent)) {
        configuredState.session.session.stopWaitingForAuthentication = false;
    }
    return configuredState;
}

export async function createScenarioPublications({ language, repositoryRoot, scenario }) {
    // A popup scenario builds the state of its base scenario and opens the popup over it.
    const shape = scenario.baseState || scenario.name;
    const fixtureFile = FIXTURE_FILES[shape];
    if (!fixtureFile) {
        throw new Error(`scenario payload generation is not implemented yet: ${shape}`);
    }

    const fixturePath = path.join(repositoryRoot, FIXTURE_DIRECTORY, fixtureFile);
    const fixture = JSON.parse(await readFile(fixturePath, 'utf8'));
    let states;
    let systemStructure;

    if (shape === 'triple-charging') {
        const chargingFixturePath = path.join(repositoryRoot, FIXTURE_DIRECTORY, 'dual_charging.json');
        const chargingFixture = JSON.parse(await readFile(chargingFixturePath, 'utf8'));
        const chargingState = findSingleCcsState(chargingFixture);
        if (!chargingState) {
            throw new Error(`single CCS state was not found in fixture: ${chargingFixturePath}`);
        }
        // Every connector configured with a charging power charges; the others keep their recorded ready state.
        states = fixture.states.map((state) => {
            const connectorId = state.session.connectorId;
            if (connectorConfiguration(scenario, connectorId)?.chargingPowerKw === undefined) {
                return configureChargingState(state, scenario, language);
            }
            if (state.session.plugType === 'AC') {
                return configureChargingState(createChargingStateOn(state, chargingState, AC_REMOVED_SESSION_FIELDS), scenario, language);
            }
            if (connectorId !== chargingState.session.connectorId) {
                return configureChargingState(
                    createChargingStateOn(state, chargingState, CHADEMO_REMOVED_SESSION_FIELDS),
                    scenario,
                    language
                );
            }
            return configureChargingState(chargingState, scenario, language);
        });
        systemStructure = fixture.systemStructure;
    } else if (shape === 'dual-charging') {
        const readyFixturePath = path.join(repositoryRoot, FIXTURE_DIRECTORY, 'dual_ready.json');
        const readyFixture = JSON.parse(await readFile(readyFixturePath, 'utf8'));
        const chargingState = findSingleCcsState(fixture);
        const readyCcsState = findSingleCcsState(readyFixture);
        if (!chargingState || !readyCcsState) {
            throw new Error(`single CCS state was not found in fixture: ${fixturePath} or ${readyFixturePath}`);
        }
        // Every connector configured with a charging power charges (the left one only synthetically, Q30a); the others are ready.
        states = fixture.states.map((state) => {
            const charging = connectorConfiguration(scenario, state.session.connectorId)?.chargingPowerKw !== undefined;
            if (state === chargingState) {
                return configureChargingState(charging ? state : readyCcsState, scenario, language);
            }
            return configureChargingState(charging ? createChargingStateOn(state, chargingState, []) : state, scenario, language);
        });
        systemStructure = fixture.systemStructure;
    } else if (shape === 'single-ready' || shape === 'single-maintenance') {
        const sourceState = findSingleCcsState(fixture);
        if (!sourceState) {
            throw new Error(`single CCS state was not found in fixture: ${fixturePath}`);
        }
        states = [configureReadyState(sourceState, scenario, language)];
        systemStructure = createSingleSystemStructure(fixture.systemStructure);
    } else if (scenario.forcedPage === 'authToStop') {
        const sourceState = findSingleCcsState(fixture);
        if (!sourceState) {
            throw new Error(`single CCS state was not found in fixture: ${fixturePath}`);
        }
        states = [configureAuthorizeToStopState(sourceState, scenario, language)];
        systemStructure = createSingleSystemStructure(fixture.systemStructure);
    } else if (scenario.chargingState === 'WaitingCablePlugIn') {
        const sourceState = findSingleCcsState(fixture);
        if (!sourceState) {
            throw new Error(`single CCS state was not found in fixture: ${fixturePath}`);
        }
        states = [configureConnectCableState(sourceState, scenario, language)];
        systemStructure = createSingleSystemStructure(fixture.systemStructure);
    } else if (scenario.authorizationRequired) {
        const sourceState = findSingleCcsState(fixture);
        if (!sourceState) {
            throw new Error(`single CCS state was not found in fixture: ${fixturePath}`);
        }
        states = [configureAuthorizationPromptState(sourceState, scenario, language)];
        systemStructure = createSingleSystemStructure(fixture.systemStructure);
    } else if (shape.startsWith('single-') && scenario.chargingState) {
        const sourceState = findSingleCcsState(fixture);
        if (!sourceState) {
            throw new Error(`single CCS state was not found in fixture: ${fixturePath}`);
        }
        states = [configurePreparingState(sourceState, scenario, language)];
        systemStructure = createSingleSystemStructure(fixture.systemStructure);
    } else if (READY_SCENARIOS.includes(shape)) {
        states = fixture.states.map((state) => configureReadyState(state, scenario, language));
        systemStructure = configureReadySystemStructure(fixture.systemStructure, scenario);
    } else if (shape === 'single-charging' || shape === 'single-ended' || shape === 'reference-charging') {
        const sourceState = findSingleCcsState(fixture);
        if (!sourceState) {
            throw new Error(`single CCS state was not found in fixture: ${fixturePath}`);
        }
        states = [
            shape === 'single-ended'
                ? configureEndedState(sourceState, scenario, language)
                : configureChargingState(sourceState, scenario, language),
        ];
        systemStructure = createSingleSystemStructure(fixture.systemStructure);
    } else {
        states = fixture.states.map((state) => configureChargingState(state, scenario, language));
        systemStructure = fixture.systemStructure;
    }
    states = states.map((state) => applySessionFields(state, scenario));
    if (shape.startsWith('triple-')) {
        // The recorded triple fixture has isPreparing values that current sessmgr would not publish.
        states = states.map(withSessmgrIsPreparing);
    }
    if (scenario.factoryMode) {
        // Sessmgr lib/factoryMode.ts is charger wide, so every connector status carries it.
        states = states.map((state) => ({ ...state, session: { ...state.session, factoryMode: true } }));
    }

    const displayController = states[0]?.settings?.DisplayCtrlr;
    if (!displayController) {
        throw new Error(`display controller settings were not found in fixture: ${fixturePath}`);
    }
    if (scenario.displayController) {
        for (const state of states) {
            Object.assign(state.settings.DisplayCtrlr, scenario.displayController);
        }
    }
    if (scenario.tariffCostController) {
        for (const state of states) {
            Object.assign(state.settings.TariffCostCtrlr, scenario.tariffCostController);
        }
    }
    if (scenario.chargingHistory) {
        if (states.some(({ session }) => !session.session.chargingStartTime || session.session.chargingEndTime)) {
            throw new Error(`${scenario.name}: chargingHistory needs a charging session that has started and not ended`);
        }
        states = states.map((state) => chargingStateAtAge(state, scenario.chargingHistory, sessionAgeSeconds(state)));
    }

    // Every fixture playlist position is English-only operator content that replaces the panel's translated content.
    // A scenario's customer images are placeholders at image positions only (no operator texts, decision 2026-10-06).
    const playlist = { lastModified: fixture.playlist?.lastModified, ...customerImagePlaylistItems(scenario.customerImages) };

    const publications = [
        { topic: PLAYLIST_TOPIC, message: JSON.stringify(playlist), retain: true },
        { topic: SYSTEM_STRUCTURE_TOPIC, message: JSON.stringify(systemStructure), retain: true },
        { topic: PRODUCT_CODE_TOPIC, message: scenario.productCode || fixture.productCode || '', retain: true },
        {
            topic: DISPLAY_CONTROLLER_TOPIC,
            message: JSON.stringify(displayController),
            retain: true,
        },
        ...states.map((state) => {
            const dueTimes = countdownDueTimes(state, scenario);
            return refreshDueTimes({
                topic: panelStateTopic(state),
                message: JSON.stringify(state),
                retain: false,
                ...(dueTimes && { dueTimes }),
            });
        }),
        {
            // Panel-ui treats cloud 0 as online only if this was published within the last 60 seconds.
            topic: ONLINE_STATUS_TOPIC,
            message: JSON.stringify({
                config: { enabled: true },
                number: '0',
                online: scenario.online !== false,
                timestamp: new Date().toISOString(),
            }),
            retain: false,
        },
    ];

    if (scenario.chargerSerialNumber) {
        publications.push({ topic: CHARGER_SERIAL_TOPIC, message: scenario.chargerSerialNumber, retain: true });
    }
    publications.push(...createRegulatoryPublications(states, scenario));
    publications.push(...createReservationPublications(scenario));
    if (scenario.switchTo) {
        for (const state of states) {
            publications.push({
                topic: panelStateTopic(state),
                message: JSON.stringify(configureSwitchedState(state, scenario)),
                retain: false,
                phase: 'switched',
            });
        }
    }
    if (scenario.chargingHistory) {
        for (const ageSeconds of chargingHistoryStepAges(scenario.chargingHistory)) {
            for (const state of states) {
                publications.push({
                    topic: panelStateTopic(state),
                    message: JSON.stringify(chargingStateAtAge(state, scenario.chargingHistory, ageSeconds)),
                    retain: false,
                    phase: 'history',
                    ageSeconds,
                });
            }
        }
    }

    if (scenario.authorizationEvent) {
        publications.push(...states.map((state) => createAuthorizationEventPublication(state, scenario)));
    }

    if (scenario.systemInformation) {
        publications.push(...(await createSystemInformationPublications(scenario.systemInformation, states)));
    }

    if (scenario.initializing) {
        // Not retained: the broker keeps the retained charger status and system state of the last running stack.
        publications.push(...createInitializingPublications(scenario.initializing));
    }
    if (scenario.bootGraceMaintenance) {
        publications.push(createBootGraceMaintenancePublication(states));
    }
    if (scenario.chooseSide) {
        publications.push(createChooseSidePublication(states));
    }
    if (scenario.simpleNotice) {
        publications.push(createSimpleNoticePublication(states, scenario.simpleNotice));
    }
    if (scenario.displayMessage) {
        publications.push(createDisplayMessagePublication(states, scenario));
    }

    if (scenario.sessionHistory) {
        // Not retained, so the entries never outlive the capture; screenshot.js publishes them once the popup subscribes.
        for (const [slot, entry] of scenario.sessionHistory.entries()) {
            publications.push({
                topic: `kempower/1/0/session/history/${slot}`,
                message: JSON.stringify(entry),
                retain: false,
                phase: 'sessionHistory',
            });
        }
    }

    if (scenario.tariff) {
        publications.splice(4, 0, {
            topic: TARIFFS_TOPIC,
            message: JSON.stringify({ tariffs: [{ tariff: scenario.tariff }] }),
            retain: true,
        });
    } else if (scenario.tariffCurrency) {
        const tariffFixturePath = path.join(repositoryRoot, FIXTURE_DIRECTORY, TARIFF_FIXTURE_FILE);
        const tariffFixture = JSON.parse(await readFile(tariffFixturePath, 'utf8'));
        const tariff = structuredClone(findSingleCcsState(tariffFixture)?.session?.session?.paymentDetails?.readyTariff);
        if (!tariff) {
            throw new Error(`ready tariff was not found in fixture: ${tariffFixturePath}`);
        }
        tariff.currency = scenario.tariffCurrency;
        publications.splice(4, 0, {
            topic: TARIFFS_TOPIC,
            message: JSON.stringify({ tariffs: [{ tariff }] }),
            retain: true,
        });
    } else {
        // An empty retained message clears a tariff left on the broker by an earlier scenario.
        publications.splice(4, 0, { topic: TARIFFS_TOPIC, message: '', retain: true });
    }
    // Panel-ui reads Enabled and the Show* flags from this retained topic, not from the connector state settings.
    publications.splice(4, 0, {
        topic: TARIFF_COST_CONTROLLER_TOPIC,
        message: JSON.stringify(states[0].settings.TariffCostCtrlr),
        retain: true,
    });

    return publications;
}
