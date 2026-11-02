// Runs in the page before the app: canvas text is not in the DOM, so this keeps, per canvas, the text of its latest drawing
// with its ink box and the area it can show in, both in canvas pixels. Copies between canvases with drawImage carry it along.
export function installCanvasTextRecorder() {
    const records = new WeakMap();
    globalThis.__panelLayoutCanvasText = records;
    const prototype = CanvasRenderingContext2D.prototype;
    const { clearRect, drawImage, fillText } = prototype;

    function transformed(transform, { left, top, right, bottom }) {
        const points = [
            [left, top],
            [right, top],
            [left, bottom],
            [right, bottom],
        ].map(([x, y]) => transform.transformPoint(new DOMPoint(x, y)));
        return {
            left: Math.min(...points.map(({ x }) => x)),
            top: Math.min(...points.map(({ y }) => y)),
            right: Math.max(...points.map(({ x }) => x)),
            bottom: Math.max(...points.map(({ y }) => y)),
        };
    }

    function intersect(first, second) {
        return {
            left: Math.max(first.left, second.left),
            top: Math.max(first.top, second.top),
            right: Math.min(first.right, second.right),
            bottom: Math.min(first.bottom, second.bottom),
        };
    }

    function recordsOf(canvas) {
        if (!records.has(canvas)) {
            records.set(canvas, []);
        }
        return records.get(canvas);
    }

    prototype.fillText = function (text, x, y, maxWidth) {
        Reflect.apply(fillText, this, arguments);
        const value = String(text);
        if (!value.trim()) {
            return;
        }
        const metrics = this.measureText(value);
        const squeeze = maxWidth !== undefined && metrics.width > maxWidth ? maxWidth / metrics.width : 1;
        const ink = {
            left: x - metrics.actualBoundingBoxLeft * squeeze,
            top: y - metrics.actualBoundingBoxAscent,
            right: x + metrics.actualBoundingBoxRight * squeeze,
            bottom: y + metrics.actualBoundingBoxDescent,
        };
        recordsOf(this.canvas).push({
            text: value,
            bounds: transformed(this.getTransform(), ink),
            clip: { left: 0, top: 0, right: this.canvas.width, bottom: this.canvas.height },
        });
    };

    // A redraw starts by clearing the whole canvas.
    prototype.clearRect = function (x, y, width, height) {
        Reflect.apply(clearRect, this, arguments);
        const cleared = transformed(this.getTransform(), { left: x, top: y, right: x + width, bottom: y + height });
        if (cleared.left <= 0 && cleared.top <= 0 && cleared.right >= this.canvas.width && cleared.bottom >= this.canvas.height) {
            records.set(this.canvas, []);
        }
    };

    prototype.drawImage = function (image, ...rest) {
        Reflect.apply(drawImage, this, arguments);
        if (this.globalCompositeOperation === 'copy') {
            records.set(this.canvas, []);
        }
        const sourceRecords = records.get(image);
        if (!sourceRecords?.length) {
            return;
        }
        const full = [0, 0, image.width, image.height];
        const [sx, sy, sw, sh, dx, dy, dw, dh] =
            rest.length === 8 ? rest : rest.length === 4 ? [...full, ...rest] : [...full, rest[0], rest[1], image.width, image.height];
        const transform = this.getTransform();
        const map = ({ left, top, right, bottom }) =>
            transformed(transform, {
                left: dx + ((left - sx) * dw) / sw,
                top: dy + ((top - sy) * dh) / sh,
                right: dx + ((right - sx) * dw) / sw,
                bottom: dy + ((bottom - sy) * dh) / sh,
            });
        const destination = transformed(transform, { left: dx, top: dy, right: dx + dw, bottom: dy + dh });
        const canvasArea = { left: 0, top: 0, right: this.canvas.width, bottom: this.canvas.height };
        const target = recordsOf(this.canvas);
        for (const record of sourceRecords) {
            target.push({
                text: record.text,
                bounds: map(record.bounds),
                clip: intersect(intersect(map(record.clip), destination), canvasArea),
            });
        }
    };
}

export async function measureLayout(options = {}) {
    const overflowTolerance = 1;
    const intersectionTolerance = 1;
    const paintedPixelTolerance = 8;
    const lowOpacityLimit = 16;
    const shadowContrastLimit = 32;
    const minorOverflowFontRatio = 0.25;
    const hidingAlphaThreshold = 200;
    const hiddenSampleStep = 4;
    const alphaReaders = new Map();
    const backgroundReaders = new Map();
    const textColorContrastLimit = 64;

    function backgroundImageUrl(style) {
        return style.backgroundImage.match(/^url\("([^"]*)"\)$/)?.[1];
    }

    // CSS background images are read from their own decoded copy; one that fails to decode is never a cover.
    const backgroundImages = new Map();
    for (const element of document.querySelectorAll('body *')) {
        const url = backgroundImageUrl(globalThis.getComputedStyle(element));
        if (url && !backgroundImages.has(url)) {
            const image = new Image();
            image.src = url;
            backgroundImages.set(url, image);
        }
    }
    await Promise.all(
        [...backgroundImages].map(async ([url, image]) => {
            try {
                await image.decode();
            } catch {
                backgroundImages.delete(url);
            }
        })
    );

    function boundsOf(rect) {
        return {
            x: Math.round(rect.x * 100) / 100,
            y: Math.round(rect.y * 100) / 100,
            width: Math.round(rect.width * 100) / 100,
            height: Math.round(rect.height * 100) / 100,
            top: Math.round(rect.top * 100) / 100,
            right: Math.round(rect.right * 100) / 100,
            bottom: Math.round(rect.bottom * 100) / 100,
            left: Math.round(rect.left * 100) / 100,
        };
    }

    function isVisible(element) {
        const bounds = element.getBoundingClientRect();
        if (
            bounds.width <= 0 ||
            bounds.height <= 0 ||
            bounds.right <= 0 ||
            bounds.bottom <= 0 ||
            bounds.left >= globalThis.innerWidth ||
            bounds.top >= globalThis.innerHeight
        ) {
            return false;
        }

        for (let current = element; current; current = current.parentElement) {
            const style = globalThis.getComputedStyle(current);
            if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
                return false;
            }
        }
        return !isFullyCovered(element, bounds);
    }

    function paintsOpaqueBackground(element) {
        const [, , , alpha = 1] = (globalThis.getComputedStyle(element).backgroundColor.match(/[\d.]+/g) || [0, 0, 0, 0]).map(Number);
        return alpha >= 1 && isFullyOpaque(element);
    }

    function isBackgroundImage(element) {
        return element.classList.contains('background') || /_bgr/.test(element.getAttribute('src') || '');
    }

    function boxInset(element, box, kind) {
        const style = globalThis.getComputedStyle(element);
        if (kind === 'border-box') {
            return box;
        }
        const inset = (side) =>
            parseFloat(style[`border${side}Width`]) + (kind === 'content-box' ? parseFloat(style[`padding${side}`]) : 0);
        return {
            left: box.left + inset('Left'),
            top: box.top + inset('Top'),
            right: box.right - inset('Right'),
            bottom: box.bottom - inset('Bottom'),
        };
    }

    // Offset of the tile in the positioning area for a computed background-position such as `50%`, `10px`, or `calc(100% - 10px)`.
    function backgroundOffset(value, free) {
        const match = value.match(/^(?:calc\()?(?:(-?[\d.]+)%)?\s*(?:([+-])?\s*(-?[\d.]+)px)?\)?$/);
        if (!match || (match[1] === undefined && match[3] === undefined)) {
            return undefined;
        }
        const percent = match[1] === undefined ? 0 : (Number(match[1]) / 100) * free;
        const pixels = match[3] === undefined ? 0 : Number(match[3]) * (match[2] === '-' ? -1 : 1);
        return percent + pixels;
    }

    function backgroundTileSize(value, area, image) {
        const ratio = image.naturalWidth / image.naturalHeight;
        if (value === 'cover' || value === 'contain') {
            const scale = (value === 'cover' ? Math.max : Math.min)(
                area.width / image.naturalWidth,
                area.height / image.naturalHeight
            );
            return { width: image.naturalWidth * scale, height: image.naturalHeight * scale };
        }
        const [widthValue, heightValue = 'auto'] = value.split(/\s+/);
        const length = (part, size) =>
            part.endsWith('%') ? (parseFloat(part) / 100) * size : part.endsWith('px') ? parseFloat(part) : undefined;
        let width = widthValue === 'auto' ? undefined : length(widthValue, area.width);
        let height = heightValue === 'auto' ? undefined : length(heightValue, area.height);
        if ((widthValue !== 'auto' && width === undefined) || (heightValue !== 'auto' && height === undefined)) {
            return undefined;
        }
        width ??= height === undefined ? image.naturalWidth : height * ratio;
        height ??= width / ratio;
        return { width, height };
    }

    // Alpha of an element's single-layer `url()` CSS background at a viewport point; undefined where it paints nothing.
    function readCssBackgroundAlpha(element, x, y) {
        if (!backgroundReaders.has(element)) {
            backgroundReaders.set(element, createCssBackgroundReader(element));
        }
        return backgroundReaders.get(element)?.(x, y);
    }

    function createCssBackgroundReader(element) {
        const style = globalThis.getComputedStyle(element);
        const image = backgroundImages.get(backgroundImageUrl(style));
        if (!image || !image.naturalWidth || !image.naturalHeight) {
            return undefined;
        }
        const borderBox = element.getBoundingClientRect();
        const area = boxInset(element, borderBox, style.backgroundOrigin);
        area.width = area.right - area.left;
        area.height = area.bottom - area.top;
        const paintBox = boxInset(element, borderBox, style.backgroundClip);
        const tile = backgroundTileSize(style.backgroundSize, area, image);
        const repeatKeywords = style.backgroundRepeat.split(/\s+/);
        const [repeatX, repeatY] =
            repeatKeywords.length === 2
                ? repeatKeywords
                : {
                      'repeat-x': ['repeat', 'no-repeat'],
                      'repeat-y': ['no-repeat', 'repeat'],
                  }[repeatKeywords[0]] ?? [repeatKeywords[0], repeatKeywords[0]];
        if (!tile || tile.width < 1 || tile.height < 1 || ![repeatX, repeatY].every((repeat) => repeat === 'repeat' || repeat === 'no-repeat')) {
            return undefined;
        }
        const offsetX = backgroundOffset(style.backgroundPositionX, area.width - tile.width);
        const offsetY = backgroundOffset(style.backgroundPositionY, area.height - tile.height);
        if (offsetX === undefined || offsetY === undefined) {
            return undefined;
        }
        const width = Math.ceil(tile.width);
        const height = Math.ceil(tile.height);
        let pixels;
        try {
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const context = canvas.getContext('2d', { willReadFrequently: true });
            context.drawImage(image, 0, 0, tile.width, tile.height);
            pixels = context.getImageData(0, 0, width, height).data;
        } catch {
            return undefined;
        }
        const tileCoordinate = (point, start, size, repeat) => {
            const position = point - start;
            if (repeat === 'repeat') {
                return ((position % size) + size) % size;
            }
            return position >= 0 && position < size ? position : undefined;
        };
        return (pointX, pointY) => {
            if (pointX < paintBox.left || pointX >= paintBox.right || pointY < paintBox.top || pointY >= paintBox.bottom) {
                return undefined;
            }
            const column = tileCoordinate(pointX, area.left + offsetX, tile.width, repeatX);
            const row = tileCoordinate(pointY, area.top + offsetY, tile.height, repeatY);
            if (column === undefined || row === undefined) {
                return undefined;
            }
            return pixels[(Math.min(height - 1, Math.floor(row)) * width + Math.min(width - 1, Math.floor(column))) * 4 + 3];
        };
    }

    function paintsOpaqueCssBackgroundAt(element, x, y) {
        return (
            !(element instanceof HTMLImageElement) &&
            isFullyOpaque(element) &&
            readCssBackgroundAlpha(element, x, y) >= hidingAlphaThreshold
        );
    }

    function isFullyOpaque(element) {
        for (let current = element; current; current = current.parentElement) {
            if (Number(globalThis.getComputedStyle(current).opacity) < 1) {
                return false;
            }
        }
        return true;
    }

    // Excluded only when an unrelated opaque layer is on top at every sample point, e.g. a full-screen overlay.
    function isFullyCovered(element, bounds) {
        if (globalThis.getComputedStyle(element).pointerEvents === 'none') {
            return false;
        }
        const left = Math.max(bounds.left, 0);
        const top = Math.max(bounds.top, 0);
        const right = Math.min(bounds.right, globalThis.innerWidth);
        const bottom = Math.min(bounds.bottom, globalThis.innerHeight);
        const fractions = [0.1, 0.5, 0.9];
        return fractions.every((xFraction) =>
            fractions.every((yFraction) =>
                isCoveredAt(element, left + (right - left) * xFraction, top + (bottom - top) * yFraction)
            )
        );
    }

    function isCoverAt(candidate, x, y) {
        // Popups such as please-auth draw their white panel as a background image; other images stay collisions.
        return (
            paintsOpaqueBackground(candidate) ||
            paintsOpaqueCssBackgroundAt(candidate, x, y) ||
            (candidate instanceof HTMLImageElement &&
                isBackgroundImage(candidate) &&
                isFullyOpaque(candidate) &&
                readImageAlpha(candidate, x, y) >= hidingAlphaThreshold)
        );
    }

    function isCoveredAt(element, x, y) {
        if (globalThis.getComputedStyle(element).pointerEvents === 'none') {
            return false;
        }
        const covers = document
            .elementsFromPoint(x, y)
            .filter(
                (candidate) =>
                    !element.contains(candidate) && !candidate.contains(element) && isCoverAt(candidate, x, y)
            );
        if (covers.length === 0) {
            return false;
        }
        const inside = nearestPointInside(element, x, y);
        if (!inside) {
            return false;
        }
        for (const candidate of document.elementsFromPoint(inside.x, inside.y)) {
            if (candidate === element || element.contains(candidate) || candidate.contains(element)) {
                return false;
            }
            if (covers.includes(candidate)) {
                return true;
            }
        }
        return false;
    }

    // Ink outside the element's line boxes is never hit, so paint order is read at the nearest point inside one.
    function nearestPointInside(element, x, y) {
        let nearest;
        let nearestDistance = Infinity;
        for (const box of element.getClientRects()) {
            if (box.width < 1 || box.height < 1) {
                continue;
            }
            const boxX = Math.min(Math.max(x, box.left + 0.5), box.right - 0.5);
            const boxY = Math.min(Math.max(y, box.top + 0.5), box.bottom - 0.5);
            const distance = Math.hypot(boxX - x, boxY - y);
            if (distance < nearestDistance) {
                [nearest, nearestDistance] = [{ x: boxX, y: boxY }, distance];
            }
        }
        return nearest;
    }

    // An opaque image painted above the touched image and below the text, such as a soft button, hides the contact.
    // For a CSS line, an opaque background between line and text, such as a popup panel, hides it too.
    function isHiddenBetween(image, textElement, x, y, { opaqueBackgrounds = false } = {}) {
        const stack = document.elementsFromPoint(x, y);
        const covers = stack
            .slice(0, Math.max(stack.indexOf(image), 0))
            .filter(
                (candidate) =>
                    (candidate instanceof HTMLImageElement &&
                        isFullyOpaque(candidate) &&
                        readImageAlpha(candidate, x, y) >= hidingAlphaThreshold) ||
                    (opaqueBackgrounds && paintsOpaqueBackground(candidate))
            );
        if (covers.length === 0) {
            return false;
        }
        const inside = nearestPointInside(textElement, x, y);
        if (!inside) {
            return false;
        }
        const insideStack = document.elementsFromPoint(inside.x, inside.y);
        const textIndex = insideStack.findIndex(
            (candidate) => candidate === textElement || textElement.contains(candidate)
        );
        return (
            textIndex >= 0 &&
            !insideStack.slice(0, textIndex).some((candidate) => covers.includes(candidate)) &&
            insideStack.slice(textIndex + 1).some((candidate) => covers.includes(candidate))
        );
    }

    function createLocator(element) {
        if (element.id) {
            return `#${CSS.escape(element.id)}`;
        }

        const parts = [];
        for (let current = element; current && current !== document.body; current = current.parentElement) {
            let part = current.localName;
            const siblings = current.parentElement
                ? [...current.parentElement.children].filter((sibling) => sibling.localName === current.localName)
                : [];
            if (siblings.length > 1) {
                part += `:nth-of-type(${siblings.indexOf(current) + 1})`;
            }
            parts.unshift(part);
        }
        return `body > ${parts.join(' > ')}`;
    }

    function directText(element) {
        return [...element.childNodes]
            .filter((node) => node.nodeType === Node.TEXT_NODE)
            .map((node) => node.textContent)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function renderedText(element, style) {
        return transformedText(directText(element), style);
    }

    function transformedText(text, style) {
        if (style.textTransform === 'uppercase') {
            return text.toLocaleUpperCase();
        }
        if (style.textTransform === 'lowercase') {
            return text.toLocaleLowerCase();
        }
        if (style.textTransform === 'capitalize') {
            return text.replace(/\b\p{L}/gu, (character) => character.toLocaleUpperCase());
        }
        return text;
    }

    function textRectangles(element) {
        return [...element.childNodes]
            .filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim())
            .flatMap((node) => {
                const range = document.createRange();
                range.selectNodeContents(node);
                return [...range.getClientRects()];
            })
            .filter((rect) => rect.width > 0 && rect.height > 0);
    }

    function textLines(element) {
        return [...element.childNodes]
            .filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim())
            .flatMap((node) => {
                const range = document.createRange();
                range.selectNodeContents(node);
                const lines = [...range.getClientRects()]
                    .filter((rect) => rect.width > 0 && rect.height > 0)
                    .map((rect) => ({ rect, text: '' }));
                for (let index = 0; index < node.length; index += 1) {
                    range.setStart(node, index);
                    range.setEnd(node, index + 1);
                    const characterRect = range.getBoundingClientRect();
                    const middle = (characterRect.top + characterRect.bottom) / 2;
                    const line = characterRect.width
                        ? lines.find(({ rect }) => middle >= rect.top && middle <= rect.bottom)
                        : undefined;
                    if (line) {
                        line.text += node.data[index];
                    }
                }
                return lines;
            });
    }

    function textBounds(element) {
        const rectangles = textRectangles(element);

        if (rectangles.length === 0) {
            return undefined;
        }

        const left = Math.min(...rectangles.map((rect) => rect.left));
        const top = Math.min(...rectangles.map((rect) => rect.top));
        const right = Math.max(...rectangles.map((rect) => rect.right));
        const bottom = Math.max(...rectangles.map((rect) => rect.bottom));
        return boundsOf({ x: left, y: top, width: right - left, height: bottom - top, top, right, bottom, left });
    }

    // A text rectangle spans the font's ascent and descent, so glyph ink sits on its baseline, not in its center.
    function inkTopIn(rect, metrics) {
        const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = metrics;
        const inkHeight = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
        if (!(ascent + descent > 0)) {
            return rect.top + Math.max(0, (rect.height - inkHeight) / 2);
        }
        const baseline = rect.top + (rect.height * ascent) / (ascent + descent);
        return baseline - metrics.actualBoundingBoxAscent;
    }

    function textInkBounds(element, bounds) {
        const style = globalThis.getComputedStyle(element);
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        context.letterSpacing = style.letterSpacing;
        const metrics = context.measureText(renderedText(element, style));
        const inkHeight = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
        if (!inkHeight || inkHeight >= bounds.height) {
            return bounds;
        }

        const rectangles = textRectangles(element);
        // Each line has its own ascent and descent: a descender on one line does not reach below the others.
        const inkRectangles = textLines(element).flatMap(({ rect, text }) => {
            const lineMetrics = context.measureText(transformedText(text.trim(), style));
            const lineInkHeight = lineMetrics.actualBoundingBoxAscent + lineMetrics.actualBoundingBoxDescent;
            if (!lineInkHeight) {
                return [];
            }
            const top = inkTopIn(rect, lineMetrics);
            return [{ top, bottom: top + lineInkHeight }];
        });
        if (inkRectangles.length === 0) {
            return bounds;
        }
        const singleLineRectangle = rectangles.length === 1 ? rectangles[0] : undefined;
        const left = singleLineRectangle
            ? Math.max(singleLineRectangle.left, singleLineRectangle.left - metrics.actualBoundingBoxLeft)
            : bounds.left;
        const right = singleLineRectangle
            ? Math.min(singleLineRectangle.right, singleLineRectangle.left + metrics.actualBoundingBoxRight)
            : bounds.right;
        const top = Math.min(...inkRectangles.map((rect) => rect.top));
        const bottom = Math.max(...inkRectangles.map((rect) => rect.bottom));
        return boundsOf({
            x: left,
            y: top,
            width: right - left,
            height: bottom - top,
            top,
            right,
            bottom,
            left,
        });
    }

    function intersection(first, second) {
        const left = Math.max(first.left, second.left);
        const top = Math.max(first.top, second.top);
        const right = Math.min(first.right, second.right);
        const bottom = Math.min(first.bottom, second.bottom);
        if (right - left <= intersectionTolerance || bottom - top <= intersectionTolerance) {
            return undefined;
        }
        return boundsOf({ x: left, y: top, width: right - left, height: bottom - top, top, right, bottom, left });
    }

    function paddingBoxOf(element) {
        const rect = element.getBoundingClientRect();
        const left = rect.left + element.clientLeft;
        const top = rect.top + element.clientTop;
        return boundsOf({
            x: left,
            y: top,
            width: element.clientWidth,
            height: element.clientHeight,
            top,
            right: left + element.clientWidth,
            bottom: top + element.clientHeight,
            left,
        });
    }

    // The box an element's content is painted in: its own padding box and those of ancestors that clip it with `overflow`.
    // Undefined when no element clips it. Absolutely and fixed positioned elements escape ancestors outside their containing block.
    function clipRectOf(element, { includeSelf = true } = {}) {
        let { left, top, right, bottom } = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
        let clipped = false;
        let escaping = 'none';
        for (let current = element; current && current !== document.body && current !== document.documentElement; current = current.parentElement) {
            const style = globalThis.getComputedStyle(current);
            if (current !== element) {
                const containsFixed = style.transform !== 'none' || style.filter !== 'none' || /paint|layout|strict|content/.test(style.contain);
                const containsAbsolute = style.position !== 'static' || containsFixed;
                if ((escaping === 'absolute' && !containsAbsolute) || (escaping === 'fixed' && !containsFixed)) {
                    continue;
                }
                escaping = 'none';
            }
            const box = paddingBoxOf(current);
            const clips = current !== element || includeSelf;
            if (clips && style.overflowX !== 'visible') {
                [left, right, clipped] = [Math.max(left, box.left), Math.min(right, box.right), true];
            }
            if (clips && style.overflowY !== 'visible') {
                [top, bottom, clipped] = [Math.max(top, box.top), Math.min(bottom, box.bottom), true];
            }
            if (style.position === 'absolute' || style.position === 'fixed') {
                escaping = style.position;
            }
        }
        if (!clipped) {
            return undefined;
        }
        [left, top] = [Math.max(left, 0), Math.max(top, 0)];
        [right, bottom] = [Math.min(right, globalThis.innerWidth), Math.min(bottom, globalThis.innerHeight)];
        return boundsOf({ x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top), top, right, bottom, left });
    }

    function visibleInkOf(text) {
        return text.clipBounds ? intersection(text.inkBounds, text.clipBounds) : text.inkBounds;
    }

    function contains(first, second) {
        return (
            first.left <= second.left &&
            first.top <= second.top &&
            first.right >= second.right &&
            first.bottom >= second.bottom
        );
    }

    function renderTextPixels(element, imageBounds, width, height) {
        const rectangles = textRectangles(element);
        if (rectangles.length !== 1) {
            return undefined;
        }

        const style = globalThis.getComputedStyle(element);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        context.letterSpacing = style.letterSpacing;
        context.wordSpacing = style.wordSpacing;

        const text = renderedText(element, style);
        const metrics = context.measureText(text);
        const inkHeight = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
        if (!inkHeight) {
            return undefined;
        }

        const rectangle = rectangles[0];
        const inkTop = inkTopIn(rectangle, metrics);
        context.fillStyle = '#000';
        context.fillText(
            text,
            rectangle.left - imageBounds.left,
            inkTop + metrics.actualBoundingBoxAscent - imageBounds.top
        );
        return context.getImageData(0, 0, width, height).data;
    }

    // Wrapped text is rasterized line by line, each line at its own line box.
    function renderTextLinePixels(element, origin, width, height) {
        if (textRectangles(element).length === 1) {
            return renderTextPixels(element, origin, width, height);
        }
        const style = globalThis.getComputedStyle(element);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        context.letterSpacing = style.letterSpacing;
        context.wordSpacing = style.wordSpacing;
        context.fillStyle = '#000';
        for (const { rect, text } of textLines(element)) {
            const lineText = transformedText(text.trim(), style);
            const metrics = context.measureText(lineText);
            if (metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent > 0) {
                context.fillText(
                    lineText,
                    rect.left - origin.left,
                    inkTopIn(rect, metrics) + metrics.actualBoundingBoxAscent - origin.top
                );
            }
        }
        return context.getImageData(0, 0, width, height).data;
    }

    function inspectPaintedImagePixels(element, textElement, overlap) {
        if (!(element instanceof HTMLImageElement)) {
            return { intersects: true };
        }
        if (!element.complete || !element.naturalWidth) {
            return {
                intersects: false,
                failure: !element.complete ? 'image-not-ready' : 'image-load-failed',
            };
        }

        const imageBounds = element.getBoundingClientRect();
        const width = Math.max(1, Math.ceil(imageBounds.width));
        const height = Math.max(1, Math.ceil(imageBounds.height));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        try {
            const context = canvas.getContext('2d', { willReadFrequently: true });
            context.drawImage(element, 0, 0, width, height);
            const textPixels = renderTextPixels(textElement, imageBounds, width, height);

            const left = Math.max(0, Math.floor(overlap.left - imageBounds.left));
            const top = Math.max(0, Math.floor(overlap.top - imageBounds.top));
            const right = Math.min(width, Math.ceil(overlap.right - imageBounds.left));
            const bottom = Math.min(height, Math.ceil(overlap.bottom - imageBounds.top));
            const pixels = context.getImageData(left, top, right - left, bottom - top).data;
            const cornerPixels = [
                context.getImageData(0, 0, 1, 1).data,
                context.getImageData(width - 1, 0, 1, 1).data,
                context.getImageData(0, height - 1, 1, 1).data,
                context.getImageData(width - 1, height - 1, 1, 1).data,
            ];
            const background =
                element.naturalWidth > 1 &&
                element.naturalHeight > 1 &&
                cornerPixels.every((pixel) =>
                    pixel.every((channel, channelIndex) => channel === cornerPixels[0][channelIndex])
                ) &&
                cornerPixels[0][3] === 255 &&
                cornerPixels[0].slice(0, 3).every((channel) => channel >= 250)
                ? cornerPixels[0]
                : undefined;
            let paintedPixelCount = 0;
            let textColorPixelCount = 0;
            const textColor = (globalThis.getComputedStyle(textElement).color.match(/[\d.]+/g) || []).map(Number);
            let maxAlpha = 0;
            let maxTextAlpha = 0;
            let maxBackgroundContrast = 0;
            for (let row = top; row < bottom; row += 1) {
                for (let column = left; column < right; column += 1) {
                    const imagePixelStart = ((row - top) * (right - left) + column - left) * 4;
                    const textAlpha = textPixels?.[(row * width + column) * 4 + 3];
                    if (textPixels && textAlpha === 0) {
                        continue;
                    }
                    const imageAlpha = pixels[imagePixelStart + 3];
                    const matchesBackground =
                        background &&
                        background.every(
                            (channel, channelIndex) => channel === pixels[imagePixelStart + channelIndex]
                        );
                    if (
                        imageAlpha > 0 &&
                        !matchesBackground &&
                        // A contact behind an opaque cover, such as a popup panel, is not visible.
                        !isCoveredAt(textElement, imageBounds.left + column + 0.5, imageBounds.top + row + 0.5) &&
                        !isHiddenBetween(element, textElement, imageBounds.left + column + 0.5, imageBounds.top + row + 0.5)
                    ) {
                        paintedPixelCount += 1;
                        maxAlpha = Math.max(maxAlpha, imageAlpha);
                        maxTextAlpha = Math.max(maxTextAlpha, textAlpha ?? 255);
                        if (
                            textPixels &&
                            imageAlpha >= hidingAlphaThreshold &&
                            [0, 1, 2].every(
                                (channel) =>
                                    Math.abs(pixels[imagePixelStart + channel] - textColor[channel]) <= textColorContrastLimit
                            )
                        ) {
                            textColorPixelCount += 1;
                        }
                        if (background) {
                            for (let channel = 0; channel < 3; channel += 1) {
                                maxBackgroundContrast = Math.max(
                                    maxBackgroundContrast,
                                    Math.abs(pixels[imagePixelStart + channel] - background[channel])
                                );
                            }
                        }
                    }
                }
            }
            return {
                intersects: paintedPixelCount > paintedPixelTolerance,
                imagePixelEvidence: {
                    paintedPixelCount,
                    textColorPixelCount,
                    maxAlpha,
                    maxTextAlpha,
                    lowOpacityOnly: paintedPixelCount > 0 && maxAlpha <= lowOpacityLimit,
                    ...(background && {
                        maxBackgroundContrast,
                        shadowOnly: paintedPixelCount > 0 && maxBackgroundContrast <= shadowContrastLimit,
                    }),
                },
            };
        } catch {
            return { intersects: true, pixelInspection: 'unavailable' };
        }
    }

    const textElements = [...document.querySelectorAll('body *')]
        .filter((element) => directText(element) && isVisible(element))
        .map((element, index) => {
            const style = globalThis.getComputedStyle(element);
            const bounds = textBounds(element);
            const clipBounds = clipRectOf(element);
            // Chrome draws `...` as soon as the text is wider than the content box, even by a fraction of a pixel;
            // clientWidth is rounded, so the exact width comes from the border box.
            const contentWidth =
                element.getBoundingClientRect().width -
                ['borderLeftWidth', 'borderRightWidth', 'paddingLeft', 'paddingRight'].reduce(
                    (sum, property) => sum + parseFloat(style[property]),
                    0
                );
            const ellipsis =
                style.textOverflow === 'ellipsis' &&
                style.overflowX !== 'visible' &&
                bounds?.width > contentWidth + 1 / 32;
            return {
                id: `text-${index + 1}`,
                type: 'text',
                locator: createLocator(element),
                text: directText(element),
                bounds,
                inkBounds: bounds && textInkBounds(element, bounds),
                boxBounds: paddingBoxOf(element),
                ...(clipBounds && { clipBounds }),
                clientSize: { width: element.clientWidth, height: element.clientHeight },
                scrollSize: { width: element.scrollWidth, height: element.scrollHeight },
                overflow: { x: style.overflowX, y: style.overflowY },
                ...(ellipsis && { ellipsis: true }),
                typography: {
                    fontFamily: style.fontFamily,
                    fontSize: style.fontSize,
                    fontWeight: style.fontWeight,
                    lineHeight: style.lineHeight,
                    textAlign: style.textAlign,
                },
            };
        })
        .filter(({ bounds }) => bounds?.width > 0 && bounds?.height > 0);

    function isDecorativeImage(element) {
        return (
            element.classList.contains('background') ||
            /(?:_bgr|toolbar_|common_button|button_bottom_|name_bar)/.test(element.getAttribute('src') || '')
        );
    }

    const iconElements = [...document.querySelectorAll('img, svg')]
        .filter((element) => !isDecorativeImage(element) && isVisible(element))
        .map((element, index) => ({
            id: `icon-${index + 1}`,
            type: 'icon',
            locator: createLocator(element),
            source: element.localName === 'img' ? element.getAttribute('src') : undefined,
            bounds: boundsOf(element.getBoundingClientRect()),
        }));

    const findings = [];
    const ignoredFindings = [];
    for (const icon of iconElements) {
        const iconElement = document.querySelector(icon.locator);
        if (iconElement instanceof HTMLImageElement && (!iconElement.complete || !iconElement.naturalWidth)) {
            findings.push({
                id: `finding-${findings.length + 1}`,
                type: 'asset-loading-failure',
                elementIds: [icon.id],
                bounds: icon.bounds,
                reason: !iconElement.complete ? 'image-not-ready' : 'image-load-failed',
            });
        }
    }

    for (const text of textElements) {
        // Text that an ancestor's clip box hides completely, such as a row scrolled out of a list, cannot look cut.
        if (text.clipBounds && !intersection(text.bounds, text.clipBounds)) {
            continue;
        }
        const ellipsis = text.ellipsis === true;
        const horizontal =
            ellipsis ||
            text.bounds.left < 0 ||
            text.bounds.right > globalThis.innerWidth ||
            (text.overflow.x !== 'visible' && text.scrollSize.width > text.clientSize.width + overflowTolerance);
        const vertical =
            text.bounds.top < 0 ||
            text.bounds.bottom > globalThis.innerHeight ||
            (text.overflow.y !== 'visible' &&
                text.scrollSize.height > text.clientSize.height + overflowTolerance &&
                // A line box taller than its slot (line-height 100%) is clipped only if glyph ink reaches past the box.
                (text.inkBounds.top < text.boxBounds.top - overflowTolerance ||
                    text.inkBounds.bottom > text.boxBounds.bottom + overflowTolerance));
        if (horizontal || vertical) {
            findings.push({
                id: `finding-${findings.length + 1}`,
                type: 'text-clipping',
                elementIds: [text.id],
                bounds: text.bounds,
                horizontal,
                vertical,
                ...(ellipsis && { ellipsis: true }),
            });
        }
    }

    // Canvas text recorded by installCanvasTextRecorder; text past the canvas or a clipping ancestor is cut off.
    const canvasTextElements = [];
    for (const canvas of document.querySelectorAll('canvas')) {
        const records = globalThis.__panelLayoutCanvasText?.get(canvas);
        if (!records?.length || canvas.width === 0 || canvas.height === 0 || !isVisible(canvas)) {
            continue;
        }
        const rect = canvas.getBoundingClientRect();
        const toClient = ({ left, top, right, bottom }) => ({
            left: rect.left + (left * rect.width) / canvas.width,
            top: rect.top + (top * rect.height) / canvas.height,
            right: rect.left + (right * rect.width) / canvas.width,
            bottom: rect.top + (bottom * rect.height) / canvas.height,
        });
        const ancestorClip = clipRectOf(canvas) ?? { left: 0, top: 0, right: globalThis.innerWidth, bottom: globalThis.innerHeight };
        const visibleArea = {
            left: Math.max(rect.left, ancestorClip.left, 0),
            top: Math.max(rect.top, ancestorClip.top, 0),
            right: Math.min(rect.right, ancestorClip.right, globalThis.innerWidth),
            bottom: Math.min(rect.bottom, ancestorClip.bottom, globalThis.innerHeight),
        };
        const locator = createLocator(canvas);
        for (const record of records) {
            const bounds = toClient(record.bounds);
            const clip = toClient(record.clip);
            const left = Math.max(clip.left, visibleArea.left);
            const top = Math.max(clip.top, visibleArea.top);
            const right = Math.min(clip.right, visibleArea.right);
            const bottom = Math.min(clip.bottom, visibleArea.bottom);
            canvasTextElements.push({
                id: `canvas-text-${canvasTextElements.length + 1}`,
                type: 'canvas-text',
                locator,
                text: record.text,
                bounds: boundsOf({ x: bounds.left, y: bounds.top, width: bounds.right - bounds.left, height: bounds.bottom - bounds.top, ...bounds }),
                clipBounds: boundsOf({ x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top), top, right, bottom, left }),
            });
        }
    }
    for (const text of canvasTextElements) {
        const { bounds, clipBounds } = text;
        const cut = {
            left: Math.round(Math.max(0, clipBounds.left - bounds.left)),
            right: Math.round(Math.max(0, bounds.right - clipBounds.right)),
            top: Math.round(Math.max(0, clipBounds.top - bounds.top)),
            bottom: Math.round(Math.max(0, bounds.bottom - clipBounds.bottom)),
        };
        if (Object.values(cut).some((distance) => distance > overflowTolerance)) {
            findings.push({
                id: `finding-${findings.length + 1}`,
                type: 'canvas-text-clipping',
                elementIds: [text.id],
                bounds: intersection(bounds, clipBounds) ?? bounds,
                cut: Object.fromEntries(Object.entries(cut).filter(([, distance]) => distance > overflowTolerance)),
            });
        }
    }

    function overflowRegions(ink, box) {
        return [
            { left: ink.left, top: ink.top, right: ink.right, bottom: Math.min(ink.bottom, box.top) },
            { left: ink.left, top: Math.max(ink.top, box.bottom), right: ink.right, bottom: ink.bottom },
            { left: ink.left, top: ink.top, right: Math.min(ink.right, box.left), bottom: ink.bottom },
            { left: Math.max(ink.left, box.right), top: ink.top, right: ink.right, bottom: ink.bottom },
        ].filter((region) => region.right > region.left && region.bottom > region.top);
    }

    function overflowContacts(text, overflowingRegions) {
        const textElement = document.querySelector(text.locator);
        const related = (other) =>
            other === textElement || other?.contains(textElement) || textElement?.contains(other);
        const regions = text.clipBounds
            ? overflowingRegions.map((region) => intersection(region, text.clipBounds)).filter(Boolean)
            : overflowingRegions;
        const contacts = [];
        for (const other of textElements) {
            const otherInk = visibleInkOf(other);
            if (
                otherInk &&
                !related(document.querySelector(other.locator)) &&
                regions.some((region) => intersection(region, otherInk))
            ) {
                contacts.push(other.id);
            }
        }
        for (const icon of iconElements) {
            const iconElement = document.querySelector(icon.locator);
            if (related(iconElement)) {
                continue;
            }
            const touches = regions.some((region) => {
                const overlap = intersection(region, icon.bounds);
                return overlap && inspectPaintedImagePixels(iconElement, textElement, overlap).intersects;
            });
            if (touches) {
                contacts.push(icon.id);
            }
        }
        return contacts;
    }

    const coverElements = [];

    function readImageAlpha(image, x, y) {
        return readImagePixel(image, x, y)?.[3];
    }

    function readImagePixel(image, x, y) {
        if (!alphaReaders.has(image)) {
            let reader = () => undefined;
            if (image.complete && image.naturalWidth) {
                try {
                    const bounds = image.getBoundingClientRect();
                    const width = Math.max(1, Math.ceil(bounds.width));
                    const height = Math.max(1, Math.ceil(bounds.height));
                    const canvas = document.createElement('canvas');
                    canvas.width = width;
                    canvas.height = height;
                    const context = canvas.getContext('2d', { willReadFrequently: true });
                    context.drawImage(image, 0, 0, width, height);
                    const pixels = context.getImageData(0, 0, width, height).data;
                    reader = (pointX, pointY) => {
                        const column = Math.floor(pointX - bounds.left);
                        const row = Math.floor(pointY - bounds.top);
                        return column >= 0 && column < width && row >= 0 && row < height
                            ? pixels.subarray((row * width + column) * 4, (row * width + column) * 4 + 4)
                            : undefined;
                    };
                } catch {
                    // Unreadable pixels cannot prove that the text is hidden.
                }
            }
            alphaReaders.set(image, reader);
        }
        return alphaReaders.get(image)(x, y);
    }

    function elementIdOf(image) {
        const icon = iconElements.find(({ locator }) => document.querySelector(locator) === image);
        if (icon) {
            return icon.id;
        }
        const locator = createLocator(image);
        let cover = coverElements.find((element) => element.locator === locator);
        if (!cover) {
            cover = {
                id: `cover-${coverElements.length + 1}`,
                type: 'icon',
                decorative: true,
                locator,
                source: image.getAttribute('src'),
                bounds: boundsOf(image.getBoundingClientRect()),
            };
            coverElements.push(cover);
        }
        return cover.id;
    }

    // Decorative images are skipped as backgrounds, but one painted in front of spilled text hides it.
    function hidingImageIds(text, regions) {
        const textElement = document.querySelector(text.locator);
        const hiding = new Set();
        for (const region of regions) {
            for (let y = region.top + hiddenSampleStep / 2; y < region.bottom; y += hiddenSampleStep) {
                for (let x = region.left + hiddenSampleStep / 2; x < region.right; x += hiddenSampleStep) {
                    const stack = document.elementsFromPoint(x, y);
                    const textIndex = stack.findIndex(
                        (candidate) => candidate === textElement || textElement.contains(candidate)
                    );
                    for (const candidate of stack.slice(0, Math.max(textIndex, 0))) {
                        if (
                            candidate instanceof HTMLImageElement &&
                            !hiding.has(candidate) &&
                            readImageAlpha(candidate, x, y) >= hidingAlphaThreshold
                        ) {
                            hiding.add(candidate);
                        }
                    }
                }
            }
        }
        return [...hiding].map(elementIdOf);
    }

    for (const text of textElements) {
        const { inkBounds: ink, boxBounds: box } = text;
        const horizontal =
            text.overflow.x === 'visible' &&
            box.width > 0 &&
            (ink.left < box.left - overflowTolerance || ink.right > box.right + overflowTolerance);
        const vertical =
            text.overflow.y === 'visible' &&
            box.height > 0 &&
            (ink.top < box.top - overflowTolerance || ink.bottom > box.bottom + overflowTolerance);
        if (horizontal || vertical) {
            const overflowDistance = Math.max(
                horizontal ? Math.max(box.left - ink.left, ink.right - box.right) : 0,
                vertical ? Math.max(box.top - ink.top, ink.bottom - box.bottom) : 0
            );
            const small = overflowDistance <= parseFloat(text.typography.fontSize) * minorOverflowFontRatio;
            const regions = overflowRegions(ink, box);
            const touchedElementIds = overflowContacts(text, regions);
            const hiddenByElementIds = hidingImageIds(text, regions);
            const minor = small && touchedElementIds.length === 0 && hiddenByElementIds.length === 0;
            const target = minor ? ignoredFindings : findings;
            target.push({
                id: `${minor ? 'ignored' : 'finding'}-${target.length + 1}`,
                type: 'text-overflow',
                elementIds: [text.id],
                bounds: text.bounds,
                horizontal,
                vertical,
                inkBounds: ink,
                boxBounds: box,
                overflowDistance: Math.round(overflowDistance * 100) / 100,
                touchedElementIds,
                hiddenByElementIds,
                ...(minor && { ignoredReason: 'minor-overflow' }),
            });
        }
    }

    for (const text of textElements) {
        const textElement = document.querySelector(text.locator);
        for (const icon of iconElements) {
            const iconElement = document.querySelector(icon.locator);
            if (
                textElement?.contains(iconElement) ||
                iconElement?.contains(textElement) ||
                contains(text.bounds, icon.bounds)
            ) {
                continue;
            }
            const visibleBounds = text.clipBounds ? intersection(text.bounds, text.clipBounds) : text.bounds;
            const insideImageBox = Boolean(visibleBounds) && contains(icon.bounds, visibleBounds);

            const visibleInk = visibleInkOf(text);
            const overlap = visibleInk && intersection(visibleInk, icon.bounds);
            if (!overlap) {
                continue;
            }

            const inspection = inspectPaintedImagePixels(iconElement, textElement, overlap);
            // A label inside an image box is intended unless its glyphs land on image pixels of its own color.
            const unreadable = (inspection.imagePixelEvidence?.textColorPixelCount ?? 0) > paintedPixelTolerance;
            if (inspection.intersects && (!insideImageBox || unreadable)) {
                const shadowOnly = inspection.imagePixelEvidence?.shadowOnly === true;
                const target = shadowOnly ? ignoredFindings : findings;
                target.push({
                    id: `${shadowOnly ? 'ignored' : 'finding'}-${target.length + 1}`,
                    type: 'text-icon-intersection',
                    ...(shadowOnly && { ignoredReason: 'shadow-only' }),
                    ...(insideImageBox && { unreadableOnImage: true }),
                    elementIds: [text.id, icon.id],
                    bounds: overlap,
                    ...(inspection.pixelInspection && { pixelInspection: inspection.pixelInspection }),
                    ...(inspection.imagePixelEvidence && { imagePixelEvidence: inspection.imagePixelEvidence }),
                });
            }
        }
    }

    // Opaque pixels of one content image painted over opaque pixels of another.
    function measureImageOverlaps() {
        const images = [...document.querySelectorAll('img')].filter(
            (image) => !isBackgroundImage(image) && image.complete && image.naturalWidth && isVisible(image)
        );
        const pairs = new Map();
        const record = (front, back, x, y, unordered) => {
            // Two images always paint in the same order, so pixels of unknown order belong to the same pair.
            const key = [images.indexOf(front), images.indexOf(back)].sort((first, second) => first - second).join(':');
            if (!pairs.has(key)) {
                pairs.set(key, {
                    front,
                    back,
                    orderKnown: false,
                    pixelCount: 0,
                    contrastingPixelCount: 0,
                    left: x,
                    top: y,
                    right: x + 1,
                    bottom: y + 1,
                });
            }
            const pair = pairs.get(key);
            if (!unordered && !pair.orderKnown) {
                Object.assign(pair, { front, back, orderKnown: true });
            }
            pair.pixelCount += 1;
            const frontPixel = readImagePixel(front, x + 0.5, y + 0.5);
            const backPixel = readImagePixel(back, x + 0.5, y + 0.5);
            // White on white hides nothing; only a color change shows that the back image lost visible content.
            if ([0, 1, 2].some((channel) => Math.abs(frontPixel[channel] - backPixel[channel]) > shadowContrastLimit)) {
                pair.contrastingPixelCount += 1;
            }
            pair.left = Math.min(pair.left, x);
            pair.top = Math.min(pair.top, y);
            pair.right = Math.max(pair.right, x + 1);
            pair.bottom = Math.max(pair.bottom, y + 1);
        };
        const isOpaqueAt = (image, x, y) => readImageAlpha(image, x, y) >= hidingAlphaThreshold;
        const counted = new Set();
        for (const [index, first] of images.entries()) {
            for (const second of images.slice(index + 1)) {
                const overlap = intersection(first.getBoundingClientRect(), second.getBoundingClientRect());
                if (!overlap) {
                    continue;
                }
                for (let y = Math.floor(overlap.top); y < overlap.bottom; y += 1) {
                    for (let x = Math.floor(overlap.left); x < overlap.right; x += 1) {
                        const key = `${x},${y}`;
                        if (counted.has(key) || !isOpaqueAt(first, x + 0.5, y + 0.5) || !isOpaqueAt(second, x + 0.5, y + 0.5)) {
                            continue;
                        }
                        counted.add(key);
                        const stack = document.elementsFromPoint(x + 0.5, y + 0.5);
                        // elementsFromPoint skips pointer-events: none, so paint order is unknown; count, never drop.
                        if (!stack.includes(first) || !stack.includes(second)) {
                            record(first, second, x, y, true);
                            continue;
                        }
                        const opaque = [];
                        for (const candidate of stack) {
                            if (images.includes(candidate) && isOpaqueAt(candidate, x + 0.5, y + 0.5)) {
                                opaque.push(candidate);
                                if (opaque.length === 2) {
                                    break;
                                }
                            } else if (isCoverAt(candidate, x + 0.5, y + 0.5)) {
                                break;
                            }
                        }
                        if (opaque.length === 2) {
                            record(opaque[0], opaque[1], x, y, false);
                        }
                    }
                }
            }
        }
        return [...pairs.values()];
    }

    function fileNameOf(image) {
        return (image.getAttribute('src') || '').split(/[?#]/)[0].split('/').pop();
    }

    function matchesFileGlob(glob, name) {
        const pattern = glob
            .split('*')
            .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
            .join('.*');
        return new RegExp(`^${pattern}$`).test(name);
    }

    function allowedImagePair({ front, back, orderKnown }) {
        const [frontName, backName] = [fileNameOf(front), fileNameOf(back)];
        const matches = (entry, first, second) => matchesFileGlob(entry.front, first) && matchesFileGlob(entry.back, second);
        return (options.allowedImagePairs ?? []).find(
            (entry) => matches(entry, frontName, backName) || (!orderKnown && matches(entry, backName, frontName))
        );
    }

    for (const pair of measureImageOverlaps()) {
        if (pair.contrastingPixelCount <= paintedPixelTolerance) {
            continue;
        }
        const { left, top, right, bottom } = pair;
        const allowed = allowedImagePair(pair);
        const target = allowed ? ignoredFindings : findings;
        target.push({
            id: `${allowed ? 'ignored' : 'finding'}-${target.length + 1}`,
            type: 'image-overlap',
            ...(allowed && { ignoredReason: 'allowed-image-pair', allowedBecause: allowed.reason }),
            elementIds: [elementIdOf(pair.front), elementIdOf(pair.back)],
            bounds: boundsOf({ x: left, y: top, width: right - left, height: bottom - top, top, right, bottom, left }),
            pixelCount: pair.pixelCount,
            contrastingPixelCount: pair.contrastingPixelCount,
            ...(!pair.orderKnown && { orderKnown: false }),
        });
    }

    function isOpaqueColor(color) {
        return colorAlpha(color) >= 1;
    }

    function colorAlpha(color) {
        const [, , , alpha = 1] = (color.match(/[\d.]+/g) || [0, 0, 0, 0]).map(Number);
        return alpha;
    }

    // Thin opaque CSS-painted lines: a background or border 1 to 12 px thick and at least 30 px long, such as a panel divider.
    function findCssLines() {
        const lines = [];
        for (const element of document.querySelectorAll('body *')) {
            if (element instanceof HTMLImageElement || element.closest('svg')) {
                continue;
            }
            const style = globalThis.getComputedStyle(element);
            const box = element.getBoundingClientRect();
            const candidates = [];
            if (!directText(element) && isOpaqueColor(style.backgroundColor)) {
                const { left, right, top, bottom } = box;
                candidates.push({ kind: 'background', color: style.backgroundColor, rect: { left, right, top, bottom } });
            }
            for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
                const width = parseFloat(style[`border${side}Width`]);
                const color = style[`border${side}Color`];
                if (width >= 1 && style[`border${side}Style`] !== 'none' && style[`border${side}Style`] !== 'hidden' && isOpaqueColor(color)) {
                    const rect = {
                        Top: { left: box.left, right: box.right, top: box.top, bottom: box.top + width },
                        Bottom: { left: box.left, right: box.right, top: box.bottom - width, bottom: box.bottom },
                        Left: { left: box.left, right: box.left + width, top: box.top, bottom: box.bottom },
                        Right: { left: box.right - width, right: box.right, top: box.top, bottom: box.bottom },
                    }[side];
                    candidates.push({ kind: `border-${side.toLowerCase()}`, color, rect });
                }
            }
            const thinCandidates = candidates.filter(({ rect }) => {
                const thickness = Math.min(rect.right - rect.left, rect.bottom - rect.top);
                const length = Math.max(rect.right - rect.left, rect.bottom - rect.top);
                return thickness >= 1 && thickness <= 12 && length >= 30;
            });
            if (thinCandidates.length === 0 || !isVisible(element) || !isFullyOpaque(element)) {
                continue;
            }
            for (const { kind, color, rect } of thinCandidates) {
                lines.push({
                    element,
                    id: `line-${lines.length + 1}`,
                    type: 'line',
                    kind,
                    name: element.localName + [...element.classList].map((name) => `.${name}`).join(''),
                    color,
                    locator: createLocator(element),
                    bounds: boundsOf({ x: rect.left, y: rect.top, width: rect.right - rect.left, height: rect.bottom - rect.top, ...rect }),
                });
            }
        }
        return lines;
    }

    // Counts glyph pixels drawn on the line where neither an opaque cover over the text nor one between line and text hides them.
    // Glyphs outside the text's clip box are never painted.
    function inspectLineGlyphPixels(line, textElement, clipBounds) {
        const width = Math.max(1, Math.ceil(line.bounds.width));
        const height = Math.max(1, Math.ceil(line.bounds.height));
        const textPixels = renderTextLinePixels(textElement, line.bounds, width, height);
        if (!textPixels) {
            return { glyphPixelCount: 0 };
        }
        let glyphPixelCount = 0;
        let left = Infinity;
        let top = Infinity;
        let right = -Infinity;
        let bottom = -Infinity;
        for (let row = 0; row < height; row += 1) {
            for (let column = 0; column < width; column += 1) {
                if (textPixels[(row * width + column) * 4 + 3] === 0) {
                    continue;
                }
                const x = line.bounds.left + column + 0.5;
                const y = line.bounds.top + row + 0.5;
                if (
                    (clipBounds && (x < clipBounds.left || x > clipBounds.right || y < clipBounds.top || y > clipBounds.bottom)) ||
                    isCoveredAt(textElement, x, y) ||
                    isHiddenBetween(line.element, textElement, x, y, { opaqueBackgrounds: true })
                ) {
                    continue;
                }
                glyphPixelCount += 1;
                left = Math.min(left, x - 0.5);
                top = Math.min(top, y - 0.5);
                right = Math.max(right, x + 0.5);
                bottom = Math.max(bottom, y + 0.5);
            }
        }
        return {
            glyphPixelCount,
            ...(glyphPixelCount > 0 && {
                bounds: boundsOf({ x: left, y: top, width: right - left, height: bottom - top, top, right, bottom, left }),
            }),
        };
    }

    const lineElements = findCssLines();
    for (const text of textElements) {
        const textElement = document.querySelector(text.locator);
        for (const line of lineElements) {
            const visibleInk = visibleInkOf(text);
            if (line.element.contains(textElement) || textElement.contains(line.element) || !visibleInk || !intersection(visibleInk, line.bounds)) {
                continue;
            }
            const inspection = inspectLineGlyphPixels(line, textElement, text.clipBounds);
            if (inspection.glyphPixelCount > paintedPixelTolerance) {
                findings.push({
                    id: `finding-${findings.length + 1}`,
                    type: 'text-line-intersection',
                    elementIds: [text.id, line.id],
                    bounds: inspection.bounds,
                    glyphPixelCount: inspection.glyphPixelCount,
                });
            }
        }
    }

    // Opaque boxes: a CSS background color or `url()` background image, or a decorative `<img>` such as a `_bgr` image, which
    // is no icon, so no contact finding covers it. Content images and SVGs are handled above.
    function findOpaqueBoxes() {
        const boxes = [];
        for (const element of document.querySelectorAll('body *')) {
            if (element.closest('svg')) {
                continue;
            }
            if (element instanceof HTMLImageElement) {
                const loaded = element.complete && element.naturalWidth;
                if (isDecorativeImage(element) && loaded && isFullyOpaque(element) && isVisible(element)) {
                    const rect = element.getBoundingClientRect();
                    const clip = clipRectOf(element, { includeSelf: false });
                    const paintedBounds = clip ? intersection(rect, clip) : boundsOf(rect);
                    if (paintedBounds) {
                        boxes.push({ element, kind: 'image', url: element.getAttribute('src'), paintedBounds });
                    }
                }
                continue;
            }
            const style = globalThis.getComputedStyle(element);
            const url = backgroundImageUrl(style);
            const kind = isOpaqueColor(style.backgroundColor) ? 'background-color' : url ? 'background-image' : undefined;
            if (!kind || !isFullyOpaque(element) || !isVisible(element)) {
                continue;
            }
            const rect = element.getBoundingClientRect();
            const clip = clipRectOf(element, { includeSelf: false });
            const paintedBounds = clip ? intersection(rect, clip) : boundsOf(rect);
            if (paintedBounds) {
                boxes.push({ element, kind, url, paintedBounds });
            }
        }
        return boxes;
    }

    // Paint order of two elements is fixed, so it is read where the text's line boxes overlap the box.
    function paintsAbove(box, textElement) {
        for (const rect of textRectangles(textElement)) {
            const overlap = intersection(rect, box.paintedBounds);
            if (!overlap) {
                continue;
            }
            const stack = document.elementsFromPoint((overlap.left + overlap.right) / 2, (overlap.top + overlap.bottom) / 2);
            const boxIndex = stack.indexOf(box.element);
            const textIndex = stack.findIndex((candidate) => candidate === textElement || textElement.contains(candidate));
            if (boxIndex >= 0 && textIndex >= 0) {
                return boxIndex < textIndex;
            }
        }
        // Unknown paint order, for example with pointer-events: none, never reports.
        return false;
    }

    function inspectCoveredGlyphPixels(box, textElement, region) {
        const width = Math.max(1, Math.ceil(region.right - region.left));
        const height = Math.max(1, Math.ceil(region.bottom - region.top));
        const textPixels = renderTextLinePixels(textElement, region, width, height);
        let hiddenGlyphPixelCount = 0;
        let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
        for (let row = 0; textPixels && row < height; row += 1) {
            for (let column = 0; column < width; column += 1) {
                if (textPixels[(row * width + column) * 4 + 3] === 0) {
                    continue;
                }
                const x = region.left + column + 0.5;
                const y = region.top + row + 0.5;
                const alpha = {
                    'background-color': () => 255,
                    'background-image': () => readCssBackgroundAlpha(box.element, x, y),
                    image: () => readImageAlpha(box.element, x, y) ?? 0,
                }[box.kind];
                const hidden = x < region.right && y < region.bottom && alpha() >= hidingAlphaThreshold;
                if (hidden) {
                    hiddenGlyphPixelCount += 1;
                    [left, top] = [Math.min(left, x - 0.5), Math.min(top, y - 0.5)];
                    [right, bottom] = [Math.max(right, x + 0.5), Math.max(bottom, y + 0.5)];
                }
            }
        }
        return {
            hiddenGlyphPixelCount,
            ...(hiddenGlyphPixelCount > 0 && {
                bounds: boundsOf({ x: left, y: top, width: right - left, height: bottom - top, top, right, bottom, left }),
            }),
        };
    }

    // A popup such as please-auth is a separate component that hides the screen behind it on purpose; a decorative image covers
    // text only within one screen, where the nearest component holding both is below the panel and app containers.
    function isOnSameScreen(image, textElement) {
        let common = image.parentElement;
        while (common && !common.contains(textElement)) {
            common = common.parentElement;
        }
        for (let element = common; element; element = element.parentElement) {
            if (element.localName.includes('-')) {
                return !['app-root', 'app-panel'].includes(element.localName);
            }
        }
        return false;
    }

    // A modal such as app-display-message dims the whole screen with a translucent backdrop and draws its panel as a CSS box;
    // like an image popup, that panel hides the screen behind it on purpose.
    function isInModalBackdrop(element) {
        for (let ancestor = element; ancestor; ancestor = ancestor.parentElement) {
            const rect = ancestor.getBoundingClientRect();
            const alpha = colorAlpha(globalThis.getComputedStyle(ancestor).backgroundColor);
            if (
                rect.left <= 0 &&
                rect.top <= 0 &&
                rect.right >= globalThis.innerWidth &&
                rect.bottom >= globalThis.innerHeight &&
                alpha > 0 &&
                alpha < 1
            ) {
                return true;
            }
        }
        return false;
    }

    const boxElements = [];
    const opaqueBoxes = findOpaqueBoxes();
    for (const text of textElements) {
        const textElement = document.querySelector(text.locator);
        const visibleInk = visibleInkOf(text);
        if (!visibleInk) {
            continue;
        }
        for (const box of opaqueBoxes) {
            // Glyphs outside the text's box are already part of a text-overflow finding.
            const inkInBox = box.kind === 'image' ? intersection(visibleInk, text.boxBounds) : visibleInk;
            const region = inkInBox && intersection(inkInBox, box.paintedBounds);
            if (
                !region ||
                box.element.contains(textElement) ||
                textElement.contains(box.element) ||
                ((box.kind === 'image' || isInModalBackdrop(box.element)) && !isOnSameScreen(box.element, textElement)) ||
                !paintsAbove(box, textElement)
            ) {
                continue;
            }
            const inspection = inspectCoveredGlyphPixels(box, textElement, region);
            if (inspection.hiddenGlyphPixelCount <= paintedPixelTolerance) {
                continue;
            }
            const locator = createLocator(box.element);
            let boxElement = boxElements.find((element) => element.locator === locator);
            if (!boxElement) {
                boxElement = {
                    id: `box-${boxElements.length + 1}`,
                    type: 'box',
                    kind: box.kind,
                    name: box.element.localName + [...box.element.classList].map((name) => `.${name}`).join(''),
                    locator,
                    ...(box.url && { source: box.url }),
                    bounds: box.paintedBounds,
                };
                boxElements.push(boxElement);
            }
            findings.push({
                id: `finding-${findings.length + 1}`,
                type: 'text-covered',
                elementIds: [text.id, boxElement.id],
                bounds: inspection.bounds,
                hiddenGlyphPixelCount: inspection.hiddenGlyphPixelCount,
            });
        }
    }

    const screenPixels = options.screenshot && (await readScreenshotPixels(options.screenshot));
    const textlessPixels = options.textlessScreenshot && (await readScreenshotPixels(options.textlessScreenshot));
    const glyphCanvas = document.createElement('canvas');
    for (const text of screenPixels && textlessPixels ? textElements : []) {
        // Text on image pixels of its own color is already a `text-icon-intersection` of the same text.
        const imageContacts = findings
            .filter(({ type, elementIds }) => type === 'text-icon-intersection' && elementIds[0] === text.id)
            .map(({ bounds }) => bounds);
        const inspection = inspectInvisibleGlyphs(text, screenPixels, textlessPixels, glyphCanvas, imageContacts);
        if (inspection?.invisibleGlyphPixelCount > paintedPixelTolerance) {
            findings.push({
                id: `finding-${findings.length + 1}`,
                type: 'text-invisible',
                elementIds: [text.id],
                bounds: inspection.bounds,
                textColor: inspection.textColor,
                invisibleGlyphPixelCount: inspection.invisibleGlyphPixelCount,
                glyphPixelCount: inspection.glyphPixelCount,
            });
        }
    }

    async function readScreenshotPixels(source) {
        const image = new Image();
        image.src = source;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext('2d', { willReadFrequently: true });
        context.drawImage(image, 0, 0);
        return { width: canvas.width, height: canvas.height, data: context.getImageData(0, 0, canvas.width, canvas.height).data };
    }

    function characterBoxes(element, style) {
        const boxes = [];
        const range = document.createRange();
        let previous = ' ';
        for (const node of element.childNodes) {
            if (node.nodeType !== Node.TEXT_NODE) {
                continue;
            }
            let offset = 0;
            for (const character of node.textContent) {
                const end = offset + character.length;
                if (character.trim()) {
                    const shown =
                        style.textTransform === 'capitalize'
                            ? /\p{L}/u.test(previous)
                                ? character
                                : character.toLocaleUpperCase()
                            : transformedText(character, style);
                    range.setStart(node, offset);
                    range.setEnd(node, end);
                    for (const rect of range.getClientRects()) {
                        if (rect.width > 0 && rect.height > 0) {
                            boxes.push({ character: shown, rect });
                        }
                    }
                }
                previous = character;
                offset = end;
            }
        }
        return boxes;
    }

    // Text drawn in its background's color (M31, M46). The capture is taken a second time with every text transparent;
    // each character is rasterized at its own DOM box, and a glyph pixel counts when the screen shows the text color there
    // and removing the text changes nothing within 1 px, so the background itself has the text color. Glyph pixels of
    // another color (covered, dimmed, or anti-aliased), pixels under another painted element, and pixels in an image
    // contact already reported for the text are skipped.
    function inspectInvisibleGlyphs(text, screen, textless, canvas, imageContacts) {
        const glyphAlphaThreshold = 192;
        const colorTolerance = 40;
        const changeTolerance = 32;
        const padding = 4;
        const textElement = document.querySelector(text.locator);
        if (!textElement) {
            return undefined;
        }
        const style = globalThis.getComputedStyle(textElement);
        const color = parseColor(style.color);
        // Transparent or background-clipped text paints nothing that the transparent capture could remove.
        if (!color || color.alpha === 0 || parseColor(style.webkitTextFillColor)?.alpha === 0 || style.backgroundClip === 'text') {
            return undefined;
        }
        const viewport = { left: 0, top: 0, right: Math.min(screen.width, textless.width), bottom: Math.min(screen.height, textless.height) };
        const visible = text.clipBounds ? intersection(viewport, text.clipBounds) : viewport;
        if (!visible) {
            return undefined;
        }
        const isTextColored = (x, y) => {
            const index = (y * screen.width + x) * 4;
            return (
                Math.abs(screen.data[index] - color.red) <= colorTolerance &&
                Math.abs(screen.data[index + 1] - color.green) <= colorTolerance &&
                Math.abs(screen.data[index + 2] - color.blue) <= colorTolerance
            );
        };
        const changesNear = (x, y) => {
            for (let ny = Math.max(0, y - 1); ny <= Math.min(viewport.bottom - 1, y + 1); ny += 1) {
                for (let nx = Math.max(0, x - 1); nx <= Math.min(viewport.right - 1, x + 1); nx += 1) {
                    const index = (ny * screen.width + nx) * 4;
                    const textlessIndex = (ny * textless.width + nx) * 4;
                    for (let channel = 0; channel < 3; channel += 1) {
                        if (Math.abs(screen.data[index + channel] - textless.data[textlessIndex + channel]) > changeTolerance) {
                            return true;
                        }
                    }
                }
            }
            return false;
        };
        const paintedAbove = new Map();
        const isUnderPaintAt = (x, y) => {
            const key = `${x >> 2},${y >> 2}`;
            if (!paintedAbove.has(key)) {
                paintedAbove.set(key, isUnderOtherPaint(textElement, x + 0.5, y + 0.5));
            }
            return paintedAbove.get(key);
        };
        const context = canvas.getContext('2d', { willReadFrequently: true });
        let glyphPixelCount = 0;
        let invisibleGlyphPixelCount = 0;
        let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
        for (const { character, rect } of characterBoxes(textElement, style)) {
            const originX = Math.floor(rect.left) - padding;
            const originY = Math.floor(rect.top) - padding;
            const width = Math.ceil(rect.right) + padding - originX;
            const height = Math.ceil(rect.bottom) + padding - originY;
            if (width > canvas.width || height > canvas.height) {
                [canvas.width, canvas.height] = [Math.max(width, canvas.width), Math.max(height, canvas.height)];
            }
            context.clearRect(0, 0, canvas.width, canvas.height);
            context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
            context.fillStyle = '#000';
            const metrics = context.measureText(character);
            context.fillText(character, rect.left - originX, inkTopIn(rect, metrics) + metrics.actualBoundingBoxAscent - originY);
            const mask = context.getImageData(0, 0, width, height).data;
            for (let row = 0; row < height; row += 1) {
                const y = originY + row;
                if (y < visible.top || y >= visible.bottom) {
                    continue;
                }
                for (let column = 0; column < width; column += 1) {
                    const x = originX + column;
                    if (x < visible.left || x >= visible.right || mask[(row * width + column) * 4 + 3] < glyphAlphaThreshold) {
                        continue;
                    }
                    glyphPixelCount += 1;
                    const onReportedImage = imageContacts.some(
                        (contact) => x + 0.5 >= contact.left && x + 0.5 <= contact.right && y + 0.5 >= contact.top && y + 0.5 <= contact.bottom
                    );
                    if (onReportedImage || !isTextColored(x, y) || changesNear(x, y) || isUnderPaintAt(x, y)) {
                        continue;
                    }
                    invisibleGlyphPixelCount += 1;
                    [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x + 1), Math.max(bottom, y + 1)];
                }
            }
        }
        return {
            textColor: `rgb(${color.red}, ${color.green}, ${color.blue})`,
            glyphPixelCount,
            invisibleGlyphPixelCount,
            ...(invisibleGlyphPixelCount > 0 && {
                bounds: boundsOf({ x: left, y: top, width: right - left, height: bottom - top, top, right, bottom, left }),
            }),
        };
    }

    // Anything painted between the point and the text: an image, canvas, or video, or an element with a background.
    // Text that the hit test does not reach at the point, such as ink spilled outside its line boxes, counts as covered.
    function isUnderOtherPaint(textElement, x, y) {
        for (const candidate of document.elementsFromPoint(x, y)) {
            if (candidate === textElement || candidate.contains(textElement)) {
                return false;
            }
            if (textElement.contains(candidate)) {
                continue;
            }
            const style = globalThis.getComputedStyle(candidate);
            if (
                candidate instanceof HTMLImageElement ||
                candidate instanceof HTMLCanvasElement ||
                candidate instanceof HTMLVideoElement ||
                candidate instanceof SVGSVGElement ||
                colorAlpha(style.backgroundColor) > 0 ||
                style.backgroundImage !== 'none'
            ) {
                return true;
            }
        }
        return true;
    }

    function parseColor(value) {
        const channels = value?.match(/^rgba?\(([^)]+)\)$/)?.[1].split(/[\s,/]+/).filter(Boolean).map(Number);
        if (!channels || channels.length < 3 || channels.some(Number.isNaN)) {
            return undefined;
        }
        return { red: channels[0], green: channels[1], blue: channels[2], alpha: channels[3] ?? 1 };
    }

    return {
        elements: [
            ...textElements,
            ...iconElements,
            ...coverElements,
            ...lineElements.map(({ element, ...line }) => line),
            ...boxElements,
            ...canvasTextElements,
        ],
        findings,
        ignoredFindings,
    };
}

// Runs in the browser. Makes every text transparent for the second capture of `text-invisible`, or restores it.
export function setTextHidden(hidden) {
    document.getElementById('panel-layout-check-hide-text')?.remove();
    if (!hidden) {
        return;
    }
    const style = document.createElement('style');
    style.id = 'panel-layout-check-hide-text';
    style.textContent = `* {
        color: transparent !important;
        -webkit-text-fill-color: transparent !important;
        -webkit-text-stroke-color: transparent !important;
        text-shadow: none !important;
        caret-color: transparent !important;
        transition: none !important;
    }
    text, tspan { fill: transparent !important; stroke: transparent !important; }`;
    document.head.append(style);
}

export function drawLayoutAnnotations(findings) {
    const minimumAnnotationSize = 12;
    const overlay = document.createElement('div');
    overlay.id = 'panel-layout-check-annotations';
    Object.assign(overlay.style, {
        position: 'fixed',
        inset: '0',
        zIndex: '2147483647',
        pointerEvents: 'none',
    });

    for (const [index, finding] of findings.entries()) {
        const width = Math.max(minimumAnnotationSize, finding.bounds.width);
        const height = Math.max(minimumAnnotationSize, finding.bounds.height);
        const left = Math.max(0, Math.min(globalThis.innerWidth - width, finding.bounds.left - (width - finding.bounds.width) / 2));
        const top = Math.max(0, Math.min(globalThis.innerHeight - height, finding.bounds.top - (height - finding.bounds.height) / 2));
        const rectangle = document.createElement('div');
        Object.assign(rectangle.style, {
            position: 'absolute',
            boxSizing: 'border-box',
            left: `${left}px`,
            top: `${top}px`,
            width: `${width}px`,
            height: `${height}px`,
            border: '3px solid #e0002a',
            background: 'rgba(255, 230, 0, 0.2)',
        });

        const label = document.createElement('div');
        label.textContent = `${index + 1}: ${finding.type}`;
        Object.assign(label.style, {
            position: 'absolute',
            left: `${left}px`,
            top: `${Math.max(0, top - 20)}px`,
            padding: '2px 4px',
            color: '#fff',
            background: '#e0002a',
            font: '12px sans-serif',
            whiteSpace: 'nowrap',
        });
        overlay.append(rectangle, label);
    }

    document.body.append(overlay);
}
