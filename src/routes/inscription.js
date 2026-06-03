const express = require('express');
const path    = require('path');
const fs      = require('fs');
const { getDb, getSettings } = require('../db/init');
const { generateQRHmac } = require('../lib/qr');
const { generateInvitationPDF } = require('../lib/pdf');
const config = require('../config');

const router = express.Router();

const CIVILITIES   = ['M.', 'Mme', 'Dr'];
const FAMILY_SIDES = ['marie', 'mariee'];

function validate(body) {
  const errors = {};
  if (!CIVILITIES.includes(body.civility))       errors.civility    = 'Civilité requise.';
  if (!body.first_name?.trim())                  errors.first_name  = 'Prénom requis.';
  if (!body.last_name?.trim())                   errors.last_name   = 'Nom requis.';
  if (!FAMILY_SIDES.includes(body.family_side))  errors.family_side = 'Côté famille requis.';
  return errors;
}

// Les 16 premiers caractères du HMAC servent de token de téléchargement.
// Empêche de deviner l'URL d'un autre invité par son ID seul.
function pdfToken(guest) {
  return guest.qr_hmac.slice(0, 16);
}

// GET /inscription/merci/:guestId
router.get('/merci/:guestId', (req, res) => {
  const db    = getDb();
  const guest = db.prepare('SELECT * FROM guests WHERE id = ?').get(parseInt(req.params.guestId, 10));
  if (!guest) return res.redirect('/inscription');
  res.render('inscription/confirm', { guest, pdfToken: pdfToken(guest) });
});

// GET /inscription/carte/:guestId/:token — téléchargement PDF sécurisé
router.get('/carte/:guestId/:token', async (req, res) => {
  const db    = getDb();
  const guest = db.prepare('SELECT * FROM guests WHERE id = ?').get(parseInt(req.params.guestId, 10));

  if (!guest || pdfToken(guest) !== req.params.token) {
    return res.status(403).render('error', { code: 403, message: 'Lien de téléchargement invalide.' });
  }

  try {
    const settings = getSettings(db);
    let photoBuffer = null;
    if (settings.photo_filename) {
      const p = path.join(path.dirname(path.resolve(config.DB_PATH)), settings.photo_filename);
      if (fs.existsSync(p)) photoBuffer = fs.readFileSync(p);
    }
    const pdf = await generateInvitationPDF(guest, settings, photoBuffer);

    const filename = `invitation-${guest.first_name}-${guest.last_name}.pdf`
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')   // supprime les accents
      .replace(/[^a-zA-Z0-9.-]/g, '-')   // caractères sûrs uniquement
      .toLowerCase();

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', pdf.length);
    res.end(pdf);
  } catch (err) {
    console.error('[PDF]', err);
    res.status(500).render('error', { code: 500, message: 'Erreur lors de la génération du PDF.' });
  }
});

// GET /inscription
router.get('/', (req, res) => {
  res.render('inscription/form', { errors: {}, data: {} });
});

// POST /inscription
router.post('/', (req, res) => {
  const errors = validate(req.body);
  if (Object.keys(errors).length > 0) {
    return res.render('inscription/form', { errors, data: req.body });
  }

  const { civility, first_name, last_name, family_side, email } = req.body;
  const db = getDb();

  // Combine indicatif pays + numéro local → format international (ex: 2250788575161)
  let whatsapp = null;
  const localRaw = (req.body.whatsapp_local || '').trim().replace(/[^0-9]/g, '');
  if (localRaw) {
    const cc = (req.body.whatsapp_cc || '225').replace(/[^0-9]/g, '');
    const local = localRaw.startsWith('0') ? localRaw.slice(1) : localRaw;
    whatsapp = cc + local;
  }

  const guestId = db.transaction(() => {
    const registered_at = new Date().toISOString().slice(0, 19).replace('T', ' ');

    const { lastInsertRowid } = db.prepare(`
      INSERT INTO guests (civility, first_name, last_name, family_side, whatsapp, email, qr_hmac, registered_at)
      VALUES (?, ?, ?, ?, ?, ?, '', ?)
    `).run(
      civility,
      first_name.trim(),
      last_name.trim(),
      family_side,
      whatsapp,
      email?.trim() || null,
      registered_at
    );

    const hmac = generateQRHmac(lastInsertRowid, registered_at);
    db.prepare('UPDATE guests SET qr_hmac = ? WHERE id = ?').run(hmac, lastInsertRowid);
    return lastInsertRowid;
  })();

  res.redirect(`/inscription/merci/${guestId}`);
});

module.exports = router;
