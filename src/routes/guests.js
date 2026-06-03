const express = require('express');
const { requireAdmin } = require('../middleware/auth');
const { getDb, getSettings } = require('../db/init');
const config = require('../config');

const router = express.Router();
router.use(requireAdmin);

// Helpers
function pdfToken(guest) { return guest.qr_hmac.slice(0, 16); }

function _waLink(phone, guest, settings) {
  // Le numéro est déjà en format international depuis le formulaire (ex: 2250788575161)
  const num = phone.replace(/[^0-9]/g, '');

  const pdfUrl = `${config.APP_BASE_URL}/inscription/carte/${guest.id}/${pdfToken(guest)}`;
  const couple = (settings.groom_name && settings.bride_name)
    ? `${settings.groom_name} & ${settings.bride_name}`
    : null;
  const intro = couple
    ? `Vous etes cordialement invite(e) au mariage de ${couple} !`
    : 'Votre invitation est prete.';
  const msg = [
    `Bonjour ${guest.civility} ${guest.first_name} !`,
    '',
    intro,
    '',
    'Votre carte d\'invitation personnalisee contient votre QR code unique a presenter a l\'entree le jour J.',
    '',
    `Telechargez-la ici : ${pdfUrl}`,
    '',
    'A tres bientot ! 💍',
  ].join('\n');
  return `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
}

// GET /admin/guests?filter=pending|approved|rejected|all
router.get('/', (req, res) => {
  const db = getDb();
  const filter = ['pending', 'approved', 'rejected'].includes(req.query.filter)
    ? req.query.filter
    : 'all';

  const whereMap = { pending: 'approved = 0', approved: 'approved = 1', rejected: 'approved = -1' };
  const where = whereMap[filter] ? `WHERE ${whereMap[filter]}` : '';

  const guests = db.prepare(`
    SELECT * FROM guests ${where} ORDER BY registered_at DESC
  `).all();

  const counts = db.prepare(`
    SELECT
      COUNT(*)                                    AS total,
      SUM(CASE WHEN approved =  0 THEN 1 ELSE 0 END) AS pending,
      SUM(CASE WHEN approved =  1 THEN 1 ELSE 0 END) AS approved,
      SUM(CASE WHEN approved = -1 THEN 1 ELSE 0 END) AS rejected
    FROM guests
  `).get();

  const settings = getSettings(db);

  res.render('admin/guests', {
    admin: req.session.adminUsername,
    guests,
    counts,
    filter,
    appBaseUrl: config.APP_BASE_URL,
    pdfToken,
    waLink: (phone, guest) => _waLink(phone, guest, settings),
  });
});

// POST /admin/guests/:id/approve
router.post('/:id/approve', (req, res) => {
  getDb().prepare('UPDATE guests SET approved = 1 WHERE id = ?').run(req.params.id);
  res.redirect(back(req));
});

// POST /admin/guests/:id/reject
router.post('/:id/reject', (req, res) => {
  getDb().prepare('UPDATE guests SET approved = -1 WHERE id = ?').run(req.params.id);
  res.redirect(back(req));
});

// POST /admin/guests/:id/reset  (repasser en attente)
router.post('/:id/reset', (req, res) => {
  getDb().prepare('UPDATE guests SET approved = 0 WHERE id = ?').run(req.params.id);
  res.redirect(back(req));
});

function back(req) {
  const ref = req.get('Referer') || '/admin/guests';
  return ref.startsWith(config.APP_BASE_URL) ? ref : '/admin/guests';
}

module.exports = router;
