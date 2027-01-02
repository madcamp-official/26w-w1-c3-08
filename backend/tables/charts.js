// 담당: B | stocks, candles 표
const db = require("../db");

db.exec(`
  CREATE TABLE IF NOT EXISTS stocks (
    id     INTEGER PRIMARY KEY AUTOINCREMENT,
    symbol TEXT NOT NULL UNIQUE, -- 앞의 0을 지키기 위해 문자열
    name   TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS candles (
    stock_id INTEGER NOT NULL REFERENCES stocks(id),
    date     TEXT NOT NULL, -- YYYY-MM-DD
    open     REAL NOT NULL,
    high     REAL NOT NULL,
    low      REAL NOT NULL,
    close    REAL NOT NULL,
    volume   INTEGER NOT NULL,
    PRIMARY KEY (stock_id, date)
  );
`);
