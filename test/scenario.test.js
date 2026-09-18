import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { createScenarioPublications } from '../src/scenario.js';

const projectDirectory = path.resolve(import.meta.dirname, '..');
const repositoryRoot = path.resolve(projectDirectory, '../charger-node-mono');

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
