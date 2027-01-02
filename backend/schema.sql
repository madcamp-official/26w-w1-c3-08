CREATE TABLE IF NOT EXISTS guests (
  id TEXT PRIMARY KEY
);

ALTER TABLE guests
  ADD COLUMN IF NOT EXISTS nickname TEXT CHECK (char_length(btrim(nickname)) BETWEEN 1 AND 24),
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;
ALTER TABLE guests ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN last_seen_at SET DEFAULT now();

-- Closed USD-M one-minute candles. Overlapping imports share the same rows.
CREATE TABLE IF NOT EXISTS binance_candles (
  symbol TEXT NOT NULL,
  open_ms BIGINT NOT NULL CHECK (open_ms % 60000 = 0),
  open NUMERIC NOT NULL, high NUMERIC NOT NULL, low NUMERIC NOT NULL, close NUMERIC NOT NULL,
  volume NUMERIC NOT NULL CHECK (volume >= 0),
  mark_open NUMERIC NOT NULL, mark_high NUMERIC NOT NULL, mark_low NUMERIC NOT NULL, mark_close NUMERIC NOT NULL,
  PRIMARY KEY (symbol, open_ms),
  CHECK (low > 0 AND low <= least(open, close) AND high >= greatest(open, close)),
  CHECK (mark_low > 0 AND mark_low <= least(mark_open, mark_close) AND mark_high >= greatest(mark_open, mark_close))
);

CREATE TABLE IF NOT EXISTS market_windows (
  symbol TEXT NOT NULL,
  start_ms BIGINT NOT NULL,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (symbol, start_ms),
  FOREIGN KEY (symbol, start_ms) REFERENCES binance_candles(symbol, open_ms)
);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  guest_id TEXT NOT NULL REFERENCES guests(id),
  status TEXT NOT NULL CHECK (status IN ('RUNNING', 'PAUSED', 'ENDED')),
  snapshot JSONB NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS one_active_session
  ON sessions(guest_id) WHERE status <> 'ENDED';

ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS sequence BIGINT GENERATED ALWAYS AS IDENTITY,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS symbol TEXT GENERATED ALWAYS AS (snapshot->>'symbol') STORED,
  ADD COLUMN IF NOT EXISTS market_start BIGINT GENERATED ALWAYS AS ((snapshot->>'marketStart')::bigint) STORED;
ALTER TABLE sessions ALTER COLUMN created_at SET DEFAULT now(),
  ALTER COLUMN updated_at SET DEFAULT now();
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid = 'sessions'::regclass AND conname = 'session_window') THEN
    ALTER TABLE sessions ADD CONSTRAINT session_window FOREIGN KEY (symbol, market_start)
      REFERENCES market_windows(symbol, start_ms);
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS session_history ON sessions(guest_id, sequence);

CREATE TABLE IF NOT EXISTS orders (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(id),
  status TEXT NOT NULL CHECK (status IN ('OPEN', 'FILLED', 'CANCELLED')),
  details JSONB NOT NULL,
  sequence BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE
);
CREATE INDEX IF NOT EXISTS orders_by_session ON orders(session_id, status, sequence);
CREATE INDEX IF NOT EXISTS order_history ON orders(session_id, sequence);

CREATE TABLE IF NOT EXISTS trades (
  order_id TEXT PRIMARY KEY REFERENCES orders(id),
  session_id TEXT NOT NULL REFERENCES sessions(id),
  details JSONB NOT NULL
);
ALTER TABLE trades ADD COLUMN IF NOT EXISTS sequence BIGINT GENERATED ALWAYS AS IDENTITY;
CREATE UNIQUE INDEX IF NOT EXISTS trade_history ON trades(session_id, sequence);

CREATE TABLE IF NOT EXISTS commands (
  session_id TEXT NOT NULL REFERENCES sessions(id),
  request_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  response JSONB NOT NULL,
  PRIMARY KEY (session_id, request_id)
);
