const router = require("express").Router();
const bcrypt = require("bcrypt");
const db = require("../store");
const requireLogin = require("../middleware/requireLogin");
const { signupTokens } = require("../config/gameRules");

router.post("/signup", async (req, res) => {
  const { username, nickname, password } = req.body ?? {};
  if (typeof username !== "string" || !username.trim() || username.length > 40 ||
      typeof nickname !== "string" || !nickname.trim() || nickname.length > 12 ||
      typeof password !== "string" || password.length < 8 || Buffer.byteLength(password) > 72) {
    return res.status(400).json({ error: "아이디 1~40자, 닉네임 1~12자, 비밀번호 8자 이상(최대 72바이트)을 입력하세요." });
  }
  const hash = await bcrypt.hash(password, 12);
  const result = await db.query(`INSERT INTO users(username,nickname,password_hash,token_balance)
    VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id`, [username.trim(), nickname.trim(), hash, signupTokens]);
  if (!result.rowCount) return res.status(409).json({ error: "이미 사용 중인 아이디 또는 닉네임입니다." });
  res.status(201).json(result.rows[0]);
});

router.post("/login", async (req, res, next) => {
  const { username, password } = req.body ?? {};
  const invalid = () => res.status(401).json({ error: "아이디 또는 비밀번호를 확인하세요." });
  if (typeof username !== "string" || typeof password !== "string" || Buffer.byteLength(password) > 72) return invalid();
  const { rows: [user] } = await db.query("SELECT id, password_hash FROM users WHERE username=$1", [username.trim()]);
  if (!user || !await bcrypt.compare(password, user.password_hash)) return invalid();
  req.session.regenerate(error => {
    if (error) return next(error);
    req.session.userId = user.id;
    req.session.save(err => err ? next(err) : res.json({ id: user.id }));
  });
});

router.post("/logout", requireLogin, (req, res, next) => {
  req.session.destroy(error => error ? next(error) : res.clearCookie("connect.sid").json({ ok: true }));
});

router.get("/me", requireLogin, async (req, res) => {
  const { rows: [user] } = await db.query(`SELECT id, username, nickname, token_balance AS "tokenBalance",
    (SELECT value FROM items WHERE items.id=nickname_item_id) AS "nicknameColor",
    (SELECT value FROM items WHERE items.id=theme_item_id) AS theme,
    best.profit_rate::float8 AS "bestRate", best.cleared_round AS "bestRound"
    FROM users LEFT JOIN LATERAL (SELECT profit_rate, cleared_round FROM game_records
      WHERE user_id=users.id AND cleared_round IS NOT NULL
      ORDER BY cleared_round DESC, profit_rate DESC LIMIT 1) best ON true
    WHERE id=$1`, [req.userId]);
  if (!user) return res.status(401).json({ error: "로그인이 필요합니다." });
  res.json(user);
});
module.exports = router;
