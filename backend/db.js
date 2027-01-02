// 담당: 공통 | DB 연결만 합니다. 표는 tables/ 폴더에서 만듭니다.
const Database = require("better-sqlite3");
const { dbPath } = require("./env");

const db = new Database(dbPath);
db.pragma("foreign_keys = ON");

module.exports = db;
