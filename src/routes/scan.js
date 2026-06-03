const express = require('express');
const { getDb } = require('../db/init');
const { verifyQRHmac } = require('../lib/qr');

const router = express.Router();

/**
 * GET /v/:guestId/:hmac
 * Point d'entrée du scan QR.
 * Peut être ouvert depuis le téléphone de l'admin ou depuis une interface dédiée.
 * Étape 4 implémentera la logique complète — ceci est le stub sécurisé.
 */
router.get('/:guestId/:hmac', (req, res) => {
  const { guestId, hmac } = req.params;
  const db = getDb();

  const guestIdInt = parseInt(guestId, 10);
  if (isNaN(guestIdInt)) {
    return _recordAndRespond(db, null, req.originalUrl, 'invalid_signature', res);
  }

  const guest = db.prepare('SELECT * FROM guests WHERE id = ?').get(guestIdInt);
  if (!guest) {
    return _recordAndRespond(db, null, req.originalUrl, 'not_found', res);
  }

  const valid = verifyQRHmac(guest.id, guest.registered_at, hmac);
  if (!valid) {
    return _recordAndRespond(db, guest.id, req.originalUrl, 'invalid_signature', res);
  }

  if (guest.status === 'validated') {
    _recordAndRespond(db, guest.id, req.originalUrl, 'already_used', res);
    return res.render('scan_result', { result: 'already_used', guest });
  }

  db.prepare("UPDATE guests SET status = 'validated' WHERE id = ?").run(guest.id);
  _recordAndRespond(db, guest.id, req.originalUrl, 'valid', res);
  res.render('scan_result', { result: 'valid', guest });
});

function _recordAndRespond(db, guestId, rawPayload, result, res) {
  db.prepare(
    'INSERT INTO scans (guest_id, raw_payload, result) VALUES (?, ?, ?)'
  ).run(guestId ?? null, rawPayload, result);

  if (result === 'invalid_signature' || result === 'not_found') {
    res.status(403).render('scan_result', { result, guest: null });
  }
}

module.exports = router;
