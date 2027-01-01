const express = require("express");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { transaction, guests, sessions, orders, commands } = require("./store");
const { symbols, intervals, chart } = require("./market");
const engine = require("./engine");
const { ApiError } = engine;

const app = express();
const api = express.Router();
const frontend = path.join(__dirname, "../frontend");
const lastContact = new Map();
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const answer = (res, data, status = 200) => res.status(status).json({ data });

app.disable("x-powered-by");
app.use(express.json({ limit: "16kb" }));
app.get("/api/health", (req, res) => res.json({ status: "ok" }));
app.use("/api/v1", api);
app.use(express.static(frontend));
app.get("/simulation/:id", (req, res) => res.sendFile(path.join(frontend, "index.html")));

function guestId(req) {
  const value = /(?:^|;\s*)ls_guest=([^;]*)/.exec(req.headers.cookie ?? "")?.[1];
  return value && uuid.test(value) && guests.has(value) ? value : null;
}

api.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

api.post("/users/guest", (req, res) => {
  const existing = guestId(req);
  if (existing) return answer(res, { userId: existing, isGuest: true });
  const id = randomUUID();
  guests.add(id);
  res.cookie("ls_guest", id, { httpOnly: true, secure: req.secure, sameSite: "lax", maxAge: 30 * 24 * 60 * 60 * 1000 });
  answer(res, { userId: id, isGuest: true }, 201);
});

api.get("/symbols", (req, res) => answer(res, Object.entries(symbols).map(([symbol, config]) => ({
  symbol, baseAsset: config.baseAsset, quoteAsset: "USDT", contractType: "PERPETUAL", marginMode: "ISOLATED",
  tickSize: "0.1", stepSize: "0.001", minQty: "0.001", minNotional: "5", maxLeverage: 50,
}))));

api.use("/sessions", (req, res, next) => {
  req.guest = guestId(req);
  if (!req.guest) return next(new ApiError(401, "UNAUTHENTICATED", "홈에서 게스트 세션을 시작하세요."));
  next();
});

function owned(req) {
  const session = sessions.get(req.params.id);
  if (!session || session.guestId !== req.guest) throw new ApiError(404, "NOT_FOUND", "시뮬레이션을 찾을 수 없습니다.");
  return session;
}

function assertActive(session) {
  if (session.status === "ENDED") throw new ApiError(409, "SESSION_ENDED", "이미 종료된 시뮬레이션입니다.");
}

function requestKey(req) {
  const id = req.body?.requestId;
  if (typeof id !== "string" || !uuid.test(id)) throw new ApiError(400, "INVALID_INPUT", "유효한 요청 ID가 필요합니다.");
  return id;
}

function fingerprint(req) {
  const { requestId, ...payload } = req.body;
  return JSON.stringify([req.method, req.path, Object.entries(payload).sort(([a], [b]) => a.localeCompare(b))]);
}

function replay(previous, key) {
  if (previous.fingerprint !== key) throw new ApiError(409, "IDEMPOTENCY_CONFLICT", "요청 ID가 이미 다른 작업에 사용되었습니다.");
  return JSON.parse(previous.response);
}

api.get("/sessions/active", (req, res) => {
  const session = sessions.active(req.guest);
  answer(res, session ? { sessionId: session.id, status: session.status } : null);
});

api.post("/sessions", (req, res) => answer(res, transaction(() => {
  const id = requestKey(req);
  const key = fingerprint(req);
  const previous = commands.forGuest(req.guest, id);
  if (previous) return replay(previous, key);
  const symbol = req.body.symbol;
  if (typeof symbol !== "string" || !Object.hasOwn(symbols, symbol)) throw new ApiError(400, "INVALID_SYMBOL", "지원하는 종목을 선택하세요.");
  const seed = engine.parsePositive(req.body.initialSeed, 0.01, 1_000_000, "시드는 10~1,000,000 USDT를 입력하세요.");
  if (seed < 10) throw new ApiError(400, "INVALID_INPUT", "시드는 최소 10 USDT입니다.");
  const existing = sessions.active(req.guest);
  if (existing) throw new ApiError(409, "ACTIVE_SESSION_EXISTS", "진행 중인 세션이 있습니다.", { sessionId: existing.id });
  const session = engine.create(req.guest, symbol, seed);
  lastContact.set(session.id, Date.now());
  const response = engine.state(session);
  commands.add(session.id, id, key, response);
  return response;
}), 201));

api.get("/sessions/:id/state", (req, res) => {
  const session = owned(req);
  if (session.status === "RUNNING") lastContact.set(session.id, Date.now());
  answer(res, engine.state(session));
});

function timeArgument(value, fallback) {
  if (value === undefined) return fallback;
  const time = typeof value === "string" ? Date.parse(value) : NaN;
  if (!Number.isFinite(time)) throw new ApiError(400, "INVALID_INPUT", "조회 시각은 ISO 형식으로 입력하세요.");
  return time;
}

api.get("/sessions/:id/candles", (req, res) => {
  const session = owned(req);
  const { interval = "1m", limit = "300", before, from } = req.query;
  if (typeof interval !== "string" || !Object.hasOwn(intervals, interval) ||
      typeof limit !== "string" || !/^\d+$/.test(limit) || Number(limit) < 1 || Number(limit) > 1000) {
    throw new ApiError(400, "INVALID_INPUT", "차트 간격 또는 조회 개수를 확인하세요.");
  }
  answer(res, chart(session, interval, Number(limit), timeArgument(before, Infinity), timeArgument(from, -Infinity)));
});

function command(handler, status = 200) {
  return (req, res) => answer(res, transaction(() => {
    const session = owned(req);
    const id = requestKey(req);
    const key = fingerprint(req);
    const previous = commands.get(session.id, id);
    if (previous) return replay(previous, key);
    assertActive(session);
    const order = handler(session, req);
    engine.save(session);
    if (session.status === "RUNNING") lastContact.set(session.id, Date.now());
    else lastContact.delete(session.id);
    const state = engine.state(session);
    const response = order ? { order, state } : state;
    commands.add(session.id, id, key, response);
    return response;
  }), status);
}

api.patch("/sessions/:id/playback", command((session, req) => {
  const { action, speed } = req.body;
  if (action === "PAUSE") session.status = "PAUSED";
  else if (action === "RESUME") session.status = "RUNNING";
  else if (action === "SET_SPEED" && [1, 5, 20].includes(speed)) session.speed = speed;
  else throw new ApiError(400, "INVALID_INPUT", "재생 상태 또는 속도를 확인하세요.");
}));

api.patch("/sessions/:id/settings", command((session, req) => {
  const { marginMode, leverage } = req.body;
  if (marginMode !== "ISOLATED" || !Number.isInteger(leverage) || leverage < 1 || leverage > 50) {
    throw new ApiError(400, "INVALID_INPUT", "격리 모드에서 1~50배를 선택하세요.");
  }
  if (session.position || orders.open(session.id).length) throw new ApiError(409, "SETTINGS_LOCKED", "포지션과 미체결 주문을 정리하면 배율을 변경할 수 있습니다.");
  session.leverage = leverage;
}));

api.post("/sessions/:id/orders/quote", (req, res) => {
  const session = owned(req);
  assertActive(session);
  answer(res, engine.quote(session, req.body ?? {}));
});

api.post("/sessions/:id/orders", command((session, req) => engine.submit(session, req.body), 201));

api.post("/sessions/:id/orders/:orderId/cancel", command((session, req) => {
  const order = orders.open(session.id).find(item => item.id === req.params.orderId);
  if (!order) throw new ApiError(409, "ORDER_NOT_OPEN", "취소할 수 있는 미체결 주문이 없습니다.");
  return engine.cancel(session, order, "USER_CANCELLED");
}));

api.post("/sessions/:id/end", command(session => { engine.end(session, "USER_ENDED"); }));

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

function start(port = Number(process.env.PORT ?? 3000)) {
  transaction(() => {
    for (const session of sessions.running()) {
      session.status = "PAUSED";
      engine.save(session);
    }
  });
  const timer = setInterval(() => {
    try {
      for (const session of sessions.running()) transaction(() => {
        if (Date.now() - (lastContact.get(session.id) ?? 0) > 10_000) {
          session.status = "PAUSED";
          engine.save(session);
        } else {
          engine.tick(session);
        }
        if (session.status !== "RUNNING") lastContact.delete(session.id);
      });
    } catch (error) {
      console.error("시장 재생 오류", error);
      transaction(() => {
        for (const session of sessions.running()) {
          session.status = "PAUSED";
          engine.save(session);
        }
      });
    }
  }, 1000);
  timer.unref();
  const server = app.listen(port, "127.0.0.1");
  server.on("close", () => clearInterval(timer));
  return server;
}

if (require.main === module) {
  const server = start();
  server.on("listening", () => console.log(`Leverage Survival · http://localhost:${server.address().port}`));
}
module.exports = { start };
