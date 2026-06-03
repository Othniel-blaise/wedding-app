const crypto = require('crypto');
const QRCode = require('qrcode');
const config = require('../config');

/**
 * Calcule le HMAC-SHA256 d'un invité.
 * data = "{guestId}:{registered_at}" (registered_at = valeur ISO stockée en DB)
 */
function _computeHmac(guestId, registeredAt) {
  return crypto
    .createHmac('sha256', config.QR_SECRET)
    .update(`${guestId}:${registeredAt}`)
    .digest('hex');
}

/**
 * Génère le HMAC à stocker en DB lors de l'enregistrement d'un invité.
 * À appeler une seule fois, juste avant l'INSERT.
 */
function generateQRHmac(guestId, registeredAt) {
  return _computeHmac(guestId, registeredAt);
}

/**
 * Vérifie qu'un HMAC soumis (depuis l'URL du QR) correspond bien à l'invité en DB.
 * Utilise timingSafeEqual pour éviter les timing attacks.
 * Retourne true uniquement si la signature est valide.
 */
function verifyQRHmac(guestId, registeredAt, submittedHmac) {
  try {
    const expected = Buffer.from(_computeHmac(guestId, registeredAt), 'hex');
    const received = Buffer.from(submittedHmac, 'hex');
    if (expected.length !== received.length) return false;
    return crypto.timingSafeEqual(expected, received);
  } catch {
    return false;
  }
}

/**
 * Construit l'URL encodée dans le QR code.
 * Format : {APP_BASE_URL}/v/{guestId}/{hmac}
 */
function buildQRUrl(guestId, hmac) {
  return `${config.APP_BASE_URL}/v/${guestId}/${hmac}`;
}

/**
 * Génère un QR code (Data URL PNG) prêt à afficher ou embarquer dans un PDF.
 */
async function generateQRCodeDataURL(guestId, hmac) {
  const url = buildQRUrl(guestId, hmac);
  return QRCode.toDataURL(url, {
    errorCorrectionLevel: 'H',
    margin: 2,
    width: 300,
    color: { dark: '#1a1a2e', light: '#ffffff' },
  });
}

module.exports = { generateQRHmac, verifyQRHmac, buildQRUrl, generateQRCodeDataURL };
