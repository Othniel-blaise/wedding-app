-- Administrateurs (les mariés)
CREATE TABLE IF NOT EXISTS admins (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  username      TEXT    NOT NULL UNIQUE,
  password_hash TEXT    NOT NULL,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Invités (enregistrés via le formulaire public /inscription)
CREATE TABLE IF NOT EXISTS guests (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  civility        TEXT    NOT NULL CHECK(civility IN ('M.', 'Mme', 'Dr')),
  first_name      TEXT    NOT NULL,
  last_name       TEXT    NOT NULL,
  family_side     TEXT    NOT NULL CHECK(family_side IN ('marie', 'mariee')),
  whatsapp        TEXT,
  email           TEXT,
  -- hmac = HMAC-SHA256(QR_SECRET, "{id}:{registered_at}") — signé cryptographiquement
  qr_hmac         TEXT    NOT NULL,
  status          TEXT    NOT NULL DEFAULT 'registered'
                          CHECK(status IN ('registered', 'validated')),
  -- 0 = en attente, 1 = approuvé, -1 = rejeté
  approved        INTEGER NOT NULL DEFAULT 0,
  registered_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Journal des scans QR (audit complet)
CREATE TABLE IF NOT EXISTS scans (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  guest_id    INTEGER REFERENCES guests(id) ON DELETE SET NULL,
  raw_payload TEXT,
  result      TEXT    NOT NULL
              CHECK(result IN ('valid', 'already_used', 'invalid_signature', 'not_found')),
  scanned_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Paramètres de l'application (prénoms des mariés, etc.)
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS idx_guests_status  ON guests(status);
CREATE INDEX IF NOT EXISTS idx_scans_guest_id ON scans(guest_id);
