const express = require('express');
const bcrypt = require('bcryptjs');
const { getDb } = require('../db/init');

const router = express.Router();

router.get('/login', (req, res) => {
  if (req.session.adminId) return res.redirect('/admin');
  res.render('login', { error: null });
});

router.post('/login', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.render('login', { error: 'Identifiants manquants.' });
  }

  const db = getDb();
  const admin = db.prepare('SELECT * FROM admins WHERE username = ?').get(username.trim());

  if (!admin) {
    return res.render('login', { error: 'Identifiants incorrects.' });
  }

  const ok = await bcrypt.compare(password, admin.password_hash);
  if (!ok) {
    return res.render('login', { error: 'Identifiants incorrects.' });
  }

  req.session.adminId = admin.id;
  req.session.adminUsername = admin.username;

  const returnTo = req.session.returnTo || '/admin';
  delete req.session.returnTo;
  res.redirect(returnTo);
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/login'));
});

module.exports = router;
