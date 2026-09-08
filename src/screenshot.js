import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { publishMessage } from './mqtt.js';
import { createScenarioPublications } from './scenario.js';

const projectDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultRepositoryRoot = '/home/jose/development/kempower/charger-node-mono';
const outputDirectory = path.join(projectDirectory, 'output', 'screenshots');
const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
const scenario = configuration.scenarios.find(({ name }) => name === 'single-ready');
const captureOnly = process.argv.includes('--capture-only');

if (!scenario) {
    throw new Error('scenario not found: single-ready');
}

const language = 'hu';
const publications = captureOnly
    ? []
    : await createScenarioPublications({
          language,
          repositoryRoot: process.env.CHARGER_NODE_MONO_ROOT || defaultRepositoryRoot,
          scenario,
      });
const retainedPublications = publications.filter(({ retain }) => retain);
const transientPublications = publications.filter(({ retain }) => !retain);

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function waitForHungarianPanel(page) {
    for (let attempt = 0; attempt < 30; attempt += 1) {
        if (!captureOnly) {
            for (const publication of transientPublications) {
                publishMessage({ ...configuration.mqtt, ...publication });
            }
        }

        await delay(500);
        const renderedText = await page.evaluate(() => document.body.innerText);
        if (documentIsHungarian(renderedText)) {
            return;
        }
    }

    const renderedText = await page.evaluate(() => document.body.innerText.trim());
    throw new Error(`Hungarian panel did not render. Current text: ${JSON.stringify(renderedText.slice(0, 500))}`);
}

function documentIsHungarian(renderedText) {
    return /[áéíóöőúüű]/i.test(renderedText);
}

if (!captureOnly) {
    for (const publication of retainedPublications) {
        publishMessage({ ...configuration.mqtt, ...publication });
    }
}

const browser = await puppeteer.launch({ headless: true });
const captureLabel = captureOnly ? 'full' : 'minimal';
const outputPath = path.join(outputDirectory, `${captureLabel}-${scenario.name}-${language}.png`);

try {
    await mkdir(outputDirectory, { recursive: true });
    const page = await browser.newPage();
    await page.setViewport({ ...configuration.viewport, deviceScaleFactor: 1 });
    await page.goto(configuration.panelUrl, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForFunction(() => document.body?.innerText.trim().length > 0, { timeout: 15_000 });

    await waitForHungarianPanel(page);
    await page.waitForFunction(() => document.querySelector('#kp-logoScreen')?.classList.contains('app-ready'), {
        timeout: 15_000,
    });
    await delay(1_100);
    await page.screenshot({
        path: outputPath,
        clip: { x: 0, y: 0, ...configuration.viewport },
    });
    console.log(`Screenshot saved: ${outputPath}`);
} finally {
    await browser.close();
}
