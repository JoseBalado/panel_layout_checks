import assert from 'node:assert/strict';
import test from 'node:test';
import puppeteer from 'puppeteer';
import { drawLayoutAnnotations, installCanvasTextRecorder, measureLayout, setTextHidden } from '../src/layout.js';

test('draws a visible rectangle for a narrow finding', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent('<main></main>');

        await page.evaluate(drawLayoutAnnotations, [
            {
                type: 'text-icon-intersection',
                bounds: { left: 97.16, top: 125.5, width: 4.84, height: 20.5 },
            },
        ]);
        const annotation = await page.$eval('#panel-layout-check-annotations > div', (element) => ({
            left: element.style.left,
            width: element.style.width,
            height: element.style.height,
        }));

        assert.deepEqual(annotation, { left: '93.58px', width: '12px', height: '20.5px' });
    } finally {
        await browser.close();
    }
});

test('excludes elements only when an opaque layer covers them completely', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div { position: absolute; }
                #covered { left: 20px; top: 20px; }
                #partial { left: 20px; top: 120px; }
                #under-transparent { left: 20px; top: 220px; }
                #opaque { left: 0; top: 0; width: 400px; height: 60px; background: #fff; }
                #partial-cover { left: 0; top: 110px; width: 40px; height: 40px; background: #fff; }
                #transparent { left: 0; top: 200px; width: 400px; height: 100px; background: rgba(255, 255, 255, 0.5); }
            </style>
            <div id="covered">Covered text</div>
            <div id="partial">Partially covered text</div>
            <div id="under-transparent">Text under transparent layer</div>
            <div id="opaque"><span>Overlay text</span></div>
            <div id="partial-cover"></div>
            <div id="transparent"></div>
        `);

        const report = await page.evaluate(measureLayout);
        const texts = report.elements.map(({ text }) => text).filter(Boolean);

        assert.deepEqual(texts.sort(), ['Overlay text', 'Partially covered text', 'Text under transparent layer']);
    } finally {
        await browser.close();
    }
});

test('excludes elements completely covered by an opaque background image in front of them', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        const [opaque, transparent] = await page.evaluate(() =>
            ['#fff', 'rgba(255, 255, 255, 0)'].map((color) => {
                const canvas = document.createElement('canvas');
                canvas.width = 2;
                canvas.height = 2;
                const context = canvas.getContext('2d');
                context.fillStyle = color;
                context.fillRect(0, 0, 2, 2);
                return canvas.toDataURL();
            })
        );
        await page.setContent(`
            <style>
                div, img { position: absolute; }
                #under-image { left: 20px; top: 20px; }
                #under-transparent-image { left: 20px; top: 160px; }
                img { left: 0; width: 400px; height: 100px; }
                #opaque { top: 0; }
                #transparent { top: 140px; }
            </style>
            <div id="under-image">Charging value</div>
            <div id="under-transparent-image">Visible value</div>
            <img id="opaque" class="background" src="${opaque}">
            <img id="transparent" class="background" src="${transparent}">
        `);
        await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth));

        const report = await page.evaluate(measureLayout);
        const texts = report.elements.map(({ text }) => text).filter(Boolean);

        assert.deepEqual(texts, ['Visible value']);
    } finally {
        await browser.close();
    }
});

test('ignores image contacts behind an opaque background image', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        const [white, black] = await page.evaluate(() =>
            ['#fff', '#000'].map((color) => {
                const canvas = document.createElement('canvas');
                canvas.width = 2;
                canvas.height = 2;
                const context = canvas.getContext('2d');
                context.fillStyle = color;
                context.fillRect(0, 0, 2, 2);
                return canvas.toDataURL();
            })
        );
        await page.setContent(`
            <style>
                div, img { position: absolute; font: 24px sans-serif; white-space: nowrap; }
                #behind-panel { left: 10px; top: 20px; width: 100px; }
                #visible { left: 10px; top: 200px; }
                #panel { left: 100px; top: 0; width: 300px; height: 120px; }
                #panel-icon { left: 110px; top: 15px; width: 60px; height: 40px; }
                #visible-icon { left: 30px; top: 195px; width: 60px; height: 40px; }
            </style>
            <div id="behind-panel">Charging in progress</div>
            <div id="visible">Charging in progress</div>
            <img id="panel" class="background" src="${white}">
            <img id="panel-icon" src="${black}">
            <img id="visible-icon" src="${black}">
        `);
        await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth));

        const report = await page.evaluate(measureLayout);
        const locatorOf = (id) => report.elements.find((element) => element.id === id).locator;
        const locatorPairs = report.findings
            .filter(({ type }) => type === 'text-icon-intersection')
            .map(({ elementIds }) => elementIds.map(locatorOf));

        assert.equal(report.elements.some(({ locator }) => locator === '#behind-panel'), true);
        assert.deepEqual(locatorPairs, [['#visible', '#visible-icon']]);
    } finally {
        await browser.close();
    }
});

test('keeps image contacts of overflowing ink in front of an opaque sibling', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        const black = await page.evaluate(() => {
            const canvas = document.createElement('canvas');
            canvas.width = 2;
            canvas.height = 2;
            const context = canvas.getContext('2d');
            context.fillRect(0, 0, 2, 2);
            return canvas.toDataURL();
        });
        await page.setContent(`
            <style>
                div, img { position: absolute; }
                #card { left: 0; top: 0; width: 400px; height: 300px; background: #fff; }
                #overflowing { left: 10px; top: 20px; width: 120px; height: 24px; font: 24px sans-serif; }
                #icon { left: 10px; top: 50px; width: 120px; height: 20px; }
            </style>
            <div id="card"></div>
            <div id="overflowing">Long wrapping heading text</div>
            <img id="icon" src="${black}">
        `);
        await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth));

        const report = await page.evaluate(measureLayout);
        const locatorOf = (id) => report.elements.find((element) => element.id === id).locator;
        const locatorPairs = report.findings
            .filter(({ type }) => type === 'text-icon-intersection')
            .map(({ elementIds }) => elementIds.map(locatorOf));

        assert.deepEqual(locatorPairs, [['#overflowing', '#icon']]);
    } finally {
        await browser.close();
    }
});

test('ignores image contacts hidden by an opaque image painted between the image and the text', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        const [black, white, translucent] = await page.evaluate(() =>
            ['#000', '#fff', 'rgba(255, 255, 255, 0.4)'].map((color) => {
                const canvas = document.createElement('canvas');
                canvas.width = 2;
                canvas.height = 2;
                const context = canvas.getContext('2d');
                context.fillStyle = color;
                context.fillRect(0, 0, 2, 2);
                return canvas.toDataURL();
            })
        );
        const row = (name, top, cover, coverInFront) => {
            const image = `<img id="${name}-image" src="${black}" style="left: 0; top: ${top}px; width: 200px; height: 40px;">`;
            const button = `<img id="${name}-button" src="${cover}" style="left: 100px; top: ${top - 10}px; width: 150px; height: 60px;">`;
            const text = `<div id="${name}-text" style="left: 110px; top: ${top + 5}px;">STOP</div>`;
            return coverInFront ? image + text + button : image + button + text;
        };
        await page.setContent(`
            <style>
                div, img { position: absolute; }
                div { font: 24px sans-serif; white-space: nowrap; }
            </style>
            ${row('between', 20, white, false)}
            ${row('translucent', 120, translucent, false)}
            ${row('front', 220, white, true)}
        `);
        await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth));

        const report = await page.evaluate(measureLayout);
        const locatorOf = (id) => report.elements.find((element) => element.id === id).locator;
        const locatorPairs = report.findings
            .filter(({ type }) => type === 'text-icon-intersection')
            .map(({ elementIds }) => elementIds.map(locatorOf))
            .filter(([, icon]) => icon.endsWith('-image'));

        assert.deepEqual(locatorPairs, [
            ['#translucent-text', '#translucent-image'],
            ['#front-text', '#front-image'],
        ]);
    } finally {
        await browser.close();
    }
});

test('reports visible image-over-image pixels unless the image pair is on the allow list', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 450, deviceScaleFactor: 1 });
        const colors = await page.evaluate(() =>
            Object.fromEntries(
                Object.entries({ black: '#000', white: '#fff', transparent: 'rgba(0, 0, 0, 0)' }).map(([name, color]) => {
                    const canvas = document.createElement('canvas');
                    canvas.width = 2;
                    canvas.height = 2;
                    const context = canvas.getContext('2d');
                    context.fillStyle = color;
                    context.fillRect(0, 0, 2, 2);
                    return [name, canvas.toDataURL().split(',')[1]];
                })
            )
        );
        const fileColors = {
            'back.png': 'black',
            'front.png': 'white',
            'clear.png': 'transparent',
            'dark.png': 'black',
            'slot.png': 'black',
            'logo_01.png': 'white',
            'car.png': 'black',
            'plug_a.png': 'white',
        };
        const pair = (name, top, back, front, frontAttributes = '') =>
            `<img id="${name}-back" src="/${back}" style="left: 0; top: ${top}px; width: 100px; height: 40px;">` +
            `<img id="${name}-front" src="/${front}" ${frontAttributes} style="left: 80px; top: ${top}px; width: 40px; height: 40px;">`;
        const html = `
            <style>img, div { position: absolute; }</style>
            ${pair('reported', 0, 'back.png', 'front.png')}
            ${pair('transparent', 60, 'back.png', 'clear.png')}
            ${pair('background', 120, 'back.png', 'front.png', 'class="background"')}
            ${pair('covered', 180, 'back.png', 'front.png')}
            <div style="left: 60px; top: 170px; width: 100px; height: 60px; background: #fff;"></div>
            ${pair('same-color', 240, 'back.png', 'dark.png')}
            ${pair('allowed', 300, 'slot.png', 'logo_01.png')}
            ${pair('unordered', 360, 'car.png', 'plug_a.png', 'class="no-hit"')}
            <style>.no-hit { pointer-events: none; }</style>
        `;
        // Same-origin files so the allow list can match file names and canvas can read the pixels.
        await page.setRequestInterception(true);
        page.on('request', (request) => {
            const name = new URL(request.url()).pathname.slice(1);
            if (name && !fileColors[name]) {
                request.respond({ status: 404 });
                return;
            }
            request.respond(
                name
                    ? { contentType: 'image/png', body: Buffer.from(colors[fileColors[name]], 'base64') }
                    : { contentType: 'text/html', body: html }
            );
        });
        await page.goto('http://layout.test/');
        await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth));

        const report = await page.evaluate(measureLayout, {
            allowedImagePairs: [
                { front: 'logo_0*.png', back: 'slot.png', reason: 'Logo slot' },
                { front: 'plug_*.png', back: 'car.png', reason: 'Plug drawn into the car' },
            ],
        });
        const locatorOf = (id) => report.elements.find((element) => element.id === id).locator;
        const summarize = ({ elementIds, pixelCount, contrastingPixelCount, orderKnown, ignoredReason, allowedBecause, bounds }) => ({
            images: elementIds.map(locatorOf),
            pixelCount,
            contrastingPixelCount,
            orderKnown,
            ignoredReason,
            allowedBecause,
            bounds: [bounds.left, bounds.top, bounds.width, bounds.height],
        });
        const ofType = (findings) => findings.filter(({ type }) => type === 'image-overlap').map(summarize);

        assert.deepEqual(ofType(report.findings), [
            {
                images: ['#reported-front', '#reported-back'],
                pixelCount: 800,
                contrastingPixelCount: 800,
                orderKnown: undefined,
                ignoredReason: undefined,
                allowedBecause: undefined,
                bounds: [80, 0, 20, 40],
            },
        ]);
        assert.deepEqual(ofType(report.ignoredFindings), [
            {
                images: ['#allowed-front', '#allowed-back'],
                pixelCount: 800,
                contrastingPixelCount: 800,
                orderKnown: undefined,
                ignoredReason: 'allowed-image-pair',
                allowedBecause: 'Logo slot',
                bounds: [80, 300, 20, 40],
            },
            {
                images: ['#unordered-back', '#unordered-front'],
                pixelCount: 800,
                contrastingPixelCount: 800,
                orderKnown: false,
                ignoredReason: 'allowed-image-pair',
                allowedBecause: 'Plug drawn into the car',
                bounds: [80, 360, 20, 40],
            },
        ]);
    } finally {
        await browser.close();
    }
});

test('reports visible glyph pixels on a thin CSS line', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 600, height: 400, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div { position: absolute; font: 24px sans-serif; white-space: nowrap; }
                .divider { width: 8px; height: 60px; background: rgb(55, 58, 59); }
                #crossing-line { left: 100px; top: 10px; }
                #crossing { left: 60px; top: 25px; }
                #clear-line { left: 300px; top: 10px; }
                #clear { left: 320px; top: 25px; }
                #wrapped-line { left: 100px; top: 90px; }
                #wrapped { left: 60px; top: 95px; width: 90px; white-space: normal; line-height: 30px; }
                #popup-line { left: 100px; top: 170px; }
                #popup { left: 50px; top: 183px; width: 200px; height: 34px; background: #fff; }
                #popup-text { position: static; }
                #translucent-line { left: 300px; top: 90px; background: rgba(55, 58, 59, 0.5); }
                #translucent { left: 260px; top: 105px; }
                #wide { left: 300px; top: 170px; width: 40px; }
                #wide-text { left: 260px; top: 185px; }
                #bordered { left: 60px; top: 260px; width: 200px; border-bottom: 2px solid #000; }
                #underline-crossing { left: 60px; top: 330px; width: 200px; height: 2px; background: #000; }
                #underline-text { left: 80px; top: 310px; }
                #clipped-line, #escape-line { left: 520px; }
                #clipped-line { top: 10px; }
                #clipped { left: 480px; top: 25px; width: 36px; overflow: hidden; }
                #escape-parent { position: static; width: 36px; height: 60px; overflow: hidden; }
                #escape-line { top: 90px; }
                #escaping { left: 480px; top: 105px; }
                #parent-line { left: 520px; top: 165px; }
                #clip-parent { left: 480px; top: 170px; width: 36px; height: 40px; overflow: hidden; }
                #clip-child { position: static; }
            </style>
            <div id="crossing-line" class="divider"></div>
            <div id="crossing">Maintenance</div>
            <div id="clear-line" class="divider"></div>
            <div id="clear">Available</div>
            <div id="wrapped-line" class="divider"></div>
            <div id="wrapped">Long wrapped heading</div>
            <div id="popup-line" class="divider"></div>
            <div id="popup"><div id="popup-text">Popup text</div></div>
            <div id="translucent-line" class="divider"></div>
            <div id="translucent">Translucent</div>
            <div id="wide" class="divider"></div>
            <div id="wide-text">Wide block</div>
            <div id="bordered">Bordered label</div>
            <div id="underline-crossing"></div>
            <div id="underline-text">Glyph</div>
            <div id="clipped-line" class="divider"></div>
            <div id="clipped">Maintenance</div>
            <div id="escape-line" class="divider"></div>
            <div id="escape-parent"><div id="escaping">Maintenance</div></div>
            <div id="parent-line" class="divider"></div>
            <div id="clip-parent"><div id="clip-child">Maintenance</div></div>
        `);

        const report = await page.evaluate(measureLayout);
        const elementsById = new Map(report.elements.map((element) => [element.id, element]));
        const lineFindings = report.findings.filter(({ type }) => type === 'text-line-intersection');
        const pairs = lineFindings.map(({ elementIds }) => elementIds.map((id) => elementsById.get(id).locator));

        assert.deepEqual(pairs, [
            ['#crossing', '#crossing-line'],
            ['#wrapped', '#wrapped-line'],
            ['#underline-text', '#underline-crossing'],
            ['#escaping', '#escape-line'],
        ]);
        assert.deepEqual(
            report.elements.filter(({ type }) => type === 'line').map(({ locator, kind }) => `${locator} ${kind}`),
            [
                '#crossing-line background',
                '#clear-line background',
                '#wrapped-line background',
                '#popup-line background',
                '#bordered border-bottom',
                '#underline-crossing background',
                '#clipped-line background',
                '#escape-line background',
                '#parent-line background',
            ]
        );
        const clipBoundsOf = (locator) => report.elements.find((element) => element.locator === locator).clipBounds;
        assert.equal(clipBoundsOf('#clipped').right, 516);
        assert.equal(clipBoundsOf('#clip-child').right, 516);
        assert.equal(clipBoundsOf('#escaping'), undefined);
        const [crossing] = lineFindings;
        const crossingLine = elementsById.get(crossing.elementIds[1]);
        assert.equal(crossingLine.name, 'div.divider');
        assert.ok(crossing.glyphPixelCount > 8);
        assert.ok(crossing.bounds.left >= crossingLine.bounds.left && crossing.bounds.right <= crossingLine.bounds.right);
        assert.ok(crossing.bounds.top >= crossingLine.bounds.top && crossing.bounds.bottom <= crossingLine.bounds.bottom);
    } finally {
        await browser.close();
    }
});

test('reports text partly hidden behind an opaque CSS box painted above it', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 600, height: 400, deviceScaleFactor: 1 });
        // A button-like background: the left 40 columns are transparent margin, the rest is an opaque white box.
        const [button, opaque] = await page.evaluate(() =>
            [40, 0].map((margin) => {
                const canvas = document.createElement('canvas');
                canvas.width = 80;
                canvas.height = 40;
                const context = canvas.getContext('2d');
                context.fillStyle = '#fff';
                context.fillRect(margin, 0, 80 - margin, 40);
                return canvas.toDataURL();
            })
        );
        await page.setContent(`
            <style>
                div { position: absolute; font: 24px sans-serif; white-space: nowrap; }
                .button { width: 80px; height: 40px; background: url('${button}'); }
                .opaque { background: url('${opaque}') no-repeat; }
                #image-text { left: 20px; top: 20px; }
                #image-cover { left: 120px; top: 15px; }
                #margin-text { left: 20px; top: 80px; }
                #margin-cover { left: 50px; top: 75px; }
                #below-cover { left: 60px; top: 135px; }
                #below-text { left: 20px; top: 140px; }
                #color-text { left: 20px; top: 200px; }
                #color-cover { left: 80px; top: 195px; width: 30px; height: 40px; background: #fff; }
                #line-text { left: 20px; top: 260px; }
                #line-cover { left: 40px; top: 250px; width: 4px; height: 50px; background: #000; }
                #under-line { left: 160px; top: 250px; width: 4px; height: 50px; background: #000; }
                #over-line-text { left: 140px; top: 260px; }
                #full-text { left: 300px; top: 20px; }
                #full-cover { left: 260px; top: 10px; width: 200px; height: 50px; background-size: cover; }
                #left-text { left: 300px; top: 90px; }
                #right-text { left: 480px; top: 90px; }
                #positioned { left: 280px; top: 80px; width: 300px; height: 40px; background-size: 60px 40px; background-position: 100% 0; }
            </style>
            <div id="image-text">Covered label text</div>
            <div id="image-cover" class="button"></div>
            <div id="margin-text">Short</div>
            <div id="margin-cover" class="button"></div>
            <div id="below-cover" class="button"></div>
            <div id="below-text">Painted above</div>
            <div id="color-text">Color covered</div>
            <div id="color-cover"></div>
            <div id="line-text">Divider</div>
            <div id="line-cover"></div>
            <div id="under-line"></div>
            <div id="over-line-text">Divider</div>
            <div id="full-text">Hidden</div>
            <div id="full-cover" class="opaque"></div>
            <div id="left-text">Left</div>
            <div id="right-text">Right</div>
            <div id="positioned" class="opaque"></div>
        `);

        const report = await page.evaluate(measureLayout);
        const elementsById = new Map(report.elements.map((element) => [element.id, element]));
        const pairsOf = (type) =>
            report.findings
                .filter((finding) => finding.type === type)
                .map(({ elementIds }) => elementIds.map((id) => elementsById.get(id).locator));

        // A thin line painted below the text is a line contact; one painted above it hides the glyphs.
        assert.deepEqual(pairsOf('text-covered'), [
            ['#image-text', '#image-cover'],
            ['#color-text', '#color-cover'],
            ['#line-text', '#line-cover'],
            ['#right-text', '#positioned'],
        ]);
        assert.deepEqual(pairsOf('text-line-intersection'), [['#over-line-text', '#under-line']]);
        assert.ok(!report.elements.some(({ text }) => text === 'Hidden'));
        const [imageCovered, colorCovered] = report.findings.filter(({ type }) => type === 'text-covered');
        const imageCover = elementsById.get(imageCovered.elementIds[1]);
        assert.deepEqual([imageCover.type, imageCover.kind, imageCover.name], ['box', 'background-image', 'div.button']);
        assert.ok(imageCover.source.startsWith('data:image/png'));
        assert.ok(imageCovered.hiddenGlyphPixelCount > 8);
        assert.ok(imageCovered.bounds.left >= 160);
        assert.equal(elementsById.get(colorCovered.elementIds[1]).kind, 'background-color');
    } finally {
        await browser.close();
    }
});

test('reports text inside its box partly hidden behind a decorative image of its screen, not spilled text or a screen behind a popup', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 600, height: 300, deviceScaleFactor: 1 });
        // A battery-like background image: opaque white on the right 60 columns, transparent on the left.
        const background = await page.evaluate(() => {
            const canvas = document.createElement('canvas');
            canvas.width = 100;
            canvas.height = 60;
            const context = canvas.getContext('2d');
            context.fillStyle = '#fff';
            context.fillRect(40, 0, 60, 60);
            return canvas.toDataURL();
        });
        await page.setContent(`
            <style>
                div { position: absolute; font: 24px sans-serif; white-space: nowrap; }
                img { position: absolute; width: 100px; height: 60px; }
                #in-box-text { left: 100px; top: 20px; width: 300px; }
                #in-box-cover { left: 40px; top: 10px; z-index: 1; }
                #spilled-text { left: 100px; top: 120px; width: 20px; height: 30px; direction: rtl; }
                #spilled-cover { left: -10px; top: 110px; z-index: 1; }
                #below-cover { left: 40px; top: 200px; }
                #above-text { left: 100px; top: 210px; width: 300px; z-index: 1; }
                #screen-text { left: 400px; top: 20px; }
                #popup-panel { left: 340px; top: 10px; z-index: 1; }
            </style>
            <app-ended>
                <div id="in-box-text">Covered in its box</div>
                <img id="in-box-cover" class="background" src="${background}">
                <div id="spilled-text">Spilled to the left</div>
                <img id="spilled-cover" class="background" src="${background}">
                <img id="below-cover" class="background" src="${background}">
                <div id="above-text">Painted above</div>
            </app-ended>
            <app-panel>
                <app-charging><div id="screen-text">Behind popup</div></app-charging>
                <app-please-auth><img id="popup-panel" class="background" src="${background}"></app-please-auth>
            </app-panel>
        `);
        await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth));

        const report = await page.evaluate(measureLayout);
        const elementsById = new Map(report.elements.map((element) => [element.id, element]));
        const covered = report.findings.filter(({ type }) => type === 'text-covered');
        assert.deepEqual(
            covered.map(({ elementIds }) => elementIds.map((id) => elementsById.get(id).locator)),
            [['#in-box-text', '#in-box-cover']]
        );
        const cover = elementsById.get(covered[0].elementIds[1]);
        assert.deepEqual([cover.type, cover.kind, cover.name], ['box', 'image', 'img.background']);
        assert.ok(covered[0].hiddenGlyphPixelCount > 8);
        assert.ok(covered[0].bounds.left >= 100 && covered[0].bounds.right <= 140);
        const spilled = report.findings.find(
            ({ type, elementIds }) => type === 'text-overflow' && elementsById.get(elementIds[0]).locator === '#spilled-text'
        );
        assert.ok(spilled);
    } finally {
        await browser.close();
    }
});

test('reports text drawn in the color around it, not legible, light-gray, covered, transparent, or image-covered text', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 600, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                body { margin: 0; background: #fff; }
                div { position: absolute; font: bold 24px sans-serif; white-space: nowrap; }
                #same { left: 10px; top: 10px; color: #fff; }
                #legible { left: 300px; top: 10px; color: #000; }
                #light-box { left: 10px; top: 60px; width: 250px; height: 40px; background: #ccc; }
                #light { position: static; color: #fff; }
                #notice { left: 300px; top: 60px; width: 200px; height: 30px; background: #333; overflow: visible; }
                #spill { position: static; color: #fff; white-space: normal; }
                #button { left: 10px; top: 150px; width: 250px; height: 40px; background: #000; }
                #button-text { position: static; color: #fff; }
                #popup { left: 0; top: 140px; width: 120px; height: 60px; background: #fff; }
                #placeholder { left: 300px; top: 150px; color: transparent; }
                #power { left: 300px; top: 220px; font-size: 48px; }
                #unit { display: inline; position: static; font-size: 24px; white-space: pre; }
                #under-image { left: 10px; top: 240px; color: #000; }
                #image { left: 10px; top: 235px; width: 80px; height: 40px; }
            </style>
            <div id="same">Power switch is off</div>
            <div id="legible">Available</div>
            <div id="light-box"><div id="light">Light gray</div></div>
            <div id="notice"><div id="spill">Reading the card, hold it</div></div>
            <div id="button"><div id="button-text">Behind popup</div></div>
            <div id="popup"></div>
            <div id="placeholder">Placeholder</div>
            <div id="power">38<div id="unit"> kW</div></div>
            <div id="under-image">Under image</div>
            <img id="image" style="position: absolute" src="data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='80' height='40'><rect width='80' height='40'/></svg>")}">
        `);
        await page.waitForFunction(() => document.getElementById('image').complete);

        const textlessScreenshot = await (async () => {
            await page.evaluate(setTextHidden, true);
            const capture = await page.screenshot({ clip: { x: 0, y: 0, width: 600, height: 300 } });
            await page.evaluate(setTextHidden, false);
            return capture;
        })();
        const screenshot = await page.screenshot({ clip: { x: 0, y: 0, width: 600, height: 300 } });
        const report = await page.evaluate(measureLayout, {
            screenshot: `data:image/png;base64,${Buffer.from(screenshot).toString('base64')}`,
            textlessScreenshot: `data:image/png;base64,${Buffer.from(textlessScreenshot).toString('base64')}`,
        });
        const elementsById = new Map(report.elements.map((element) => [element.id, element]));
        const invisible = report.findings.filter(({ type }) => type === 'text-invisible');
        assert.deepEqual(invisible.map(({ elementIds }) => elementsById.get(elementIds[0]).locator).toSorted(), ['#same', '#spill']);
        const spill = invisible.find(({ elementIds }) => elementsById.get(elementIds[0]).locator === '#spill');
        assert.ok(spill.bounds.top > 75, 'only the second line, below the dark box, is invisible');
        assert.ok(spill.invisibleGlyphPixelCount < spill.glyphPixelCount);

        const withoutScreenshot = await page.evaluate(measureLayout);
        assert.equal(withoutScreenshot.findings.filter(({ type }) => type === 'text-invisible').length, 0);
    } finally {
        await browser.close();
    }
});

test('skips the screen behind a CSS modal over a translucent backdrop, not text the modal hides of its own or a plain CSS box', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 600, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                body { margin: 0; }
                div { position: absolute; font: 24px sans-serif; white-space: nowrap; }
                #screen-text { left: 250px; top: 120px; }
                #divider-text { left: 10px; top: 250px; }
                #divider { left: 20px; top: 240px; width: 20px; height: 50px; background: #000; z-index: 1; }
                #backdrop { left: 0; top: 0; width: 600px; height: 300px; background-color: #000000dd; z-index: 2; }
                #counter { left: 330px; top: 10px; color: #fff; }
                #modal { left: 200px; top: 25px; width: 380px; height: 265px; background: #fff; }
                #message { position: static; padding: 20px; }
            </style>
            <app-root>
                <div id="divider-text">Under divider</div>
                <div id="divider"></div>
                <app-charging><div id="screen-text">Behind modal</div></app-charging>
                <app-display-message>
                    <div id="backdrop">
                        <div id="counter">0 / 1</div>
                        <div id="modal"><div id="message">Message</div></div>
                    </div>
                </app-display-message>
            </app-root>
        `);

        const report = await page.evaluate(measureLayout);
        const elementsById = new Map(report.elements.map((element) => [element.id, element]));
        const covered = report.findings
            .filter(({ type }) => type === 'text-covered')
            .map(({ elementIds }) => elementIds.map((id) => elementsById.get(id).locator));
        assert.deepEqual(covered.toSorted(), [
            ['#counter', '#modal'],
            ['#divider-text', '#divider'],
        ]);
    } finally {
        await browser.close();
    }
});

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

test('ignores clipping of text that a scroll container hides completely', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                body { margin: 0; font: 20px sans-serif; }
                #list { position: absolute; top: 150px; left: 0; width: 200px; height: 100px; overflow-y: scroll; }
                #list div { height: 46px; }
                #free { position: absolute; left: 220px; top: 285px; }
            </style>
            <div id="list">
                <div>Row 1</div><div>Row 2</div><div>Row 3</div><div>Row 4</div>
            </div>
            <div id="free">Cut by the screen</div>
        `);

        const report = await page.evaluate(measureLayout);
        const clippedTexts = report.findings
            .filter(({ type }) => type === 'text-clipping')
            .map(({ elementIds }) => report.elements.find(({ id }) => id === elementIds[0]).text);

        // Row 4 (from y 288) crosses the screen edge but lies below the list's clip box (y 150 to 250); row 3 is cut by the list only.
        assert.deepEqual(clippedTexts, ['Cut by the screen']);
    } finally {
        await browser.close();
    }
});

test('marks clipped text truncated with an ellipsis, even by a fraction of a pixel', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div { position: absolute; left: 10px; font: 20px monospace; white-space: nowrap; overflow: hidden; }
                .ellipsis { text-overflow: ellipsis; }
                #truncated { top: 10px; width: 60px; }
                #clipped { top: 50px; width: 60px; }
                #fits { top: 90px; width: 200px; }
                #subpixel { top: 130px; }
            </style>
            <div id="truncated" class="ellipsis">Bank card</div>
            <div id="clipped">Bank card</div>
            <div id="fits" class="ellipsis">Bank card</div>
            <div id="subpixel" class="ellipsis">Bank card</div>
        `);
        await page.evaluate(() => {
            const subpixel = document.querySelector('#subpixel');
            const range = document.createRange();
            range.selectNodeContents(subpixel);
            subpixel.style.width = `${range.getBoundingClientRect().width - 0.6}px`;
        });

        const report = await page.evaluate(measureLayout);
        const locatorOf = (id) => report.elements.find((element) => element.id === id).locator;
        const clippings = Object.fromEntries(
            report.findings
                .filter(({ type }) => type === 'text-clipping')
                .map((finding) => [locatorOf(finding.elementIds[0]), finding])
        );

        assert.deepEqual(Object.keys(clippings).sort(), ['#clipped', '#subpixel', '#truncated']);
        assert.equal(clippings['#truncated'].ellipsis, true);
        assert.equal(clippings['#subpixel'].ellipsis, true);
        assert.equal(clippings['#clipped'].ellipsis, undefined);
    } finally {
        await browser.close();
    }
});

test('reports canvas text cut by its canvas, also after an offscreen copy', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>canvas { position: absolute; top: 0; }</style>
            <canvas id="graph" width="400" height="200" style="left: 0"></canvas>
            <canvas id="side" width="100" height="50" style="left: 250px; top: 220px"></canvas>
        `);
        await page.evaluate(installCanvasTextRecorder);
        const widths = await page.evaluate(() => {
            const offscreen = document.createElement('canvas');
            [offscreen.width, offscreen.height] = [400, 200];
            const offscreenContext = offscreen.getContext('2d');
            const graph = document.querySelector('#graph').getContext('2d');
            // Two redraws, as the graph redraws on every update: only the latest drawing counts.
            for (let draw = 0; draw < 2; draw += 1) {
                offscreenContext.clearRect(0, 0, 400, 200);
                offscreenContext.save();
                offscreenContext.translate(0, 50);
                offscreenContext.font = 'bold 20px sans-serif';
                offscreenContext.textAlign = 'center';
                offscreenContext.fillText('Wide limitation label', 30, 40);
                offscreenContext.fillText('12', 200, 20);
                offscreenContext.restore();
                graph.globalCompositeOperation = 'copy';
                graph.drawImage(offscreen, 0, 0, 400, 200, 0, 0, 400, 200);
                graph.globalCompositeOperation = 'source-over';
            }
            const side = document.querySelector('#side').getContext('2d');
            side.font = '20px sans-serif';
            side.fillText('Beyond', 60, 30);
            offscreenContext.font = 'bold 20px sans-serif';
            offscreenContext.textAlign = 'center';
            const wide = offscreenContext.measureText('Wide limitation label');
            const beyond = side.measureText('Beyond');
            return {
                wide: { actualBoundingBoxLeft: wide.actualBoundingBoxLeft, actualBoundingBoxDescent: wide.actualBoundingBoxDescent },
                beyond: { actualBoundingBoxRight: beyond.actualBoundingBoxRight },
            };
        });

        const report = await page.evaluate(measureLayout);
        const canvasTexts = report.elements.filter(({ type }) => type === 'canvas-text');
        const clippings = report.findings.filter(({ type }) => type === 'canvas-text-clipping');
        const textOf = (finding) => canvasTexts.find(({ id }) => id === finding.elementIds[0]).text;

        assert.deepEqual(canvasTexts.map(({ text, locator }) => [text, locator]), [
            ['Wide limitation label', '#graph'],
            ['12', '#graph'],
            ['Beyond', '#side'],
        ]);
        assert.deepEqual(clippings.map(textOf), ['Wide limitation label', 'Beyond']);
        assert.deepEqual(clippings[0].cut, { left: Math.round(widths.wide.actualBoundingBoxLeft - 30) });
        assert.deepEqual(clippings[1].cut, { right: Math.round(60 + widths.beyond.actualBoundingBoxRight - 100) });
        assert.equal(clippings[0].bounds.left, 0);
        assert.equal(Math.round(canvasTexts[0].bounds.bottom), Math.round(90 + widths.wide.actualBoundingBoxDescent));
    } finally {
        await browser.close();
    }
});

test('reports wrapped text that visibly overflows a fixed-height box', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div { position: absolute; left: 10px; width: 120px; height: 24px; font: 20px/24px monospace; }
                #wrapped { top: 20px; }
                #fits { top: 100px; }
                #clipped { top: 180px; overflow: hidden; }
                #tall-line { top: 240px; width: 200px; height: 36px; font: 40px/36px monospace; }
                #tall-hidden-line { top: 240px; left: 220px; width: 160px; height: 26px; font: 30px/26px sans-serif; overflow: hidden; }
                #descender { top: 160px; left: 220px; width: 160px; height: 28px; font: 30px/28px sans-serif; overflow: hidden; }
            </style>
            <div id="wrapped">Charging in progress</div>
            <div id="fits">Charging</div>
            <div id="clipped">Charging in progress</div>
            <div id="tall-line">19</div>
            <div id="tall-hidden-line">Bank card</div>
            <div id="descender">Tarjeta</div>
        `);

        const report = await page.evaluate(measureLayout);
        const locatorsByType = (type) =>
            report.findings
                .filter((finding) => finding.type === type)
                .map(({ elementIds }) => report.elements.find(({ id }) => id === elementIds[0]).locator);

        assert.deepEqual(locatorsByType('text-overflow'), ['#wrapped']);
        assert.deepEqual(locatorsByType('text-clipping'), ['#clipped', '#descender']);
        const overflow = report.findings.find(({ type }) => type === 'text-overflow');
        assert.equal(overflow.vertical, true);
        assert.equal(overflow.horizontal, false);
        assert.equal(overflow.ignoredReason, undefined);
        assert.deepEqual(overflow.touchedElementIds, []);
        assert.equal(overflow.boxBounds.bottom, 44);
        assert.equal(overflow.inkBounds.bottom > 44, true);
    } finally {
        await browser.close();
    }
});

test('ignores a small diacritic overshoot as minor overflow', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div { position: absolute; left: 10px; top: 40px; height: 30px; font: 40px/30px Arial; text-transform: uppercase; }
            </style>
            <div>Nabíjanie</div>
        `);

        const report = await page.evaluate(measureLayout);
        const overflow = report.ignoredFindings.find(({ type }) => type === 'text-overflow');

        assert.equal(report.findings.some(({ type }) => type === 'text-overflow'), false);
        assert.equal(overflow.ignoredReason, 'minor-overflow');
        assert.equal(overflow.overflowDistance > 0 && overflow.overflowDistance <= 10, true);
    } finally {
        await browser.close();
    }
});

test('measures the descender of each wrapped line from that line only', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div { position: absolute; top: 40px; width: 160px; height: 49px; font: 24px/26px sans-serif; }
                #no-descender { left: 10px; }
                #descender { left: 200px; }
            </style>
            <div id="no-descender">Esperando autorizacion</div>
            <div id="descender">Esperando apagar</div>
        `);

        const report = await page.evaluate(measureLayout);
        const ink = (locator) => report.elements.find((element) => element.locator === locator).inkBounds;
        const overflowLocators = [...report.findings, ...report.ignoredFindings]
            .filter(({ type }) => type === 'text-overflow')
            .map(({ elementIds }) => report.elements.find(({ id }) => id === elementIds[0]).locator);

        assert.equal(ink('#descender').bottom - ink('#no-descender').bottom >= 3, true);
        assert.deepEqual(overflowLocators, ['#descender']);
    } finally {
        await browser.close();
    }
});

test('reports a small overflow whose spilled ink reaches neighboring text', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div { position: absolute; left: 10px; }
                #heading { top: 40px; height: 30px; font: 40px/30px Arial; text-transform: uppercase; }
                #neighbor { top: 30px; height: 20px; font: 20px/20px Arial; }
            </style>
            <div id="heading">Nabíjanie</div>
            <div id="neighbor">HHHH</div>
        `);

        const report = await page.evaluate(measureLayout);
        const overflow = report.findings.find(({ type }) => type === 'text-overflow');
        const locatorOf = (id) => report.elements.find((element) => element.id === id).locator;

        assert.ok(overflow);
        assert.equal(locatorOf(overflow.elementIds[0]), '#heading');
        assert.deepEqual(overflow.touchedElementIds.map(locatorOf), ['#neighbor']);
        assert.equal(report.ignoredFindings.some(({ type }) => type === 'text-overflow'), false);
    } finally {
        await browser.close();
    }
});

test('names neighboring text reached by a large wrapped overflow', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div { position: absolute; left: 10px; width: 120px; font: 20px/24px monospace; }
                #wrapped { top: 20px; height: 24px; }
                #neighbor { top: 50px; }
            </style>
            <div id="wrapped">Charging in progress</div>
            <div id="neighbor">HHHH</div>
        `);

        const report = await page.evaluate(measureLayout);
        const overflow = report.findings.find(({ type }) => type === 'text-overflow');
        const locatorOf = (id) => report.elements.find((element) => element.id === id).locator;

        assert.equal(locatorOf(overflow.elementIds[0]), '#wrapped');
        assert.equal(overflow.overflowDistance > 20 * 0.25, true);
        assert.deepEqual(overflow.touchedElementIds.map(locatorOf), ['#neighbor']);
    } finally {
        await browser.close();
    }
});

test('names an opaque decorative image painted in front of overflowing text', async () => {
    const opaque = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
    const transparent = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 600, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div { position: absolute; top: 20px; width: 120px; height: 24px; font: 20px/24px monospace; }
                img { position: absolute; top: 50px; width: 140px; height: 60px; }
                #in-front, #in-front-text { left: 10px; }
                #behind, #behind-text { left: 200px; }
                #clear, #clear-text { left: 390px; }
                #in-front, #clear { z-index: 5; }
                #behind { z-index: -1; }
            </style>
            <div id="in-front-text">Charging in progress</div>
            <div id="behind-text">Charging in progress</div>
            <div id="clear-text">Charging in progress</div>
            <img id="in-front" class="background" src="${opaque}">
            <img id="behind" class="background" src="${opaque}">
            <img id="clear" class="background" src="${transparent}">
        `);
        await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth));

        const report = await page.evaluate(measureLayout);
        const locatorOf = (id) => report.elements.find((element) => element.id === id).locator;
        const overflows = Object.fromEntries(
            report.findings
                .filter(({ type }) => type === 'text-overflow')
                .map((finding) => [locatorOf(finding.elementIds[0]), finding])
        );

        assert.deepEqual(Object.keys(overflows).sort(), ['#behind-text', '#clear-text', '#in-front-text']);
        assert.deepEqual(overflows['#in-front-text'].hiddenByElementIds.map(locatorOf), ['#in-front']);
        assert.deepEqual(overflows['#in-front-text'].touchedElementIds, []);
        assert.deepEqual(overflows['#behind-text'].hiddenByElementIds, []);
        assert.deepEqual(overflows['#clear-text'].hiddenByElementIds, []);
        assert.equal(report.findings.some(({ type }) => type === 'text-icon-intersection'), false);
    } finally {
        await browser.close();
    }
});

test('reports text inside an image box only when it lies on image pixels of its own color', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 600, height: 300, deviceScaleFactor: 1 });
        const [white, black] = await page.evaluate(() =>
            ['#fff', '#000'].map((color) => {
                const canvas = document.createElement('canvas');
                canvas.width = 2;
                canvas.height = 2;
                const context = canvas.getContext('2d');
                context.fillStyle = color;
                context.fillRect(0, 0, 2, 2);
                return canvas.toDataURL();
            })
        );
        await page.setContent(`
            <style>
                div { position: absolute; top: 60px; z-index: 5; color: #000; font: 20px/24px monospace; }
                img { position: absolute; top: 20px; width: 200px; height: 120px; }
                #label-image { left: 10px; }
                #label { left: 30px; }
                #unreadable-image { left: 300px; }
                #unreadable { left: 320px; }
            </style>
            <img id="label-image" src="${white}">
            <img id="unreadable-image" src="${black}">
            <div id="label">Bank card</div>
            <div id="unreadable">(Detail)</div>
        `);
        await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth));

        const report = await page.evaluate(measureLayout);
        const locatorOf = (id) => report.elements.find((element) => element.id === id).locator;
        const intersections = report.findings.filter(({ type }) => type === 'text-icon-intersection');

        assert.equal(intersections.length, 1);
        assert.deepEqual(intersections[0].elementIds.map(locatorOf), ['#unreadable', '#unreadable-image']);
        assert.equal(intersections[0].unreadableOnImage, true);
        assert.equal(intersections[0].imagePixelEvidence.textColorPixelCount > 8, true);
    } finally {
        await browser.close();
    }
});

test('ignores image contacts outside the text clip box', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 600, height: 300, deviceScaleFactor: 1 });
        const [card, black] = await page.evaluate(() =>
            [
                [200, 120, (context) => context.fillRect(182, 30, 16, 50)],
                [2, 2, (context) => context.fillRect(0, 0, 2, 2)],
            ].map(([width, height, draw]) => {
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const context = canvas.getContext('2d');
                context.fillStyle = '#fff';
                context.fillRect(0, 0, width, height);
                context.fillStyle = '#000';
                draw(context);
                return canvas.toDataURL();
            })
        );
        await page.setContent(`
            <style>
                div { position: absolute; z-index: 5; color: #000; font: 20px/24px monospace; white-space: nowrap; }
                img { position: absolute; width: 40px; height: 30px; }
                #clipped { left: 10px; top: 20px; width: 100px; overflow: hidden; text-overflow: ellipsis; }
                #clipped-image { left: 130px; top: 20px; }
                #parent { left: 10px; top: 80px; width: 100px; height: 30px; overflow: hidden; }
                #child { position: static; }
                #parent-image { left: 130px; top: 80px; }
                #label-image { left: 300px; top: 20px; width: 200px; height: 120px; }
                #label { left: 320px; top: 60px; width: 160px; overflow: hidden; text-overflow: ellipsis; }
                #open { left: 10px; top: 140px; }
                #open-image { left: 130px; top: 140px; }
            </style>
            <img id="clipped-image" src="${black}">
            <img id="parent-image" src="${black}">
            <img id="label-image" src="${card}">
            <img id="open-image" src="${black}">
            <div id="clipped">Bank card holder</div>
            <div id="parent"><div id="child">Bank card holder</div></div>
            <div id="label">Bank card holder name</div>
            <div id="open">Bank card holder</div>
        `);
        await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth));

        const report = await page.evaluate(measureLayout);
        const locatorOf = (id) => report.elements.find((element) => element.id === id).locator;
        const intersections = report.findings.filter(({ type }) => type === 'text-icon-intersection');

        assert.deepEqual(intersections.map(({ elementIds }) => elementIds.map(locatorOf)), [['#open', '#open-image']]);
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
            <img id="power-icon" src="assets/images/charging_bgr.png">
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

test('reports text intersecting a voltage badge', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div, img { position: absolute; top: 20px; }
                div { left: 10px; font: 20px monospace; }
                img { left: 30px; width: 100px; height: 30px; }
            </style>
            <div>Available</div>
            <img id="voltage-badge" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='30'%3E%3Crect width='100' height='30' fill='%2300aaff'/%3E%3C/svg%3E">
        `);
        await page.waitForFunction(() => document.querySelector('img').complete);

        const report = await page.evaluate(measureLayout);
        const intersection = report.findings.find(({ type }) => type === 'text-icon-intersection');

        assert.ok(intersection);
        assert.equal(
            report.elements.find(({ id }) => id === intersection.elementIds[1]).locator,
            '#voltage-badge'
        );
    } finally {
        await browser.close();
    }
});

test('measures letter-spaced text with its spacing, so its last letters reach an image', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 600, height: 300, deviceScaleFactor: 1 });
        // Like the factory-mode watermark: without the 0.3em spacing the ink would end near x 170, before the image at 260.
        await page.setContent(`
            <style>
                div, img { position: absolute; top: 20px; }
                div { left: 10px; width: 580px; font: bold 40px sans-serif; letter-spacing: 0.3em; }
                img { left: 260px; width: 100px; height: 60px; }
            </style>
            <div id="spaced">FACTORY</div>
            <img id="plug" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='60'%3E%3Crect width='100' height='60' fill='%23000000'/%3E%3C/svg%3E">
        `);
        await page.waitForFunction(() => document.querySelector('img').complete);

        const report = await page.evaluate(measureLayout);
        const text = report.elements.find(({ locator }) => locator === '#spaced');
        const intersection = report.findings.find(({ type }) => type === 'text-icon-intersection');

        assert.ok(text.inkBounds.right > 260, `ink ends at ${text.inkBounds.right}`);
        assert.ok(intersection);
        assert.deepEqual(intersection.elementIds, [text.id, report.elements.find(({ locator }) => locator === '#plug').id]);
    } finally {
        await browser.close();
    }
});

test('ignores an opaque badge touching only a single-line glyph side bearing', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div, img { position: absolute; top: 20px; }
                div { left: 10px; font: 40px Arial; text-transform: uppercase; }
                img { left: 295.5px; width: 100px; height: 50px; }
            </style>
            <div>Tilgjengelig</div>
            <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='50'%3E%3Crect width='100' height='50' fill='%2300aaff'/%3E%3C/svg%3E">
        `);
        await page.waitForFunction(() => document.querySelector('img').complete);

        const report = await page.evaluate(measureLayout);

        assert.equal(report.findings.some(({ type }) => type === 'text-icon-intersection'), false);
    } finally {
        await browser.close();
    }
});

test('ignores painted image pixels that only intersect a gap between glyphs', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div, img { position: absolute; top: 20px; }
                div { left: 10px; font: 40px monospace; }
                img { left: 41px; top: 25px; width: 8px; height: 35px; }
            </style>
            <div>I I</div>
            <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='8' height='35'%3E%3Crect width='8' height='35' fill='%2300aaff'/%3E%3C/svg%3E">
        `);
        await page.waitForFunction(() => document.querySelector('img').complete);

        const report = await page.evaluate(measureLayout);

        assert.equal(report.findings.some(({ type }) => type === 'text-icon-intersection'), false);
    } finally {
        await browser.close();
    }
});

test('ignores a single-digit painted-pixel contact', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div, img { position: absolute; }
                div { left: 10px; top: 20px; font: 40px monospace; }
                img { left: 13px; top: 29px; width: 1px; height: 5px; }
            </style>
            <div>I</div>
            <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1' height='5'%3E%3Crect width='1' height='5'/%3E%3C/svg%3E">
        `);
        await page.waitForFunction(() => document.querySelector('img').complete);

        const report = await page.evaluate(measureLayout);

        assert.equal(report.findings.some(({ type }) => type === 'text-icon-intersection'), false);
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
        const intersections = report.findings.filter(({ type }) => type === 'text-icon-intersection');
        const intersectingTextLocators = intersections
            .map(({ elementIds }) => report.elements.find(({ id }) => id === elementIds[0]).locator);

        assert.deepEqual(intersectingTextLocators, ['#hit']);
        assert.equal(intersections[0].imagePixelEvidence.maxAlpha, 255);
        assert.equal(intersections[0].imagePixelEvidence.lowOpacityOnly, false);
    } finally {
        await browser.close();
    }
});

test('retains and labels intersections containing only low-opacity image pixels', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div, img { position: absolute; left: 10px; top: 20px; font: 20px monospace; }
                img { width: 100px; height: 30px; }
            </style>
            <div>Collision</div>
            <img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='30'%3E%3Crect width='100' height='30' fill-opacity='.008'/%3E%3C/svg%3E">
        `);
        await page.waitForFunction(() => document.querySelector('img').complete);

        const report = await page.evaluate(measureLayout);
        const intersection = report.findings.find(({ type }) => type === 'text-icon-intersection');

        assert.equal(intersection.imagePixelEvidence.lowOpacityOnly, true);
        assert.equal(intersection.imagePixelEvidence.maxAlpha <= 16, true);
        assert.equal(intersection.imagePixelEvidence.paintedPixelCount > 0, true);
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

test('ignores contacts with only a faint shadow on an opaque white image', async () => {
    const browser = await puppeteer.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 400, height: 300, deviceScaleFactor: 1 });
        await page.setContent(`
            <style>
                div, img { position: absolute; font: 20px monospace; }
                #shadow-text { left: 10px; top: 20px; }
                #solid-text { left: 10px; top: 120px; }
                img { left: 40px; width: 40px; height: 30px; }
                #shadow-icon { top: 20px; }
                #solid-icon { top: 120px; }
            </style>
            <div id="shadow-text">Shadow</div>
            <img id="shadow-icon" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='30'%3E%3Crect width='40' height='30' fill='white'/%3E%3Crect x='2' y='2' width='36' height='26' fill='%23e8e8e8'/%3E%3C/svg%3E">
            <div id="solid-text">Circle</div>
            <img id="solid-icon" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='30'%3E%3Crect width='40' height='30' fill='white'/%3E%3Crect x='2' y='2' width='36' height='26' fill='%23c0c0c0'/%3E%3C/svg%3E">
        `);
        await page.waitForFunction(() => [...document.images].every((image) => image.complete && image.naturalWidth));

        const report = await page.evaluate(measureLayout);
        const evidenceByText = (list) =>
            Object.fromEntries(
                list
                    .filter(({ type }) => type === 'text-icon-intersection')
                    .map(({ elementIds, imagePixelEvidence }) => [
                        report.elements.find(({ id }) => id === elementIds[0]).locator,
                        imagePixelEvidence,
                    ])
            );
        const reported = evidenceByText(report.findings);
        const ignored = evidenceByText(report.ignoredFindings);

        assert.deepEqual(Object.keys(reported), ['#solid-text']);
        assert.equal(reported['#solid-text'].shadowOnly, false);
        assert.deepEqual(Object.keys(ignored), ['#shadow-text']);
        assert.equal(ignored['#shadow-text'].shadowOnly, true);
        assert.equal(ignored['#shadow-text'].maxBackgroundContrast, 23);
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
