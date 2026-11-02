import assert from 'node:assert/strict';
import test from 'node:test';
import { renderLanguageFindings, updateFindingsDocument } from '../src/findings.js';

function createReport(language, findings = []) {
    return {
        scenario: 'single-ready',
        language,
        elements: [
            { id: 'text-1', type: 'text', text: 'Available' },
            { id: 'icon-1', type: 'icon', source: 'assets/images/plug_transparent_ccs2.png' },
        ],
        findings,
    };
}

test('renders factual finding details from referenced report elements', () => {
    const markdown = renderLanguageFindings(
        createReport('hu', [
            {
                type: 'text-icon-intersection',
                elementIds: ['text-1', 'icon-1'],
                imagePixelEvidence: { paintedPixelCount: 73, maxAlpha: 2, lowOpacityOnly: true },
            },
            {
                type: 'text-icon-intersection',
                elementIds: ['text-1', 'icon-1'],
                imagePixelEvidence: { paintedPixelCount: 223, maxAlpha: 255, lowOpacityOnly: false },
            },
        ])
    );

    assert.match(markdown, /\*\*2 automatic findings\*\*/);
    assert.match(markdown, /`text-icon-intersection`: text `Available` and image `plug_transparent_ccs2\.png`/);
    assert.match(markdown, /\(low-opacity-only image contact: 73 painted pixels, max alpha 2\/255; retained conservatively\)/);
    assert.match(markdown, /\(visible image contact: 223 painted pixels, max alpha 255\/255\)/);
    assert.match(markdown, /single-ready-hu-annotated\.png/);
});

test('labels clipping truncated with an ellipsis', () => {
    const markdown = renderLanguageFindings(
        createReport('ru', [
            { type: 'text-clipping', elementIds: ['text-1'], horizontal: true, vertical: false, ellipsis: true },
            { type: 'text-clipping', elementIds: ['text-1'], horizontal: true, vertical: false },
        ])
    );

    assert.match(markdown, /- `text-clipping`: text `Available` \(truncated with an ellipsis\)\n- `text-clipping`: text `Available`\n/);
});

test('renders overflowing content and box sizes', () => {
    const markdown = renderLanguageFindings(
        createReport('hu', [
            {
                type: 'text-overflow',
                elementIds: ['text-1'],
                inkBounds: { left: 638, top: 121, right: 942, bottom: 213 },
                boxBounds: { left: 638, top: 112, right: 942, bottom: 171 },
                overflowDistance: 42,
            },
        ])
    );

    assert.match(markdown, /`text-overflow`: text `Available` \(text ink 304 x 92 px extends 42 px beyond its 304 x 59 px box\)/);
});

test('labels an overflow that reaches no other text or image without hiding it', () => {
    const markdown = renderLanguageFindings(
        createReport('en', [
            {
                type: 'text-overflow',
                elementIds: ['text-1'],
                inkBounds: { left: 739, top: 167.5, right: 959, bottom: 205.5 },
                boxBounds: { left: 694, top: 167, right: 1004, bottom: 192 },
                overflowDistance: 13.5,
                touchedElementIds: [],
            },
        ])
    );

    assert.match(markdown, /\*\*1 automatic finding\*\*/);
    assert.match(markdown, /extends 13\.5 px beyond its 310 x 25 px box and reaches no other text or image\)/);
});

test('names elements reached by overflowing text', () => {
    const markdown = renderLanguageFindings(
        createReport('hu', [
            {
                type: 'text-overflow',
                elementIds: ['text-1'],
                inkBounds: { left: 37, top: 108.5, right: 246, bottom: 162.5 },
                boxBounds: { left: 37, top: 112, right: 246, bottom: 152 },
                overflowDistance: 3.5,
                touchedElementIds: ['icon-1'],
            },
        ])
    );

    assert.match(markdown, /extends 3\.5 px beyond its 209 x 40 px box and reaches image `plug_transparent_ccs2\.png`\)/);
});

test('names the image that hides overflowing text', () => {
    const report = createReport('lt', [
        {
            type: 'text-overflow',
            elementIds: ['text-1'],
            inkBounds: { left: 767, top: 399.5, right: 954, bottom: 519.5 },
            boxBounds: { left: 767, top: 400, right: 992, bottom: 463 },
            overflowDistance: 56.5,
            touchedElementIds: [],
            hiddenByElementIds: ['cover-1'],
        },
    ]);
    report.elements.push({ id: 'cover-1', type: 'icon', decorative: true, source: 'assets/images/button_bottom_right.png' });
    const markdown = renderLanguageFindings(report);

    assert.match(markdown, /extends 56\.5 px beyond its 225 x 63 px box and is partly hidden behind image `button_bottom_right\.png`\)/);
    assert.doesNotMatch(markdown, /reaches no other text or image/);
});

test('labels text that is unreadable on an image of its own color', () => {
    const markdown = renderLanguageFindings(
        createReport('is', [
            {
                type: 'text-icon-intersection',
                elementIds: ['text-1', 'icon-1'],
                unreadableOnImage: true,
                imagePixelEvidence: { paintedPixelCount: 2076, textColorPixelCount: 1934, maxAlpha: 255, lowOpacityOnly: false },
            },
        ])
    );

    assert.match(markdown, /\(text is unreadable on the image: 1934 of its glyph pixels lie on opaque image pixels of the text color\)/);
    assert.doesNotMatch(markdown, /visible image contact/);
});

test('names the front and back image of an image overlap', () => {
    const report = createReport('en', [
        {
            type: 'image-overlap',
            elementIds: ['icon-2', 'icon-3'],
            pixelCount: 5772,
            contrastingPixelCount: 4677,
        },
        {
            type: 'image-overlap',
            elementIds: ['icon-3', 'icon-2'],
            pixelCount: 127,
            contrastingPixelCount: 90,
            orderKnown: false,
        },
    ]);
    report.elements.push(
        { id: 'icon-2', type: 'icon', source: 'assets/images/notif_image_rfid_logo_01.png' },
        { id: 'icon-3', type: 'icon', source: 'assets/images/notif_image_user_bankcard.png' }
    );
    report.ignoredFindings = [{ type: 'image-overlap', ignoredReason: 'allowed-image-pair' }];
    const markdown = renderLanguageFindings(report);

    assert.match(
        markdown,
        /- `image-overlap`: image `notif_image_rfid_logo_01\.png` in front of image `notif_image_user_bankcard\.png` \(4677 visible of 5772 overlapping pixels\)\n/
    );
    assert.match(
        markdown,
        /- `image-overlap`: image `notif_image_user_bankcard\.png` and image `notif_image_rfid_logo_01\.png` \(paint order unknown, 90 visible of 127 overlapping pixels\)\n/
    );
    assert.match(markdown, /Ignored by rule: 1 `allowed-image-pair`\./);
});

test('names the CSS line that text is drawn on', () => {
    const report = createReport('bg', [
        {
            type: 'text-line-intersection',
            elementIds: ['text-1', 'line-1'],
            glyphPixelCount: 166,
        },
    ]);
    report.elements.push({
        id: 'line-1',
        type: 'line',
        kind: 'background',
        name: 'div.panel-divider',
        bounds: { left: 508, top: 108, right: 516, bottom: 556 },
    });
    const markdown = renderLanguageFindings(report);

    assert.match(
        markdown,
        /- `text-line-intersection`: text `Available` and CSS line `div\.panel-divider` \(166 visible glyph pixels on the 8 x 448 px background line\)\n/
    );
});

test('names the CSS box that covers text', () => {
    const report = createReport('en', [
        { type: 'text-covered', elementIds: ['text-1', 'box-1'], hiddenGlyphPixelCount: 67 },
        { type: 'text-covered', elementIds: ['text-1', 'box-2'], hiddenGlyphPixelCount: 12 },
        { type: 'text-covered', elementIds: ['text-1', 'box-3'], hiddenGlyphPixelCount: 40 },
    ]);
    report.elements.push(
        {
            id: 'box-1',
            type: 'box',
            kind: 'background-image',
            name: 'div.background.smaller',
            source: 'http://localhost:4200/assets/images/common_button_single_thin.png',
        },
        { id: 'box-2', type: 'box', kind: 'background-color', name: 'div.panel' },
        { id: 'box-3', type: 'box', kind: 'image', name: 'img.battery-background', source: 'assets/images/battery_bgr.png' }
    );
    const markdown = renderLanguageFindings(report);

    assert.match(
        markdown,
        /- `text-covered`: text `Available` behind CSS box `div\.background\.smaller` \(background image `common_button_single_thin\.png`\) \(67 glyph pixels hidden\)\n/
    );
    assert.match(
        markdown,
        /- `text-covered`: text `Available` behind CSS box `div\.panel` \(background color\) \(12 glyph pixels hidden\)\n/
    );
    assert.match(
        markdown,
        /- `text-covered`: text `Available` behind decorative image `img\.battery-background` \(`battery_bgr\.png`\) \(40 glyph pixels hidden\)\n/
    );
});

test('describes text drawn in the color around it', () => {
    const report = createReport('en', [
        {
            type: 'text-invisible',
            elementIds: ['text-1'],
            textColor: 'rgb(255, 255, 255)',
            invisibleGlyphPixelCount: 1767,
            glyphPixelCount: 2174,
        },
    ]);
    const markdown = renderLanguageFindings(report);

    assert.match(
        markdown,
        /- `text-invisible`: text `Available` \(1767 of 2174 glyph pixels show the text color and do not change when the text is removed, text color `rgb\(255, 255, 255\)`\)\n/
    );
});

test('names cut canvas text and the edges it is cut at', () => {
    const report = createReport('lt', [
        { type: 'canvas-text-clipping', elementIds: ['canvas-text-1'], cut: { left: 18, top: 3 } },
    ]);
    report.elements.push({ id: 'canvas-text-1', type: 'canvas-text', text: 'Automobilis riboja krovimo galią' });
    const markdown = renderLanguageFindings(report);

    assert.match(markdown, /- `canvas-text-clipping`: canvas text `Automobilis riboja krovimo galią` \(18 px cut at the left, 3 px cut at the top\)\n/);
});

test('summarizes ignored candidates by rule', () => {
    const report = createReport('cs');
    report.ignoredFindings = [
        { type: 'text-overflow', ignoredReason: 'minor-overflow' },
        { type: 'text-overflow', ignoredReason: 'minor-overflow' },
        { type: 'text-icon-intersection', ignoredReason: 'shadow-only' },
    ];

    const markdown = renderLanguageFindings(report);

    assert.match(markdown, /No automatic findings\.\n\nIgnored by rule: 2 `minor-overflow`, 1 `shadow-only`\./);
    assert.doesNotMatch(renderLanguageFindings(createReport('en')), /Ignored by rule/);
});

test('links the clean screenshot when nothing was annotated', () => {
    const markdown = renderLanguageFindings(createReport('en'));

    assert.match(markdown, /\[Screenshot\]\(\.\.\/output\/screenshots\/single-ready-en\.png\)/);
    assert.doesNotMatch(markdown, /annotated/);
});

test('replaces only the captured language and removes its stale findings', () => {
    const english = renderLanguageFindings(createReport('en'));
    const oldHungarian = renderLanguageFindings(
        createReport('hu', [{ type: 'text-icon-intersection', elementIds: ['text-1', 'icon-1'] }])
    );
    const document = `# Automatic layout findings: \`single-ready\`\n\n${english}\n\n${oldHungarian}\n`;

    const updated = updateFindingsDocument(document, createReport('hu'));

    assert.match(updated, /## `en`[\s\S]*No automatic findings\./);
    assert.match(updated, /## `hu`[\s\S]*No automatic findings\./);
    assert.doesNotMatch(updated, /text-icon-intersection/);
    assert.equal(updated.match(/<!-- language:en:start -->/g).length, 1);
    assert.equal(updated.match(/<!-- language:hu:start -->/g).length, 1);
});
