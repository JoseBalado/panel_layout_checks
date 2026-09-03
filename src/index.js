import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_REPOSITORY_ROOT = '/home/jose/development/kempower/charger-node-mono';
const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectDirectory = path.resolve(scriptDirectory, '..');

function parseArguments(arguments_) {
    const configIndex = arguments_.indexOf('--config');
    const configPath =
        configIndex === -1 ? path.join(projectDirectory, 'scenarios.json') : path.resolve(arguments_[configIndex + 1]);

    if (configIndex !== -1 && !arguments_[configIndex + 1]) {
        throw new Error('--config requires a file path');
    }

    return {
        configPath,
        list: arguments_.includes('--list'),
    };
}

function validateConfiguration(configuration) {
    if (!configuration.panelUrl || typeof configuration.panelUrl !== 'string') {
        throw new Error('panelUrl must be a non-empty string');
    }
    if (!Number.isInteger(configuration.viewport?.width) || !Number.isInteger(configuration.viewport?.height)) {
        throw new Error('viewport width and height must be integers');
    }
    if (!Array.isArray(configuration.languages) || configuration.languages.length === 0) {
        throw new Error('languages must contain at least one language code');
    }
    if (!Array.isArray(configuration.scenarios) || configuration.scenarios.length === 0) {
        throw new Error('scenarios must contain at least one scenario');
    }

    const scenarioNames = new Set();
    for (const scenario of configuration.scenarios) {
        if (!scenario.name || scenarioNames.has(scenario.name)) {
            throw new Error(`scenario names must be non-empty and unique: ${scenario.name}`);
        }
        if (![1, 2, 3].includes(scenario.connectors)) {
            throw new Error(`${scenario.name}: connectors must be 1, 2, or 3`);
        }
        if (!['ready', 'charging'].includes(scenario.state)) {
            throw new Error(`${scenario.name}: unsupported state ${scenario.state}`);
        }
        if (!Array.isArray(scenario.authorizationMethods)) {
            throw new Error(`${scenario.name}: authorizationMethods must be an array`);
        }
        scenarioNames.add(scenario.name);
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
    console.log(`Languages: ${configuration.languages.join(', ')}`);
    console.log(`Scenarios: ${configuration.scenarios.length}`);

    if (options.list) {
        for (const scenario of configuration.scenarios) {
            console.log(`- ${scenario.name}: ${scenario.connectors} connector(s), ${scenario.state}`);
        }
    }
}

main().catch((error) => {
    console.error(`panel-layout-checks: ${error.message}`);
    process.exitCode = 1;
});