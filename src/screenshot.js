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
const scenarioIndex = process.argv.indexOf('--scenario');
const scenarioName = scenarioIndex === -1 ? 'single-ready' : process.argv[scenarioIndex + 1];
const scenario = configuration.scenarios.find(({ name }) => name === scenarioName);
const captureOnly = process.argv.includes('--capture-only');
const panelUrl = new URL(configuration.panelUrl);
const repositoryRoot = process.env.CHARGER_NODE_MONO_ROOT || defaultRepositoryRoot;

if (!captureOnly) {
    panelUrl.searchParams.set('screenShotMode', 'true');
}

if (!scenario) {
    throw new Error(`scenario not found: ${scenarioName}`);
}

const language = 'hu';
const publications = captureOnly
    ? []
    : await createScenarioPublications({
          language,
          repositoryRoot,
          scenario,
      });
const retainedPublications = publications.filter(({ retain }) => retain);
const transientPublications = publications.filter(({ retain }) => !retain);

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function verifyPanelIsAvailable() {
    try {
        const response = await fetch(panelUrl, { signal: AbortSignal.timeout(3_000) });
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
    } catch (error) {
        throw new Error(
            `panel-ui is not available at ${configuration.panelUrl} (${error.message}). ` +
                `Start it with: cd ${path.join(repositoryRoot, 'projects/services/panel')} && npm start`
        );
    }
}

function publishTransientMessages() {
    for (const publication of transientPublications) {
        publishMessage({ ...configuration.mqtt, ...publication });
    }
}

async function waitForScenario(page) {
    for (let attempt = 0; attempt < 30; attempt += 1) {
        if (!captureOnly) {
            publishTransientMessages();
        }

        await delay(500);
        const scenarioIsVisible = await page.evaluate(({ name, expectedVisibleText = [] }) => {
            if (name === 'single-ready') {
                return document.querySelector('#kp-logoScreen')?.classList.contains('app-ready');
            }
            const selector = name === 'dual-charging' ? 'app-dual-charging' : 'app-charging';
            return [...document.querySelectorAll(selector)].some((element) => {
                const isVisible = !element.classList.contains('hidden');
                return isVisible && expectedVisibleText.every((text) => element.innerText.includes(text));
            });
        }, scenario);
        if (scenarioIsVisible) {
            return;
        }
    }

    const renderedText = await page.evaluate(() => document.body.innerText.trim());
    throw new Error(`${scenario.name} did not render. Current text: ${JSON.stringify(renderedText.slice(0, 500))}`);
}

function documentIsHungarian(renderedText) {
    return /[áéíóöőúüű]/i.test(renderedText);
}

function waitForVisibleHungarian(page) {
    return page.waitForFunction(
        (name) => {
            const panel =
                name === 'single-ready'
                    ? document.querySelector('app-single-ready')
                    : document.querySelector(name === 'dual-charging' ? 'app-dual-panel' : 'app-panel');
            return /Töltés folyamatban|Elérhető/i.test(panel?.innerText || '');
        },
        { timeout: 15_000 },
        scenario.name
    );
}

async function selectHungarian(page) {
    const renderedText = await page.evaluate(() => document.body.innerText);
    if (documentIsHungarian(renderedText)) {
        return;
    }

    await delay(1_100);
    await page.evaluate(() => {
        const languageIcon = document.querySelector('img[src*="icon_language.png"]');
        const clickArea = languageIcon?.closest('.button')?.querySelector('.click-area');
        clickArea?.dispatchEvent(new Event('touchstart', { bubbles: true }));
    });
    await page.waitForSelector('app-language-menu.open', { timeout: 5_000 });
    await delay(300);
    const languageNames = await page.evaluate(() => {
        const elements = [...document.querySelectorAll('.language-with-text')];
        const language = [...document.querySelectorAll('.language-with-text')].find(
            (element) => element.textContent.trim() === 'Magyar'
        );
        language?.dispatchEvent(new Event('touchstart', { bubbles: true }));
        return elements.map((element) => element.textContent.trim());
    });
    if (!languageNames.includes('Magyar')) {
        throw new Error(`Hungarian language option was not found. Available options: ${languageNames.join(', ')}`);
    }
    await page.waitForFunction(() => !document.querySelector('app-language-menu.open'), { timeout: 5_000 });
    await waitForVisibleHungarian(page);
}

async function validateScenarioLayout(page) {
    if (!scenario.expectedQrSize) {
        return;
    }

    const qrBounds = await page.evaluate(() => {
        const bounds = document.querySelector('app-charging app-mobile-link svg')?.getBoundingClientRect();
        return bounds ? { height: Math.round(bounds.height), width: Math.round(bounds.width) } : undefined;
    });
    const expectedSize = scenario.expectedQrSize;
    if (!qrBounds || qrBounds.width !== expectedSize || qrBounds.height !== expectedSize) {
        throw new Error(
            `expected a ${expectedSize}x${expectedSize} QR code, rendered ${qrBounds ? `${qrBounds.width}x${qrBounds.height}` : 'none'}`
        );
    }
    console.log(`QR geometry verified: ${qrBounds.width}x${qrBounds.height}`);
}

await verifyPanelIsAvailable();

if (!captureOnly) {
    for (const publication of retainedPublications) {
        publishMessage({ ...configuration.mqtt, ...publication });
    }
}

const transientPublicationInterval = captureOnly ? undefined : setInterval(publishTransientMessages, 500);

const browser = await puppeteer.launch({ headless: true });
const captureLabel = captureOnly ? 'full' : 'minimal';
const outputPath = path.join(outputDirectory, `${captureLabel}-${scenario.name}-${language}.png`);

try {
    await mkdir(outputDirectory, { recursive: true });
    const page = await browser.newPage();
    if (process.env.DEBUG_PANEL) {
        page.on('console', (message) => console.log(`panel: ${message.text()}`));
    }
    await page.setViewport({ ...configuration.viewport, deviceScaleFactor: 1 });
    await page.goto(panelUrl.toString(), { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForFunction(() => document.body?.innerText.trim().length > 0, { timeout: 15_000 });

    await waitForScenario(page);
    if (captureOnly) {
        await waitForVisibleHungarian(page);
    } else {
        await selectHungarian(page);
    }
    await delay(1_100);
    await validateScenarioLayout(page);
    await page.screenshot({
        path: outputPath,
        clip: { x: 0, y: 0, ...configuration.viewport },
    });
    console.log(`Screenshot saved: ${outputPath}`);
} finally {
    clearInterval(transientPublicationInterval);
    await browser.close();
}
