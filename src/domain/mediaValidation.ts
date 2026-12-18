/**
 * Server/client magic-byte media upload validator.
 * Rejects renamed executables, HTML/SVG scripts, and oversized assets.
 */

export const MAX_MEDIA_BYTES = 25 * 1024 * 1024; // 25 MB

export interface MediaValidationResult {
  readonly valid: boolean;
  readonly detectedMime: string | null;
  readonly reason: string;
}

const SIGNATURES: readonly { mime: string; check: (b: Uint8Array) => boolean }[] = [
  { mime: 'image/png', check: (b) => b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  { mime: 'image/jpeg', check: (b) => b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { mime: 'image/webp', check: (b) => b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50 },
  { mime: 'audio/ogg', check: (b) => b.length >= 4 && b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53 },
  { mime: 'audio/wav', check: (b) => b.length >= 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x41 && b[10] === 0x56 && b[11] === 0x45 },
  {
    mime: 'audio/mpeg',
    check: (b) =>
      b.length >= 3 &&
      ((b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || // ID3 tag
        (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)), // MPEG frame sync
  },
];

/** Validate media header bytes and size limit without trusting file extensions or Content-Type. */
export function validateMediaMagicBytes(
  headerBytes: Uint8Array,
  byteSize: number,
): MediaValidationResult {
  if (byteSize <= 0) {
    return { valid: false, detectedMime: null, reason: 'File is empty.' };
  }
  if (byteSize > MAX_MEDIA_BYTES) {
    return { valid: false, detectedMime: null, reason: 'Exceeds 25 MB upload limit.' };
  }
  for (const sig of SIGNATURES) {
    if (sig.check(headerBytes)) {
      return { valid: true, detectedMime: sig.mime, reason: `Verified ${sig.mime} magic bytes.` };
    }
  }
  return {
    valid: false,
    detectedMime: null,
    reason: 'Unsupported or disguised file signature (blocked for safety).',
  };
}
