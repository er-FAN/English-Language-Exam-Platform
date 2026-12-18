/**
 * RFC 6238 / RFC 4226 TOTP implementation using Web Crypto HMAC-SHA1.
 * Works identically in Node.js 22+ and modern browsers with zero external dependencies.
 *
 * Security note: constant-time digit comparison prevents timing side-channels.
 */

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const DEFAULT_TOTP_STEP_SECONDS = 30;
export const DEFAULT_TOTP_DIGITS = 6;

/** Decode an RFC 4648 Base32 secret string into raw bytes. */
export function decodeBase32(input: string): Uint8Array {
  const cleaned = input.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (let i = 0; i < cleaned.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(cleaned[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(output);
}

/** Constant-time string comparison to avoid leaking code prefix matches. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

/** Generate an HOTP code for a given 64-bit integer counter using Web Crypto HMAC-SHA1. */
export async function generateHotp(
  secretBytes: Uint8Array,
  counter: number,
  digits: number = DEFAULT_TOTP_DIGITS,
): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey(
    'raw',
    secretBytes as BufferSource,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );

  const counterBuf = new Uint8Array(8);
  let remaining = Math.floor(counter);
  for (let i = 7; i >= 0; i -= 1) {
    counterBuf[i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }

  const mac = new Uint8Array(await globalThis.crypto.subtle.sign('HMAC', key, counterBuf));
  const offset = mac[mac.length - 1] & 0x0f;
  const binary =
    ((mac[offset] & 0x7f) << 24) |
    ((mac[offset + 1] & 0xff) << 16) |
    ((mac[offset + 2] & 0xff) << 8) |
    (mac[offset + 3] & 0xff);

  const otp = binary % 10 ** digits;
  return otp.toString().padStart(digits, '0');
}

/** Generate a time-based OTP code at an explicit unix timestamp in milliseconds. */
export async function generateTotp(
  base32Secret: string,
  timestampMs: number,
  stepSeconds: number = DEFAULT_TOTP_STEP_SECONDS,
  digits: number = DEFAULT_TOTP_DIGITS,
): Promise<string> {
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  return generateHotp(decodeBase32(base32Secret), counter, digits);
}

/** Verify a user-submitted TOTP token within ±`windowSteps` clock drift allowance. */
export async function verifyTotp(
  base32Secret: string,
  token: string,
  timestampMs: number,
  windowSteps: number = 1,
  stepSeconds: number = DEFAULT_TOTP_STEP_SECONDS,
): Promise<boolean> {
  const normalized = token.trim();
  if (!/^\d{6}$/.test(normalized)) return false;

  const secretBytes = decodeBase32(base32Secret);
  const currentCounter = Math.floor(timestampMs / 1000 / stepSeconds);

  for (let offset = -windowSteps; offset <= windowSteps; offset += 1) {
    const expected = await generateHotp(secretBytes, currentCounter + offset, DEFAULT_TOTP_DIGITS);
    if (safeEqual(expected, normalized)) return true;
  }
  return false;
}
