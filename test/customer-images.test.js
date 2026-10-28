import assert from 'node:assert/strict';
import test from 'node:test';
import { customerImagePlaylistItems, customerImageResponse, customerImageUrl, parseCustomerImageSize } from '../src/customer-images.js';

test('parses placeholder sizes', () => {
    assert.deepEqual(parseCustomerImageSize('180x325'), { width: 180, height: 325 });
    for (const size of ['0x10', '180', '180x', 'x325', '180X325', '12345x1', undefined]) {
        assert.equal(parseCustomerImageSize(size), undefined, String(size));
    }
});

test('builds playlist image items whose cloudUrl the capture answers', () => {
    assert.deepEqual(customerImagePlaylistItems({ connectCableImage: '650x336' }), {
        connectCableImage: {
            type: 'image',
            url: 'customer_images/connectCableImage-650x336.svg',
            cloudUrl: 'https://customer-images.invalid/connectCableImage-650x336.svg',
        },
    });
    assert.deepEqual(customerImagePlaylistItems(undefined), {});
});

test('answers placeholder URLs with an opaque SVG of the requested size', () => {
    const response = customerImageResponse(customerImageUrl('readyImage', '180x325'));
    assert.equal(response.status, 200);
    assert.equal(response.contentType, 'image/svg+xml');
    assert.match(response.body, /^<svg [^>]*width="180" height="325"/);
    assert.match(response.body, /<rect width="180" height="325" fill="#8fa3b8"\/>/);
    assert.match(response.body, />readyImage</);
});

test('ignores other URLs and rejects unknown positions or sizes', () => {
    assert.equal(customerImageResponse('http://localhost:4200/assets/images/image_auth_rfid.png'), undefined);
    assert.equal(customerImageResponse('https://customer-images.invalid/promoCards-10x10.svg').status, 404);
    assert.equal(customerImageResponse('https://customer-images.invalid/readyImage-0x10.svg').status, 404);
    assert.equal(customerImageResponse('https://customer-images.invalid/readyImage-10x10.svg?x=1').status, 200);
});
