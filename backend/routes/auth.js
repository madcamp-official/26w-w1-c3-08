// 담당: A | 회원가입, 로그인, 로그아웃, 현재 사용자
const express = require("express");
const bcrypt = require("bcrypt");
const db = require("../db");
require("../tables/users");
const requireLogin = require("../middleware/requireLogin");

const router = express.Router();

const insertUser = db.prepare("INSERT INTO users (username, nickname, pw_hash) VALUES (?, ?, ?)");
// username은 표에서 NOCASE로 정해 두어 대소문자를 구분하지 않고 찾습니다.
const findLogin = db.prepare("SELECT id, pw_hash FROM users WHERE username = ?");
const findUser = db.prepare("SELECT id, username, nickname, coins FROM users WHERE id = ?");

// 잘못된 값이 있으면 안내 문구를, 없으면 null을 돌려줍니다.
function checkSignup({ username, nickname, password }) {
  if (!username || !nickname || !password) return "아이디, 닉네임, 비밀번호를 모두 입력해 주세요.";
  if (username.length > 20 || /\s/.test(username)) return "아이디는 공백 없이 20자 이하로 입력해 주세요.";
  if (nickname.length > 12) return "닉네임은 12자 이하로 입력해 주세요.";
  if (password.length < 8) return "비밀번호는 8자 이상 입력해 주세요.";
  // bcrypt는 72바이트 뒤를 무시하므로 더 긴 비밀번호는 받지 않습니다.
  if (Buffer.byteLength(password) > 72) return "비밀번호가 너무 길어요. 영문 기준 72자 이하로 입력해 주세요.";
  return null;
}

const text = (value) => (typeof value === "string" ? value : "");

// POST /api/signup : 회원가입
router.post("/signup", async (req, res) => {
  const username = text(req.body?.username).trim();
  const nickname = text(req.body?.nickname).trim();
  const password = text(req.body?.password);

  const problem = checkSignup({ username, nickname, password });
  if (problem) return res.status(400).json({ error: problem });

  const pwHash = await bcrypt.hash(password, 10);
  try {
    const { lastInsertRowid } = insertUser.run(username, nickname, pwHash);
    res.status(201).json(findUser.get(lastInsertRowid));
  } catch (error) {
    // 중복은 DB의 UNIQUE로 확인해, 동시에 가입해도 한 명만 성공합니다.
    if (error.code !== "SQLITE_CONSTRAINT_UNIQUE") throw error;
    const sameUsername = error.message.includes("users.username");
    res.status(409).json({ error: sameUsername ? "이미 사용 중인 아이디예요." : "이미 사용 중인 닉네임이에요." });
  }
});

// POST /api/login : 로그인
router.post("/login", async (req, res, next) => {
  const username = text(req.body?.username).trim();
  const password = text(req.body?.password);
  if (!username || !password) {
    return res.status(400).json({ error: "아이디와 비밀번호를 입력해 주세요." });
  }

  const user = findLogin.get(username);
  if (!user || !(await bcrypt.compare(password, user.pw_hash))) {
    return res.status(401).json({ error: "아이디 또는 비밀번호가 맞지 않아요." });
  }

  // 로그인 전의 세션 번호를 그대로 쓰지 않도록 새로 발급합니다.
  req.session.regenerate((error) => {
    if (error) return next(error);
    req.session.userId = user.id;
    res.json(findUser.get(user.id));
  });
});

// POST /api/logout : 로그아웃
router.post("/logout", requireLogin, (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie("connect.sid");
    res.sendStatus(204);
  });
});

// GET /api/me : 현재 사용자
router.get("/me", requireLogin, (req, res) => {
  const user = findUser.get(req.userId);
  // 로그인 정보는 있지만 회원이 없는 경우 (DB를 새로 만들었거나 DEV_USER_ID가 잘못됨)
  if (!user) return res.status(401).json({ error: "로그인이 필요합니다." });
  res.json(user);
});

module.exports = router;
