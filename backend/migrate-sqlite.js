const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const db = require("./store");

const tables = {
  guests: ["id"],
  sessions: ["id", "guest_id", "status", "snapshot"],
  orders: ["id", "session_id", "status", "details"],
  trades: ["order_id", "session_id", "details"],
  commands: ["session_id", "request_id", "fingerprint", "response"],
};

async function migrate(filename) {
  const source = new DatabaseSync(filename, { readOnly: true });
  try {
    source.exec("BEGIN");
    await db.initialize();
    const counts = await db.inTransaction(async client => {
      await client.query("LOCK TABLE guests, sessions, orders, trades, commands IN SHARE ROW EXCLUSIVE MODE");
      for (const table of Object.keys(tables)) {
        const existing = await client.query(`SELECT 1 FROM ${table} LIMIT 1`);
        if (existing.rowCount) throw new Error("데이터가 없는 PostgreSQL 데이터베이스를 지정하세요.");
      }

      const counts = {};
      for (const [table, columns] of Object.entries(tables)) {
        const order = table === "orders" ? " ORDER BY rowid" : "";
        const rows = source.prepare(`SELECT ${columns.join(", ")} FROM ${table}${order}`).iterate();
        const params = columns.map((column, index) => `$${index + 1}`).join(", ");
        const insert = `INSERT INTO ${table} (${columns.join(", ")}) VALUES (${params})`;
        counts[table] = 0;
        for (const row of rows) {
          await client.query(insert, columns.map(column => row[column]));
          counts[table]++;
        }
      }
      return counts;
    });
    for (const [table, count] of Object.entries(counts)) console.log(`${table} ${count}`);
  } finally {
    source.close();
    await db.close();
  }
}

const filename = process.argv[2] ?? path.join(__dirname, "data", "prototype.sqlite");
migrate(filename).catch(error => {
  console.error("SQLite 마이그레이션 실패", error.message);
  process.exitCode = 1;
});
