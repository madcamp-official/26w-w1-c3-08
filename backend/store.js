const path = require("node:path");
const fs = require("node:fs");
const { DatabaseSync } = require("node:sqlite");

const filename = process.env.SIM_DB || path.join(__dirname, "data", "prototype.sqlite");
if (filename !== ":memory:") fs.mkdirSync(path.dirname(filename), { recursive: true });
const db = new DatabaseSync(filename);
db.exec("PRAGMA busy_timeout = 3000");
db.exec(fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8"));

function transaction(work) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

const load = row => row ? JSON.parse(row.snapshot) : null;
const guests = {
  has: id => Boolean(db.prepare("SELECT id FROM guests WHERE id = ?").get(id)),
  add: id => db.prepare("INSERT INTO guests (id) VALUES (?)").run(id),
};
const sessions = {
  get: id => load(db.prepare("SELECT snapshot FROM sessions WHERE id = ?").get(id)),
  active: guestId => load(db.prepare("SELECT snapshot FROM sessions WHERE guest_id = ? AND status <> 'ENDED'").get(guestId)),
  running: () => db.prepare("SELECT snapshot FROM sessions WHERE status = 'RUNNING'").all().map(load),
  add: session => db.prepare("INSERT INTO sessions VALUES (?, ?, ?, ?)").run(session.id, session.guestId, session.status, JSON.stringify(session)),
  save: session => db.prepare("UPDATE sessions SET status = ?, snapshot = ? WHERE id = ?").run(session.status, JSON.stringify(session), session.id),
};
const orders = {
  open: sessionId => db.prepare("SELECT details FROM orders WHERE session_id = ? AND status = 'OPEN' ORDER BY rowid").all(sessionId).map(row => JSON.parse(row.details)),
  save: order => db.prepare(`INSERT INTO orders VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET status = excluded.status, details = excluded.details`)
    .run(order.id, order.sessionId, order.status, JSON.stringify(order)),
};
const trades = {
  add: (order, details) => db.prepare("INSERT INTO trades VALUES (?, ?, ?)").run(order.id, order.sessionId, JSON.stringify(details)),
};
const commands = {
  forGuest: (guestId, requestId) => db.prepare(`SELECT commands.fingerprint, commands.response FROM commands
    JOIN sessions ON sessions.id = commands.session_id WHERE sessions.guest_id = ? AND commands.request_id = ?`).get(guestId, requestId),
  get: (sessionId, requestId) => db.prepare("SELECT fingerprint, response FROM commands WHERE session_id = ? AND request_id = ?").get(sessionId, requestId),
  add: (sessionId, requestId, fingerprint, response) => db.prepare("INSERT INTO commands VALUES (?, ?, ?, ?)").run(sessionId, requestId, fingerprint, JSON.stringify(response)),
};

module.exports = { transaction, guests, sessions, orders, trades, commands };
