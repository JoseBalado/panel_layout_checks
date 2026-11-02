import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {
    bootGraceMaintenanceReasons,
    chargingHistoryStepAges,
    chargingStateAtAge,
    createScenarioPublications,
    refreshDueTimes,
} from '../src/scenario.js';

const projectDirectory = path.resolve(import.meta.dirname, '..');
const repositoryRoot = path.resolve(projectDirectory, '../charger-node-mono');

function fixtureAgeSeconds(state) {
    return (Date.parse(state.session.timestamp) - Date.parse(state.session.session.chargingStartTime)) / 1000;
}

test('publishes a plug type for every connector of every scenario', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    for (const scenario of configuration.scenarios) {
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const sessions = publications
            .filter(({ topic }) => topic.startsWith('kempower/panel/state/'))
            .map(({ message }) => JSON.parse(message).session);
        for (const session of sessions) {
            assert.ok(session.plugType, `${scenario.name} connector ${session.connectorId} has no plugType`);
        }
    }
});

test('publishes an explicit cloud online status, offline only for the simulated reference', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    for (const scenario of configuration.scenarios) {
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const status = publications.find(({ topic }) => topic === 'kempower/onlinestatus/0');
        assert.equal(status.retain, false);
        assert.equal(JSON.parse(status.message).online, scenario.name !== 'reference-charging', scenario.name);
    }
});

test('publishes the station config without operator playlist content and with explicit tariffs', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    for (const scenario of configuration.scenarios) {
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const config = (topic) => publications.find((publication) => publication.topic === topic);
        const state = JSON.parse(publications.find(({ topic }) => topic.startsWith('kempower/panel/state/')).message);

        const playlist = JSON.parse(config('kempower/config/playlist').message);
        assert.deepEqual(Object.keys(playlist), ['lastModified', ...Object.keys(scenario.customerImages ?? {})], scenario.name);
        for (const [position, size] of Object.entries(scenario.customerImages ?? {})) {
            assert.deepEqual(
                playlist[position],
                { type: 'image', url: `customer_images/${position}-${size}.svg`, cloudUrl: `https://customer-images.invalid/${position}-${size}.svg` },
                scenario.name
            );
        }
        assert.equal(config('kempower/config/TariffCostCtrlr').retain, true, scenario.name);
        assert.deepEqual(JSON.parse(config('kempower/config/TariffCostCtrlr').message), state.settings.TariffCostCtrlr, scenario.name);
        assert.equal(config('kempower/config/tariffs').retain, true, scenario.name);
        assert.equal(config('kempower/config/tariffs').message === '', !scenario.tariffCurrency && !scenario.tariff, scenario.name);
    }
});

test('publishes the messages of its base scenario for every customer-image scenario, except the playlist', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenarios = configuration.scenarios.filter(({ customerImages }) => customerImages);
    assert.ok(scenarios.length > 0);
    const comparable = (publications) =>
        publications
            .filter(({ topic }) => !['kempower/config/playlist', 'kempower/onlinestatus/0'].includes(topic))
            .map((publication) => refreshDueTimes(publication, 0));
    for (const scenario of scenarios) {
        // A screensaver scenario is a new state: it shortens the screensaver timeout, and may end or add sessions. An
        // authToStopImage scenario is a REMOTE_AUTH session, which no scenario without images has. A popup's base is the
        // scenario of the same name without the -customer-image suffix.
        const { customerImages, expectedCustomerImages, ...withoutImages } = scenario;
        const baseName = scenario.popup ? scenario.name.replace(/-customer-image$/, '') : scenario.baseState;
        const base =
            customerImages.screensaver || customerImages.authToStopImage
                ? withoutImages
                : configuration.scenarios.find(({ name }) => name === baseName);
        assert.ok(base, scenario.name);
        const [publications, basePublications] = await Promise.all(
            [scenario, base].map((source) => createScenarioPublications({ language: 'en', repositoryRoot, scenario: source }))
        );
        assert.deepEqual(comparable(publications), comparable(basePublications), scenario.name);
    }
});

test('filters single ready to the recorded connector 2 with explicit station metadata', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = configuration.scenarios.find(({ name }) => name === 'single-ready');
    const publications = await createScenarioPublications({ language: 'hu', repositoryRoot, scenario });

    const structure = JSON.parse(publications.find(({ topic }) => topic === 'kempower/config/system_structure').message);
    const statePublications = publications.filter(({ topic }) => topic.startsWith('kempower/panel/state/'));
    const states = statePublications.map(({ message }) => JSON.parse(message));
    const [{ session, settings }] = states;

    assert.deepEqual(
        structure.outputs.map(({ symbol, connectors }) => [
            symbol,
            connectors.map(({ satellite, connector, type }) => [satellite, connector, type]),
        ]),
        [['output_S1_C2', [[1, 2, 'ccs']]]]
    );
    assert.deepEqual(structure.static_routing.data, [{ from: ['pmc_1B'], to: 'output_S1_C2' }]);
    assert.deepEqual(statePublications.map(({ topic }) => topic), ['kempower/panel/state/1/2']);
    assert.deepEqual(
        {
            connectorId: session.connectorId,
            satelliteId: session.satelliteId,
            available: session.available,
            disabled: session.disabled,
            hwFailure: session.hwFailure,
            active: session.session.active,
            plugType: session.plugType,
            plugTypeDetail: session.plugTypeDetail,
            maxPowerkW: session.maxPowerkW,
            maxPowerkWPresent: session.maxPowerkWPresent,
        },
        {
            connectorId: 2,
            satelliteId: 1,
            available: true,
            disabled: false,
            hwFailure: false,
            active: false,
            plugType: 'CCS',
            plugTypeDetail: 'CCS2',
            maxPowerkW: 40,
            maxPowerkWPresent: 40,
        }
    );
    assert.deepEqual(
        {
            Number: settings.DisplayMessageCtrlr.Number,
            MaxPowerDisplay: settings.DisplayMessageCtrlr.MaxPowerDisplay,
            SupplementaryNote: settings.DisplayMessageCtrlr.SupplementaryNote,
        },
        { Number: '2', MaxPowerDisplay: '40', SupplementaryNote: '40 kW' }
    );
    assert.equal(settings.DisplayCtrlr.DefaultUiLanguage, 'hu');
    assert.equal(settings.DisplayCtrlr.MobileQrCodeEnabled, false);
    assert.equal(settings.DisplayCtrlr.ShowPlugTypeIcon, true);
    assert.equal(settings.AuthCtrlr.Enabled, false);
    assert.equal(settings.AuthCtrlr.AllowedAuthenticationMethods, '');
    assert.deepEqual(
        JSON.parse(publications.find(({ topic }) => topic === 'kempower/config/DisplayCtrlr').message),
        settings.DisplayCtrlr
    );
    assert.equal(publications.find(({ topic }) => topic === 'kempower/config/productcode').message, 'T500P40C5CS');
});

test('normalizes dual ready into two current CCS connector publications', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = configuration.scenarios.find(({ name }) => name === 'dual-ready');
    const publications = await createScenarioPublications({ language: 'hu', repositoryRoot, scenario });

    const structurePublication = publications.find(({ topic }) => topic === 'kempower/config/system_structure');
    const structure = JSON.parse(structurePublication.message);
    const statePublications = publications.filter(({ topic }) => topic.startsWith('kempower/panel/state/'));
    const states = statePublications.map(({ message }) => JSON.parse(message));

    assert.deepEqual(
        structure.outputs.flatMap(({ connectors }) => connectors.map(({ type }) => type)),
        ['ccs', 'ccs']
    );
    assert.deepEqual(
        statePublications.map(({ topic }) => topic),
        ['kempower/panel/state/1/1', 'kempower/panel/state/1/2']
    );
    assert.deepEqual(
        states.map(({ session }) => session.plugType),
        ['CCS', 'CCS']
    );
    assert.deepEqual(
        states.map(({ session }) => session.plugTypeDetail),
        ['CCS2', 'CCS2']
    );
    assert.deepEqual(
        states.map(({ settings }) => settings.DisplayMessageCtrlr.Number),
        ['', '2']
    );
    assert.equal(states.every(({ session }) => session.maxPowerkW === 40), true);
    assert.equal(states.every(({ session }) => session.session.active === false), true);
    assert.equal(states.every(({ settings }) => settings.DisplayCtrlr.DefaultUiLanguage === 'hu'), true);
    assert.equal(states.every(({ settings }) => settings.DisplayCtrlr.MobileQrCodeEnabled === false), true);
    assert.equal(states.every(({ settings }) => settings.AuthCtrlr.Enabled === false), true);
    assert.equal(
        publications.find(({ topic }) => topic === 'kempower/config/productcode').message,
        'T500P40CC5CS'
    );
});

test('disables only the right connector of dual unavailable with a remote reason', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = configuration.scenarios.find(({ name }) => name === 'dual-unavailable');
    const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });

    const states = publications
        .filter(({ topic }) => topic.startsWith('kempower/panel/state/'))
        .map(({ message }) => JSON.parse(message).session);

    assert.deepEqual(
        states.map(({ connectorId, available, disabled, disabledReason, unavailableReason }) => ({
            connectorId,
            available,
            disabled,
            disabledReason,
            unavailableReason,
        })),
        [
            { connectorId: 1, available: true, disabled: false, disabledReason: undefined, unavailableReason: [] },
            { connectorId: 2, available: false, disabled: true, disabledReason: 'REMOTE', unavailableReason: ['DISABLED'] },
        ]
    );
    assert.equal(states.every(({ session }) => session.active === false), true);
});

test('disables the only connector of single maintenance so the station overlay is shown', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = configuration.scenarios.find(({ name }) => name === 'single-maintenance');
    const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });

    const structure = JSON.parse(publications.find(({ topic }) => topic === 'kempower/config/system_structure').message);
    const statePublications = publications.filter(({ topic }) => topic.startsWith('kempower/panel/state/'));
    const { session } = JSON.parse(statePublications[0].message);

    assert.deepEqual(
        structure.outputs.flatMap(({ connectors }) => connectors.map(({ satellite, connector }) => [satellite, connector])),
        [[1, 2]]
    );
    assert.deepEqual(
        statePublications.map(({ topic }) => topic),
        ['kempower/panel/state/1/2']
    );
    assert.deepEqual(
        {
            available: session.available,
            disabled: session.disabled,
            disabledReason: session.disabledReason,
            unavailableReason: session.unavailableReason,
        },
        { available: false, disabled: true, disabledReason: 'REMOTE', unavailableReason: ['DISABLED'] }
    );
    assert.equal(session.session.active, false);
    assert.deepEqual(
        publications.find(({ topic }) => topic === 'kempower/config/external_serialnumber'),
        { topic: 'kempower/config/external_serialnumber', message: 'ABC123', retain: true }
    );
});

test('sets factory mode on the connector status of single ready and changes nothing else', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = configuration.scenarios.find(({ name }) => name === 'single-factory-mode');
    const { factoryMode: _factoryMode, ...withoutFactoryMode } = scenario;
    const states = async (candidate) =>
        (await createScenarioPublications({ language: 'en', repositoryRoot, scenario: candidate }))
            .filter(({ topic }) => topic.startsWith('kempower/panel/state/'))
            .map(({ message }) => JSON.parse(message));

    const [state] = await states(scenario);
    const [unchangedState] = await states(withoutFactoryMode);

    assert.equal(scenario.baseState, 'single-ready');
    assert.equal(unchangedState.session.factoryMode, false);
    assert.equal(state.session.factoryMode, true);
    assert.equal(state.session.session.factoryMode, undefined);
    assert.deepEqual({ ...state, session: { ...state.session, factoryMode: false } }, unchangedState);
});

test('stops the equipment of single maintenance on a trolley so the power-switch-off alert replaces the station overlay', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = configuration.scenarios.find(({ name }) => name === 'single-power-switch-off');
    const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });

    const structure = JSON.parse(publications.find(({ topic }) => topic === 'kempower/config/system_structure').message);
    const [{ session }] = publications
        .filter(({ topic }) => topic.startsWith('kempower/panel/state/'))
        .map(({ message }) => JSON.parse(message));

    assert.equal(scenario.baseState, 'single-maintenance');
    // app.component.html shows app-main-switch-alert only on a TROLLEY system.
    assert.equal(structure.type, 'TROLLEY');
    assert.deepEqual(
        {
            available: session.available,
            disabled: session.disabled,
            disabledReason: session.disabledReason,
            unavailableReason: session.unavailableReason,
        },
        { available: false, disabled: true, disabledReason: 'EQUIPMENT_STOP', unavailableReason: ['DISABLED'] }
    );
});

test('publishes the power-on self test charger status and progress not retained, only for the initializing scenario', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const initializingTopics = new Set(['kempower/chargerstatus', 'kempower/system_state']);
    for (const scenario of configuration.scenarios) {
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const initializing = publications.filter(({ phase }) => phase === 'initializing');
        assert.equal(publications.some(({ topic }) => topic === 'kempower/system_state'), Boolean(scenario.initializing), scenario.name);
        assert.equal(initializing.length > 0, Boolean(scenario.initializing), scenario.name);
        if (!scenario.initializing) {
            continue;
        }

        const messages = Object.fromEntries(initializing.map(({ topic, message }) => [topic, JSON.parse(message)]));
        assert.equal(scenario.name, 'single-initializing');
        assert.deepEqual(new Set(initializing.map(({ topic }) => topic)), initializingTopics);
        assert.ok(initializing.every(({ retain }) => retain === false));
        assert.equal(messages['kempower/system_state'].state, 'POWER_ON_SELF_TEST');
        assert.deepEqual(messages['kempower/system_state'].progress, scenario.initializing);
        assert.deepEqual(
            {
                available: messages['kempower/chargerstatus'].available,
                isInitializing: messages['kempower/chargerstatus'].isInitializing,
                unavailableReason: messages['kempower/chargerstatus'].unavailableReason,
                connectorsUnavailableReasons: messages['kempower/chargerstatus'].connectorsUnavailableReasons,
            },
            {
                available: false,
                isInitializing: true,
                unavailableReason: ['POWER_ON_SELF_TEST'],
                connectorsUnavailableReasons: ['POWER_ON_SELF_TEST'],
            }
        );
    }
});

test('publishes the boot-grace charger status not retained, with the reasons sessmgr and panel-ui derive', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    for (const scenario of configuration.scenarios) {
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const bootGrace = publications.filter(({ phase }) => phase === 'bootGraceMaintenance');
        assert.equal(bootGrace.length > 0, Boolean(scenario.bootGraceMaintenance), scenario.name);
        if (!scenario.bootGraceMaintenance) {
            continue;
        }

        assert.equal(scenario.name, 'single-maintenance-boot-grace');
        const [publication] = bootGrace;
        const status = JSON.parse(publication.message);
        const session = JSON.parse(publications.find(({ topic }) => topic === 'kempower/panel/state/1/2').message).session;
        assert.equal(publication.topic, 'kempower/chargerstatus');
        assert.equal(publication.retain, false);
        assert.deepEqual(
            {
                available: session.available,
                disabled: session.disabled,
                disabledReason: session.disabledReason,
                commNotReady: session.commNotReady,
                commNotReadyReasons: session.commNotReadyReasons,
                hwFailure: session.hwFailure,
                unavailableReason: session.unavailableReason,
            },
            {
                available: false,
                disabled: true,
                disabledReason: 'REMOTE,SYSTEMSTATE',
                commNotReady: true,
                commNotReadyReasons: ['PILOT_INIT'],
                hwFailure: true,
                unavailableReason: ['DISABLED', 'COMM_NOT_READY', 'HW_FAILURE'],
            }
        );
        assert.deepEqual(
            {
                available: status.available,
                isInitializing: status.isInitializing,
                unavailableReason: status.unavailableReason,
                connectorsUnavailableReasons: status.connectorsUnavailableReasons,
            },
            {
                available: false,
                isInitializing: false,
                unavailableReason: ['CONNECTORS_UNAVAILABLE'],
                connectorsUnavailableReasons: ['DISABLED', 'COMM_NOT_READY', 'HW_FAILURE'],
            }
        );
        assert.equal(publication.initReason, 'CONNECTORS_UNAVAILABLE,DISABLED,COMM_NOT_READY,HW_FAILURE');
        assert.equal(
            publication.maintenanceReason,
            'CONNECTORS_UNAVAILABLE DISABLED COMM_NOT_READY HW_FAILURE PILOT_INIT PARTIALLY_OK RUNTIME_PMC_ERROR RT_PMC_TEMPERATURE_SENSOR_BROKEN REMOTE SYSTEMSTATE'
        );
    }
});

test('publishes the choose-side request not retained, with every unauthorized connector allowed', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    for (const scenario of configuration.scenarios) {
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const chooseSide = publications.filter(({ phase }) => phase === 'chooseSide');
        assert.equal(chooseSide.length, scenario.chooseSide ? 1 : 0, scenario.name);
        if (!scenario.chooseSide) {
            continue;
        }

        const [publication] = chooseSide;
        assert.equal(publication.topic, 'kempower/1/0/panel/request/choose_side/show');
        assert.equal(publication.retain, false);
        assert.deepEqual(JSON.parse(publication.message), {
            matches: scenario.connectors.map(({ connectorId }) => ({ kpConnectorId: connectorId, matchType: 'ALLOWED' })),
            timeoutMs: 10_000,
        });
    }
});

test('publishes the display message list retained after language selection and restores the empty list NCM publishes', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    let checked = 0;
    for (const scenario of configuration.scenarios) {
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const displayMessages = publications.filter(({ phase }) => phase === 'displayMessage');
        assert.equal(displayMessages.length, scenario.displayMessage ? 1 : 0, scenario.name);
        if (!scenario.displayMessage) {
            continue;
        }

        const [publication] = displayMessages;
        const state = JSON.parse(publications.find(({ topic }) => topic === 'kempower/panel/state/1/2').message);
        assert.equal(publication.topic, 'kempower/1/2/displayMessage');
        assert.equal(publication.retain, true);
        assert.equal(publication.clearAfterCapture, true);
        assert.equal(publication.clearMessage, '{"messages":[]}');
        const { messages } = JSON.parse(publication.message);
        assert.equal(messages.length, scenario.displayMessage.messages.length);
        for (const [index, expected] of scenario.displayMessage.messages.entries()) {
            const message = messages[index];
            assert.equal(message.id, expected.id);
            assert.deepEqual(message.message, expected.message);
            assert.deepEqual(message.display, { name: '', evse: { id: 12 } });
            assert.equal(message.transactionId, expected.ofSession ? state.session.session.id : undefined);
            assert.equal('ofSession' in message || 'endInSeconds' in message, false);
            if (expected.endInSeconds) {
                assert.equal(publication.dueTimes[`messages.${index}.endDateTime`], expected.endInSeconds);
                const secondsAhead = (Date.parse(message.endDateTime) - Date.now()) / 1000;
                assert.ok(secondsAhead > expected.endInSeconds - 5 && secondsAhead <= expected.endInSeconds, scenario.name);
            }
        }
        checked += 1;
    }
    assert.ok(checked >= 4);
});

test('publishes the simple-notice card-read event not retained, as sessmgr sends it', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const events = [];
    for (const scenario of configuration.scenarios) {
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const notices = publications.filter(({ phase }) => phase === 'simpleNotice');
        assert.equal(notices.length, scenario.simpleNotice ? 1 : 0, scenario.name);
        if (!scenario.simpleNotice) {
            continue;
        }

        const [publication] = notices;
        const { event } = scenario.simpleNotice;
        assert.equal(publication.topic, 'kempower/1/0/authorizationevent');
        assert.equal(publication.retain, false);
        const connectorId = (scenario.connectors ?? [{ connectorId: 2 }])[0].connectorId;
        assert.deepEqual(
            JSON.parse(publication.message),
            event === 'AuthorizationReadingCard' ? { type: event, kpConId: connectorId } : { type: event }
        );
        const states = publications.filter(({ topic }) => topic.startsWith('kempower/panel/state/')).map(({ message }) => JSON.parse(message));
        for (const state of states) {
            assert.equal(state.settings.AuthCtrlr.Enabled, event === 'AuthorizationReadingCard', scenario.name);
        }
        events.push(event);
    }
    assert.deepEqual([...new Set(events)].sort(), ['AuthorizationNotEnabled', 'AuthorizationReadingCard']);
});

test('builds the maintenance reason line as panel-ui does', () => {
    const status = { unavailableReason: ['CONNECTORS_UNAVAILABLE'], connectorsUnavailableReasons: ['HW_FAILURE'] };
    // A connector that is not disabled adds no codes of its own.
    assert.deepEqual(bootGraceMaintenanceReasons(status, [{ disabled: false, hwFailureReasons: ['BROKEN'] }]), {
        initReason: 'CONNECTORS_UNAVAILABLE,HW_FAILURE',
        maintenanceReason: 'CONNECTORS_UNAVAILABLE HW_FAILURE',
    });
    // Every connector disabled: their codes follow, once each, without the reasons panel-ui ignores.
    assert.deepEqual(
        bootGraceMaintenanceReasons({ ...status, connectorsUnavailableReasons: ['DISABLED'] }, [
            { disabled: true, disabledReason: 'REMOTE, RESERVED', hwFailureReasons: [] },
            { disabled: true, disabledReason: 'REMOTE', commNotReadyReasons: ['PILOT'] },
        ]),
        { initReason: 'CONNECTORS_UNAVAILABLE,DISABLED', maintenanceReason: 'CONNECTORS_UNAVAILABLE DISABLED REMOTE PILOT' }
    );
    // Only ignored disable reasons: the connectors do not count as disabled.
    assert.equal(
        bootGraceMaintenanceReasons({}, [{ disabled: true, disabledReason: 'WAITING_AUTH', hwFailureReasons: ['BROKEN'] }]).maintenanceReason,
        'UNKNOWN'
    );
});

for (const [name, disabledConnectorId] of [
    ['triple-unavailable-ac', 3],
    ['triple-unavailable-ccs', 2],
]) {
    test(`disables only connector ${disabledConnectorId} of ${name} with a remote reason`, async () => {
        const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
        const scenario = configuration.scenarios.find((candidate) => candidate.name === name);
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });

        const structure = JSON.parse(
            publications.find(({ topic }) => topic === 'kempower/config/system_structure').message
        );
        const states = publications
            .filter(({ topic }) => topic.startsWith('kempower/panel/state/'))
            .map(({ message }) => JSON.parse(message).session);

        assert.deepEqual(
            structure.outputs.flatMap(({ connectors }) => connectors.map(({ type }) => type)),
            ['chademo', 'ccs', 'ac']
        );
        assert.deepEqual(
            states.map(({ connectorId, available, disabled, disabledReason, unavailableReason }) => ({
                connectorId,
                available,
                disabled,
                disabledReason,
                unavailableReason,
            })),
            [1, 2, 3].map((connectorId) =>
                connectorId === disabledConnectorId
                    ? { connectorId, available: false, disabled: true, disabledReason: 'REMOTE', unavailableReason: ['DISABLED'] }
                    : { connectorId, available: true, disabled: false, disabledReason: undefined, unavailableReason: [] }
            )
        );
        assert.equal(states.every(({ session }) => session.active === false), true);
    });
}

for (const [name, expectedReasons] of [
    ['triple-hw-failure-ccs-medium', ['PARTIALLY_OK', 'RUNTIME_PMC_ERROR']],
    ['triple-hw-failure-ccs-long', ['PARTIALLY_OK', 'RUNTIME_PMC_ERROR', 'RT_PMC_TEMPERATURE_SENSOR_BROKEN']],
]) {
    test(`marks only the right CCS connector of ${name} as a hardware failure disabled by SYSTEMSTATE`, async () => {
        const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
        const scenario = configuration.scenarios.find((candidate) => candidate.name === name);
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });

        const states = publications
            .filter(({ topic }) => topic.startsWith('kempower/panel/state/'))
            .map(({ message }) => JSON.parse(message).session);

        assert.deepEqual(
            states.map(({ connectorId, available, disabled, disabledReason, hwFailure, hwFailureReasons, unavailableReason }) => ({
                connectorId,
                available,
                disabled,
                disabledReason,
                hwFailure,
                hwFailureReasons,
                unavailableReason,
            })),
            [1, 2, 3].map((connectorId) =>
                connectorId === 2
                    ? {
                          connectorId,
                          available: false,
                          disabled: true,
                          disabledReason: 'SYSTEMSTATE',
                          hwFailure: true,
                          hwFailureReasons: expectedReasons,
                          unavailableReason: ['DISABLED', 'HW_FAILURE'],
                      }
                    : {
                          connectorId,
                          available: true,
                          disabled: false,
                          disabledReason: undefined,
                          hwFailure: false,
                          hwFailureReasons: [],
                          unavailableReason: [],
                      }
            )
        );
    });
}

test('normalizes triple ready while preserving its recorded topology and routing', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = configuration.scenarios.find(({ name }) => name === 'triple-ready');
    const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });

    const structurePublication = publications.find(({ topic }) => topic === 'kempower/config/system_structure');
    const structure = JSON.parse(structurePublication.message);
    const statePublications = publications.filter(({ topic }) => topic.startsWith('kempower/panel/state/'));
    const states = statePublications.map(({ message }) => JSON.parse(message));

    assert.equal(structure.outputs.length, 3);
    assert.deepEqual(
        structure.outputs.flatMap(({ connectors }) => connectors.map(({ type }) => type)),
        ['chademo', 'ccs', 'ac']
    );
    assert.deepEqual(
        structure.static_routing.data.map(({ to }) => to),
        ['output_S1_C2', 'output_S1_C1']
    );
    assert.deepEqual(
        statePublications.map(({ topic }) => topic),
        ['kempower/panel/state/1/1', 'kempower/panel/state/1/2', 'kempower/panel/state/1/3']
    );
    assert.deepEqual(
        states.map(({ session }) => session.plugType),
        ['CHAdeMO', 'CCS', 'AC']
    );
    assert.deepEqual(
        states.map(({ session }) => session.plugTypeDetail),
        [undefined, 'CCS2', undefined]
    );
    assert.deepEqual(
        states.map(({ session }) => session.maxPowerkW),
        [40, 40, 22]
    );
    assert.deepEqual(
        states.map(({ settings }) => settings.DisplayMessageCtrlr.Number),
        ['A', 'B', 'C']
    );
    assert.deepEqual(
        states.map(({ settings }) => settings.DisplayMessageCtrlr.SupplementaryNote),
        ['20 - 40 kW', '20 - 40 kW', '3.6 - 22 kW']
    );
    assert.equal(states.every(({ session }) => session.session.active === false), true);
    assert.equal(states.every(({ settings }) => settings.DisplayCtrlr.DefaultUiLanguage === 'en'), true);
    assert.equal(states.every(({ settings }) => settings.DisplayCtrlr.MobileQrCodeEnabled === true), true);
    assert.equal(states.every(({ settings }) => settings.AuthCtrlr.Enabled === false), true);
    assert.equal(
        publications.find(({ topic }) => topic === 'kempower/config/productcode').message,
        'C501P80DC5BSD4'
    );
});

test('composes triple charging from the triple structure and charging connector state', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = configuration.scenarios.find(({ name }) => name === 'triple-charging');
    const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });

    const structurePublication = publications.find(({ topic }) => topic === 'kempower/config/system_structure');
    const structure = JSON.parse(structurePublication.message);
    const statePublications = publications.filter(({ topic }) => topic.startsWith('kempower/panel/state/'));
    const states = statePublications.map(({ message }) => JSON.parse(message));
    const chargingState = states.find(({ session }) => session.connectorId === 2);

    assert.equal(structure.outputs.length, 3);
    assert.deepEqual(
        statePublications.map(({ topic }) => topic),
        ['kempower/panel/state/1/1', 'kempower/panel/state/1/2', 'kempower/panel/state/1/3']
    );
    assert.equal(chargingState.session.session.active, true);
    assert.equal(chargingState.session.session.isCharging, true);
    assert.equal(chargingState.session.session.powerkW, 38);
    assert.equal(chargingState.session.session.SoC, 19);
});

test('charges each dual connector that has a charging power and keeps the other ready', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const sessionsOf = async (name) => {
        const scenario = configuration.scenarios.find((candidate) => candidate.name === name);
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        return Object.fromEntries(
            publications
                .filter(({ topic }) => topic.startsWith('kempower/panel/state/'))
                .map(({ message }) => JSON.parse(message).session)
                .map((session) => [session.connectorId, session])
        );
    };

    const left = await sessionsOf('dual-charging-left');
    assert.equal(left[1].session.isCharging, true);
    assert.equal(left[1].session.active, true);
    assert.equal(left[1].session.powerkW, 38);
    assert.equal(left[1].session.SoC, 19);
    assert.equal(left[1].plugType, 'CCS');
    assert.equal(left[2].session.isCharging, undefined);
    assert.equal(left[2].session.active, false);

    const both = await sessionsOf('dual-charging-both');
    assert.deepEqual(
        [1, 2].map((connectorId) => [both[connectorId].session.isCharging, both[connectorId].session.powerkW, both[connectorId].session.SoC]),
        [
            [true, 38, 19],
            [true, 21, 87],
        ]
    );
});

test('charges the triple AC connector with a sessmgr-like AC session when it has a charging power', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = configuration.scenarios.find(({ name }) => name === 'popup-charging-details-triple-ac');
    const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
    const states = publications
        .filter(({ topic }) => topic.startsWith('kempower/panel/state/'))
        .map(({ message }) => JSON.parse(message));
    const byConnector = Object.fromEntries(states.map((state) => [state.session.connectorId, state.session]));
    const acSession = byConnector[3].session;

    assert.deepEqual(Object.keys(byConnector), ['1', '2', '3']);
    assert.equal(byConnector[2].session.isCharging, false);
    assert.equal(byConnector[3].plugType, 'AC');
    assert.equal(byConnector[3].maxPowerkW, 22);
    assert.equal(acSession.isCharging, true);
    assert.equal(acSession.active, true);
    assert.equal(acSession.powerkW, 11);
    assert.equal(acSession.powerW, 11000);
    assert.deepEqual(acSession.phases, [
        { number: 1, current: 16, voltage: 230, powerW: 3667 },
        { number: 2, current: 16, voltage: 230, powerW: 3667 },
        { number: 3, current: 16, voltage: 230, powerW: 3667 },
    ]);
    assert.equal(acSession.currentReservation, 16);
    for (const field of ['SoC', 'startSoC', 'voltage', 'current', 'pin1temp', 'pin2temp', 'powerLimitation', 'vehicleMacAddress']) {
        assert.equal(field in acSession, false, field);
    }
    assert.equal(acSession.evPresent, true);
    assert.ok(acSession.chargingStartTime);
    assert.ok(Date.parse(byConnector[3].timestamp) > Date.parse(acSession.chargingStartTime));
});

test('charges every triple connector that has a charging power and ends the ones marked chargingEnded', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const sessions = async (name) => {
        const scenario = configuration.scenarios.find((candidate) => candidate.name === name);
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        return Object.fromEntries(
            publications
                .filter(({ topic }) => topic.startsWith('kempower/panel/state/'))
                .map(({ message }) => JSON.parse(message).session)
                .map((session) => [session.connectorId, session])
        );
    };
    const charging = await sessions('triple-screensaver-all-charging');
    assert.deepEqual(Object.values(charging).map(({ plugType }) => plugType), ['CHAdeMO', 'CCS', 'AC']);
    for (const { session } of Object.values(charging)) {
        assert.equal(session.isCharging, true);
        assert.equal(session.SoC, 100);
    }
    assert.ok('voltage' in charging[1].session);
    assert.equal('voltage' in charging[3].session, false);
    for (const field of ['voltageCategory', 'pin1temp', 'vehicleMacAddress', 'isTlsSession', 'evPresent']) {
        assert.equal(field in charging[1].session, false, field);
    }
    assert.equal(charging[2].session.voltageCategory, '400V');

    const ended = await sessions('triple-screensaver-all-ended');
    for (const { session } of Object.values(ended)) {
        assert.equal(session.isCharging, false);
        assert.equal(session.chargingState, 'Stopped');
        assert.equal(session.chargingEndReason, 'Local');
        assert.ok(session.chargingEndTime);
        assert.equal(session.powerkW, 0);
        assert.equal(session.endSoC, 100);
    }
});

test('publishes the isPreparing sessmgr derives for triple connectors', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const sessionsOf = async (name) => {
        const scenario = configuration.scenarios.find((candidate) => candidate.name === name);
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        return Object.fromEntries(
            publications
                .filter(({ topic }) => topic.startsWith('kempower/panel/state/'))
                .map(({ message }) => JSON.parse(message).session)
                .map((session) => [session.connectorId, session])
        );
    };
    const preparing = (sessions) => Object.values(sessions).map((session) => [session.isPreparing, session.session.isPreparing]);

    assert.deepEqual(preparing(await sessionsOf('triple-ready')), [[false, false], [false, false], [false, false]]);
    assert.deepEqual(preparing(await sessionsOf('triple-check-connection-chademo')), [[true, true], [false, false], [false, false]]);
    assert.deepEqual(preparing(await sessionsOf('triple-locking-failed-ac')), [[false, false], [false, false], [true, true]]);
    assert.deepEqual(preparing(await sessionsOf('triple-charging-all')), [[false, false], [false, false], [false, false]]);
});

test('charges exactly the configured connectors of the mirrored and simultaneous triple scenarios', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const expected = {
        'triple-charging-left': { 1: [38, 19] },
        'triple-charging-middle': { 3: [11, undefined] },
        'triple-charging-left-right': { 1: [38, 19], 2: [21, 87] },
        'triple-charging-middle-right': { 2: [21, 87], 3: [11, undefined] },
        'triple-charging-left-middle': { 1: [38, 19], 3: [11, undefined] },
        'triple-charging-all': { 1: [38, 19], 2: [21, 87], 3: [11, undefined] },
    };
    for (const [name, chargingConnectors] of Object.entries(expected)) {
        const scenario = configuration.scenarios.find((candidate) => candidate.name === name);
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const sessions = publications
            .filter(({ topic }) => topic.startsWith('kempower/panel/state/'))
            .map(({ message }) => JSON.parse(message).session);
        assert.deepEqual(sessions.map(({ connectorId }) => connectorId), [1, 2, 3], name);
        for (const { connectorId, session } of sessions) {
            const charging = chargingConnectors[connectorId];
            assert.equal(session.isCharging, Boolean(charging), `${name} connector ${connectorId}`);
            if (charging) {
                assert.deepEqual([session.powerkW, session.SoC], charging, `${name} connector ${connectorId}`);
            }
        }
    }
});

test('filters single charging to the recorded CCS session on connector 2 with explicit metadata and no simulation mode', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = configuration.scenarios.find(({ name }) => name === 'single-charging');
    const publications = await createScenarioPublications({ language: 'de', repositoryRoot, scenario });

    const structure = JSON.parse(publications.find(({ topic }) => topic === 'kempower/config/system_structure').message);
    const statePublications = publications.filter(({ topic }) => topic.startsWith('kempower/panel/state/'));
    const [{ session, settings }] = statePublications.map(({ message }) => JSON.parse(message));

    assert.deepEqual(
        structure.outputs.map(({ symbol, connectors }) => [
            symbol,
            connectors.map(({ satellite, connector, type }) => [satellite, connector, type]),
        ]),
        [['output_S1_C2', [[1, 2, 'ccs']]]]
    );
    assert.deepEqual(structure.static_routing.data, [{ from: ['pmc_1B'], to: 'output_S1_C2' }]);
    assert.deepEqual(
        statePublications.map(({ topic, retain }) => [topic, retain]),
        [['kempower/panel/state/1/2', false]]
    );
    assert.deepEqual(
        {
            connectorId: session.connectorId,
            satelliteId: session.satelliteId,
            available: session.available,
            disabled: session.disabled,
            hwFailure: session.hwFailure,
            plugType: session.plugType,
            plugTypeDetail: session.plugTypeDetail,
            maxPowerkW: session.maxPowerkW,
            maxPowerkWPresent: session.maxPowerkWPresent,
        },
        {
            connectorId: 2,
            satelliteId: 1,
            available: true,
            disabled: false,
            hwFailure: false,
            plugType: 'CCS',
            plugTypeDetail: 'CCS2',
            maxPowerkW: 40,
            maxPowerkWPresent: 40,
        }
    );
    assert.deepEqual(
        {
            active: session.session.active,
            simulated: session.session.simulated,
            authorized: session.session.authorized,
            cableIsConnected: session.session.cableIsConnected,
            isCharging: session.session.isCharging,
            isPreparing: session.session.isPreparing,
            chargingState: session.session.chargingState,
            chargingEndTime: session.session.chargingEndTime,
            powerkW: session.session.powerkW,
            powerW: session.session.powerW,
            maxPowerkW: session.session.maxPowerkW,
            SoC: session.session.SoC,
            startSoC: session.session.startSoC,
            powerLimitation: session.session.powerLimitation,
        },
        {
            active: true,
            simulated: false,
            authorized: true,
            cableIsConnected: true,
            isCharging: true,
            isPreparing: false,
            chargingState: 'Charging',
            chargingEndTime: undefined,
            powerkW: 38,
            powerW: 38000,
            maxPowerkW: 38,
            SoC: 19,
            startSoC: 19,
            powerLimitation: 'Vehicle',
        }
    );
    assert.deepEqual(
        {
            Number: settings.DisplayMessageCtrlr.Number,
            SupplementaryNote: settings.DisplayMessageCtrlr.SupplementaryNote,
        },
        { Number: '2', SupplementaryNote: '40 kW' }
    );
    assert.equal(settings.DisplayCtrlr.DefaultUiLanguage, 'de');
    assert.equal(settings.DisplayCtrlr.MobileQrCodeEnabled, true);
    assert.deepEqual(
        JSON.parse(publications.find(({ topic }) => topic === 'kempower/config/DisplayCtrlr').message),
        settings.DisplayCtrlr
    );
    assert.equal(publications.find(({ topic }) => topic === 'kempower/config/productcode').message, 'T500P40C5CS');
});

test('applies the scenario mobile QR setting to a charging state and otherwise keeps the fixture value', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = configuration.scenarios.find(({ name }) => name === 'single-charging');
    const mobileQrCodeEnabled = async (changedScenario) => {
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario: changedScenario });
        const state = JSON.parse(publications.find(({ topic }) => topic.startsWith('kempower/panel/state/')).message);
        return state.settings.DisplayCtrlr.MobileQrCodeEnabled;
    };
    const { mobileQrCode, ...withoutMobileQrCode } = scenario;

    assert.equal(mobileQrCode, true);
    assert.equal(await mobileQrCodeEnabled({ ...scenario, mobileQrCode: false }), false);
    assert.equal(await mobileQrCodeEnabled(withoutMobileQrCode), true);
});

test('changes only the power limitation, and the power of the queued session, in the single-charging limitation scenarios', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const baseScenario = configuration.scenarios.find(({ name }) => name === 'single-charging');
    const limitScenarios = configuration.scenarios.filter(({ name }) => name.startsWith('single-charging-limit-'));
    const statePublication = (publications) => publications.find(({ topic }) => topic.startsWith('kempower/panel/state/'));
    const basePublications = await createScenarioPublications({ language: 'fr', repositoryRoot, scenario: baseScenario });
    const baseState = JSON.parse(statePublication(basePublications).message);
    assert.equal(baseState.session.session.powerLimitation, 'Vehicle');

    assert.deepEqual(
        limitScenarios.map(({ name, baseState: base, connectors }) => [name, base, connectors[0].powerLimitation, connectors[0].chargingPowerKw]),
        [
            ['single-charging-limit-shared', 'single-charging', 'Shared', 38],
            ['single-charging-limit-charger', 'single-charging', 'Charger', 38],
            ['single-charging-limit-grid', 'single-charging', 'Grid', 38],
            ['single-charging-limit-queue', 'single-charging', 'Queue', 0],
        ]
    );
    for (const scenario of limitScenarios) {
        const publications = await createScenarioPublications({ language: 'fr', repositoryRoot, scenario });
        const expectedState = structuredClone(baseState);
        const { chargingPowerKw, powerLimitation } = scenario.connectors[0];
        Object.assign(expectedState.session.session, {
            powerLimitation,
            powerkW: chargingPowerKw,
            powerW: chargingPowerKw * 1000,
            maxPowerkW: chargingPowerKw,
        });

        assert.deepEqual(publications.map(({ topic }) => topic), basePublications.map(({ topic }) => topic), scenario.name);
        assert.deepEqual(JSON.parse(statePublication(publications).message), expectedState, scenario.name);
    }
});

test('creates a stopped single session for the connected-cable ended screen', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = configuration.scenarios.find(({ name }) => name === 'single-ended');
    const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
    const structurePublication = publications.find(({ topic }) => topic === 'kempower/config/system_structure');
    const structure = JSON.parse(structurePublication.message);
    const statePublications = publications.filter(({ topic }) => topic.startsWith('kempower/panel/state/'));
    const state = JSON.parse(statePublications[0].message);
    const session = state.session.session;

    assert.equal(structure.outputs.length, 1);
    assert.deepEqual(
        statePublications.map(({ topic }) => topic),
        ['kempower/panel/state/1/2']
    );
    assert.equal(session.active, true);
    assert.equal(session.simulated, false);
    assert.equal(session.chargingState, 'Stopped');
    assert.equal(session.isCharging, false);
    assert.equal(session.isPreparing, false);
    assert.equal(session.cableIsConnected, true);
    assert.equal(session.cableDisconnectedTimestamp, undefined);
    assert.equal(session.chargingEndReason, 'Local');
    assert.equal(session.chargingEndSource, 'panel');
    assert.equal(session.chargingStartTime, '2026-01-01T12:00:00.000Z');
    assert.equal(session.chargingEndTime, '2026-01-01T12:25:00.000Z');
    assert.equal(session.endTime, undefined);
    assert.equal(session.energyWh, 12340);
    assert.equal(session.startSoC, 21);
    assert.equal(session.SoC, 82);
    assert.equal(session.endSoC, 82);
    assert.equal(state.settings.DisplayCtrlr.MobileQrCodeEnabled, false);
    assert.equal(state.settings.DisplayCtrlr.MobileQrOnEndedView, false);
    assert.equal(state.settings.TariffCostCtrlr.ShowChargingCostInPanel, false);
    assert.equal(state.settings.ReceiptCtrlr.Enabled, false);
    assert.equal(state.settings.ReceiptCtrlr.OverrideQRWithReceiptLink, false);
    assert.equal(state.settings.ReceiptCtrlr.ReceiptUrl, '');
});

test('creates the post-unplug ended states with the receipt and mobile QR settings panel-ui reads', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const base = configuration.scenarios.find(({ name }) => name === 'single-ended');
    const stateOf = async (name) => {
        const scenario = configuration.scenarios.find((candidate) => candidate.name === name);
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        return JSON.parse(publications.find(({ topic }) => topic.startsWith('kempower/panel/state/')).message);
    };
    // panel-ui ended.component: showQrCode needs MobileQrCodeEnabled, MobileQrOnEndedView, and online or simulated;
    // showReceiptQrCode needs ReceiptCtrlr Enabled, OverrideQRWithReceiptLink, a ReceiptUrl, and cableDisconnectedTimestamp.
    const expected = new Map([
        ['single-ended-mobile-qr', { unplugged: false, mobileQr: true, receipt: false }],
        ['single-ended-unplugged', { unplugged: true, mobileQr: false, receipt: false }],
        ['single-ended-unplugged-receipt', { unplugged: true, mobileQr: true, receipt: true }],
        ['single-ended-unplugged-mobile-qr', { unplugged: true, mobileQr: true, receipt: false }],
    ]);

    for (const [name, { unplugged, mobileQr, receipt }] of expected) {
        const scenario = configuration.scenarios.find((candidate) => candidate.name === name);
        const { session: { session }, settings } = await stateOf(name);

        assert.equal(scenario.baseState, base.name, name);
        assert.equal(scenario.online, undefined, name);
        assert.equal(session.simulated, false, name);
        assert.equal(session.chargingState, 'Stopped', name);
        assert.equal(session.chargingEndTime, '2026-01-01T12:25:00.000Z', name);
        assert.equal(session.checkConnection, undefined, name);
        // Sessmgr ccsSession.ts: unplug sets cableIsConnected false and cableDisconnectedTimestamp; sessionEnded then
        // publishes ended, endTime, and endReason EVDisconnected while the session is still active.
        assert.equal(session.cableIsConnected, !unplugged, name);
        assert.equal(Boolean(session.cableDisconnectedTimestamp), unplugged, name);
        assert.equal(session.ended, unplugged || undefined, name);
        assert.equal(Boolean(session.endTime), unplugged, name);
        assert.equal(session.endReason, unplugged ? 'EVDisconnected' : undefined, name);
        assert.equal(session.active, true, name);
        assert.equal(settings.DisplayCtrlr.MobileQrCodeEnabled && settings.DisplayCtrlr.MobileQrOnEndedView, mobileQr, name);
        assert.equal(
            Boolean(settings.ReceiptCtrlr.Enabled && settings.ReceiptCtrlr.OverrideQRWithReceiptLink && settings.ReceiptCtrlr.ReceiptUrl),
            receipt,
            name
        );
        if (receipt) {
            assert.equal(settings.ReceiptCtrlr.ReceiptUrl, 'https://receipts.chargeye.io/customer/{{txId}}');
        }
        assert.equal(settings.TariffCostCtrlr.ShowChargingCostInPanel, false, name);
    }
});

test('creates source-backed static states for every CCS pre-charge phase', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const expectedStates = new Map([
        ['single-cable-detected', ['CableDetected', 'NOT_STARTED', false]],
        ['single-ev-detected', ['EVDetected', 'NOT_STARTED', true]],
        ['single-insulation-test', ['InsulationTest', 'IN_PROGRESS', true]],
        ['single-preparing', ['PrepareToCharge', 'PASSED', true]],
    ]);

    for (const [scenarioName, [chargingState, insulationTestStatus, cableIsLocked]] of expectedStates) {
        const scenario = configuration.scenarios.find(({ name }) => name === scenarioName);
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const statePublications = publications.filter(({ topic }) => topic.startsWith('kempower/panel/state/'));
        const state = JSON.parse(statePublications[0].message);

        assert.equal(statePublications.length, 1);
        assert.equal(state.session.session.active, true);
        assert.equal(state.session.session.authorized, true);
        assert.equal(state.session.session.authorizationMethod, 'IMPLICIT');
        assert.equal(state.session.session.cableIsConnected, true);
        assert.equal(state.session.session.evPresent, true);
        assert.equal(state.session.session.isCharging, false);
        assert.equal(state.session.session.isPreparing, true);
        assert.equal(state.session.session.stopAvailable, true);
        assert.equal(state.session.session.chargingState, chargingState);
        assert.equal(state.session.session.insulationTestStatus, insulationTestStatus);
        assert.equal(state.session.session.cableIsLocked, cableIsLocked);
    }
});

test('creates an unauthorized cable-first session for every authentication prompt variant', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenarios = configuration.scenarios.filter(
        ({ authorizationRequired, authorizationTimeOut, chargingState, customerImages, forcedPage, reservations, simpleNotice, switchTo }) =>
            authorizationRequired &&
            !switchTo &&
            !forcedPage &&
            !authorizationTimeOut &&
            !reservations &&
            !customerImages &&
            !simpleNotice &&
            chargingState === 'CableDetected'
    );
    assert.equal(scenarios.length, 9);

    for (const scenario of scenarios) {
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const statePublications = publications.filter(({ topic }) => topic.startsWith('kempower/panel/state/'));
        const { session, settings } = JSON.parse(statePublications[0].message);
        const tariffs = publications.find(({ topic }) => topic === 'kempower/config/tariffs');
        const emv = scenario.authorizationMethods.includes('emv');

        assert.equal(statePublications.length, 1, scenario.name);
        assert.equal(settings.AuthCtrlr.Enabled, true, scenario.name);
        assert.equal(settings.AuthCtrlr.AllowedAuthenticationMethods, scenario.authorizationMethods.join(', '));
        assert.equal(settings.AuthCtrlr.AuthorizationTimeOut, 0);
        assert.equal(session.session.active, true);
        assert.equal(session.session.chargingState, 'CableDetected');
        assert.equal(session.session.cableIsConnected, true);
        assert.equal(session.session.authorized, undefined);
        assert.equal(session.session.authorizationMethod, undefined);
        assert.equal(session.session.authorizationState, undefined);
        assert.equal(session.session.mustAuthorizeBeforeTime, undefined);
        assert.equal(session.session.emvDeviceState, emv ? 'ENABLED' : 'UNKNOWN', scenario.name);
        assert.equal(tariffs.retain, true);
        assert.equal(
            JSON.parse(publications.find(({ topic }) => topic === 'kempower/config/TariffCostCtrlr').message).Enabled,
            true
        );
        if (emv) {
            assert.equal(settings.TariffCostCtrlr.EmvPreAuthorizationCents, 1000);
            assert.equal(JSON.parse(tariffs.message).tariffs[0].tariff.currency, 'EUR');
        } else {
            assert.equal(tariffs.message, '', scenario.name);
        }
    }
});

test('publishes the switched session of a two-phase scenario separately from its prompt state', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = configuration.scenarios.find(({ name }) => name === 'single-auth-reading-tag');
    const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
    const statePublications = publications.filter(({ topic }) => topic.startsWith('kempower/panel/state/'));
    const [initial, switched] = statePublications;
    const initialSession = JSON.parse(initial.message).session.session;
    const switchedSession = JSON.parse(switched.message).session.session;

    assert.equal(statePublications.length, 2);
    assert.equal(initial.phase, undefined);
    assert.equal(switched.phase, 'switched');
    assert.equal(switched.retain, false);
    assert.equal(switched.topic, initial.topic);
    assert.notEqual(initialSession.authorizationReadingCard, true);
    assert.equal(initialSession.authorized, undefined);
    assert.deepEqual(switchedSession, { ...initialSession, authorizationReadingCard: true });
});

test('switches every overlay scenario from the prompt to the sessmgr fields of its display state', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const expected = {
        'single-auth-reading-tag': ['ReadingTag', { authorizationReadingCard: true }],
        'single-auth-checking-tag': [
            'CheckingTag',
            { authorizationMethod: 'RFID_TOKEN', authorizationState: 'AUTHORIZATION_PENDING', authorized: false },
        ],
        'single-auth-checking-ev': [
            'CheckingEV',
            { authorizationMethod: 'EVMAC', authorizationState: 'AUTHORIZATION_PENDING', authorized: false },
        ],
        'single-auth-checking-pnc': [
            'CheckingTag',
            { authorizationMethod: 'CONTRACT', authorizationState: 'AUTHORIZATION_PENDING', authorized: false },
        ],
        'single-auth-authenticated': [
            'Authenticated',
            { authorizationMethod: 'RFID_TOKEN', authorizationState: 'AUTHORIZED', authorized: true },
        ],
        'single-auth-invalid': [
            'InvalidAuth',
            {
                authorizationFailedDetail: 'ReservationTokenMismatch',
                authorizationMethod: 'RFID_TOKEN',
                authorizationState: 'AUTHORIZATION_FAILED',
                authorized: false,
            },
        ],
        'single-auth-emv-declined': [
            'InvalidAuth',
            {
                authorizationFailedDetail: 'CardNotAccepted',
                authorizationState: 'AUTHORIZATION_FAILED',
                authorized: false,
                waitingForPaymentReservation: false,
            },
        ],
    };
    const scenarios = configuration.scenarios.filter(({ switchTo }) => switchTo);
    assert.deepEqual(scenarios.map(({ name }) => name).sort(), Object.keys(expected).sort());

    for (const scenario of scenarios) {
        const [overlay, fields] = expected[scenario.name];
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const [initial, switched] = publications.filter(({ topic }) => topic.startsWith('kempower/panel/state/'));
        const initialSession = JSON.parse(initial.message).session.session;
        const switchedSession = JSON.parse(switched.message).session.session;

        assert.equal(scenario.switchTo.overlay, overlay, scenario.name);
        assert.equal(initialSession.authorizationState, undefined, scenario.name);
        assert.deepEqual(switchedSession, { ...initialSession, ...fields }, scenario.name);
        assert.equal(switchedSession.active, true, scenario.name);
        assert.equal(switchedSession.chargingStartTime, undefined, scenario.name);
        assert.notEqual(switchedSession.authorizationStartedInFreeMode, true, scenario.name);
    }

    const declined = scenarios.find(({ name }) => name === 'single-auth-emv-declined');
    const [declinedPrompt] = (await createScenarioPublications({ language: 'en', repositoryRoot, scenario: declined }))
        .filter(({ topic }) => topic.startsWith('kempower/panel/state/'))
        .map(({ message }) => JSON.parse(message).session.session);
    assert.equal(declinedPrompt.emvDeviceState, 'ENABLED');
});

test('creates an authorized charging session waiting for authentication to stop', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const expected = {
        'single-auth-to-stop-rfid': 'RFID_TOKEN',
        'single-auth-to-stop-emv': 'EMV',
        'single-auth-to-stop-mobile-customer-image': 'REMOTE_AUTH',
        'single-auth-to-stop-mobile-customer-image-real-size': 'REMOTE_AUTH',
    };
    const scenarios = configuration.scenarios.filter(
        ({ authorizationEvent, displayMessage, forcedPage }) => forcedPage === 'authToStop' && !authorizationEvent && !displayMessage
    );
    assert.deepEqual(scenarios.map(({ name }) => name).sort(), Object.keys(expected).sort());

    for (const scenario of scenarios) {
        const publications = await createScenarioPublications({ language: 'hu', repositoryRoot, scenario });
        const statePublications = publications.filter(({ topic }) => topic.startsWith('kempower/panel/state/'));
        const { session, settings } = JSON.parse(statePublications[0].message);
        const structure = JSON.parse(publications.find(({ topic }) => topic === 'kempower/config/system_structure').message);

        assert.equal(statePublications.length, 1, scenario.name);
        assert.equal(statePublications[0].topic, 'kempower/panel/state/1/2');
        assert.equal(structure.outputs.length, 1);
        assert.equal(settings.DisplayCtrlr.DefaultUiLanguage, 'hu');
        assert.equal(settings.AuthCtrlr.Enabled, true);
        assert.equal(settings.AuthCtrlr.RfidAllowLocalStop, false);
        assert.equal(settings.AuthCtrlr.EMVAllowLocalStop, false);
        // Sessmgr chargingstop.ts asks a REMOTE_AUTH session for authorization unless this is false (default true).
        assert.notEqual(settings.AuthCtrlr.AuthRequiredToStopRemoteStartedSessions, false);
        assert.equal(session.session.authorizationMethod, expected[scenario.name], scenario.name);
        assert.equal(session.session.authorized, true);
        assert.equal(session.session.authorizationState, 'AUTHORIZED');
        assert.equal(session.session.authorizationStartedInFreeMode, false);
        assert.equal(session.session.stopWaitingForAuthentication, true);
        assert.equal(session.session.isCharging, true);
        assert.equal(session.session.chargingEndTime, undefined);
    }
});

test('refreshes due times relative to the moment of publication', () => {
    const publication = {
        topic: 'kempower/panel/state/1/2',
        message: JSON.stringify({ session: { session: { mustAuthorizeBeforeTime: 'old', active: true } } }),
        retain: false,
        dueTimes: { 'session.session.mustAuthorizeBeforeTime': 180 },
    };
    const now = Date.parse('2026-10-23T10:00:00.000Z');
    const refreshed = refreshDueTimes(publication, now);

    assert.deepEqual(JSON.parse(refreshed.message), {
        session: { session: { mustAuthorizeBeforeTime: '2026-10-23T10:03:00.000Z', active: true } },
    });
    assert.deepEqual(refreshed.dueTimes, publication.dueTimes);
    const withoutDueTimes = { topic: 'a', message: '{}', retain: false };
    assert.equal(refreshDueTimes(withoutDueTimes, now), withoutDueTimes);
});

test('publishes the SLAC fields sessmgr sets before each SLAC notice on the cable-detected base', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const statesOf = async (name) => {
        const scenario = configuration.scenarios.find((candidate) => candidate.name === name);
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        return JSON.parse(publications.find(({ topic }) => topic.startsWith('kempower/panel/state/')).message).session;
    };
    const base = await statesOf('single-cable-detected');
    const retry = await statesOf('single-cable-detected-slac-retry');
    const retrying = await statesOf('single-cable-detected-slac-retrying');

    assert.equal(base.session.slacBeginTimestamp, undefined);
    assert.ok(Date.now() - Date.parse(retry.session.slacBeginTimestamp) >= 20_000);
    assert.equal(retry.session.slacAttemptFailedCounter, 0);
    assert.equal(retry.disabledReason, undefined);
    assert.equal(retrying.session.slacAttemptFailedCounter, 1);
    assert.equal(retrying.session.slacRetryInProgress, true);
    const { available, disabled, disabledReason, unavailableReason } = retrying;
    assert.deepEqual(
        { available, disabled, disabledReason, unavailableReason },
        { available: true, disabled: true, disabledReason: 'SLAC_RETRY', unavailableReason: ['DISABLED'] }
    );
    for (const state of [retry, retrying]) {
        const { slacBeginTimestamp, slacAttemptFailedCounter, slacRetryInProgress, ...session } = state.session;
        assert.deepEqual(session, base.session);
        assert.equal(state.session.chargingState, 'CableDetected');
    }
});

test('counts the authorization down under every prompt method set from the publication time', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenarios = configuration.scenarios.filter(({ authorizationTimeOut }) => authorizationTimeOut);
    assert.equal(scenarios.length, 8);

    for (const scenario of scenarios) {
        const before = Date.now();
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const base = configuration.scenarios.find(({ name }) => name === scenario.baseState);
        const basePublications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario: base });
        const statePublication = publications.find(({ topic }) => topic.startsWith('kempower/panel/state/'));
        const { session, settings } = JSON.parse(statePublication.message);
        const baseState = JSON.parse(basePublications.find(({ topic }) => topic.startsWith('kempower/panel/state/')).message);
        const dueInMilliseconds = Date.parse(session.session.mustAuthorizeBeforeTime) - before;

        assert.deepEqual(scenario.authorizationMethods, base.authorizationMethods, scenario.name);
        assert.equal(settings.AuthCtrlr.AuthorizationTimeOut, 180, scenario.name);
        assert.deepEqual(statePublication.dueTimes, { 'session.session.mustAuthorizeBeforeTime': 180 });
        assert.ok(dueInMilliseconds >= 179_000 && dueInMilliseconds <= 181_000, `${scenario.name}: ${dueInMilliseconds} ms`);
        assert.equal(session.session.authorizedToPrecharge, true);
        assert.equal(baseState.session.session.authorizedToPrecharge, false);
        const { mustAuthorizeBeforeTime, authorizedToPrecharge, ...fields } = session.session;
        const { authorizedToPrecharge: _, ...baseFields } = baseState.session.session;
        assert.deepEqual(fields, baseFields, scenario.name);
    }
});

test('starts an authorized session waiting for the cable, with the connect-cable countdown', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const expected = { 'single-auth-connect-cable': 180, 'single-auth-connect-cable-countdown': 59 };
    const scenarios = configuration.scenarios.filter(
        ({ name, baseState, customerImages }) => [name, baseState].includes('single-auth-connect-cable') && !customerImages
    );
    assert.deepEqual(scenarios.map(({ name }) => name).sort(), Object.keys(expected).sort());

    for (const scenario of scenarios) {
        const before = Date.now();
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const statePublication = publications.find(({ topic }) => topic.startsWith('kempower/panel/state/'));
        const { session, settings } = JSON.parse(statePublication.message);
        const seconds = expected[scenario.name];
        const dueInMilliseconds = Date.parse(session.session.mustConnectCableBeforeTime) - before;

        assert.equal(settings.TxCtrlr.EVConnectionTimeOut, 180);
        assert.equal(settings.AuthCtrlr.Enabled, true);
        assert.equal(settings.AuthCtrlr.AllowedAuthenticationMethods, 'rfid');
        assert.deepEqual(statePublication.dueTimes, { 'session.session.mustConnectCableBeforeTime': seconds });
        assert.ok(dueInMilliseconds >= (seconds - 1) * 1000 && dueInMilliseconds <= (seconds + 1) * 1000, scenario.name);
        assert.deepEqual(
            {
                active: session.session.active,
                authorized: session.session.authorized,
                authorizationMethod: session.session.authorizationMethod,
                authorizationState: session.session.authorizationState,
                authorizedToPrecharge: session.session.authorizedToPrecharge,
                cableIsConnected: session.session.cableIsConnected,
                chargingState: session.session.chargingState,
                evPresent: session.session.evPresent,
                startReason: session.session.startReason,
                mustAuthorizeBeforeTime: session.session.mustAuthorizeBeforeTime,
            },
            {
                active: true,
                authorized: true,
                authorizationMethod: 'RFID_TOKEN',
                authorizationState: 'AUTHORIZED',
                authorizedToPrecharge: true,
                cableIsConnected: false,
                chargingState: 'WaitingCablePlugIn',
                evPresent: false,
                startReason: 'Authorized',
                mustAuthorizeBeforeTime: undefined,
            },
            scenario.name
        );
    }
});

test('publishes each authorize-to-stop event after language selection, as sessmgr does', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const expected = {
        'single-auth-to-stop-rfid-wrong-token': [
            () => ({ type: 'WrongAuthorizationToken', kpConId: 2, authorizationMethod: 'RFID_TOKEN' }),
            true,
        ],
        'single-auth-to-stop-rfid-refreshed': [(session) => ({ type: 'AuthorizationRefreshed', txId: session.id }), false],
        'single-auth-to-stop-rfid-stopping': [() => ({ type: 'AuthorizedAndStopping', kpConId: 2 }), false],
    };
    const scenarios = configuration.scenarios.filter(({ authorizationEvent }) => authorizationEvent);
    assert.deepEqual(scenarios.map(({ name }) => name).sort(), Object.keys(expected).sort());

    for (const scenario of scenarios) {
        const [expectedEvent, stopWaitingForAuthentication] = expected[scenario.name];
        const before = Date.now();
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const state = JSON.parse(publications.find(({ topic }) => topic.startsWith('kempower/panel/state/')).message);
        const eventPublications = publications.filter(({ phase }) => phase === 'authorizationEvent');
        const { authorizationValidUntil, ...event } = JSON.parse(eventPublications[0].message);

        assert.equal(scenario.baseState, 'single-auth-to-stop-rfid');
        assert.equal(eventPublications.length, 1, scenario.name);
        assert.equal(eventPublications[0].topic, 'kempower/1/0/authorizationevent');
        assert.equal(eventPublications[0].retain, false);
        assert.deepEqual(event, expectedEvent(state.session.session), scenario.name);
        assert.equal(state.session.session.stopWaitingForAuthentication, stopWaitingForAuthentication, scenario.name);
        if (event.type === 'AuthorizationRefreshed') {
            const validForMilliseconds = Date.parse(authorizationValidUntil) - before;
            assert.deepEqual(eventPublications[0].dueTimes, { authorizationValidUntil: 10 });
            assert.ok(validForMilliseconds >= 9_000 && validForMilliseconds <= 11_000);
        } else {
            assert.equal(authorizationValidUntil, undefined);
        }
    }
});

test('rejects a switched session that has already started charging', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = structuredClone(configuration.scenarios.find(({ name }) => name === 'single-auth-reading-tag'));
    scenario.switchTo.session.chargingStartTime = '2026-01-01T12:00:00.000Z';

    await assert.rejects(
        createScenarioPublications({ language: 'en', repositoryRoot, scenario }),
        /must not have chargingStartTime/
    );
});

test('builds every popup scenario on the unchanged session of its base scenario', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const popupScenarios = configuration.scenarios.filter(({ popup }) => popup);
    assert.deepEqual(popupScenarios.map(({ name }) => name), [
        'popup-info-customer-image',
        'popup-pricing-customer-image',
        'popup-info',
        'popup-settings',
        'popup-language-menu',
        'popup-language-menu-page-2',
        'popup-language-menu-page-3',
        'popup-language-menu-page-4',
        'popup-pricing',
        'popup-pricing-parking-periods',
        'popup-history',
        'popup-system-information',
        'popup-system-information-connectors',
        'popup-system-information-inventory',
        'popup-regulatory',
        'popup-charging-details',
        'popup-charging-details-limit-vehicle',
        'popup-charging-details-limit-shared',
        'popup-charging-details-limit-charger',
        'popup-charging-details-limit-grid',
        'popup-charging-details-limit-queue',
        'popup-charging-details-edge-first-vehicle',
        'popup-charging-details-edge-first-charger',
        'popup-charging-details-edge-first-grid',
        'popup-charging-details-edge-latest-vehicle',
        'popup-charging-details-edge-latest-charger',
        'popup-charging-details-edge-latest-grid',
        'popup-charging-details-dual',
        'popup-charging-details-triple',
        'popup-charging-details-triple-ac',
    ]);

    for (const scenario of popupScenarios) {
        // A popup scenario may choose which connector charges and drop the fixture's simulation mode; the base is built with both.
        const baseScenario = {
            ...configuration.scenarios.find(({ name }) => name === scenario.baseState),
            ...(scenario.connectors && { connectors: scenario.connectors }),
            ...(scenario.simulated !== undefined && { simulated: scenario.simulated }),
        };
        const publications = await createScenarioPublications({ language: 'de', repositoryRoot, scenario });
        const basePublications = await createScenarioPublications({ language: 'de', repositoryRoot, scenario: baseScenario });
        const states = (items) =>
            items
                .filter(({ topic, phase }) => topic.startsWith('kempower/panel/state/') && !phase)
                .map(({ topic, message }) => ({ topic, ...JSON.parse(message) }));
        const displayController = (items) => JSON.parse(items.find(({ topic }) => topic === 'kempower/config/DisplayCtrlr').message);
        // A history scenario starts from the base session at the fixture's age, under its first segment.
        const expectedStates = states(basePublications).map((state) =>
            scenario.chargingHistory ? chargingStateAtAge(state, scenario.chargingHistory, fixtureAgeSeconds(state)) : state
        );

        assert.deepEqual(
            states(publications).map(({ topic, session }) => ({ topic, session })),
            expectedStates.map(({ topic, session }) => ({ topic, session })),
            scenario.name
        );
        assert.deepEqual(
            displayController(publications),
            { ...displayController(basePublications), ...scenario.displayController },
            scenario.name
        );
        assert.equal(displayController(publications).DefaultUiLanguage, 'de', scenario.name);
    }
});

test('fills the info popup with every authentication method, operator text, and settings buttons', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = configuration.scenarios.find(({ name }) => name === 'popup-info');
    const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
    const state = JSON.parse(publications.find(({ topic }) => topic === 'kempower/panel/state/1/2').message);

    assert.equal(state.settings.AuthCtrlr.Enabled, true);
    assert.equal(state.settings.AuthCtrlr.AllowedAuthenticationMethods, 'rfid, mobile, evmac, emv');
    assert.equal(state.settings.DisplayCtrlr.InfoHideAuthDescription, false);
    assert.equal(state.settings.DisplayCtrlr.SettingsEnabled, true);
    assert.equal(state.settings.DisplayCtrlr.ShowSystemInformationBtnAlways, true);
    assert.ok(state.settings.DisplayCtrlr.InfoText && state.settings.DisplayCtrlr.InfoQrCodeLink && state.settings.DisplayCtrlr.AppName);
    // The ETL satellite code adds the fourth (regulatory) button; screenshot.js passes it as satProductCode.
    assert.equal(scenario.satelliteProductCode, 'SC5BSL');
    assert.deepEqual(publications.find(({ topic }) => topic === 'kempower/config/external_serialnumber'), {
        topic: 'kempower/config/external_serialnumber',
        message: 'ABC123',
        retain: true,
    });
});

test('offers every configured language in the language menu, with the capture language as the default listed first', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenarios = configuration.scenarios.filter(({ name }) => name.startsWith('popup-language-menu'));
    assert.deepEqual(scenarios.map(({ popup }) => popup.page), [undefined, 2, 3, 4]);
    for (const scenario of scenarios) {
        const publications = await createScenarioPublications({ language: 'lt', repositoryRoot, scenario });
        const displayController = JSON.parse(publications.find(({ topic }) => topic === 'kempower/config/DisplayCtrlr').message);
        assert.deepEqual(displayController.AvailableUiLanguages.split(','), configuration.languages, scenario.name);
        // language-menu.component.ts puts DefaultUiLanguage first on page 1, so selectLanguage() never has to turn a page.
        assert.equal(displayController.DefaultUiLanguage, 'lt', scenario.name);
    }
});

test('opens the settings popup over the recorded input current without operator fuse choices', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = configuration.scenarios.find(({ name }) => name === 'popup-settings');
    const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
    const state = JSON.parse(publications.find(({ topic }) => topic === 'kempower/panel/state/1/2').message);

    assert.equal(state.settings.DisplayCtrlr.SettingsEnabled, true);
    assert.equal(state.settings.DisplayCtrlr.ScreenBrightness, 7);
    assert.deepEqual(state.settings.PmcCtrlr, { MaximumInputCurrent: 63, MaximumInputVoltage: 230, MaximumInputPowerChoices: [] });
});

test('publishes a pricing tariff with all four price components, and two parking periods in its variant', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenarios = configuration.scenarios.filter(({ name, customerImages }) => name.startsWith('popup-pricing') && !customerImages);
    assert.deepEqual(scenarios.map(({ name }) => name), ['popup-pricing', 'popup-pricing-parking-periods']);
    for (const scenario of scenarios) {
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const config = (topic) => JSON.parse(publications.find((publication) => publication.topic === topic).message);
        const { tariff } = config('kempower/config/tariffs').tariffs[0];
        const components = tariff.elements.flatMap(({ price_components: priceComponents }) => priceComponents);

        assert.deepEqual(tariff, scenario.tariff, scenario.name);
        assert.deepEqual([...new Set(components.map(({ type }) => type))], ['FLAT', 'ENERGY', 'TIME', 'PARKING_TIME'], scenario.name);
        assert.ok(components.every(({ price }) => price > 0), scenario.name);
        assert.equal(config('kempower/config/TariffCostCtrlr').ShowTariffsInPanel, true, scenario.name);
        assert.equal(config('kempower/config/TariffCostCtrlr').Enabled, true, scenario.name);
    }
    // pricing-menu.component.ts formats a double-slot parking price only if the second period starts where the first, from 0, ends.
    const periods = scenarios[1].tariff.elements
        .filter(({ price_components: priceComponents }) => priceComponents.some(({ type }) => type === 'PARKING_TIME'))
        .map(({ restrictions }) => restrictions);
    assert.deepEqual(periods, [{ min_duration: 0, max_duration: 3600 }, { min_duration: 3600 }]);
});

test('publishes the session history on every ncm slot, not retained, only for the history popup', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    for (const scenario of configuration.scenarios) {
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const historyPublications = publications.filter(({ topic }) => topic.includes('/session/history/'));
        if (scenario.name !== 'popup-history') {
            assert.deepEqual(historyPublications, [], scenario.name);
            continue;
        }
        assert.deepEqual(
            historyPublications,
            scenario.sessionHistory.map((entry, slot) => ({
                topic: `kempower/1/0/session/history/${slot}`,
                message: JSON.stringify(entry),
                retain: false,
                phase: 'sessionHistory',
            }))
        );
        // All 20 slots replace any entries a real stack left on the broker; the popup shows the newest 15.
        assert.equal(historyPublications.length, 20);
        const entries = scenario.sessionHistory;
        assert.ok(entries.some(({ sessionId, parentSessionId }) => sessionId !== parentSessionId), 'a split session');
        assert.ok(entries.some((entry) => !('startSoC' in entry) && !('endSoC' in entry)), 'an AC session without SoC');
    }
});

test('publishes the station data of the system information popup retained, to be cleared after the capture', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const data = JSON.parse(await readFile(path.join(projectDirectory, 'system-information.json'), 'utf8'));
    for (const scenario of configuration.scenarios) {
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const cleared = publications.filter(
            ({ clearAfterCapture, phase, topic }) =>
                clearAfterCapture && !topic.startsWith('kempower/config/reservations/') && phase !== 'displayMessage'
        );
        if (scenario.popup?.action !== 'SYS_INFO') {
            assert.deepEqual(cleared, [], scenario.name);
            continue;
        }
        const state = JSON.parse(publications.find(({ topic }) => topic === 'kempower/panel/state/1/2').message);
        const message = (topic) => cleared.find((publication) => publication.topic === topic)?.message;

        assert.deepEqual(cleared.map(({ topic }) => topic), [
            'kempower/inventory',
            'kempower/inventory/lastModified',
            'kempower/pmc/runtime_status',
            'kempower/1/0/sysmetrics',
            'kempower/config/1/2/counters',
            'kempower/1/2/session',
        ], scenario.name);
        assert.ok(cleared.every(({ retain }) => retain), scenario.name);
        assert.deepEqual(JSON.parse(message('kempower/1/2/session')), state.session, scenario.name);
        assert.deepEqual(JSON.parse(message('kempower/inventory')), data.inventory, scenario.name);
        // Panel-ui shows the scan age relative to now, so the timestamp is made at publication time.
        const ageSeconds = (Date.now() - Date.parse(message('kempower/inventory/lastModified'))) / 1000;
        assert.ok(Math.abs(ageSeconds - data.inventoryLastScannedSecondsAgo) < 60, scenario.name);
        // The trolley structure's power modules are the runtime status channels.
        const structure = JSON.parse(publications.find(({ topic }) => topic === 'kempower/config/system_structure').message);
        assert.deepEqual(
            JSON.parse(message('kempower/pmc/runtime_status')).pmc.map(({ Address }) => Address),
            structure.powermodules.map(({ address }) => address),
            scenario.name
        );
        assert.equal(structure.type, data.inventory[0].type, scenario.name);
    }
});

test('publishes the regulatory energy counter and connector name only for scenarios that configure one', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    for (const scenario of configuration.scenarios) {
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const regulatoryPublications = publications.filter(
            ({ topic, clearAfterCapture }) => !clearAfterCapture && (topic.endsWith('/counters') || topic.startsWith('kempower/config/evse/'))
        );
        if (scenario.name !== 'popup-regulatory') {
            assert.deepEqual(regulatoryPublications, [], scenario.name);
            continue;
        }
        const state = JSON.parse(publications.find(({ topic }) => topic === 'kempower/panel/state/1/2').message);
        assert.deepEqual(regulatoryPublications, [
            {
                topic: 'kempower/config/1/2/counters',
                message: JSON.stringify({ satelliteId: 1, connectorId: 2, energyWh: 99999999999.9, energykWh: 99999999.9999 }),
                retain: true,
            },
            {
                topic: 'kempower/config/evse/12/DisplayMessageCtrlr',
                message: JSON.stringify(state.settings.DisplayMessageCtrlr),
                retain: true,
            },
        ]);
        assert.equal(state.settings.DisplayMessageCtrlr.Number, '2');
    }
});

test('publishes each reservation retained as ncm does, cleared after the capture as ncm cancels it, on its unchanged base state', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const reservedScenarios = configuration.scenarios.filter(({ reservations }) => reservations);
    assert.deepEqual(reservedScenarios.map(({ name }) => name), [
        'single-ready-reserved',
        'dual-ready-reserved',
        'triple-ready-reserved',
        'single-auth-prompt-rfid-emv-reserved',
        'single-auth-prompt-emv-reserved',
    ]);
    for (const scenario of configuration.scenarios) {
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const reservationPublications = publications.filter(({ topic }) => topic.startsWith('kempower/config/reservations/'));
        if (!scenario.reservations) {
            assert.deepEqual(reservationPublications, [], scenario.name);
            continue;
        }
        assert.deepEqual(
            reservationPublications,
            scenario.reservations.map(({ connectorId, expiryDateTime, id }) => ({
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
            })),
            scenario.name
        );
        // Sessmgr keeps a reserved connector available, so the connector states are those of the base scenario.
        const base = configuration.scenarios.find(({ name }) => name === scenario.baseState);
        const basePublications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario: base });
        const states = (list) => list.filter(({ topic }) => topic.startsWith('kempower/panel/state/')).map(({ message }) => JSON.parse(message));
        const expectedStates = states(basePublications);
        if (scenario.displayController) {
            for (const state of expectedStates) {
                Object.assign(state.settings.DisplayCtrlr, scenario.displayController);
            }
        }
        assert.deepEqual(states(publications), expectedStates, scenario.name);
    }
});

test('merges the connector session fields of the error and cost scenarios last, removing the fields set to null', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const withSessionFields = configuration.scenarios.filter(
        ({ connectors, session }) => session || connectors?.some((connector) => connector.session)
    );
    assert.deepEqual(withSessionFields.map(({ name }) => name), [
        'single-ended-start-failed',
        'single-ended-error',
        'triple-check-connection-chademo',
        'triple-locking-failed-ac',
        'single-check-connection-ccs',
        'single-charging-cost',
        'single-charging-cost-details',
        'single-ended-cost',
        'single-charging-eichrecht',
        'single-ended-eichrecht',
        'single-ended-unplugged',
        'single-ended-unplugged-receipt',
        'single-ended-unplugged-mobile-qr',
    ]);
    const states = (list) =>
        list.filter(({ topic }) => topic.startsWith('kempower/panel/state/')).map(({ message }) => JSON.parse(message));

    for (const scenario of withSessionFields) {
        const { session: _flatSession, ...withoutFlatSession } = scenario;
        const unchangedScenario = {
            ...withoutFlatSession,
            ...(scenario.connectors && { connectors: scenario.connectors.map(({ session: _session, ...connector }) => connector) }),
        };
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const unchangedPublications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario: unchangedScenario });
        const expectedStates = states(unchangedPublications).map((state) => {
            const fields = (scenario.connectors?.find(({ connectorId }) => connectorId === state.session.connectorId) ?? scenario).session ?? {};
            for (const [field, value] of Object.entries(fields)) {
                if (value === null) {
                    delete state.session.session[field];
                } else {
                    state.session.session[field] = value;
                }
            }
            return state;
        });
        // Triple states derive isPreparing from the merged fields (tested separately).
        const comparable = (list) =>
            (scenario.baseState ?? scenario.name).startsWith('triple-')
                ? list.map(({ session: { isPreparing: _top, session: { isPreparing: _inner, ...inner }, ...outer }, ...state }) => ({
                      ...state,
                      session: { ...outer, session: inner },
                  }))
                : list;
        assert.deepEqual(comparable(states(publications)), comparable(expectedStates), scenario.name);
    }

    const startFailed = configuration.scenarios.find(({ name }) => name === 'single-ended-start-failed');
    const [{ session }] = states(await createScenarioPublications({ language: 'en', repositoryRoot, scenario: startFailed }));
    // The fields of the recorded SLAC failure (Q23a) that panel-ui reads on the ended page.
    assert.equal(session.session.chargingState, 'Stopped');
    assert.equal(session.session.chargingEndReason, 'Other');
    assert.equal(session.session.chargingStartTime, undefined);
    assert.equal(session.session.chargingEndSource, undefined);
    assert.equal(session.session.SoC, undefined);
    assert.equal(session.session.startSoC, undefined);
    assert.equal(session.session.energyWh, 0);
    assert.equal(session.session.checkConnection, true);
});

test('publishes a consistent cost for the cost and Eichrecht scenarios', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const names = ['single-charging-cost', 'single-charging-cost-details', 'single-ended-cost', 'single-charging-eichrecht', 'single-ended-eichrecht'];
    for (const name of names) {
        const scenario = configuration.scenarios.find((candidate) => candidate.name === name);
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const message = (topic) => publications.find((publication) => publication.topic === topic).message;
        const tariffCostController = JSON.parse(message('kempower/config/TariffCostCtrlr'));
        const [{ tariff }] = JSON.parse(message('kempower/config/tariffs')).tariffs;
        const [{ session }] = publications
            .filter(({ topic }) => topic.startsWith('kempower/panel/state/'))
            .map(({ message: stateMessage }) => JSON.parse(stateMessage));
        const { paymentDetails, totalCostCents } = session.session;

        assert.equal(tariffCostController.Enabled, true, name);
        assert.equal(tariffCostController.ShowChargingCostInPanel, true, name);
        // Panel-ui formats the total in the session tariff's currency and counts minutes with the config tariff.
        assert.deepEqual(paymentDetails.activeTariff, tariff, name);
        assert.equal(totalCostCents, paymentDetails.priceSummary.totalPrice, name);
        assert.equal(
            paymentDetails.priceSummary.totalPrice,
            paymentDetails.priceSummary.energyPrice + paymentDetails.priceSummary.durationPrice + paymentDetails.priceSummary.flatPrice,
            name
        );
        assert.equal(scenario.satelliteProductCode?.includes('MH') ?? false, name.includes('eichrecht'), name);
    }
});

test('builds the charging session at a simulated age from the charging history', () => {
    const state = {
        session: {
            timestamp: '2026-01-01T12:00:17.000Z',
            session: { chargingStartTime: '2026-01-01T12:00:00.000Z', powerW: 1, powerkW: 1, powerLimitation: 'Vehicle', SoC: 19, startSoC: 19 },
        },
    };
    const original = structuredClone(state);
    const chargingHistory = {
        endSoc: 40,
        segments: [
            { minutes: 12, powerKw: 40, powerLimitation: 'Charger' },
            { minutes: 12, powerKw: 0, powerLimitation: 'Queue' },
        ],
    };
    const at = (ageSeconds) => {
        const { session } = chargingStateAtAge(state, chargingHistory, ageSeconds);
        const { powerW, powerkW, powerLimitation, SoC } = session.session;
        return { timestamp: session.timestamp, powerW, powerkW, powerLimitation, SoC };
    };

    assert.deepEqual(at(17), { timestamp: '2026-01-01T12:00:17.000Z', powerW: 40000, powerkW: 40, powerLimitation: 'Charger', SoC: 19 });
    assert.deepEqual(at(719), { timestamp: '2026-01-01T12:11:59.000Z', powerW: 40000, powerkW: 40, powerLimitation: 'Charger', SoC: 29 });
    assert.deepEqual(at(720), { timestamp: '2026-01-01T12:12:00.000Z', powerW: 0, powerkW: 0, powerLimitation: 'Queue', SoC: 30 });
    assert.deepEqual(at(1440), { timestamp: '2026-01-01T12:24:00.000Z', powerW: 0, powerkW: 0, powerLimitation: 'Queue', SoC: 40 });
    assert.deepEqual(at(2000), at(1440), 'the age stops at the end of the history');
    assert.deepEqual(state, original, 'the input state is not changed');
});

test('steps the charging history every 4 simulated minutes and at every segment start', () => {
    const history = (...minutes) => ({ endSoc: 40, segments: minutes.map((value) => ({ minutes: value, powerKw: 1, powerLimitation: 'Vehicle' })) });

    assert.deepEqual(chargingHistoryStepAges(history(12, 12)), [240, 480, 720, 960, 1200, 1440]);
    assert.deepEqual(chargingHistoryStepAges(history(5, 7)), [240, 300, 480, 720]);
    assert.deepEqual(chargingHistoryStepAges(history(1)), [60]);
});

test('publishes every charging history step of the limitation scenarios after the initial state', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const historyScenarios = configuration.scenarios.filter(({ chargingHistory }) => chargingHistory);
    const twoEqualSegments = [240, 480, 720, 960, 1200, 1440];
    const shortFirstSegment = [60, ...twoEqualSegments];
    const shortLatestSegment = [240, 480, 720, 960, 1200, 1440, 1680, 1740, 1800];
    const expectedSteps = new Map([
        ['popup-charging-details-limit-vehicle', [['Charger', 'Vehicle'], twoEqualSegments]],
        ['popup-charging-details-limit-shared', [['Charger', 'Shared'], twoEqualSegments]],
        ['popup-charging-details-limit-charger', [['Shared', 'Charger'], twoEqualSegments]],
        ['popup-charging-details-limit-grid', [['Charger', 'Grid'], twoEqualSegments]],
        ['popup-charging-details-limit-queue', [['Charger', 'Queue'], twoEqualSegments]],
        ['popup-charging-details-edge-first-vehicle', [['Vehicle', 'Charger'], shortFirstSegment]],
        ['popup-charging-details-edge-first-charger', [['Charger', 'Shared'], shortFirstSegment]],
        ['popup-charging-details-edge-first-grid', [['Grid', 'Charger'], shortFirstSegment]],
        ['popup-charging-details-edge-latest-vehicle', [['Charger', 'Vehicle'], shortLatestSegment]],
        ['popup-charging-details-edge-latest-charger', [['Shared', 'Charger'], shortLatestSegment]],
        ['popup-charging-details-edge-latest-grid', [['Charger', 'Grid'], shortLatestSegment]],
    ]);
    assert.deepEqual(
        historyScenarios.map(({ name, chargingHistory }) => [name, chargingHistory.segments.map(({ powerLimitation }) => powerLimitation)]),
        [...expectedSteps].map(([name, [limitations]]) => [name, limitations])
    );

    for (const scenario of historyScenarios) {
        const publications = await createScenarioPublications({ language: 'en', repositoryRoot, scenario });
        const [initialState] = publications.filter(({ topic, phase }) => topic === 'kempower/panel/state/1/2' && !phase);
        const steps = publications.filter(({ phase }) => phase === 'history');
        const [first, tested] = scenario.chargingHistory.segments;
        const initial = JSON.parse(initialState.message);

        assert.equal(initial.session.session.powerLimitation, first.powerLimitation, scenario.name);
        assert.equal(initial.session.session.powerW, first.powerKw * 1000, scenario.name);
        assert.equal(Math.round(fixtureAgeSeconds(initial)), 17, scenario.name);
        assert.deepEqual(steps.map(({ ageSeconds }) => ageSeconds), expectedSteps.get(scenario.name)[1], scenario.name);
        assert.ok(steps.every(({ topic, retain }) => topic === 'kempower/panel/state/1/2' && retain === false), scenario.name);
        for (const { ageSeconds, message } of steps) {
            const { session } = JSON.parse(message);
            assert.equal(fixtureAgeSeconds({ session }), ageSeconds, scenario.name);
            assert.equal(session.session.powerLimitation, ageSeconds < first.minutes * 60 ? first.powerLimitation : tested.powerLimitation, scenario.name);
            assert.equal(session.session.id, initial.session.session.id, `${scenario.name}: one charging session`);
        }
        assert.equal(JSON.parse(steps.at(-1).message).session.session.SoC, 40, scenario.name);
    }
});

test('rejects a charging history on a session that is not charging', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = structuredClone(configuration.scenarios.find(({ name }) => name === 'popup-charging-details-limit-vehicle'));
    scenario.baseState = 'single-ended';
    Object.assign(scenario, configuration.scenarios.find(({ name }) => name === 'single-ended'), {
        baseState: 'single-ended',
        chargingHistory: scenario.chargingHistory,
        name: scenario.name,
    });

    await assert.rejects(createScenarioPublications({ language: 'en', repositoryRoot, scenario }), /needs a charging session that has started and not ended/);
});
