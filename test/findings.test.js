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
                pixelInspection: 'unavailable',
            },
        ])
    );

    assert.match(markdown, /\*\*1 automatic finding\*\*/);
    assert.match(markdown, /`text-icon-intersection`: text `Available` and image `plug_transparent_ccs2\.png`/);
    assert.match(markdown, /\(pixel inspection unavailable\)/);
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
