const fs = require("node:fs");
const path = require("node:path");
const { Pool } = require("pg");
const { attachMarket, windowSize, minute } = require("./market");

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  connectionTimeoutMillis: 5000,
  allowExitOnIdle: true,
});
pool.on("error", error => console.error("PostgreSQL 연결 오류", error));

async function inTransaction(work, readOnly = false) {
  const client = await pool.connect();
  let discard;
  try {
    await client.query(readOnly ? "BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY" : "BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackError) {
      discard = rollbackError;
    }
    throw error;
  } finally {
    client.release(discard);
  }
}

function repository(client) {
  const query = (sql, values) => client.query(sql, values);
  const rows = async (sql, values) => (await query(sql, values)).rows;
  const first = async (sql, values) => (await rows(sql, values))[0];
  const snapshot = row => row?.snapshot ?? null;
  const profile = 'id AS "userId", nickname, created_at AS "createdAt", last_seen_at AS "lastSeenAt"';
  const store = {
    market: {
      latest: async symbol => (await first(
        "SELECT start_ms::float8 AS start FROM market_windows WHERE symbol = $1 ORDER BY start_ms DESC LIMIT 1",
        [symbol]))?.start ?? null,
      load: (symbol, start) => rows(`SELECT open_ms::float8 AS time, open::float8, high::float8, low::float8,
        close::float8, volume::float8, mark_close::float8 AS mark, mark_low::float8 AS "markLow",
        mark_high::float8 AS "markHigh" FROM binance_candles
        WHERE symbol = $1 AND open_ms >= $2 AND open_ms < $3 ORDER BY open_ms`,
      [symbol, start, start + windowSize * minute]),
    },
    guests: {
      profile: id => first(`SELECT ${profile} FROM guests WHERE id = $1`, [id]),
      touch: id => query("UPDATE guests SET last_seen_at = now() WHERE id = $1", [id]),
      rename: (id, name) => first(`UPDATE guests SET nickname = $2 WHERE id = $1 RETURNING ${profile}`, [id, name]),
      has: async id => Boolean(await first("SELECT id FROM guests WHERE id = $1", [id])),
      add: id => query("INSERT INTO guests (id) VALUES ($1)", [id]),
      lock: async id => Boolean(await first("SELECT id FROM guests WHERE id = $1 FOR UPDATE", [id])),
    },
    sessions: {
      history: (id, cursor, limit) => rows(`SELECT sequence, id AS "sessionId", status, symbol,
        created_at AS "createdAt", updated_at AS "updatedAt", snapshot->>'seed' AS "initialSeed",
        snapshot->>'realized' AS "realizedPnl", snapshot->>'fees' AS "totalFees",
        snapshot->>'liquidationLoss' AS "liquidationLoss", snapshot->'ended' AS ended,
        CASE WHEN market_start IS NULL THEN 'SAMPLE' ELSE 'BINANCE' END AS "marketSource"
        FROM sessions WHERE guest_id = $1 AND sequence < $2 ORDER BY sequence DESC LIMIT $3`, [id, cursor, limit]),
      owned: async (id, guestId, lock = false) => attachMarket(store, snapshot(await first(
        `SELECT snapshot FROM sessions WHERE id = $1 AND guest_id = $2${lock ? " FOR UPDATE" : ""}`, [id, guestId]))),
      active: async guestId => snapshot(await first(
        "SELECT snapshot FROM sessions WHERE guest_id = $1 AND status <> 'ENDED'", [guestId])),
      runningIds: async () => (await rows("SELECT id FROM sessions WHERE status = 'RUNNING' ORDER BY id")).map(row => row.id),
      lockRunning: async id => attachMarket(store, snapshot(await first(
        "SELECT snapshot FROM sessions WHERE id = $1 AND status = 'RUNNING' FOR UPDATE", [id]))),
      lockAllRunning: async () => (await rows(
        "SELECT snapshot FROM sessions WHERE status = 'RUNNING' ORDER BY id FOR UPDATE")).map(snapshot),
      add: session => query("INSERT INTO sessions (id, guest_id, status, snapshot) VALUES ($1, $2, $3, $4)",
        [session.id, session.guestId, session.status, session]),
      save: session => query("UPDATE sessions SET status = $1, snapshot = $2, updated_at = now() WHERE id = $3",
        [session.status, session, session.id]),
    },
    orders: {
      history: (id, cursor, limit) => rows(`SELECT sequence, details FROM orders
        WHERE session_id = $1 AND sequence < $2 ORDER BY sequence DESC LIMIT $3`, [id, cursor, limit]),
      open: async sessionId => (await rows(
        "SELECT details FROM orders WHERE session_id = $1 AND status = 'OPEN' ORDER BY sequence",
        [sessionId])).map(row => row.details),
      save: order => query(`INSERT INTO orders (id, session_id, status, details) VALUES ($1, $2, $3, $4)
        ON CONFLICT (id) DO UPDATE SET status = excluded.status, details = excluded.details`,
      [order.id, order.sessionId, order.status, order]),
    },
    trades: {
      history: (id, cursor, limit) => rows(`SELECT t.sequence, t.order_id AS "orderId", t.details,
        o.details->>'side' AS side, o.details->>'filledQty' AS quantity
        FROM trades t JOIN orders o ON o.id = t.order_id AND o.session_id = t.session_id
        WHERE t.session_id = $1 AND t.sequence < $2 ORDER BY t.sequence DESC LIMIT $3`, [id, cursor, limit]),
      add: (order, details) => query("INSERT INTO trades (order_id, session_id, details) VALUES ($1, $2, $3)",
        [order.id, order.sessionId, details]),
    },
    commands: {
      forGuest: (guestId, requestId) => first(`SELECT commands.fingerprint, commands.response FROM commands
        JOIN sessions ON sessions.id = commands.session_id WHERE sessions.guest_id = $1 AND commands.request_id = $2`,
      [guestId, requestId]),
      get: (sessionId, requestId) => first(
        "SELECT fingerprint, response FROM commands WHERE session_id = $1 AND request_id = $2", [sessionId, requestId]),
      add: (sessionId, requestId, fingerprint, response) => query(
        "INSERT INTO commands (session_id, request_id, fingerprint, response) VALUES ($1, $2, $3, $4)",
        [sessionId, requestId, fingerprint, response]),
    },
  };
  return store;
}

function transaction(work, readOnly = false) {
  return inTransaction(client => work(repository(client)), readOnly);
}

async function initialize() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL에 PostgreSQL 접속 주소를 설정하세요.");
  const schema = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
  await inTransaction(async client => {
    await client.query("SELECT pg_advisory_xact_lock(783491260)");
    await client.query(schema);
  });
}

module.exports = {
  ...repository(pool),
  initialize,
  transaction,
  inTransaction,
  health: () => pool.query("SELECT 1"),
  close: () => pool.end(),
};
