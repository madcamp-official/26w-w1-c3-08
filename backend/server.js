const express = require("express");
const path = require("node:path");
const session = require("express-session");
const SessionStore = require("./sessionStore");
const db = require("./store");
const engine = require("./engine");
const { ApiError } = engine;
const app = express();
const api = express.Router();
const production = process.env.NODE_ENV === "production";
const secret = process.env.SESSION_SECRET;
if (production && (!secret || secret.length < 32)) throw new Error("SESSION_SECRET을 32자 이상으로 설정하세요.");
app.disable("x-powered-by");
if (production) app.set("trust proxy", "loopback");
app.use(express.json({ limit: "16kb" }));
app.get("/api/health", async (req, res) => {
  try {
    await db.health();
    res.json({ status: "ok" });
  } catch (error) {
    console.error("PostgreSQL 상태 확인 실패", error);
    res.status(503).json({ status: "unavailable" });
  }
});
app.use("/api", session({
  store: new SessionStore(),
  secret: secret || "dev-only-secret",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, secure: production, sameSite: "lax", maxAge: 7 * 86400000 },
}), api);
api.use(require("./routes/auth"));
api.use(require("./routes/ranking"));
api.use(require("./routes/shop"));
api.use(require("./routes/me"));
api.use("/games", require("./routes/rounds")); // POST /games를 먼저 처리
api.use("/games", require("./routes/game"));
app.use(express.static(path.join(__dirname, "../frontend")));

api.use((req, res, next) => next(new ApiError(404, "NOT_FOUND", "API를 찾을 수 없습니다.")));
app.use((error, req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ApiError) {
    return res.status(error.status).json({ error: { code: error.code, message: error.message, details: error.details } });
  }
  if (error.type === "entity.parse.failed" || error.type === "entity.too.large") {
    return res.status(error.status).json({ error: { code: "INVALID_INPUT", message: "요청 JSON을 확인하세요." } });
  }
  console.error(error);
  return res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "서버에서 오류가 발생했습니다." } });
});

async function advanceGames() {
  for (const id of await db.sessions.runningIds()) {
    try {
      await db.transaction(async store => {
        const game = await store.sessions.lockRunning(id);
        if (game) await engine.tick(store, game);
      });
    } catch (error) {
      console.error("게임 재생 오류", id, error);
    }
  }
}

async function start(port = Number(process.env.PORT ?? 3000)) {
  await db.initialize();
  await advanceGames();
  let ticking = false;
  const timer = setInterval(async () => {
    if (ticking) return;
    ticking = true;
    try {
      await advanceGames();
    } catch (error) {
      console.error("게임 조회 오류", error);
    } finally {
      ticking = false;
    }
  }, 1000);
  timer.unref();
  const server = app.listen(port, "127.0.0.1");
  server.on("close", () => clearInterval(timer));
  return server;
}

if (require.main === module) {
  start().then(server => {
    const listening = () => console.log(`Leverage Survival · http://localhost:${server.address().port}`);
    if (server.listening) listening();
    else server.once("listening", listening);
    server.once("error", error => {
      console.error("서버 시작 실패", error.message);
      process.exitCode = 1;
    });
  }).catch(error => {
    console.error("서버 시작 실패", error.message);
    process.exitCode = 1;
  });
}
module.exports = { start };
