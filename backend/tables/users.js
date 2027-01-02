// 담당: A | users, game_records 표
const db = require("../db");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT NOT NULL UNIQUE,
    nickname      TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at    TEXT DEFAULT CURRENT_TIMESTAMP -- UTC 기준
  );

  CREATE TABLE IF NOT EXISTS game_records (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id      INTEGER NOT NULL REFERENCES users(id),
    stock_symbol TEXT NOT NULL,                 -- B의 표와 연결하지 않음
    profit_rate  REAL NOT NULL,                 -- 퍼센트 단위: 12.5 = 12.5%
    played_at    TEXT DEFAULT CURRENT_TIMESTAMP -- UTC 기준
  );
`);
