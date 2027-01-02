// 담당: A | 회원가입, 로그인, 로그아웃, 현재 사용자
const express = require("express");
const requireLogin = require("../middleware/requireLogin");

const router = express.Router();
const notReady = (req, res) => res.status(501).json({ error: "아직 구현되지 않았습니다." });

// TODO(A) POST /api/signup : 회원가입
// - 받는 값: username, nickname, password
// - 빈 값과 중복된 username, nickname을 검사합니다.
// - 비밀번호는 bcrypt 해시로만 저장합니다.
// - SQL에 값을 넣을 때는 ?를 사용합니다.
router.post("/signup", notReady);

// TODO(A) POST /api/login : 로그인
// - 받는 값: username, password
// - bcrypt.compare로 비밀번호를 확인합니다.
// - 성공하면 req.session.regenerate로 세션을 새로 발급한 뒤 req.session.userId에 회원 id를 저장합니다.
// - SQL에 값을 넣을 때는 ?를 사용합니다.
router.post("/login", notReady);

// TODO(A) POST /api/logout : 로그아웃
// - req.session.destroy로 세션을 없앱니다.
router.post("/logout", requireLogin, notReady);

// TODO(A) GET /api/me : 현재 사용자
// - req.userId로 찾아 id, username, nickname만 보냅니다. password_hash는 보내지 않습니다.
router.get("/me", requireLogin, notReady);

module.exports = router;
