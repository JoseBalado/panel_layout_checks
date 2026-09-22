export function measureLayout() {
    const overflowTolerance = 1;
    const intersectionTolerance = 1;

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
        return true;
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

    function textInkBounds(element, bounds) {
        const style = globalThis.getComputedStyle(element);
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        context.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        const metrics = context.measureText(directText(element));
        const inkHeight = metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent;
        if (!inkHeight || inkHeight >= bounds.height) {
            return bounds;
        }

        const inkRectangles = textRectangles(element).map((rect) => {
            const top = rect.top + Math.max(0, (rect.height - inkHeight) / 2);
            return { top, bottom: top + Math.min(inkHeight, rect.height) };
        });
        const top = Math.min(...inkRectangles.map((rect) => rect.top));
        const bottom = Math.max(...inkRectangles.map((rect) => rect.bottom));
        return boundsOf({
            x: bounds.left,
            y: top,
            width: bounds.width,
            height: inkHeight,
            top,
            right: bounds.right,
            bottom,
            left: bounds.left,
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

    function contains(first, second) {
        return (
            first.left <= second.left &&
            first.top <= second.top &&
            first.right >= second.right &&
            first.bottom >= second.bottom
        );
    }

    function inspectPaintedImagePixels(element, overlap) {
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
            for (let index = 3; index < pixels.length; index += 4) {
                const pixelStart = index - 3;
                const matchesBackground =
                    background && background.every((channel, channelIndex) => channel === pixels[pixelStart + channelIndex]);
                if (pixels[index] > 0 && !matchesBackground) {
                    return { intersects: true };
                }
            }
            return { intersects: false };
        } catch {
            return { intersects: true, pixelInspection: 'unavailable' };
        }
    }

    const textElements = [...document.querySelectorAll('body *')]
        .filter((element) => directText(element) && isVisible(element))
        .map((element, index) => {
            const style = globalThis.getComputedStyle(element);
            const bounds = textBounds(element);
            return {
                id: `text-${index + 1}`,
                type: 'text',
                locator: createLocator(element),
                text: directText(element),
                bounds,
                inkBounds: bounds && textInkBounds(element, bounds),
                clientSize: { width: element.clientWidth, height: element.clientHeight },
                scrollSize: { width: element.scrollWidth, height: element.scrollHeight },
                overflow: { x: style.overflowX, y: style.overflowY },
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

    const iconElements = [...document.querySelectorAll('img, svg')]
        .filter((element) => {
            const source = element.getAttribute('src') || '';
            const isDecorative =
                element.classList.contains('background') ||
                /(?:_bgr|toolbar_|common_button|button_bottom_|name_bar|400v_|icon_power\.png$)/.test(source);
            return !isDecorative && isVisible(element);
        })
        .map((element, index) => ({
            id: `icon-${index + 1}`,
            type: 'icon',
            locator: createLocator(element),
            source: element.localName === 'img' ? element.getAttribute('src') : undefined,
            bounds: boundsOf(element.getBoundingClientRect()),
        }));

    const findings = [];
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
        const horizontal =
            text.bounds.left < 0 ||
            text.bounds.right > globalThis.innerWidth ||
            (text.overflow.x !== 'visible' && text.scrollSize.width > text.clientSize.width + overflowTolerance);
        const vertical =
            text.bounds.top < 0 ||
            text.bounds.bottom > globalThis.innerHeight ||
            (text.overflow.y !== 'visible' && text.scrollSize.height > text.clientSize.height + overflowTolerance);
        if (horizontal || vertical) {
            findings.push({
                id: `finding-${findings.length + 1}`,
                type: 'text-clipping',
                elementIds: [text.id],
                bounds: text.bounds,
                horizontal,
                vertical,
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
                contains(text.bounds, icon.bounds) ||
                contains(icon.bounds, text.bounds)
            ) {
                continue;
            }

            const overlap = intersection(text.inkBounds, icon.bounds);
            if (!overlap) {
                continue;
            }

            const inspection = inspectPaintedImagePixels(iconElement, overlap);
            if (inspection.intersects) {
                findings.push({
                    id: `finding-${findings.length + 1}`,
                    type: 'text-icon-intersection',
                    elementIds: [text.id, icon.id],
                    bounds: overlap,
                    ...(inspection.pixelInspection && { pixelInspection: inspection.pixelInspection }),
                });
            }
        }
    }

    return { elements: [...textElements, ...iconElements], findings };
}

export function drawLayoutAnnotations(findings) {
    const overlay = document.createElement('div');
    overlay.id = 'panel-layout-check-annotations';
    Object.assign(overlay.style, {
        position: 'fixed',
        inset: '0',
        zIndex: '2147483647',
        pointerEvents: 'none',
    });

    for (const [index, finding] of findings.entries()) {
        const rectangle = document.createElement('div');
        Object.assign(rectangle.style, {
            position: 'absolute',
            boxSizing: 'border-box',
            left: `${finding.bounds.left}px`,
            top: `${finding.bounds.top}px`,
            width: `${finding.bounds.width}px`,
            height: `${finding.bounds.height}px`,
            border: '3px solid #e0002a',
            background: 'rgba(255, 230, 0, 0.2)',
        });

        const label = document.createElement('div');
        label.textContent = `${index + 1}: ${finding.type}`;
        Object.assign(label.style, {
            position: 'absolute',
            left: `${finding.bounds.left}px`,
            top: `${Math.max(0, finding.bounds.top - 20)}px`,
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
