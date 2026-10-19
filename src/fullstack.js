import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import puppeteer from 'puppeteer';
import { publishMessage } from './mqtt.js';
import { createScenarioPublications } from './scenario.js';

const projectDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
const repositoryRoot = process.env.CHARGER_NODE_MONO_ROOT || path.resolve(projectDirectory, '../charger-node-mono');
const backupPath = path.join(projectDirectory, 'output', 'fullstack', 'retained-config-backup.json');
const screenshotDirectory = path.join(projectDirectory, 'output', 'screenshots');
// Station-wide controllers that panel-ui reads from kempower/config/<name> outside screenshot mode.
const STATION_CONTROLLERS = [
    'AuthCtrlr',
    'CustomizationCtrlr',
    'DemoModeCtrlr',
    'DisplayCtrlr',
    'ReceiptCtrlr',
    'TariffCostCtrlr',
];
const SKIPPED_TOPICS = new Set(['kempower/config/system_structure']);

const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
        force: { type: 'boolean' },
        language: { type: 'string' },
        scenario: { type: 'string' },
    },
});
const [command] = positionals;

function readRetainedConfig() {
    const result = spawnSync(
        'mosquitto_sub',
        ['-h', configuration.mqtt.host, '-p', String(configuration.mqtt.port), '-t', 'kempower/config/#', '--retained-only', '-F', '%j', '-W', '3'],
        { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }
    );
    return result.stdout
        .split('\n')
        .filter((line) => line.startsWith('{'))
        .map((line) => JSON.parse(line))
        .map(({ payload, topic }) => ({ message: typeof payload === 'string' ? payload : JSON.stringify(payload), topic }));
}

function publishRetained(topic, message) {
    publishMessage({ ...configuration.mqtt, message, retain: true, topic });
}

async function scenarioConfigPublications(scenarioName, language) {
    const scenario = configuration.scenarios.find(({ name }) => name === scenarioName);
    if (!scenario) {
        throw new Error(`scenario not found: ${scenarioName}`);
    }
    const publications = await createScenarioPublications({ language, repositoryRoot, scenario });
    const configPublications = publications.filter(
        ({ retain, topic }) => retain && topic.startsWith('kempower/config/') && !SKIPPED_TOPICS.has(topic)
    );
    const states = publications.filter(({ topic }) => topic.startsWith('kempower/panel/state/')).map(({ message }) => JSON.parse(message));
    for (const controller of STATION_CONTROLLERS) {
        const settings = states[0].settings[controller];
        if (settings && !configPublications.some(({ topic }) => topic === `kempower/config/${controller}`)) {
            configPublications.push({ message: JSON.stringify(settings), topic: `kempower/config/${controller}` });
        }
    }
    for (const state of states) {
        const evseId = state.session.satelliteId * 10 + state.session.connectorId;
        const topic = `kempower/config/evse/${evseId}/DisplayMessageCtrlr`;
        if (!configPublications.some((publication) => publication.topic === topic)) {
            configPublications.push({ message: JSON.stringify(state.settings.DisplayMessageCtrlr), topic });
        }
    }
    return configPublications;
}

async function backup() {
    if (existsSync(backupPath) && !values.force) {
        throw new Error(`backup already exists: ${backupPath}. Restore it first or pass --force.`);
    }
    const retained = readRetainedConfig();
    await mkdir(path.dirname(backupPath), { recursive: true });
    await writeFile(backupPath, `${JSON.stringify(retained, null, 2)}\n`);
    console.log(`Backed up ${retained.length} retained config topics to ${backupPath}`);
}

async function apply() {
    if (!existsSync(backupPath)) {
        throw new Error('no backup exists; run the backup command first');
    }
    for (const { message, topic } of await scenarioConfigPublications(values.scenario, values.language)) {
        publishRetained(topic, message);
        console.log(`Published ${topic}`);
    }
}

async function restore() {
    const saved = JSON.parse(await readFile(backupPath, 'utf8'));
    const savedTopics = new Set(saved.map(({ topic }) => topic));
    for (const { message, topic } of saved) {
        publishRetained(topic, message);
    }
    const added = readRetainedConfig().filter(({ topic }) => !savedTopics.has(topic));
    for (const { topic } of added) {
        publishRetained(topic, '');
        console.log(`Cleared ${topic}`);
    }
    const current = new Map(readRetainedConfig().map(({ message, topic }) => [topic, message]));
    const mismatches = saved.filter(({ message, topic }) => current.get(topic) !== message);
    if (mismatches.length > 0) {
        throw new Error(`restore mismatch: ${mismatches.map(({ topic }) => topic).join(', ')}`);
    }
    await rm(backupPath);
    console.log(`Restored ${saved.length} retained config topics and removed the backup`);
}

async function compare() {
    const name = `${values.scenario}-${values.language}`;
    const full = await readFile(path.join(screenshotDirectory, `full-${name}.png`), 'base64');
    const synthetic = await readFile(path.join(screenshotDirectory, `${name}.png`), 'base64');
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        const result = await page.evaluate(async (fullPng, syntheticPng) => {
            const decode = async (base64) => {
                const image = new Image();
                image.src = `data:image/png;base64,${base64}`;
                await image.decode();
                const canvas = new OffscreenCanvas(image.width, image.height);
                const context = canvas.getContext('2d');
                context.drawImage(image, 0, 0);
                return context.getImageData(0, 0, image.width, image.height);
            };
            const [a, b] = [await decode(fullPng), await decode(syntheticPng)];
            if (a.width !== b.width || a.height !== b.height) {
                return { sizeMismatch: `${a.width}x${a.height} vs ${b.width}x${b.height}` };
            }
            const diff = new ImageData(a.width, a.height);
            let differing = 0;
            let box;
            for (let index = 0; index < a.data.length; index += 4) {
                const same = a.data[index] === b.data[index] && a.data[index + 1] === b.data[index + 1] && a.data[index + 2] === b.data[index + 2];
                const grey = Math.round((a.data[index] + a.data[index + 1] + a.data[index + 2]) / 12) + 191;
                diff.data.set(same ? [grey, grey, grey, 255] : [255, 0, 0, 255], index);
                if (!same) {
                    const x = (index / 4) % a.width;
                    const y = Math.floor(index / 4 / a.width);
                    differing += 1;
                    box = box ? [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)] : [x, y, x, y];
                }
            }
            const canvas = new OffscreenCanvas(a.width, a.height);
            canvas.getContext('2d').putImageData(diff, 0, 0);
            const blob = await canvas.convertToBlob({ type: 'image/png' });
            const bytes = new Uint8Array(await blob.arrayBuffer());
            let binary = '';
            for (const byte of bytes) {
                binary += String.fromCharCode(byte);
            }
            return { box, differing, png: btoa(binary) };
        }, full, synthetic);
        if (result.sizeMismatch) {
            throw new Error(`size mismatch: ${result.sizeMismatch}`);
        }
        const diffPath = path.join(screenshotDirectory, `diff-${name}.png`);
        await writeFile(diffPath, Buffer.from(result.png, 'base64'));
        const box = result.box ? `x ${result.box[0]}-${result.box[2]}, y ${result.box[1]}-${result.box[3]}` : 'none';
        console.log(`${name}: ${result.differing} differing pixels; bounding box ${box}; diff image ${diffPath}`);
    } finally {
        await browser.close();
    }
}

const commands = { apply, backup, compare, restore };
if (!commands[command]) {
    throw new Error(`usage: node src/fullstack.js <backup|apply|restore|compare> [--scenario name --language code] [--force]`);
}
if ((command === 'apply' || command === 'compare') && (!values.scenario || !values.language)) {
    throw new Error(`${command} requires --scenario and --language`);
}
await commands[command]();
