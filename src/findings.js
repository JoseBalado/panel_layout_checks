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
    if (element.source) {
        return `image ${inlineCode(path.basename(element.source))}`;
    }
    return `SVG ${inlineCode(element.locator)}`;
}

export function renderLanguageFindings(report) {
    const startMarker = languageMarker(report.language, 'start');
    const endMarker = languageMarker(report.language, 'end');
    const reportPath = `../output/reports/${report.scenario}-${report.language}.json`;
    const screenshotPath = `../output/screenshots/${report.scenario}-${report.language}-annotated.png`;
    const lines = [startMarker, `## ${inlineCode(report.language)}`, ''];

    if (report.findings.length === 0) {
        lines.push('No automatic findings.');
    } else {
        const count = report.findings.length;
        lines.push(`**${count} automatic ${count === 1 ? 'finding' : 'findings'}**`, '');
        const elementsById = new Map(report.elements.map((element) => [element.id, element]));
        for (const finding of report.findings) {
            const elements = finding.elementIds.map((id) => describeElement(elementsById.get(id))).join(' and ');
            const inspection = finding.pixelInspection === 'unavailable' ? ' (pixel inspection unavailable)' : '';
            const overflow =
                finding.type === 'text-overflow'
                    ? finding.minor
                        ? ` (minor overflow: text ink extends ${finding.overflowDistance} px beyond its ${formatSpan(finding.boxBounds)} box, such as a diacritic above a tight line box; retained conservatively)`
                        : ` (text ink ${formatSpan(finding.inkBounds)} extends ${finding.overflowDistance} px beyond its ${formatSpan(finding.boxBounds)} box)`
                    : '';
            const pixelEvidence = finding.imagePixelEvidence;
            const evidence = !pixelEvidence
                ? ''
                : pixelEvidence.lowOpacityOnly
                  ? ` (low-opacity-only image contact: ${pixelEvidence.paintedPixelCount} painted pixels, max alpha ${pixelEvidence.maxAlpha}/255; retained conservatively)`
                  : pixelEvidence.shadowOnly
                    ? ` (shadow-only image contact: ${pixelEvidence.paintedPixelCount} painted pixels, max contrast ${pixelEvidence.maxBackgroundContrast}/255 against the white image background; retained conservatively)`
                    : ` (visible image contact: ${pixelEvidence.paintedPixelCount} painted pixels, max alpha ${pixelEvidence.maxAlpha}/255)`;
            lines.push(`- ${inlineCode(finding.type)}: ${elements}${inspection}${overflow}${evidence}`);
        }
    }

    lines.push('', `[JSON report](${reportPath}) | [Annotated screenshot](${screenshotPath})`, endMarker);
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
