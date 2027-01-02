const express = require("express");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const db = require("./store");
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
app.get("/api/health", async (req, res) => {
  try {
    await db.health();
    res.json({ status: "ok" });
  } catch (error) {
    console.error("PostgreSQL 상태 확인 실패", error);
    res.status(503).json({ status: "unavailable" });
  }
});
app.use("/api/v1", api);
app.use(express.static(frontend));
app.get("/simulation/:id", (req, res) => res.sendFile(path.join(frontend, "index.html")));

async function guestId(req) {
  const value = /(?:^|;\s*)ls_guest=([^;]*)/.exec(req.headers.cookie ?? "")?.[1];
  return value && uuid.test(value) && await db.guests.has(value) ? value : null;
}

api.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

api.post("/users/guest", async (req, res) => {
  const existing = await guestId(req);
  if (existing) {
    await db.guests.touch(existing);
    return answer(res, { userId: existing, isGuest: true });
  }
  const id = randomUUID();
  await db.guests.add(id);
  res.cookie("ls_guest", id, { httpOnly: true, secure: req.secure, sameSite: "lax", maxAge: 30 * 24 * 60 * 60 * 1000 });
  answer(res, { userId: id, isGuest: true }, 201);
});

api.get("/symbols", (req, res) => answer(res, Object.entries(symbols).map(([symbol, config]) => ({
  symbol, baseAsset: config.baseAsset, quoteAsset: "USDT", contractType: "PERPETUAL", marginMode: "ISOLATED",
  tickSize: "0.1", stepSize: "0.001", minQty: "0.001", minNotional: "5", maxLeverage: 50,
}))));

api.use(["/sessions", "/users/me"], async (req, res, next) => {
  req.guest = await guestId(req);
  if (!req.guest) return next(new ApiError(401, "UNAUTHENTICATED", "홈에서 게스트 세션을 시작하세요."));
  next();
});

api.get("/users/me", async (req, res) => answer(res, await db.guests.profile(req.guest)));
api.patch("/users/me", async (req, res) => {
  const nickname = req.body?.nickname;
  if (typeof nickname !== "string" || !nickname.trim() || [...nickname.trim()].length > 24 || /\p{Cc}/u.test(nickname)) {
    throw new ApiError(400, "INVALID_INPUT", "닉네임은 1~24자로 입력하세요.");
  }
  answer(res, await db.guests.rename(req.guest, nickname.trim()));
});

for (const collection of ["sessions", "orders", "trades"]) {
  const route = collection === "sessions" ? "/sessions" : `/sessions/:id/${collection}`;
  api.get(route, async (req, res) => {
    const { limit = "50", cursor = "9223372036854775807" } = req.query;
    if (typeof limit !== "string" || !/^(?:[1-9]\d?|100)$/.test(limit) ||
        typeof cursor !== "string" || !/^[1-9]\d{0,18}$/.test(cursor) || BigInt(cursor) > 9223372036854775807n) {
      throw new ApiError(400, "INVALID_INPUT", "조회 개수 또는 커서를 확인하세요.");
    }
    const id = collection === "sessions" ? req.guest : (await owned(db, req)).id;
    const rows = await db[collection].history(id, cursor, Number(limit) + 1);
    const page = rows.slice(0, Number(limit));
    answer(res, {
      items: page.map(({ sequence, details, ...fields }) => ({ ...details, ...fields })),
      nextCursor: rows.length > page.length ? page.at(-1).sequence : null,
    });
  });
}

async function owned(store, req, lock = false) {
  const session = await store.sessions.owned(req.params.id, req.guest, lock);
  if (!session) throw new ApiError(404, "NOT_FOUND", "시뮬레이션을 찾을 수 없습니다.");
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
  return previous.response;
}

api.get("/sessions/active", async (req, res) => {
  const session = await db.sessions.active(req.guest);
  answer(res, session ? { sessionId: session.id, status: session.status } : null);
});

api.post("/sessions", async (req, res) => {
  const { response, created } = await db.transaction(async store => {
    const id = requestKey(req);
    const key = fingerprint(req);
    if (!await store.guests.lock(req.guest)) throw new ApiError(401, "UNAUTHENTICATED", "홈에서 게스트 세션을 시작하세요.");
    const previous = await store.commands.forGuest(req.guest, id);
    if (previous) return { response: replay(previous, key) };
    const symbol = req.body.symbol;
    if (typeof symbol !== "string" || !Object.hasOwn(symbols, symbol)) throw new ApiError(400, "INVALID_SYMBOL", "지원하는 종목을 선택하세요.");
    const seed = engine.parsePositive(req.body.initialSeed, 0.01, 1_000_000, "시드는 10~1,000,000 USDT를 입력하세요.");
    if (seed < 10) throw new ApiError(400, "INVALID_INPUT", "시드는 최소 10 USDT입니다.");
    const existing = await store.sessions.active(req.guest);
    if (existing) throw new ApiError(409, "ACTIVE_SESSION_EXISTS", "진행 중인 세션이 있습니다.", { sessionId: existing.id });
    const session = await engine.create(store, req.guest, symbol, seed);
    const response = await engine.state(store, session);
    await store.commands.add(session.id, id, key, response);
    return { response, created: session.id };
  });
  if (created) lastContact.set(created, Date.now());
  answer(res, response, 201);
});

api.get("/sessions/:id/state", async (req, res) => {
  const state = await db.transaction(async store => engine.state(store, await owned(store, req)), true);
  if (state.status === "RUNNING") lastContact.set(state.sessionId, Date.now());
  answer(res, state);
});

function timeArgument(value, fallback) {
  if (value === undefined) return fallback;
  const time = typeof value === "string" ? Date.parse(value) : NaN;
  if (!Number.isFinite(time)) throw new ApiError(400, "INVALID_INPUT", "조회 시각은 ISO 형식으로 입력하세요.");
  return time;
}

api.get("/sessions/:id/candles", async (req, res) => {
  const session = await owned(db, req);
  const { interval = "1m", limit = "300", before, from } = req.query;
  if (typeof interval !== "string" || !Object.hasOwn(intervals, interval) ||
      typeof limit !== "string" || !/^\d+$/.test(limit) || Number(limit) < 1 || Number(limit) > 1000) {
    throw new ApiError(400, "INVALID_INPUT", "차트 간격 또는 조회 개수를 확인하세요.");
  }
  answer(res, chart(session, interval, Number(limit), timeArgument(before, Infinity), timeArgument(from, -Infinity)));
});

function command(handler, status = 200) {
  return async (req, res) => {
    const { response, session } = await db.transaction(async store => {
      const session = await owned(store, req, true);
      const id = requestKey(req);
      const key = fingerprint(req);
      const previous = await store.commands.get(session.id, id);
      if (previous) return { response: replay(previous, key) };
      assertActive(session);
      const order = await handler(store, session, req);
      await engine.save(store, session);
      const state = await engine.state(store, session);
      const response = order ? { order, state } : state;
      await store.commands.add(session.id, id, key, response);
      return { response, session };
    });
    if (session?.status === "RUNNING") lastContact.set(session.id, Date.now());
    else if (session) lastContact.delete(session.id);
    answer(res, response, status);
  };
}

api.patch("/sessions/:id/playback", command((store, session, req) => {
  const { action, speed } = req.body;
  if (action === "PAUSE") session.status = "PAUSED";
  else if (action === "RESUME") session.status = "RUNNING";
  else if (action === "SET_SPEED" && [1, 5, 20].includes(speed)) session.speed = speed;
  else throw new ApiError(400, "INVALID_INPUT", "재생 상태 또는 속도를 확인하세요.");
}));

api.patch("/sessions/:id/settings", command(async (store, session, req) => {
  const { marginMode, leverage } = req.body;
  if (marginMode !== "ISOLATED" || !Number.isInteger(leverage) || leverage < 1 || leverage > 50) {
    throw new ApiError(400, "INVALID_INPUT", "격리 모드에서 1~50배를 선택하세요.");
  }
  if (session.position || (await store.orders.open(session.id)).length) throw new ApiError(409, "SETTINGS_LOCKED", "포지션과 미체결 주문을 정리하면 배율을 변경할 수 있습니다.");
  session.leverage = leverage;
}));

api.post("/sessions/:id/orders/quote", async (req, res) => {
  const quote = await db.transaction(async store => {
    const session = await owned(store, req);
    assertActive(session);
    return engine.quote(store, session, req.body ?? {});
  }, true);
  answer(res, quote);
});

api.post("/sessions/:id/orders", command((store, session, req) => engine.submit(store, session, req.body), 201));

api.post("/sessions/:id/orders/:orderId/cancel", command(async (store, session, req) => {
  const order = (await store.orders.open(session.id)).find(item => item.id === req.params.orderId);
  if (!order) throw new ApiError(409, "ORDER_NOT_OPEN", "취소할 수 있는 미체결 주문이 없습니다.");
  return engine.cancel(store, session, order, "USER_CANCELLED");
}));

api.post("/sessions/:id/end", command(async (store, session) => { await engine.end(store, session, "USER_ENDED"); }));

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

async function pauseRunning() {
  await db.transaction(async store => {
    for (const session of await store.sessions.lockAllRunning()) {
      session.status = "PAUSED";
      await engine.save(store, session);
    }
  });
  lastContact.clear();
}

async function start(port = Number(process.env.PORT ?? 3000)) {
  await db.initialize();
  await pauseRunning();

  let ticking = false;
  const timer = setInterval(async () => {
    if (ticking) return;
    ticking = true;
    try {
      for (const id of await db.sessions.runningIds()) {
        const status = await db.transaction(async store => {
          const session = await store.sessions.lockRunning(id);
          if (!session) return;
          if (Date.now() - (lastContact.get(id) ?? 0) > 10_000) {
            session.status = "PAUSED";
            await engine.save(store, session);
          } else {
            await engine.tick(store, session);
          }
          return session.status;
        });
        if (status && status !== "RUNNING") lastContact.delete(id);
      }
    } catch (error) {
      console.error("시장 재생 오류", error);
      try {
        await pauseRunning();
      } catch (pauseError) {
        console.error("세션 일시정지 실패", pauseError);
      }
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
