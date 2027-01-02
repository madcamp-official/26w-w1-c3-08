// 담당: A | users, game_records 표
const db = require("../db");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    username   TEXT NOT NULL UNIQUE COLLATE NOCASE, -- 영문 대소문자 구분 안 함
    nickname   TEXT NOT NULL UNIQUE,
    pw_hash    TEXT NOT NULL,
    coins      INTEGER NOT NULL DEFAULT 3 CHECK (coins >= 0),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP -- UTC 기준
  );

  CREATE TABLE IF NOT EXISTS game_records (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id      INTEGER NOT NULL REFERENCES users(id),
    stock_symbol TEXT NOT NULL,                 -- B의 표와 연결하지 않음
    profit_rate  REAL NOT NULL,                 -- 퍼센트 단위: 12.5 = 12.5%
    played_at    TEXT DEFAULT CURRENT_TIMESTAMP -- UTC 기준
  );
`);

// 이미 있는 DB에는 바뀐 구조가 적용되지 않으므로, 예전 DB면 이유를 알려 주고 멈춥니다.
const columns = db.pragma("table_info(users)").map((column) => column.name);
if (!columns.includes("pw_hash") || !columns.includes("coins")) {
  throw new Error("users 표 구조가 바뀌었습니다. docs/TEAM.md의 6번 순서대로 개발용 game.db를 다시 만드세요.");
}
