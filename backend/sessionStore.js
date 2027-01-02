// 담당: 공통 | 로그인 정보를 DB에 저장해, 서버를 다시 켜도 로그인이 유지되게 합니다.
const session = require("express-session");
const db = require("./db");
require("./tables/sessions");

const DEFAULT_AGE = 24 * 60 * 60 * 1000; // 쿠키에 만료 시각이 없을 때: 1일

const findSession = db.prepare("SELECT data FROM sessions WHERE id = ? AND expires_at > ?");
const saveSession = db.prepare("INSERT OR REPLACE INTO sessions (id, data, expires_at) VALUES (?, ?, ?)");
const deleteSession = db.prepare("DELETE FROM sessions WHERE id = ?");
const deleteExpired = db.prepare("DELETE FROM sessions WHERE expires_at <= ?");

// DB 작업 결과나 오류를 express-session에 전달
function run(callback, work) {
  let result;
  try {
    result = work();
  } catch (error) {
    return callback?.(error);
  }
  callback?.(null, result);
}

// get, set, destroy는 express-session이 정한 이름입니다.
class SessionStore extends session.Store {
  get(id, callback) {
    run(callback, () => {
      const row = findSession.get(id, Date.now());
      return row ? JSON.parse(row.data) : null;
    });
  }

  set(id, data, callback) {
    run(callback, () => {
      const expires = data.cookie?.expires;
      const expiresAt = expires ? new Date(expires).getTime() : Date.now() + DEFAULT_AGE;
      deleteExpired.run(Date.now());
      saveSession.run(id, JSON.stringify(data), expiresAt);
    });
  }

  destroy(id, callback) {
    run(callback, () => { deleteSession.run(id); });
  }
}

module.exports = SessionStore;
