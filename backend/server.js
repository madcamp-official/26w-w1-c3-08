// 담당: 공통 | 서버 시작, 표와 API 연결. 수정 전에 서로 말하기
const path = require("path");

// 1. 환경 변수
const { isProduction, port, sessionSecret } = require("./env");

if (isProduction && !sessionSecret) {
  console.error("SESSION_SECRET이 없어 서버를 시작하지 않습니다.");
  process.exit(1);
}

const express = require("express");
const session = require("express-session");
const SessionStore = require("./sessionStore"); // sessions 표도 함께 생성

// 2. 표 생성
require("./tables/users");
require("./tables/charts");

const app = express();
const WEEK = 7 * 24 * 60 * 60 * 1000;

// 3. JSON, 세션
app.use(express.json());
app.use(session({
  store: new SessionStore(),
  secret: sessionSecret || "dev-only-secret",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", maxAge: WEEK },
}));

// 4. API
app.use("/api", require("./routes/auth"));
app.use("/api", require("./routes/ranking"));
app.use("/api/games", require("./routes/game"));
app.use("/api", (req, res) => {
  res.status(404).json({ error: "없는 API입니다." });
});

// 5. 화면
app.use(express.static(path.join(__dirname, "../frontend")));

// 처리하지 못한 오류
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.status >= 400 && err.status < 500) { // 잘못된 JSON 등 요청 자체의 문제
    return res.status(err.status).json({ error: "요청 형식이 올바르지 않습니다." });
  }
  console.error(err);
  res.status(500).json({ error: "서버에서 오류가 발생했습니다." });
});

app.listen(port, (error) => {
  if (error) throw error;
  console.log(`서버 실행 중: http://localhost:${port}`);
});
