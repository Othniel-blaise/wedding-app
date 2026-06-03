const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const config = require('../config');

let db = null;

function getDb() {
  if (db) return db;

  const dbPath = path.resolve(config.DB_PATH);
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  db.exec(schema);

  _migrate(db);
  _seedAdmin(db);
  return db;
}

function _migrate(db) {
  try {
    db.exec('ALTER TABLE guests ADD COLUMN approved INTEGER NOT NULL DEFAULT 0');
    console.log('[DB] Migration : colonne approved ajoutée');
  } catch (_) { /* colonne déjà présente */ }
}

function getSettings(db) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const s = { groom_name: '', bride_name: '', country_code: '225', photo_filename: '' };
  rows.forEach(r => { s[r.key] = r.value; });
  return s;
}

function _seedAdmin(db) {
  const existing = db.prepare('SELECT id FROM admins LIMIT 1').get();
  if (existing) return;

  if (!config.ADMIN_PASSWORD) {
    console.warn('[DB] Aucun ADMIN_PASSWORD dans .env — admin non créé. Définissez-le pour le premier démarrage.');
    return;
  }

  const hash = bcrypt.hashSync(config.ADMIN_PASSWORD, 12);
  db.prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?)').run(
    config.ADMIN_USERNAME,
    hash
  );
  console.log(`[DB] Admin créé : ${config.ADMIN_USERNAME}`);
}

module.exports = { getDb, getSettings };
