CREATE TABLE IF NOT EXISTS users (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  nickname TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS auth_sessions (
  id TEXT PRIMARY KEY,
  data JSONB NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_expiry ON auth_sessions(expires_at);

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

-- Separate from legacy guest sessions, orders, trades and commands.
CREATE TABLE IF NOT EXISTS game_sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('RUNNING','ENDED')),
  snapshot JSONB NOT NULL,
  sequence BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  symbol TEXT GENERATED ALWAYS AS (snapshot->>'symbol') STORED NOT NULL,
  market_start BIGINT GENERATED ALWAYS AS ((snapshot->>'marketStart')::bigint) STORED NOT NULL,
  FOREIGN KEY (symbol, market_start) REFERENCES market_windows(symbol, start_ms)
);
CREATE UNIQUE INDEX IF NOT EXISTS one_running_game ON game_sessions(user_id) WHERE status = 'RUNNING';
CREATE INDEX IF NOT EXISTS games_by_user ON game_sessions(user_id, sequence);

CREATE TABLE IF NOT EXISTS game_records (
  game_session_id TEXT PRIMARY KEY REFERENCES game_sessions(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  stock_symbol TEXT NOT NULL,
  profit_rate NUMERIC NOT NULL,
  played_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS best_game ON game_records(user_id, profit_rate DESC);

CREATE TABLE IF NOT EXISTS game_orders (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES game_sessions(id),
  status TEXT NOT NULL CHECK (status IN ('OPEN', 'FILLED', 'CANCELLED')),
  details JSONB NOT NULL,
  sequence BIGINT GENERATED ALWAYS AS IDENTITY UNIQUE
);
CREATE INDEX IF NOT EXISTS game_orders_by_session ON game_orders(session_id, status, sequence);
CREATE INDEX IF NOT EXISTS game_order_history ON game_orders(session_id, sequence);

CREATE TABLE IF NOT EXISTS game_trades (
  order_id TEXT PRIMARY KEY REFERENCES game_orders(id),
  session_id TEXT NOT NULL REFERENCES game_sessions(id),
  details JSONB NOT NULL
);
ALTER TABLE game_trades ADD COLUMN IF NOT EXISTS sequence BIGINT GENERATED ALWAYS AS IDENTITY;
CREATE UNIQUE INDEX IF NOT EXISTS game_trade_history ON game_trades(session_id, sequence);

CREATE TABLE IF NOT EXISTS game_commands (
  session_id TEXT NOT NULL REFERENCES game_sessions(id),
  request_id TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  response JSONB NOT NULL,
  PRIMARY KEY (session_id, request_id)
);
