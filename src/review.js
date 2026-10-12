import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export const CELL_SIZE = 8;
// Largest channel difference still treated as equal pixels.
export const PIXEL_THRESHOLD = 8;

const SHEET = { margin: 16, gap: 12, labelWidth: 44, titleHeight: 40, headerHeight: 32 };

export function languagesInMask(mask, languages) {
    return languages.filter((_, index) => mask & (1 << index));
}

// masks[row * columns + column] holds one bit per language whose pixels differ from the reference in that cell.
export function findRegions(masks, { columns, rows, width, height, cellSize = CELL_SIZE, gapCells = 2, padding = 8 }) {
    const visited = new Uint8Array(columns * rows);
    const boxes = [];
    for (let start = 0; start < masks.length; start += 1) {
        if (!masks[start] || visited[start]) {
            continue;
        }
        visited[start] = 1;
        const queue = [start];
        const box = { left: columns, top: rows, right: -1, bottom: -1, mask: 0 };
        while (queue.length > 0) {
            const cell = queue.pop();
            const column = cell % columns;
            const row = (cell - column) / columns;
            box.left = Math.min(box.left, column);
            box.right = Math.max(box.right, column);
            box.top = Math.min(box.top, row);
            box.bottom = Math.max(box.bottom, row);
            box.mask |= masks[cell];
            for (let r = Math.max(0, row - gapCells - 1); r <= Math.min(rows - 1, row + gapCells + 1); r += 1) {
                for (let c = Math.max(0, column - gapCells - 1); c <= Math.min(columns - 1, column + gapCells + 1); c += 1) {
                    const neighbour = r * columns + c;
                    if (masks[neighbour] && !visited[neighbour]) {
                        visited[neighbour] = 1;
                        queue.push(neighbour);
                    }
                }
            }
        }
        boxes.push({
            left: Math.max(0, box.left * cellSize - padding),
            top: Math.max(0, box.top * cellSize - padding),
            right: Math.min(width, (box.right + 1) * cellSize + padding),
            bottom: Math.min(height, (box.bottom + 1) * cellSize + padding),
            mask: box.mask,
        });
    }

    let merged = true;
    while (merged) {
        merged = false;
        for (let i = 0; i < boxes.length && !merged; i += 1) {
            for (let j = i + 1; j < boxes.length && !merged; j += 1) {
                const a = boxes[i];
                const b = boxes[j];
                if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) {
                    boxes[i] = {
                        left: Math.min(a.left, b.left),
                        top: Math.min(a.top, b.top),
                        right: Math.max(a.right, b.right),
                        bottom: Math.max(a.bottom, b.bottom),
                        mask: a.mask | b.mask,
                    };
                    boxes.splice(j, 1);
                    merged = true;
                }
            }
        }
    }

    return boxes
        .map(({ left, top, right, bottom, mask }) => ({ x: left, y: top, width: right - left, height: bottom - top, mask }))
        .sort((a, b) => a.y - b.y || a.x - b.x);
}

// Draw operations for one sheet: the clean reference, the reference with numbered regions, then every region in every language.
export function layoutSheet({ title, languages, regions, width, height }) {
    const { margin, gap, labelWidth, titleHeight, headerHeight } = SHEET;
    const sheetWidth = 2 * width + 3 * margin;
    const operations = [{ type: 'text', text: title, x: margin, y: margin + 24, size: 24, color: '#000' }];
    let y = margin + titleHeight;

    operations.push({ type: 'image', index: 0, sx: 0, sy: 0, sw: width, sh: height, dx: margin, dy: y, dw: width, dh: height });
    operations.push({ type: 'rect', x: margin, y, width, height, color: '#888', lineWidth: 1 });
    const mapX = 2 * margin + width;
    operations.push({ type: 'image', index: 0, sx: 0, sy: 0, sw: width, sh: height, dx: mapX, dy: y, dw: width, dh: height });
    operations.push({ type: 'rect', x: mapX, y, width, height, color: '#888', lineWidth: 1 });
    regions.forEach((region, index) => {
        operations.push({ type: 'rect', x: mapX + region.x, y: y + region.y, width: region.width, height: region.height, color: '#e000e0', lineWidth: 2 });
        operations.push({ type: 'text', text: String(index + 1), x: mapX + region.x + 3, y: y + region.y + 16, size: 16, color: '#e000e0' });
    });
    y += height + margin;

    regions.forEach((region, index) => {
        const differing = languagesInMask(region.mask, languages);
        operations.push({
            type: 'text',
            text: `Region ${index + 1}: x ${region.x}, y ${region.y}, ${region.width} x ${region.height} px; differs from ${languages[0]} in ${differing.length} of ${languages.length - 1} languages`,
            x: margin,
            y: y + 22,
            size: 18,
            color: '#000',
        });
        y += headerHeight;

        const available = sheetWidth - 2 * margin - labelWidth;
        const scale = Math.min(1, available / region.width);
        const cropWidth = Math.round(region.width * scale);
        const cropHeight = Math.round(region.height * scale);
        const cellWidth = labelWidth + cropWidth + gap;
        const perRow = Math.max(1, Math.floor((sheetWidth - 2 * margin + gap) / cellWidth));
        languages.forEach((language, languageIndex) => {
            const column = languageIndex % perRow;
            const row = Math.floor(languageIndex / perRow);
            const x = margin + column * cellWidth;
            const cellY = y + row * (cropHeight + gap);
            const same = languageIndex > 0 && !(region.mask & (1 << languageIndex));
            operations.push({ type: 'text', text: language, x, y: cellY + 18, size: 16, color: same ? '#aaa' : '#000' });
            operations.push({
                type: 'image',
                index: languageIndex,
                sx: region.x,
                sy: region.y,
                sw: region.width,
                sh: region.height,
                dx: x + labelWidth,
                dy: cellY,
                dw: cropWidth,
                dh: cropHeight,
            });
            operations.push({ type: 'rect', x: x + labelWidth, y: cellY, width: cropWidth, height: cropHeight, color: '#bbb', lineWidth: 1 });
        });
        y += Math.ceil(languages.length / perRow) * (cropHeight + gap) + margin;
    });

    return { width: sheetWidth, height: y, operations };
}

async function exists(file) {
    try {
        await stat(file);
        return true;
    } catch {
        return false;
    }
}

async function compareInBrowser(page, dataUrls) {
    return page.evaluate(
        async (sources, cellSize, threshold) => {
            const load = (source) =>
                new Promise((resolve, reject) => {
                    const image = new Image();
                    image.onload = () => resolve(image);
                    image.onerror = () => reject(new Error('image failed to load'));
                    image.src = source;
                });
            const images = await Promise.all(sources.map(load));
            window.reviewImages = images;
            const width = images[0].naturalWidth;
            const height = images[0].naturalHeight;
            const read = (image) => {
                if (image.naturalWidth !== width || image.naturalHeight !== height) {
                    throw new Error(`capture size ${image.naturalWidth} x ${image.naturalHeight} differs from ${width} x ${height}`);
                }
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const context = canvas.getContext('2d');
                context.drawImage(image, 0, 0);
                return context.getImageData(0, 0, width, height).data;
            };
            const reference = read(images[0]);
            const columns = Math.ceil(width / cellSize);
            const rows = Math.ceil(height / cellSize);
            const masks = new Array(columns * rows).fill(0);
            images.slice(1).forEach((image, index) => {
                const data = read(image);
                const bit = 1 << (index + 1);
                for (let offset = 0; offset < data.length; offset += 4) {
                    if (
                        Math.abs(data[offset] - reference[offset]) > threshold ||
                        Math.abs(data[offset + 1] - reference[offset + 1]) > threshold ||
                        Math.abs(data[offset + 2] - reference[offset + 2]) > threshold
                    ) {
                        const pixel = offset / 4;
                        const x = pixel % width;
                        const y = (pixel - x) / width;
                        masks[Math.floor(y / cellSize) * columns + Math.floor(x / cellSize)] |= bit;
                    }
                }
            });
            return { width, height, columns, rows, masks };
        },
        dataUrls,
        CELL_SIZE,
        PIXEL_THRESHOLD
    );
}

async function drawInBrowser(page, sheet) {
    const dataUrl = await page.evaluate((layout) => {
        const canvas = document.createElement('canvas');
        canvas.width = layout.width;
        canvas.height = layout.height;
        const context = canvas.getContext('2d');
        context.fillStyle = '#f2f2f2';
        context.fillRect(0, 0, layout.width, layout.height);
        for (const operation of layout.operations) {
            if (operation.type === 'image') {
                const { index, sx, sy, sw, sh, dx, dy, dw, dh } = operation;
                context.drawImage(window.reviewImages[index], sx, sy, sw, sh, dx, dy, dw, dh);
            } else if (operation.type === 'rect') {
                context.strokeStyle = operation.color;
                context.lineWidth = operation.lineWidth;
                context.strokeRect(operation.x - 0.5, operation.y - 0.5, operation.width + 1, operation.height + 1);
            } else {
                context.fillStyle = operation.color;
                context.font = `bold ${operation.size}px sans-serif`;
                context.fillText(operation.text, operation.x, operation.y);
            }
        }
        return canvas.toDataURL('image/png');
    }, sheet);
    return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

async function main() {
    const projectDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const configuration = JSON.parse(await readFile(path.join(projectDirectory, 'scenarios.json'), 'utf8'));
    const screenshotDirectory = path.join(projectDirectory, 'output', 'screenshots');
    const reviewDirectory = path.join(projectDirectory, 'output', 'review');
    const {
        values: { scenario: scenarioName },
    } = parseArgs({ options: { scenario: { type: 'string' } } });

    const scenarios = scenarioName
        ? configuration.scenarios.filter(({ name }) => name === scenarioName)
        : configuration.scenarios;
    if (scenarios.length === 0) {
        throw new Error(
            `scenario not found: ${scenarioName}. Available scenarios: ${configuration.scenarios.map(({ name }) => name).join(', ')}`
        );
    }

    const { default: puppeteer } = await import('puppeteer');
    await mkdir(reviewDirectory, { recursive: true });
    const browser = await puppeteer.launch({ headless: true });
    const rows = [];
    try {
        const page = await browser.newPage();
        await page.setContent('<!doctype html><html><body></body></html>');
        for (const scenario of scenarios) {
            const scope = scenario.matrixLanguages || configuration.languages;
            const ordered = scope.includes('en') ? ['en', ...scope.filter((language) => language !== 'en')] : scope;
            const languages = [];
            const missing = [];
            for (const language of ordered) {
                const file = path.join(screenshotDirectory, `${scenario.name}-${language}.png`);
                (await exists(file) ? languages : missing).push(language);
            }
            if (languages.length === 0) {
                console.log(`${scenario.name}: no captures, skipped`);
                rows.push({ scenario: scenario.name, missing });
                continue;
            }

            const dataUrls = await Promise.all(
                languages.map(async (language) => {
                    const file = path.join(screenshotDirectory, `${scenario.name}-${language}.png`);
                    return `data:image/png;base64,${(await readFile(file)).toString('base64')}`;
                })
            );
            const comparison = await compareInBrowser(page, dataUrls);
            const regions = findRegions(comparison.masks, comparison);
            const sheet = layoutSheet({
                title: `${scenario.name}: reference ${languages[0]} (left clean, right with ${regions.length} regions that differ by language)`,
                languages,
                regions,
                width: comparison.width,
                height: comparison.height,
            });
            const sheetName = `${scenario.name}.png`;
            await writeFile(path.join(reviewDirectory, sheetName), await drawInBrowser(page, sheet));
            console.log(`${scenario.name}: ${languages.length} captures, ${regions.length} regions${missing.length ? `, missing ${missing.join(' ')}` : ''}`);
            rows.push({ scenario: scenario.name, reference: languages[0], sheetName, regions: regions.length, languages: languages.length, missing });
        }
    } finally {
        await browser.close();
    }

    const lines = [
        '# Language review sheets',
        '',
        'Generated by `npm run review:sheets`. Each sheet shows the reference capture clean (look for problems that are the same in every language), the reference with numbered regions, and every region cropped from every language. Grey language codes are identical to the reference in that region.',
        '',
        '| Scenario | Reference | Sheet | Regions | Captures | Missing |',
        '| --- | --- | --- | --- | --- | --- |',
        ...rows.map(({ scenario, reference, sheetName, regions, languages, missing }) =>
            reference
                ? `| \`${scenario}\` | [${scenario}-${reference}.png](../screenshots/${scenario}-${reference}.png) | [${sheetName}](${sheetName}) | ${regions} | ${languages} | ${missing.join(' ')} |`
                : `| \`${scenario}\` | | | | 0 | ${missing.join(' ')} |`
        ),
        '',
    ];
    await writeFile(path.join(reviewDirectory, 'index.md'), lines.join('\n'));
    console.log(`Wrote ${path.relative(projectDirectory, path.join(reviewDirectory, 'index.md'))}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    await main();
}
