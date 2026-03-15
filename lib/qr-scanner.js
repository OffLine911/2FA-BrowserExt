/**
 * Minimal QR Code decoder for TOTP QR images.
 * Uses jsQR library (bundled below) for decoding.
 */

const QRScanner = (() => {
  /**
   * Decode a QR code from an image file.
   * @param {File} file - Image file
   * @returns {Promise<string>} Decoded text content
   */
  async function decodeFromFile(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code) {
          resolve(code.data);
        } else {
          reject(new Error('No QR code found in the image'));
        }
      };
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = URL.createObjectURL(file);
    });
  }

  /**
   * Parse an otpauth:// URI.
   * @param {string} uri - otpauth://totp/... URI
   * @returns {{ issuer: string, account: string, secret: string, period: number, digits: number }}
   */
  function parseOtpauthURI(uri) {
    if (!uri.startsWith('otpauth://totp/')) {
      throw new Error('Not a valid TOTP QR code');
    }
    const url = new URL(uri);
    const params = url.searchParams;
    const secret = params.get('secret');
    if (!secret) {
      throw new Error('QR code does not contain a secret key');
    }

    // Label: issuer:account or just account
    let label = decodeURIComponent(url.pathname.replace(/^\/\/totp\//, ''));
    let issuer = params.get('issuer') || '';
    let account = '';

    if (label.includes(':')) {
      const parts = label.split(':');
      issuer = issuer || parts[0].trim();
      account = parts.slice(1).join(':').trim();
    } else {
      account = label.trim();
    }

    return {
      issuer: issuer || 'Unknown',
      account,
      secret: secret.replace(/\s/g, '').toUpperCase(),
      period: parseInt(params.get('period') || '30', 10),
      digits: parseInt(params.get('digits') || '6', 10),
    };
  }

  return { decodeFromFile, parseOtpauthURI };
})();
