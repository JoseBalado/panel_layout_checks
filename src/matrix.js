import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const projectDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
const screenshotScript = path.join(projectDirectory, 'src', 'screenshot.js');
const panelDirectory = path.resolve(projectDirectory, '../charger-node-mono/projects/services/panel');
const {
    values: { 'dry-run': dryRun, scenario: scenarioName, language: languageName },
} = parseArgs({
    options: {
        'dry-run': { type: 'boolean', default: false },
        scenario: { type: 'string' },
        language: { type: 'string' },
    },
});

const scenarios = scenarioName
    ? configuration.scenarios.filter(({ name }) => name === scenarioName)
    : configuration.scenarios;
if (scenarioName && scenarios.length === 0) {
    throw new Error(
        `scenario not found: ${scenarioName}. Available scenarios: ${configuration.scenarios.map(({ name }) => name).join(', ')}`
    );
}

const combinations = scenarios.flatMap(({ name: scenario, matrixLanguages }) =>
    (matrixLanguages || configuration.languages)
        .filter((language) => !languageName || language === languageName)
        .map((language) => ({ scenario, language }))
);
if (languageName && !configuration.languages.includes(languageName)) {
    throw new Error(
        `language not found: ${languageName}. Available languages: ${configuration.languages.join(', ')}`
    );
}
if (combinations.length === 0) {
    throw new Error(`no captures match scenario ${scenarioName} and language ${languageName}`);
}

function runCapture({ scenario, language }) {
    return new Promise((resolve, reject) => {
        const child = spawn(
            process.execPath,
            [screenshotScript, '--scenario', scenario, '--language', language, '--analyze'],
            { cwd: projectDirectory, stdio: 'inherit' }
        );
        child.once('error', reject);
        child.once('exit', (code, signal) => {
            if (code === 0) {
                resolve();
                return;
            }
            reject(new Error(`${scenario}/${language} failed${signal ? ` with signal ${signal}` : ` with exit code ${code}`}`));
        });
    });
}

async function panelIsAvailable() {
    try {
        const response = await fetch(configuration.panelUrl, { signal: AbortSignal.timeout(1_000) });
        return response.ok;
    } catch {
        return false;
    }
}

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function startPanel() {
    console.log(`Panel is not available at ${configuration.panelUrl}; starting panel-ui...`);
    const child = spawn('npm', ['start'], {
        cwd: panelDirectory,
        detached: process.platform !== 'win32',
        stdio: 'inherit',
    });

    for (let attempt = 0; attempt < 120; attempt += 1) {
        if (await panelIsAvailable()) {
            console.log(`Panel is ready at ${configuration.panelUrl}`);
            return child;
        }
        if (child.exitCode !== null) {
            throw new Error(`panel-ui exited before becoming available (exit code ${child.exitCode})`);
        }
        await delay(1_000);
    }

    stopPanel(child);
    throw new Error(`panel-ui did not become available at ${configuration.panelUrl} within 120 seconds`);
}

function stopPanel(child) {
    if (!child || child.exitCode !== null) {
        return;
    }
    if (process.platform === 'win32') {
        child.kill('SIGTERM');
    } else {
        process.kill(-child.pid, 'SIGTERM');
    }
}

console.log(`Layout matrix: ${combinations.length} captures`);
let panelProcess;
try {
    if (!dryRun && !(await panelIsAvailable())) {
        panelProcess = await startPanel();
    }

    for (const [index, combination] of combinations.entries()) {
        const label = `${combination.scenario}/${combination.language}`;
        console.log(`[${index + 1}/${combinations.length}] ${dryRun ? 'Would run' : 'Running'} ${label}`);
        if (!dryRun) {
            await runCapture(combination);
        }
    }
} finally {
    stopPanel(panelProcess);
}

console.log(`Layout matrix ${dryRun ? 'plan complete' : 'complete'}`);
