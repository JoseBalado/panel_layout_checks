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
