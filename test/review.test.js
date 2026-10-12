import assert from 'node:assert/strict';
import test from 'node:test';
import { findRegions, languagesInMask, layoutSheet } from '../src/review.js';

const grid = { columns: 10, rows: 10, width: 80, height: 80, cellSize: 8, gapCells: 1, padding: 0 };

function masksWith(cells) {
    const masks = new Array(grid.columns * grid.rows).fill(0);
    for (const [column, row, mask] of cells) {
        masks[row * grid.columns + column] = mask;
    }
    return masks;
}

test('keeps distant differences as separate regions', () => {
    const regions = findRegions(masksWith([[0, 0, 2], [9, 9, 4]]), grid);

    assert.deepEqual(regions, [
        { x: 0, y: 0, width: 8, height: 8, mask: 2 },
        { x: 72, y: 72, width: 8, height: 8, mask: 4 },
    ]);
});

test('merges differences separated by at most the gap and combines their languages', () => {
    const regions = findRegions(masksWith([[1, 1, 2], [3, 1, 4]]), grid);

    assert.deepEqual(regions, [{ x: 8, y: 8, width: 24, height: 8, mask: 6 }]);
});

test('pads regions, clamps them to the screen, and merges overlapping padded regions', () => {
    const regions = findRegions(masksWith([[0, 0, 2], [3, 0, 2]]), { ...grid, padding: 12 });

    assert.deepEqual(regions, [{ x: 0, y: 0, width: 44, height: 20, mask: 2 }]);
});

test('lists the languages in a mask', () => {
    assert.deepEqual(languagesInMask(0b1010, ['en', 'fi', 'no', 'se']), ['fi', 'se']);
});

test('lays out every language for every region and greys languages equal to the reference', () => {
    const sheet = layoutSheet({
        title: 'demo',
        languages: ['en', 'fi', 'no'],
        regions: [{ x: 10, y: 20, width: 100, height: 30, mask: 0b010 }],
        width: 200,
        height: 100,
    });
    const crops = sheet.operations.filter(({ type, sx }) => type === 'image' && sx === 10);
    const labels = sheet.operations.filter(({ type, text }) => type === 'text' && ['en', 'fi', 'no'].includes(text));

    assert.deepEqual(crops.map(({ index }) => index), [0, 1, 2]);
    assert.deepEqual(labels.map(({ text, color }) => [text, color]), [['en', '#000'], ['fi', '#000'], ['no', '#aaa']]);
    assert.ok(sheet.operations.every((operation) => operation.type !== 'image' || operation.dx + operation.dw <= sheet.width));
});

test('scales a region wider than the sheet down to fit', () => {
    const sheet = layoutSheet({
        title: 'wide',
        languages: ['en', 'fi'],
        regions: [{ x: 0, y: 0, width: 1024, height: 600, mask: 0b10 }],
        width: 300,
        height: 600,
    });
    const crops = sheet.operations.filter(({ type, dy }) => type === 'image' && dy > 700);

    assert.equal(crops.length, 2);
    assert.ok(crops.every(({ dx, dw }) => dx + dw <= sheet.width));
});
