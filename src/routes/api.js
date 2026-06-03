const express = require('express');
const { requireAdmin } = require('../middleware/auth');
const { getDb } = require('../db/init');
const { verifyQRHmac } = require('../lib/qr');

const router = express.Router();
router.use(requireAdmin);

/**
 * POST /api/scan/:guestId/:hmac
 * Valide un QR code scanné par l'interface jour J.
 * Retourne toujours du JSON.
 */
router.post('/scan/:guestId/:hmac', (req, res) => {
  const guestId = parseInt(req.params.guestId, 10);
  const { hmac }  = req.params;
  const db        = getDb();
  const raw       = req.headers['x-scan-raw'] || req.params.guestId;

  if (isNaN(guestId)) {
    _record(db, null, raw, 'invalid_signature');
    return res.json({ result: 'invalid_signature', guest: null });
  }

  const guest = db.prepare('SELECT * FROM guests WHERE id = ?').get(guestId);

  if (!guest) {
    _record(db, null, raw, 'not_found');
    return res.json({ result: 'not_found', guest: null });
  }

  if (!verifyQRHmac(guest.id, guest.registered_at, hmac)) {
    _record(db, guest.id, raw, 'invalid_signature');
    return res.json({ result: 'invalid_signature', guest: null });
  }

  if (guest.status === 'validated') {
    _record(db, guest.id, raw, 'already_used');
    return res.json({ result: 'already_used', guest: _pub(guest) });
  }

  db.prepare("UPDATE guests SET status = 'validated' WHERE id = ?").run(guest.id);
  _record(db, guest.id, raw, 'valid');
  return res.json({ result: 'valid', guest: _pub(guest) });
});

function _record(db, guestId, rawPayload, result) {
  db.prepare('INSERT INTO scans (guest_id, raw_payload, result) VALUES (?, ?, ?)')
    .run(guestId ?? null, rawPayload, result);
}

function _pub(g) {
  return {
    civility:    g.civility,
    first_name:  g.first_name,
    last_name:   g.last_name,
    family_side: g.family_side,
  };
}

module.exports = router;
