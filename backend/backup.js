// 담당: 공통 | DB 백업: npm run backup (서버가 켜져 있어도 됩니다)
const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");
const { dbPath } = require("./env");

async function backup() {
  if (!fs.existsSync(dbPath)) throw new Error(`DB 파일이 없습니다: ${dbPath}`);

  const folder = path.join(__dirname, "backups");
  fs.mkdirSync(folder, { recursive: true });
  const time = new Date().toISOString().replace(/[:.]/g, "-"); // UTC 기준
  const file = path.join(folder, `game-${time}.db`);

  const db = new Database(dbPath, { readonly: true });
  try {
    await db.backup(file);
  } finally {
    db.close();
  }
  console.log(`백업했습니다: ${file}`);
}

backup().catch((error) => {
  console.error("백업하지 못했습니다.", error.message);
  process.exitCode = 1;
});
