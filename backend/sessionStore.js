const session = require("express-session");
const db = require("./store");

class SessionStore extends session.Store {
  get(id, callback) {
    db.query("SELECT data FROM auth_sessions WHERE id=$1 AND expires_at > now()", [id])
      .then(result => callback(null, result.rows[0]?.data ?? null), callback);
  }

  set(id, data, callback) {
    db.query(`INSERT INTO auth_sessions VALUES ($1,$2,$3)
      ON CONFLICT (id) DO UPDATE SET data=excluded.data, expires_at=excluded.expires_at`,
      [id, data, data.cookie.expires])
      .then(() => db.query("DELETE FROM auth_sessions WHERE expires_at <= now()"))
      .then(() => callback(null), callback);
  }

  destroy(id, callback) {
    db.query("DELETE FROM auth_sessions WHERE id=$1", [id]).then(() => callback(null), callback);
  }
}
module.exports = SessionStore;
