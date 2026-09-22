import assert from 'node:assert/strict';
import test from 'node:test';
import puppeteer from 'puppeteer';
import { measureLayout } from '../src/layout.js';

test('measures clipping and suspicious text/icon intersections without hidden or containment noise', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                #clipped { width: 40px; overflow: hidden; white-space: nowrap; }
                #overlap-text { position: absolute; left: 20px; top: 80px; }
                #overlap-icon { position: absolute; left: 25px; top: 80px; width: 20px; height: 20px; }
                #hidden { display: none; }
                #offscreen { position: absolute; top: -100px; }
                #contained { position: absolute; left: 20px; top: 140px; width: 120px; height: 40px; }
                #contained img { width: 10px; height: 10px; }
            </style>
            <div id="clipped">This text is clipped</div>
            <span id="inline">Visible inline text</span>
            <div id="overlap-text">Collision</div>
            <img id="overlap-icon" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==">
            <div id="hidden">Hidden text</div>
            <div id="offscreen">Off-screen text</div>
            <div id="contained">Label <img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="></div>
        `);

        const report = await page.evaluate(measureLayout);
        const findingsByType = Object.groupBy(report.findings, ({ type }) => type);

        assert.equal(findingsByType['text-clipping']?.length, 1);
        assert.equal(findingsByType['text-icon-intersection']?.length, 1);
        assert.equal(report.elements.some(({ text }) => text === 'Hidden text'), false);
        assert.equal(report.elements.some(({ text }) => text === 'Off-screen text'), false);
        assert.equal(
            findingsByType['text-clipping'].some(({ elementIds }) =>
                elementIds.includes(report.elements.find(({ text }) => text === 'Visible inline text').id)
            ),
            false
        );
    } finally {
        await browser.close();
    }
});

test('ignores decorative image bounds without hiding visible intersections', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div, img { position: absolute; }
                #power-text, #power-icon { left: 10px; top: 10px; width: 40px; height: 20px; }
                #real-text, #real-icon { left: 10px; top: 100px; width: 40px; height: 20px; }
            </style>
            <div id="power-text">38 kW</div>
            <img id="power-icon" src="assets/images/icon_power.png">
            <div id="real-text">Collision</div>
            <img id="real-icon" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==">
        `);
        await page.waitForFunction(() => {
            const image = document.querySelector('#real-icon');
            return image.complete && image.naturalWidth;
        });

        const report = await page.evaluate(measureLayout);
        const intersections = report.findings.filter(({ type }) => type === 'text-icon-intersection');
        const locatorPairs = intersections.map(({ elementIds }) =>
            elementIds.map((id) => report.elements.find((element) => element.id === id).locator)
        );

        assert.equal(report.elements.some(({ locator }) => locator === '#power-icon'), false);
        assert.deepEqual(locatorPairs, [['#real-text', '#real-icon']]);
    } finally {
        await browser.close();
    }
});

test('ignores transparent image pixels while retaining intersections with painted pixels', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div, img { position: absolute; font: 20px monospace; }
                #near-miss { left: 10px; top: 20px; }
                #hit { left: 120px; top: 20px; }
                #alpha-icon { left: 40px; top: 20px; width: 100px; height: 30px; }
            </style>
            <div id="near-miss">Near</div>
            <div id="hit">Hit</div>
            <img id="alpha-icon" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='30'%3E%3Crect x='50' width='50' height='30'/%3E%3C/svg%3E">
        `);
        await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth));

        const report = await page.evaluate(measureLayout);
        const intersectingTextLocators = report.findings
            .filter(({ type }) => type === 'text-icon-intersection')
            .map(({ elementIds }) => report.elements.find(({ id }) => id === elementIds[0]).locator);

        assert.deepEqual(intersectingTextLocators, ['#hit']);
    } finally {
        await browser.close();
    }
});

test('ignores uniform opaque image padding while retaining foreground intersections', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div, img { position: absolute; font: 20px monospace; }
                #padding-only { left: 10px; top: 20px; }
                #foreground-hit { left: 140px; top: 20px; }
                #opaque-icon { left: 40px; top: 20px; width: 120px; height: 30px; }
            </style>
            <div id="padding-only">Clear</div>
            <div id="foreground-hit">Hit</div>
            <img id="opaque-icon" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='30'%3E%3Crect width='120' height='30' fill='white'/%3E%3Crect x='80' width='30' height='30' fill='black'/%3E%3C/svg%3E">
        `);
        await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth));

        const report = await page.evaluate(measureLayout);
        const intersectingTextLocators = report.findings
            .filter(({ type }) => type === 'text-icon-intersection')
            .map(({ elementIds }) => report.elements.find(({ id }) => id === elementIds[0]).locator);

        assert.deepEqual(intersectingTextLocators, ['#foreground-hit']);
    } finally {
        await browser.close();
    }
});

test('ignores line-box contact while retaining visible text ink intersections', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div, img { position: absolute; font: 20px/40px monospace; }
                #line-box-only { left: 10px; top: 40px; }
                #visible-hit { left: 150px; top: 40px; }
                #near-icon { left: 10px; top: 40px; width: 100px; height: 8px; }
                #hit-icon { left: 150px; top: 55px; width: 30px; height: 20px; }
            </style>
            <div id="line-box-only">Clear</div>
            <img id="near-icon" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==">
            <div id="visible-hit">Hit</div>
            <img id="hit-icon" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==">
        `);
        await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth));

        const report = await page.evaluate(measureLayout);
        const intersectingTextLocators = report.findings
            .filter(({ type }) => type === 'text-icon-intersection')
            .map(({ elementIds }) => report.elements.find(({ id }) => id === elementIds[0]).locator);

        assert.deepEqual(intersectingTextLocators, ['#visible-hit']);
    } finally {
        await browser.close();
    }
});

test('retains intersections with the final line of multiline text', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div, img { position: absolute; font: 20px/24px monospace; }
                #multiline { left: 10px; top: 20px; width: 60px; }
                #last-line-icon { left: 50px; top: 68px; width: 40px; height: 20px; }
            </style>
            <div id="multiline">First second third</div>
            <img id="last-line-icon" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==">
        `);
        await page.waitForFunction(() => document.querySelector('img').complete);

        const report = await page.evaluate(measureLayout);
        const intersections = report.findings.filter(({ type }) => type === 'text-icon-intersection');

        assert.equal(intersections.length, 1);
    } finally {
        await browser.close();
    }
});

test('reports an image load failure instead of a text intersection', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div, img { position: absolute; left: 10px; top: 20px; width: 100px; height: 30px; }
            </style>
            <div>Collision</div>
            <img id="broken-icon" src="data:image/png;base64,invalid">
        `);
        await page.waitForFunction(() => document.querySelector('img').complete);

        const report = await page.evaluate(measureLayout);
        const assetFailure = report.findings.find(({ type }) => type === 'asset-loading-failure');

        assert.equal(assetFailure.reason, 'image-load-failed');
        assert.equal(report.findings.some(({ type }) => type === 'text-icon-intersection'), false);
    } finally {
        await browser.close();
    }
});

test('retains a possible intersection when image pixels cannot be inspected', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div, img { position: absolute; top: 20px; width: 100px; height: 30px; }
                div { left: 10px; }
                img { left: 20px; }
            </style>
            <div>Collision</div>
            <img src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==">
        `);
        await page.waitForFunction(() => document.querySelector('img').complete);
        await page.evaluate(() => {
            CanvasRenderingContext2D.prototype.getImageData = () => {
                throw new DOMException('Canvas is tainted', 'SecurityError');
            };
        });

        const report = await page.evaluate(measureLayout);
        const intersection = report.findings.find(({ type }) => type === 'text-icon-intersection');

        assert.equal(intersection.pixelInspection, 'unavailable');
        assert.equal(report.findings.some(({ type }) => type === 'asset-loading-failure'), false);
    } finally {
        await browser.close();
    }
});
