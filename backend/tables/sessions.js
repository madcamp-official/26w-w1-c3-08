// 담당: 공통 | sessions 표: 로그인 정보
const db = require("../db");

db.exec(`
  CREATE TABLE IF NOT EXISTS sessions (
    id         TEXT PRIMARY KEY,
    data       TEXT NOT NULL,   -- 세션 내용(JSON)
    expires_at INTEGER NOT NULL -- 만료 시각(밀리초)
  );
`);
