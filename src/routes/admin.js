const express = require('express');
const { requireAdmin } = require('../middleware/auth');
const { getDb, getSettings } = require('../db/init');
const config = require('../config');

const router = express.Router();
router.use(requireAdmin);

router.get('/scan', (req, res) => {
  res.render('admin/scan', { admin: req.session.adminUsername });
});

router.get('/settings', (req, res) => {
  const db = getDb();
  res.render('admin/settings', {
    admin: req.session.adminUsername,
    settings: getSettings(db),
    saved: req.query.saved === '1',
  });
});

router.post('/settings', (req, res) => {
  const db = getDb();
  const upsert = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  db.transaction(() => {
    upsert.run('groom_name', (req.body.groom_name || '').trim());
    upsert.run('bride_name',  (req.body.bride_name  || '').trim());
  })();
  res.redirect('/admin/settings?saved=1');
});

router.get('/', (req, res) => {
  const db = getDb();

  const counts = db.prepare(`
    SELECT
      COUNT(*)                                          AS total,
      SUM(CASE WHEN approved =  1 THEN 1 ELSE 0 END)  AS approved,
      SUM(CASE WHEN approved =  0 THEN 1 ELSE 0 END)  AS pending,
      SUM(CASE WHEN approved = -1 THEN 1 ELSE 0 END)  AS rejected,
      SUM(CASE WHEN status = 'validated' THEN 1 ELSE 0 END) AS validated
    FROM guests
  `).get();

  res.render('dashboard', {
    admin: req.session.adminUsername,
    inscriptionUrl: `${config.APP_BASE_URL}/inscription`,
    stats: counts,
  });
});

module.exports = router;
