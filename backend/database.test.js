const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { Client } = require("pg");

test("PostgreSQL ranked games, settlement, login and ownership", async t => {
  delete process.env.DEV_USER_ID;
  const schema = "sim_test_" + randomUUID().replaceAll("-", "");
  const admin = new Client({ connectionString: process.env.DATABASE_URL });
  await admin.connect();
  let server, db, created;
  t.after(async () => {
    try {
      if (server) await new Promise(resolve => server.close(resolve));
      await db?.close();
      if (created) await admin.query("DROP SCHEMA " + schema + " CASCADE");
    } finally {
      await admin.end();
    }
  });
  await admin.query("CREATE SCHEMA " + schema);
  created = true;
  process.env.PGOPTIONS = "-c search_path=" + schema;
  db = require("./store");
  const { importWindow, download } = require("./import-binance");
  const { start } = require("./server");
  await db.inTransaction(async client => {
    assert.equal((await client.query("SELECT current_schema() AS name")).rows[0].name, schema);
  });
  const time = Date.UTC(2024, 2, 12, 8);
  const mock = async url => {
    const params = new URL(url).searchParams;
    const rows = Array.from({ length: Number(params.get("limit")) }, (_, i) => {
      const ms = Number(params.get("startTime")) + i * 60000;
      return [ms, "99", "102", "98", url.includes("markPrice") ? "101" : "100", "0.123", ms + 59999];
    });
    return Response.json(rows);
  };
  await assert.rejects(download("BTCUSDT", time, async () => Response.json([])), /부족/);
  assert.equal(await importWindow("BTCUSDT", time, mock), 2400);
  assert.equal(await importWindow("BTCUSDT", time, mock), 0);
  server = await start(0);
  if (!server.listening) await once(server, "listening");
  let cookie = "";
  async function api(path, method = "GET", body, status = 200) {
    const res = await fetch("http://127.0.0.1:" + server.address().port + "/api" + path, {
      method, headers: { cookie, "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const json = await res.json();
    assert.equal(res.status, status, JSON.stringify(json.error));
    if (res.headers.has("set-cookie")) cookie = res.headers.get("set-cookie").split(";")[0];
    return path.startsWith("/games") ? json.data : json;
  }
  const login = async username => {
    const user = { username, nickname: username, password: "test-pass" };
    await api("/signup", "POST", user, 201);
    await api("/login", "POST", user);
    assert.equal((await api("/me")).nickname, username);
  };
  const post = (url, body = {}, status = 200) => api(url, "POST", { requestId: randomUUID(), ...body }, status);
  await api("/games", "GET", undefined, 401);
  await login("player1");
  await post("/games", { symbol: "ETHUSDT" }, 400);
  await post("/games", { initialSeed: "500" }, 400);
  const game = await post("/games", {}, 201);
  const base = "/games/" + game.sessionId;
  assert.equal(game.market.markPrice, "101");
  assert.equal(game.initialSeed, "1000");
  assert.equal(game.remainingSeconds, 300);
  assert.equal((await api(base + "/candles?limit=1")).candles[0].close, "100");
  const settings = leverage => ({ requestId: randomUUID(), marginMode: "ISOLATED", leverage });
  await api(base + "/settings", "PATCH", settings(106), 400);
  await api(base + "/settings", "PATCH", settings(105));
  await post(base + "/orders", { type: "MARKET", side: "BUY", quantity: "1" }, 201);
  const requestId = randomUUID();
  const result = await post(base + "/finish", { requestId });
  assert.equal(result.ended.finalBalance, "999.92");
  assert.equal((await post(base + "/finish", { requestId })).ended.reason, "USER_ENDED");
  assert.equal((await api(base + "/trades")).items.length, 2);
  const second = await post("/games", {}, 201);
  const secondPath = "/games/" + second.sessionId;
  await api(secondPath + "/settings", "PATCH", settings(105));
  const liquidation = await post(secondPath + "/orders", { type: "MARKET", side: "SELL", quantity: "1" }, 201);
  assert.equal(liquidation.state.ended.reason, "LIQUIDATED");
  const third = await post("/games", {}, 201);
  const engine = require("./engine");
  await db.transaction(async store => {
    const game = await store.sessions.lockRunning(third.sessionId);
    const start = game.cursor - game.elapsed;
    await engine.tick(store, game, game.startedAt + 299999);
    assert.equal(game.cursor, start + 299);
    assert.equal(game.status, "RUNNING");
    await engine.tick(store, game, game.expiresAt);
    assert.equal(game.cursor, start + 300);
    assert.equal(game.ended.reason, "TIME_EXPIRED");
  });
  // 세 판 모두 목표 수익률에 못 미쳐 기록과 랭킹에 남지 않습니다.
  assert.deepEqual((await db.query("SELECT status FROM game_runs")).rows.map(run => run.status), ["dead", "dead", "dead"]);
  assert.equal((await db.query("SELECT * FROM game_records")).rowCount, 0);
  assert.deepEqual(await api("/ranking"), []);
  assert.equal((await api("/games")).items.length, 3);
  const previous = cookie;
  await post("/logout");
  cookie = previous;
  await api("/me", "GET", undefined, 401);
  await login("player2");
  assert.deepEqual((await api("/games")).items, []);
  await api(base + "/trades", "GET", undefined, 404);
});
