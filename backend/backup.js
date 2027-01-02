const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL을 설정하세요.");
const folder = path.join(__dirname, "backups");
fs.mkdirSync(folder, { recursive: true });
const file = path.join(folder, "game-" + new Date().toISOString().replace(/[:.]/g, "-") + ".dump");
execFileSync("pg_dump", ["-Fc", "-f", file], {
  env: { ...process.env, PGDATABASE: process.env.DATABASE_URL },
  stdio: "inherit",
});
console.log("백업 완료", file);
