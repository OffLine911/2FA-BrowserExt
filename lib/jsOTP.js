/**
 * Minimal TOTP (RFC 6238) implementation using Web Crypto API.
 * No external dependencies.
 */

const OTP = (() => {
  // Base32 decoding (RFC 4648)
  const BASE32_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

  function base32Decode(input) {
    input = input.replace(/[\s=-]+/g, '').toUpperCase();
    const output = [];
    let buffer = 0;
    let bitsLeft = 0;

    for (const char of input) {
      const val = BASE32_CHARS.indexOf(char);
      if (val === -1) continue;
      buffer = (buffer << 5) | val;
      bitsLeft += 5;
      if (bitsLeft >= 8) {
        bitsLeft -= 8;
        output.push((buffer >> bitsLeft) & 0xff);
      }
    }
    return new Uint8Array(output);
  }

  // HMAC-SHA1 using Web Crypto
  async function hmacSHA1(keyBytes, message) {
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      keyBytes,
      { name: 'HMAC', hash: 'SHA-1' },
      false,
      ['sign']
    );
    const signature = await crypto.subtle.sign('HMAC', cryptoKey, message);
    return new Uint8Array(signature);
  }

  // Convert number to 8-byte big-endian buffer
  function intToBytes(num) {
    const bytes = new Uint8Array(8);
    for (let i = 7; i >= 0; i--) {
      bytes[i] = num & 0xff;
      num = Math.floor(num / 256);
    }
    return bytes;
  }

  // Dynamic truncation per RFC 4226
  function truncate(hmacResult, digits) {
    const offset = hmacResult[hmacResult.length - 1] & 0x0f;
    const code =
      ((hmacResult[offset] & 0x7f) << 24) |
      ((hmacResult[offset + 1] & 0xff) << 16) |
      ((hmacResult[offset + 2] & 0xff) << 8) |
      (hmacResult[offset + 3] & 0xff);
    return (code % Math.pow(10, digits)).toString().padStart(digits, '0');
  }

  /**
   * Generate a TOTP code.
   * @param {string} secret - Base32-encoded secret key
   * @param {number} [period=30] - Time step in seconds
   * @param {number} [digits=6] - Number of digits
   * @returns {Promise<string>} The OTP code
   */
  async function generateTOTP(secret, period = 30, digits = 6) {
    const keyBytes = base32Decode(secret);
    const epoch = Math.floor(Date.now() / 1000);
    const counter = Math.floor(epoch / period);
    const counterBytes = intToBytes(counter);
    const hmac = await hmacSHA1(keyBytes, counterBytes);
    return truncate(hmac, digits);
  }

  /**
   * Get seconds remaining in the current TOTP period.
   * @param {number} [period=30]
   * @returns {number}
   */
  function getSecondsRemaining(period = 30) {
    return period - (Math.floor(Date.now() / 1000) % period);
  }

  return { generateTOTP, getSecondsRemaining };
})();
