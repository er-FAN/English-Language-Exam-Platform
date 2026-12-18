import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_MEDIA_BYTES, validateMediaMagicBytes } from './mediaValidation';

test('accepts valid PNG, JPEG, and MP3 magic bytes', () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
  const mp3 = new Uint8Array([0x49, 0x44, 0x33, 0x04]);

  assert.equal(validateMediaMagicBytes(png, 1024).detectedMime, 'image/png');
  assert.equal(validateMediaMagicBytes(jpg, 1024).detectedMime, 'image/jpeg');
  assert.equal(validateMediaMagicBytes(mp3, 1024).detectedMime, 'audio/mpeg');
});

test('rejects disguised HTML/script bytes and oversized uploads', () => {
  const html = new TextEncoder().encode('<script>alert(1)</script>');
  assert.equal(validateMediaMagicBytes(html, html.length).valid, false);

  const mp3 = new Uint8Array([0x49, 0x44, 0x33, 0x04]);
  assert.equal(validateMediaMagicBytes(mp3, MAX_MEDIA_BYTES + 1).valid, false);
});
