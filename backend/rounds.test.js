const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { Client } = require("pg");

test("라운드, 기록하기, 죽음, 랭킹", async t => {
  delete process.env.DEV_USER_ID;
  const schema = "round_test_" + randomUUID().replaceAll("-", "");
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
  const engine = require("./engine");
  const { importWindow } = require("./import-binance");
  await importWindow("BTCUSDT", Date.UTC(2024, 2, 12, 8), async url => {
    const params = new URL(url).searchParams;
    return Response.json(Array.from({ length: Number(params.get("limit")) }, (_, i) => {
      const ms = Number(params.get("startTime")) + i * 60000;
      return [ms, "100", "101", "99", "100", "1", ms + 59999];
    }));
  });
  server = await require("./server").start(0);
  if (!server.listening) await once(server, "listening");

  function member(name) {
    let cookie = "";
    const api = async (path, method = "GET", body, status = 200) => {
      const res = await fetch("http://127.0.0.1:" + server.address().port + "/api" + path, {
        method, headers: { cookie, "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
      const json = await res.json();
      if (status !== null) assert.equal(res.status, status, JSON.stringify(json));
      if (res.headers.has("set-cookie")) cookie = res.headers.get("set-cookie").split(";")[0];
      return status === null ? res.status : json;
    };
    const user = { username: name, nickname: name, password: "test-pass" };
    return {
      api,
      join: async () => { await api("/signup", "POST", user, 201); await api("/login", "POST", user); },
      start: async (status = 201) => (await api("/games", "POST", { requestId: randomUUID() }, status)).data,
      current: async () => (await api("/games/current")).data,
      act: (id, action, status) => api(`/games/${id}/${action}`, "POST", {}, status),
      setTokens: n => db.query("UPDATE users SET token_balance=$1 WHERE username=$2", [n, name]),
      tokens: async () => (await api("/me")).tokenBalance,
    };
  }
  // 잔고를 바꾼 뒤 엔진의 실제 종료 처리를 실행합니다.
  const finish = (id, rate, reason = "TIME_EXPIRED") => db.transaction(async store => {
    const game = await store.sessions.lockRunning(id);
    game.realized = rate * 10;
    await engine.end(store, game, reason);
    await engine.save(store, game);
  });
  const records = async () => (await db.query("SELECT * FROM game_records")).rows;
  const a = member("a"), b = member("b");
  await a.join();
  await b.join();
  await a.api("/games/current", "GET");

  await a.setTokens(0);
  await a.start(409);
  assert.equal(await a.current(), null);
  await a.setTokens(1);
  const both = await Promise.all([1, 2].map(() => a.api("/games", "POST", {}, null)));
  assert.deepEqual(both.sort(), [200, 201], "동시에 시작해도 한 번만 차감");
  assert.equal(await a.tokens(), 0);
  let run = await a.current();
  assert.deepEqual([run.status, run.round, run.targetRate, run.tokenCount], ["playing", 1, 5, 0]);
  assert.equal((await a.start(200)).sessionId, run.id);
  await a.act(run.id, "cash-out", 409);
  await a.act(run.id, "next-round", 409);
  await b.act(run.id, "cash-out", 403);
  await b.act(run.id, "next-round", 403);
  await b.act("none", "cash-out", 404);

  await finish(run.id, 5);
  run = await a.current();
  assert.deepEqual([run.status, run.tokenCount, run.nextRound], ["round_cleared", 1, { round: 2, targetRate: 10, reward: 2 }]);
  assert.equal(await a.tokens(), 0);
  assert.equal((await records()).length, 0);
  await a.api("/me/free-token", "POST", undefined, 409);
  assert.equal((await a.start(200)).run.status, "round_cleared", "선택 대기 중에는 새로 시작하지 않음");
  const first = run.id;
  const next = await Promise.all([1, 2].map(() => a.act(first, "next-round", null)));
  assert.deepEqual(next.sort(), [201, 409]);
  run = await a.current();
  assert.deepEqual([run.status, run.round, run.targetRate, run.tokenCount], ["playing", 2, 10, 1]);
  assert.equal((await a.api("/games/" + run.id)).data.account.walletBalance, "1000");
  await finish(run.id, 12);
  assert.equal((await a.current()).tokenCount, 3);
  assert.equal(await a.tokens(), 0);
  const cash = await Promise.all([1, 2].map(() => a.act(run.id, "cash-out", null)));
  assert.deepEqual(cash.sort(), [200, 409]);
  assert.equal(await a.tokens(), 3);
  const [record] = await records();
  assert.deepEqual([(await records()).length, record.cleared_round, record.tokens_earned, Number(record.profit_rate)], [1, 2, 3, 12]);
  assert.equal(await a.current(), null);

  // 죽음: 라운드 1 성공 후 라운드 2 실패
  const game = await a.start();
  await finish(game.sessionId, 50);
  const second = (await a.act(game.sessionId, "next-round", 201)).data;
  await finish(second.sessionId, 9.99);
  const dead = await a.api("/games/current");
  assert.equal(dead.data, null);
  assert.deepEqual([dead.lastDeath.status, dead.lastDeath.round, dead.lastDeath.lostTokens, dead.lastDeath.tokenCount], ["dead", 2, 1, 0]);
  assert.equal(await a.tokens(), 2);
  assert.equal((await records()).length, 1);
  await a.act(second.sessionId, "cash-out", 409);

  // 청산은 잔고가 목표 이상이어도 죽음입니다.
  const liquidated = await b.start();
  await finish(liquidated.sessionId, 20, "LIQUIDATED");
  assert.equal((await b.api("/games/current")).lastDeath.round, 1);

  // 직접 종료해도 같은 규칙으로 판정합니다.
  const manual = await b.start();
  await b.api(`/games/${manual.sessionId}/finish`, "POST", { requestId: randomUUID() });
  assert.equal((await b.current()), null);

  // 라운드가 높은 기록이 수익률보다 먼저입니다.
  const high = await b.start();
  await finish(high.sessionId, 90);
  await b.act(high.sessionId, "cash-out");
  assert.deepEqual(await a.api("/ranking"), [
    { rank: 1, nickname: "a", nicknameColor: null, clearedRound: 2, profitRate: 12 },
    { rank: 2, nickname: "b", nicknameColor: null, clearedRound: 1, profitRate: 90 },
  ]);
  const me = await b.api("/me");
  assert.deepEqual([me.bestRound, me.bestRate, me.tokenBalance], [1, 90, 1]);
});
