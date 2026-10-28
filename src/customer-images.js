// Placeholder customer images for playlist image positions. Panel-ui dev builds load an image from its `cloudUrl`;
// screenshot.js answers requests for these URLs with a generated SVG, so no file server or image file is needed.

export const CUSTOMER_IMAGE_ORIGIN = 'https://customer-images.invalid';

// Image positions panel-ui reads (`Playlist` in charger-services playlist.ts).
export const CUSTOMER_IMAGE_POSITIONS = [
    'readyImage',
    'readyImageFreeMode',
    'authorizationImage',
    'authToStopImage',
    'connectCableImage',
    'infoScreenImage',
    'screensaver',
    'pricingImage',
    'appImage',
];

const SIZE_PATTERN = /^([1-9]\d{0,3})x([1-9]\d{0,3})$/;

export function parseCustomerImageSize(size) {
    const match = SIZE_PATTERN.exec(size ?? '');
    return match ? { width: Number(match[1]), height: Number(match[2]) } : undefined;
}

export function customerImageUrl(position, size) {
    return `${CUSTOMER_IMAGE_ORIGIN}/${position}-${size}.svg`;
}

export function customerImagePlaylistItems(customerImages = {}) {
    return Object.fromEntries(
        Object.entries(customerImages).map(([position, size]) => [
            position,
            {
                type: 'image',
                url: `customer_images/${position}-${size}.svg`,
                cloudUrl: customerImageUrl(position, size),
            },
        ])
    );
}

// Returns the placeholder for a customer image URL, or undefined for any other URL.
export function customerImageResponse(url) {
    const prefix = `${CUSTOMER_IMAGE_ORIGIN}/`;
    if (!url.startsWith(prefix)) {
        return undefined;
    }
    const match = /^([A-Za-z]+)-(\d+x\d+)\.svg$/.exec(url.slice(prefix.length).split(/[?#]/)[0]);
    const size = parseCustomerImageSize(match?.[2]);
    if (!size || !CUSTOMER_IMAGE_POSITIONS.includes(match[1])) {
        return { status: 404, contentType: 'text/plain', body: 'unknown customer image' };
    }
    return { status: 200, contentType: 'image/svg+xml', body: placeholderSvg(match[1], size) };
}

// Fully opaque, so any text drawn over it is reported: the worst case of an operator image that fills its size.
export function placeholderSvg(position, { width, height }) {
    const fontSize = Math.max(8, Math.min(24, Math.floor(width / (position.length * 0.62))));
    return [
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
        `<rect width="${width}" height="${height}" fill="#8fa3b8"/>`,
        `<path d="M0 0L${width} ${height}M${width} 0L0 ${height}" stroke="#5d7189" stroke-width="2"/>`,
        `<rect x="1" y="1" width="${width - 2}" height="${height - 2}" fill="none" stroke="#2f3e4e" stroke-width="2"/>`,
        `<g font-family="sans-serif" font-size="${fontSize}" text-anchor="middle" fill="#10202f">`,
        `<text x="${width / 2}" y="${height / 2 - fontSize * 0.2}">${position}</text>`,
        `<text x="${width / 2}" y="${height / 2 + fontSize}">${width}x${height}</text>`,
        '</g>',
        '</svg>',
    ].join('');
}
