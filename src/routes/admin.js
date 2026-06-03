const express = require('express');
const path    = require('path');
const fs      = require('fs');
const multer  = require('multer');
const { requireAdmin } = require('../middleware/auth');
const { getDb, getSettings } = require('../db/init');
const config = require('../config');

const router = express.Router();
router.use(requireAdmin);

// ── Multer : stockage photo dans le même dossier que la DB ──────────────────
const _photoDir = () => path.dirname(path.resolve(config.DB_PATH));

const upload = multer({
  limits: { fileSize: 8 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    cb(null, file.mimetype.startsWith('image/'));
  },
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, _photoDir()),
    filename:    (_req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
      cb(null, 'wedding-photo' + ext);
    },
  }),
});

// ── Scanner ─────────────────────────────────────────────────────────────────
router.get('/scan', (req, res) => {
  res.render('admin/scan', { admin: req.session.adminUsername });
});

// ── Photo (sert le fichier pour la prévisualisation) ─────────────────────────
router.get('/photo', (req, res) => {
  const settings = getSettings(getDb());
  if (!settings.photo_filename) return res.status(404).end();
  const p = path.join(_photoDir(), settings.photo_filename);
  if (!fs.existsSync(p)) return res.status(404).end();
  res.sendFile(p);
});

// ── Paramètres GET ───────────────────────────────────────────────────────────
router.get('/settings', (req, res) => {
  const db = getDb();
  res.render('admin/settings', {
    admin:    req.session.adminUsername,
    settings: getSettings(db),
    saved:    req.query.saved === '1',
  });
});

// ── Paramètres POST ──────────────────────────────────────────────────────────
router.post('/settings', upload.single('wedding_photo'), (req, res) => {
  const db = getDb();
  const upsert = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );

  db.transaction(() => {
    upsert.run('groom_name',   (req.body.groom_name   || '').trim());
    upsert.run('bride_name',   (req.body.bride_name   || '').trim());
    upsert.run('country_code', (req.body.country_code || '225').replace(/[^0-9]/g, ''));

    if (req.file) {
      // Supprime l'ancienne photo si le nom change (extension différente)
      const prev = getSettings(db).photo_filename;
      if (prev && prev !== req.file.filename) {
        const old = path.join(_photoDir(), prev);
        if (fs.existsSync(old)) fs.unlinkSync(old);
      }
      upsert.run('photo_filename', req.file.filename);
    }

    if (req.body.delete_photo === '1') {
      const prev = getSettings(db).photo_filename;
      if (prev) {
        const p = path.join(_photoDir(), prev);
        if (fs.existsSync(p)) fs.unlinkSync(p);
      }
      upsert.run('photo_filename', '');
    }
  })();

  res.redirect('/admin/settings?saved=1');
});

// ── Dashboard ────────────────────────────────────────────────────────────────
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
