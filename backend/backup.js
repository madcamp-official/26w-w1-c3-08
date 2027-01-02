const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL을 설정하세요.");
// pg_dump는 환경 변수의 접속 주소를 해석하지 않으므로 나눠서 전달합니다.
const url = new URL(process.env.DATABASE_URL);
const folder = path.join(__dirname, "backups");
fs.mkdirSync(folder, { recursive: true });
const file = path.join(folder, "game-" + new Date().toISOString().replace(/[:.]/g, "-") + ".dump");
execFileSync("pg_dump", ["-Fc", "-f", file], {
  env: {
    ...process.env,
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    ...(url.searchParams.has("sslmode") && { PGSSLMODE: url.searchParams.get("sslmode") }),
  },
  stdio: "inherit",
});
console.log("백업 완료", file);
