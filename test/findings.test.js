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
            {
                type: 'text-icon-intersection',
                elementIds: ['text-1', 'icon-1'],
                imagePixelEvidence: {
                    paintedPixelCount: 959,
                    maxAlpha: 255,
                    lowOpacityOnly: false,
                    maxBackgroundContrast: 14,
                    shadowOnly: true,
                },
            },
        ])
    );

    assert.match(markdown, /\*\*3 automatic findings\*\*/);
    assert.match(markdown, /`text-icon-intersection`: text `Available` and image `plug_transparent_ccs2\.png`/);
    assert.match(markdown, /\(low-opacity-only image contact: 73 painted pixels, max alpha 2\/255; retained conservatively\)/);
    assert.match(markdown, /\(visible image contact: 223 painted pixels, max alpha 255\/255\)/);
    assert.match(
        markdown,
        /\(shadow-only image contact: 959 painted pixels, max contrast 14\/255 against the white image background; retained conservatively\)/
    );
    assert.match(markdown, /single-ready-hu-annotated\.png/);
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
                minor: false,
            },
            {
                type: 'text-overflow',
                elementIds: ['text-1'],
                inkBounds: { left: 37, top: 108.5, right: 246, bottom: 162.5 },
                boxBounds: { left: 37, top: 112, right: 246, bottom: 152 },
                overflowDistance: 3.5,
                minor: true,
            },
        ])
    );

    assert.match(markdown, /`text-overflow`: text `Available` \(text ink 304 x 92 px extends 42 px beyond its 304 x 59 px box\)/);
    assert.match(
        markdown,
        /\(minor overflow: text ink extends 3\.5 px beyond its 209 x 40 px box, such as a diacritic above a tight line box; retained conservatively\)/
    );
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
