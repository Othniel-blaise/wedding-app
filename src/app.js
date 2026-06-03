const express = require('express');
const session = require('express-session');
const path = require('path');
const config = require('./config');
const { getDb } = require('./db/init');

const authRoutes        = require('./routes/auth');
const adminRoutes       = require('./routes/admin');
const guestsRoutes      = require('./routes/guests');
const inscriptionRoutes = require('./routes/inscription');
const apiRoutes         = require('./routes/api');
const scanRoutes        = require('./routes/scan');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use(session({
  secret: config.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    secure: config.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 8 * 60 * 60 * 1000,
  },
}));

app.get('/', (req, res) => res.redirect('/admin'));
app.use('/', authRoutes);
app.use('/admin', adminRoutes);
app.use('/admin/guests', guestsRoutes);
app.use('/api', apiRoutes);
app.use('/inscription', inscriptionRoutes);
app.use('/v', scanRoutes);

app.use((req, res) => res.status(404).render('error', { code: 404, message: 'Page introuvable' }));

app.use((err, req, res, _next) => {
  console.error('[Error]', err);
  res.status(500).render('error', { code: 500, message: 'Erreur serveur interne' });
});

getDb();

app.listen(config.PORT, () => {
  console.log(`[Server] http://localhost:${config.PORT}  (${config.NODE_ENV})`);
  console.log(`[Inscription] http://localhost:${config.PORT}/inscription`);
});

module.exports = app;
