const api = require("express").Router();
const db = require("../store");
const engine = require("../engine");
const { ApiError } = engine;
const { intervals, chart } = require("../market");
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const answer = (res, data, status = 200) => res.status(status).json({ data });

api.use(require("../middleware/requireLogin"));
api.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});

for (const collection of ["sessions", "orders", "trades"]) {
  const route = collection === "sessions" ? "/" : `/:id/${collection}`;
  api.get(route, async (req, res) => {
    const { limit = "50", cursor = "9223372036854775807" } = req.query;
    if (typeof limit !== "string" || !/^(?:[1-9]\d?|100)$/.test(limit) ||
        typeof cursor !== "string" || !/^[1-9]\d{0,18}$/.test(cursor) || BigInt(cursor) > 9223372036854775807n) {
      throw new ApiError(400, "INVALID_INPUT", "조회 개수 또는 커서를 확인하세요.");
    }
    const id = collection === "sessions" ? req.userId : (await owned(db, req)).id;
    const rows = await db[collection].history(id, cursor, Number(limit) + 1);
    const page = rows.slice(0, Number(limit));
    answer(res, {
      items: page.map(({ sequence, details, ...fields }) => ({ ...details, ...fields })),
      nextCursor: rows.length > page.length ? page.at(-1).sequence : null,
    });
  });
}

async function owned(store, req, lock = false) {
  const session = await store.sessions.owned(req.params.id, req.userId, lock);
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

api.get("/active", async (req, res) => {
  const session = await db.sessions.active(req.userId);
  answer(res, session ? { sessionId: session.id, status: session.status } : null);
});

api.post("/", async (req, res) => {
  const { response } = await db.transaction(async store => {
    const id = requestKey(req);
    const key = fingerprint(req);
    if (!await store.users.lock(req.userId)) throw new ApiError(401, "UNAUTHENTICATED", "로그인이 필요합니다.");
    const previous = await store.commands.forUser(req.userId, id);
    if (previous) return { response: replay(previous, key) };
    const symbol = "BTCUSDT";
    const seed = 1000;
    if ((req.body.symbol !== undefined && req.body.symbol !== symbol) ||
        (req.body.initialSeed !== undefined && ![1000,"1000"].includes(req.body.initialSeed))) {
      throw new ApiError(400, "INVALID_INPUT", "랭킹 게임은 BTCUSDT, 1,000 USDT로 고정됩니다.");
    }
    const existing = await store.sessions.active(req.userId);
    if (existing) throw new ApiError(409, "ACTIVE_SESSION_EXISTS", "진행 중인 세션이 있습니다.", { sessionId: existing.id });
    const session = await engine.create(store, req.userId, symbol, seed);
    const response = await engine.state(store, session);
    await store.commands.add(session.id, id, key, response);
    return { response };
  });
  answer(res, response, 201);
});

api.get("/:id", async (req, res) => {
  const state = await db.transaction(async store => {
    const game = await owned(store, req, true);
    await engine.tick(store, game);
    return engine.state(store, game);
  });
  answer(res, state);
});

function timeArgument(value, fallback) {
  if (value === undefined) return fallback;
  const time = typeof value === "string" ? Date.parse(value) : NaN;
  if (!Number.isFinite(time)) throw new ApiError(400, "INVALID_INPUT", "조회 시각은 ISO 형식으로 입력하세요.");
  return time;
}

api.get("/:id/candles", async (req, res) => {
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
    const { response, expired } = await db.transaction(async store => {
      const session = await owned(store, req, true);
      const id = requestKey(req);
      const key = fingerprint(req);
      const previous = await store.commands.get(session.id, id);
      if (previous) return { response: replay(previous, key) };
      await engine.tick(store, session);
      if (session.status === "ENDED") return { expired: true };
      const order = await handler(store, session, req);
      await engine.save(store, session);
      const state = await engine.state(store, session);
      const response = order ? { order, state } : state;
      await store.commands.add(session.id, id, key, response);
      return { response };
    });
    if (expired) throw new ApiError(409, "SESSION_ENDED", "이미 종료된 시뮬레이션입니다.");
    answer(res, response, status);
  };
}

api.patch("/:id/settings", command(async (store, session, req) => {
  const { marginMode, leverage } = req.body;
  if (marginMode !== "ISOLATED" || !Number.isInteger(leverage) || leverage < 1 || leverage > 105) {
    throw new ApiError(400, "INVALID_INPUT", "격리 모드에서 1~105배를 선택하세요.");
  }
  if (session.position || (await store.orders.open(session.id)).length) throw new ApiError(409, "SETTINGS_LOCKED", "포지션과 미체결 주문을 정리하면 배율을 변경할 수 있습니다.");
  session.leverage = leverage;
}));

api.post("/:id/orders/quote", async (req, res) => {
  const quote = await db.transaction(async store => {
    const session = await owned(store, req);
    assertActive(session);
    return engine.quote(store, session, req.body ?? {});
  }, true);
  answer(res, quote);
});

api.post("/:id/orders", command((store, session, req) => engine.submit(store, session, req.body), 201));

api.post("/:id/orders/:orderId/cancel", command(async (store, session, req) => {
  const order = (await store.orders.open(session.id)).find(item => item.id === req.params.orderId);
  if (!order) throw new ApiError(409, "ORDER_NOT_OPEN", "취소할 수 있는 미체결 주문이 없습니다.");
  return engine.cancel(store, session, order, "USER_CANCELLED");
}));

api.post("/:id/finish", command(async (store, session) => { await engine.end(store, session, "USER_ENDED"); }));

module.exports = api;
