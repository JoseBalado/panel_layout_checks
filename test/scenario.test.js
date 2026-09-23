import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { createScenarioPublications } from '../src/scenario.js';

const projectDirectory = path.resolve(import.meta.dirname, '..');
const repositoryRoot = path.resolve(projectDirectory, '../charger-node-mono');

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
        ['ChaDeMo', 'CCS', 'AC']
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

test('composes triple CCS charging from the triple structure and charging connector state', async () => {
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const scenario = configuration.scenarios.find(({ name }) => name === 'triple-ccs-charging');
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
