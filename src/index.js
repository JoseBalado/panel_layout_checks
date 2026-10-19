import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatPublishCommand, publishMessage } from './mqtt.js';
import { createScenarioPublications } from './scenario.js';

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
            console.log(
                `- ${publication.topic} (${Buffer.byteLength(publication.message)} bytes, ${
                    publication.retain ? 'retained' : 'not retained'
                }${publication.phase === 'switched' ? ', switched to after language selection' : ''})`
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
