CREATE TABLE IF NOT EXISTS users (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  nickname TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS items (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('nickname_color', 'theme')),
  value TEXT NOT NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true
);
-- Databases created before themes existed still have the narrower type check.
ALTER TABLE items DROP CONSTRAINT IF EXISTS items_type_check;
ALTER TABLE items ADD CONSTRAINT items_type_check CHECK (type IN ('nickname_color', 'theme'));
INSERT INTO items (code, name, type, value, price)
SELECT * FROM (VALUES
  ('nickname_red', '빨간 닉네임', 'nickname_color', 'red', 5),
  ('nickname_blue', '파란 닉네임', 'nickname_color', 'blue', 5),
  ('theme_garden', '에스파 윈터', 'theme', 'garden', 30),
  ('theme_galaxy', '에스파 카리나', 'theme', 'galaxy', 30)
) AS initial(code, name, type, value, price)
WHERE NOT EXISTS (SELECT 1 FROM items WHERE items.code = initial.code);

CREATE TABLE IF NOT EXISTS user_items (
  user_id INTEGER NOT NULL REFERENCES users(id),
  item_id INTEGER NOT NULL REFERENCES items(id),
  purchased_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, item_id)
);

-- Existing members receive the default 3 tokens once, when the column is added.
ALTER TABLE users ADD COLUMN IF NOT EXISTS token_balance INTEGER NOT NULL DEFAULT 3 CHECK (token_balance >= 0);
ALTER TABLE users ADD COLUMN IF NOT EXISTS nickname_item_id INTEGER REFERENCES items(id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS theme_item_id INTEGER REFERENCES items(id);
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_free_token_on DATE;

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
-- NULL for games recorded before rounds existed. Those rows stay out of the ranking.
ALTER TABLE game_records ADD COLUMN IF NOT EXISTS cleared_round INTEGER CHECK (cleared_round >= 1);
ALTER TABLE game_records ADD COLUMN IF NOT EXISTS tokens_earned INTEGER CHECK (tokens_earned >= 0);

-- One run is a series of rounds. Each round is one game_sessions row.
CREATE TABLE IF NOT EXISTS game_runs (
  id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id),
  current_session_id TEXT NOT NULL UNIQUE REFERENCES game_sessions(id),
  status TEXT NOT NULL DEFAULT 'playing' CHECK (status IN ('playing','round_cleared','cashed_out','dead')),
  round INTEGER NOT NULL DEFAULT 1 CHECK (round >= 1),
  target_rate NUMERIC NOT NULL,
  token_count INTEGER NOT NULL DEFAULT 0 CHECK (token_count >= 0),
  lost_tokens INTEGER NOT NULL DEFAULT 0 CHECK (lost_tokens >= 0),
  cleared_rate NUMERIC,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_run ON game_runs(user_id) WHERE status IN ('playing','round_cleared');
CREATE INDEX IF NOT EXISTS runs_by_user ON game_runs(user_id, id);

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
