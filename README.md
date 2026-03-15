# 2FA Authenticator

A secure, offline-first Chrome Extension for managing Two-Factor Authentication (2FA) codes directly in your browser without needing a phone.

## Features
- **Secure by Design**: Encrypts your 2FA secrets locally using AES-GCM and PBKDF2. No data ever leaves your device.
- **PIN Protected**: Lock your codes behind a 4-8 digit numeric PIN.
- **QR Code Scanning**: Scan QR codes directly from the active tab or upload an image.
- **Export/Import**: Backup your accounts easily. Supports encrypted backups.
- **Quick Copy**: One-click code copying.

## Installation (Developer Mode)
Since this extension is not currently available on the Chrome Web Store, you can install it manually:

1. Clone or download this repository.
2. Open Chrome and navigate to `chrome://extensions/`.
3. Enable **Developer mode** in the top right corner.
4. Click **Load unpacked** and select the folder containing this repository.
5. Click the extension icon in your browser toolbar to get started!

## Libraries Used
- [jsQR](https://github.com/cozmo/jsQR) - For decoding QR codes.
- [jsOTP](https://github.com/jiangts/JS-OTP) - For generating TOTP codes.

## License
MIT License.
