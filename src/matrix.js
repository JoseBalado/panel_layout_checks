import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
const screenshotScript = path.join(projectDirectory, 'src', 'screenshot.js');
const dryRun = process.argv.includes('--dry-run');
const scenarioIndex = process.argv.indexOf('--scenario');
const scenarioName = scenarioIndex === -1 ? undefined : process.argv[scenarioIndex + 1];

if (scenarioIndex !== -1 && !scenarioName) {
    throw new Error('--scenario requires a scenario name');
}

const scenarios = scenarioName
    ? configuration.scenarios.filter(({ name }) => name === scenarioName)
    : configuration.scenarios;
if (scenarioName && scenarios.length === 0) {
    throw new Error(
        `scenario not found: ${scenarioName}. Available scenarios: ${configuration.scenarios.map(({ name }) => name).join(', ')}`
    );
}

const combinations = scenarios.flatMap(({ name: scenario }) =>
    configuration.languages.map((language) => ({ scenario, language }))
);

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

console.log(`Layout matrix: ${combinations.length} captures`);
for (const [index, combination] of combinations.entries()) {
    const label = `${combination.scenario}/${combination.language}`;
    console.log(`[${index + 1}/${combinations.length}] ${dryRun ? 'Would run' : 'Running'} ${label}`);
    if (!dryRun) {
        await runCapture(combination);
    }
}

console.log(`Layout matrix ${dryRun ? 'plan complete' : 'complete'}`);
