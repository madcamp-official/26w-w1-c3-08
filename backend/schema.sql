PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS guests (
  id TEXT PRIMARY KEY
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  guest_id TEXT NOT NULL REFERENCES guests(id),
  status TEXT NOT NULL CHECK (status IN ('RUNNING', 'PAUSED', 'ENDED')),
  snapshot TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS one_active_session
  ON sessions(guest_id) WHERE status <> 'ENDED';

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  status TEXT NOT NULL CHECK (status IN ('OPEN', 'FILLED', 'CANCELLED')),
  details TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS orders_by_session ON orders(session_id, status);

CREATE TABLE IF NOT EXISTS trades (
  order_id TEXT PRIMARY KEY REFERENCES orders(id),
  session_id TEXT NOT NULL REFERENCES sessions(id),
  details TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS commands (
  session_id TEXT NOT NULL REFERENCES sessions(id),
  request_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  response TEXT NOT NULL,
  PRIMARY KEY (session_id, request_id)
);
