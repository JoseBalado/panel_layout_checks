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
