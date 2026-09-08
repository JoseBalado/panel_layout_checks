import { readFile } from 'node:fs/promises';
import path from 'node:path';

const READY_FIXTURE_PATH = 'projects/tools/panel-screenshot/recordedStates/dual_ready.json';
const PLAYLIST_TOPIC = 'kempower/config/playlist';
const SYSTEM_STRUCTURE_TOPIC = 'kempower/config/system_structure';
const PRODUCT_CODE_TOPIC = 'kempower/config/productcode';
const DISPLAY_CONTROLLER_TOPIC = 'kempower/config/DisplayCtrlr';

function panelStateTopic(state) {
    return `kempower/panel/state/${state.session.satelliteId}/${state.session.connectorId}`;
}

function findSingleCcsState(fixture) {
    return fixture.states.find(
        (state) => state.session?.satelliteId === 1 && state.session?.connectorId === 2
    );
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

function configureState(state, scenario, language) {
    const configuredState = structuredClone(state);
    const settings = configuredState.settings;

    settings.DisplayCtrlr.DefaultUiLanguage = language;
    settings.DisplayCtrlr.MobileQrCodeEnabled = scenario.mobileQrCode;
    settings.DisplayCtrlr.ShowPlugTypeIcon = scenario.plugTypeIcon;
    settings.AuthCtrlr.Enabled = scenario.authorizationMethods.length > 0;
    settings.AuthCtrlr.AllowedAuthenticationMethods = scenario.authorizationMethods.join(', ');

    return configuredState;
}

export async function createScenarioPublications({ language, repositoryRoot, scenario }) {
    if (scenario.name !== 'single-ready') {
        throw new Error(`scenario payload generation is not implemented yet: ${scenario.name}`);
    }

    const fixturePath = path.join(repositoryRoot, READY_FIXTURE_PATH);
    const fixture = JSON.parse(await readFile(fixturePath, 'utf8'));
    const sourceState = findSingleCcsState(fixture);
    if (!sourceState) {
        throw new Error(`single CCS state was not found in fixture: ${fixturePath}`);
    }

    const state = configureState(sourceState, scenario, language);
    const systemStructure = createSingleSystemStructure(fixture.systemStructure);

    return [
        { topic: PLAYLIST_TOPIC, message: JSON.stringify(fixture.playlist || {}), retain: true },
        { topic: SYSTEM_STRUCTURE_TOPIC, message: JSON.stringify(systemStructure), retain: true },
        { topic: PRODUCT_CODE_TOPIC, message: fixture.productCode || '', retain: true },
        {
            topic: DISPLAY_CONTROLLER_TOPIC,
            message: JSON.stringify(state.settings.DisplayCtrlr),
            retain: true,
        },
        { topic: panelStateTopic(state), message: JSON.stringify(state), retain: false },
    ];
}