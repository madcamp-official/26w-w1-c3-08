const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { Client } = require("pg");

test("Postgres migration, replay, history and guest isolation", async t => {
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
    await client.query(`CREATE TABLE guests (id text PRIMARY KEY);
      CREATE TABLE sessions (id text PRIMARY KEY, guest_id text REFERENCES guests, status text, snapshot jsonb);
      INSERT INTO guests VALUES ('legacy');
      INSERT INTO sessions VALUES ('old','legacy','ENDED','{"symbol":"BTCUSDT","cursor":600}');`);
  });
  await db.initialize();
  assert.equal((await db.sessions.history("legacy", "99", 1))[0].marketSource, "SAMPLE");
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
    const res = await fetch("http://127.0.0.1:" + server.address().port + "/api/v1" + path, {
      method, headers: { cookie, "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const json = await res.json();
    assert.equal(res.status, status, JSON.stringify(json.error));
    if (res.headers.has("set-cookie")) cookie = res.headers.get("set-cookie").split(";")[0];
    return json.data;
  }
  await api("/users/me", "GET", undefined, 401);
  await api("/users/guest", "POST", {}, 201);
  await api("/users/me", "PATCH", { nickname: "테스트" });
  assert.equal((await api("/users/me")).nickname, "테스트");
  const session = await api("/sessions", "POST", { requestId: randomUUID(), symbol: "BTCUSDT", initialSeed: "500" }, 201);
  assert.equal(session.market.markPrice, "101");
  const base = "/sessions/" + session.sessionId;
  await api(base + "/playback", "PATCH", { requestId: randomUUID(), action: "PAUSE" });
  assert.equal((await api(base + "/candles?limit=1")).candles[0].close, "100");
  await api(base + "/orders", "POST", { requestId: randomUUID(), type: "MARKET", side: "BUY", quantity: "1" }, 201);
  await api(base + "/end", "POST", { requestId: randomUUID() });
  assert.equal((await api("/sessions")).items[0].ended.finalBalance, "499.92");
  assert.equal((await api(base + "/orders")).items.length, 2);
  const first = await api(base + "/trades?limit=1");
  assert.equal(first.items[0].side, "SELL");
  assert.equal((await api(base + "/trades?cursor=" + first.nextCursor)).items[0].side, "BUY");
  cookie = "";
  await api("/users/guest", "POST", {}, 201);
  assert.deepEqual((await api("/sessions")).items, []);
  await api(base + "/trades", "GET", undefined, 404);
});
