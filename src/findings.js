import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

const languageMarker = (language, boundary) => `<!-- language:${language}:${boundary} -->`;

function inlineCode(value) {
    return `\`${String(value).replaceAll('`', "'").replaceAll(/\s+/g, ' ').trim()}\``;
}

function formatSpan(bounds) {
    return `${Math.round(bounds.right - bounds.left)} x ${Math.round(bounds.bottom - bounds.top)} px`;
}

function describeElement(element) {
    if (!element) {
        return 'unknown element';
    }
    if (element.type === 'text') {
        return `text ${inlineCode(element.text)}`;
    }
    if (element.type === 'canvas-text') {
        return `canvas text ${inlineCode(element.text)}`;
    }
    if (element.type === 'line') {
        return `CSS line ${inlineCode(element.name)}`;
    }
    if (element.type === 'box') {
        if (element.kind === 'image') {
            return `decorative image ${inlineCode(element.name)} (${inlineCode(path.basename(element.source))})`;
        }
        return element.source
            ? `CSS box ${inlineCode(element.name)} (background image ${inlineCode(path.basename(element.source))})`
            : `CSS box ${inlineCode(element.name)} (background color)`;
    }
    if (element.source) {
        return `image ${inlineCode(path.basename(element.source))}`;
    }
    return `SVG ${inlineCode(element.locator)}`;
}

function describeOverflowContacts({ touchedElementIds, hiddenByElementIds = [] }, elementsById) {
    if (!touchedElementIds) {
        return '';
    }
    if (touchedElementIds.length === 0 && hiddenByElementIds.length === 0) {
        // Overflow contacts skip CSS borders and backgrounds, so this does not mean the area is empty.
        return ' and reaches no other text or image';
    }
    const describe = (ids) => ids.map((id) => describeElement(elementsById.get(id))).join(' and ');
    return [
        touchedElementIds.length > 0 ? ` and reaches ${describe(touchedElementIds)}` : '',
        hiddenByElementIds.length > 0 ? ` and is partly hidden behind ${describe(hiddenByElementIds)}` : '',
    ].join('');
}

export function renderLanguageFindings(report) {
    const startMarker = languageMarker(report.language, 'start');
    const endMarker = languageMarker(report.language, 'end');
    const reportPath = `../output/reports/${report.scenario}-${report.language}.json`;
    const screenshotLink =
        report.findings.length > 0
            ? `[Annotated screenshot](../output/screenshots/${report.scenario}-${report.language}-annotated.png)`
            : `[Screenshot](../output/screenshots/${report.scenario}-${report.language}.png)`;
    const lines = [startMarker, `## ${inlineCode(report.language)}`, ''];

    if (report.findings.length === 0) {
        lines.push('No automatic findings.');
    } else {
        const count = report.findings.length;
        lines.push(`**${count} automatic ${count === 1 ? 'finding' : 'findings'}**`, '');
        const elementsById = new Map(report.elements.map((element) => [element.id, element]));
        for (const finding of report.findings) {
            const isImageOverlap = finding.type === 'image-overlap';
            const isCovered = finding.type === 'text-covered';
            const elements = finding.elementIds
                .map((id) => describeElement(elementsById.get(id)))
                .join(isCovered ? ' behind ' : isImageOverlap && finding.orderKnown !== false ? ' in front of ' : ' and ');
            const imageOverlap = isImageOverlap
                ? ` (${finding.orderKnown === false ? 'paint order unknown, ' : ''}${finding.contrastingPixelCount} visible of ${finding.pixelCount} overlapping pixels)`
                : '';
            const inspection = finding.pixelInspection === 'unavailable' ? ' (pixel inspection unavailable)' : '';
            const line = elementsById.get(finding.elementIds[1]);
            const lineContact =
                finding.type === 'text-line-intersection'
                    ? ` (${finding.glyphPixelCount} visible glyph pixels on the ${line ? `${formatSpan(line.bounds)} ${line.kind} ` : ''}line)`
                    : '';
            const overflow =
                finding.type === 'text-overflow'
                    ? ` (text ink ${formatSpan(finding.inkBounds)} extends ${finding.overflowDistance} px beyond its ${formatSpan(finding.boxBounds)} box${describeOverflowContacts(
                          finding,
                          elementsById
                      )})`
                    : '';
            const truncation = finding.type === 'text-clipping' && finding.ellipsis ? ' (truncated with an ellipsis)' : '';
            const covered = isCovered ? ` (${finding.hiddenGlyphPixelCount} glyph pixels hidden)` : '';
            const invisible =
                finding.type === 'text-invisible'
                    ? ` (${finding.invisibleGlyphPixelCount} of ${finding.glyphPixelCount} glyph pixels show the text color and do not change when the text is removed, text color ${inlineCode(finding.textColor)})`
                    : '';
            const canvasCut =
                finding.type === 'canvas-text-clipping'
                    ? ` (${Object.entries(finding.cut)
                          .map(([edge, distance]) => `${distance} px cut at the ${edge}`)
                          .join(', ')})`
                    : '';
            const pixelEvidence = finding.imagePixelEvidence;
            const evidence = !pixelEvidence
                ? ''
                : pixelEvidence.lowOpacityOnly
                  ? ` (low-opacity-only image contact: ${pixelEvidence.paintedPixelCount} painted pixels, max alpha ${pixelEvidence.maxAlpha}/255; retained conservatively)`
                  : finding.unreadableOnImage
                    ? ` (text is unreadable on the image: ${pixelEvidence.textColorPixelCount} of its glyph pixels lie on opaque image pixels of the text color)`
                    : ` (visible image contact: ${pixelEvidence.paintedPixelCount} painted pixels, max alpha ${pixelEvidence.maxAlpha}/255)`;
            lines.push(`- ${inlineCode(finding.type)}: ${elements}${truncation}${inspection}${overflow}${evidence}${imageOverlap}${lineContact}${covered}${invisible}${canvasCut}`);
        }
    }

    const ignoredCounts = Object.entries(
        Object.groupBy(report.ignoredFindings ?? [], ({ ignoredReason }) => ignoredReason)
    ).map(([reason, ignored]) => `${ignored.length} ${inlineCode(reason)}`);
    if (ignoredCounts.length > 0) {
        lines.push('', `Ignored by rule: ${ignoredCounts.join(', ')}.`);
    }

    lines.push('', `[JSON report](${reportPath}) | ${screenshotLink}`, endMarker);
    return lines.join('\n');
}

export function updateFindingsDocument(contents, report) {
    const block = renderLanguageFindings(report);
    const startMarker = languageMarker(report.language, 'start');
    const endMarker = languageMarker(report.language, 'end');
    const start = contents.indexOf(startMarker);
    const end = contents.indexOf(endMarker);

    if (start === -1 && end === -1) {
        return `${contents.trimEnd()}\n\n${block}\n`;
    }
    if (start === -1 || end === -1 || end < start) {
        throw new Error(`invalid generated findings markers for ${report.scenario}/${report.language}`);
    }

    const afterBlock = end + endMarker.length;
    return `${contents.slice(0, start)}${block}${contents.slice(afterBlock)}`;
}

export async function updateScenarioFindings(report, findingsDirectory) {
    const outputPath = path.join(findingsDirectory, `${report.scenario}.md`);
    const initialContents =
        `# Automatic layout findings: ${inlineCode(report.scenario)}\n\n` +
        'Each language contains the latest successful analyzed capture. Results are detector output, not human review.\n';
    let contents;
    try {
        contents = await readFile(outputPath, 'utf8');
    } catch (error) {
        if (error.code !== 'ENOENT') {
            throw error;
        }
        contents = initialContents;
    }

    await mkdir(findingsDirectory, { recursive: true });
    const temporaryPath = `${outputPath}.${process.pid}.tmp`;
    await writeFile(temporaryPath, updateFindingsDocument(contents, report));
    await rename(temporaryPath, outputPath);
    return outputPath;
}
