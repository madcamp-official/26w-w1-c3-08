const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const { Client } = require("pg");

test("지갑, 상점, 마이페이지", async t => {
  delete process.env.DEV_USER_ID;
  const schema = "shop_test_" + randomUUID().replaceAll("-", "");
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
  // 기능을 추가하기 전에 가입한 회원이 있는 DB를 흉내 냅니다.
  await admin.query(`CREATE TABLE ${schema}.users (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, username TEXT NOT NULL UNIQUE,
    nickname TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT now())`);
  await admin.query(`INSERT INTO ${schema}.users(username,nickname,password_hash) VALUES ('old','old','x')`);
  process.env.PGOPTIONS = "-c search_path=" + schema;
  db = require("./store");
  server = await require("./server").start(0);
  if (!server.listening) await once(server, "listening");

  let cookie = "";
  async function api(path, method = "GET", body, status = 200) {
    const res = await fetch("http://127.0.0.1:" + server.address().port + "/api" + path, {
      method, headers: { cookie, "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const json = await res.json();
    if (status !== null) assert.equal(res.status, status, JSON.stringify(json));
    if (res.headers.has("set-cookie")) cookie = res.headers.get("set-cookie").split(";")[0];
    return status === null ? res.status : json;
  }
  const setTokens = count => db.query("UPDATE users SET token_balance=$1 WHERE username='buyer'", [count]);
  const user = { username: "buyer", nickname: "buyer", password: "test-pass" };

  const balance = async name =>
    (await db.query("SELECT token_balance FROM users WHERE username=$1", [name])).rows[0].token_balance;
  assert.equal(await balance("old"), 3);
  await db.query("UPDATE users SET token_balance=1 WHERE username='old'");
  await db.initialize();
  assert.equal(await balance("old"), 1, "다시 실행해도 또 지급하지 않음");
  assert.equal((await db.query("SELECT * FROM items")).rowCount, 4);
  // 테마가 생기기 전의 DB도 서버를 켜면 바뀝니다.
  await db.query(`DELETE FROM items WHERE type='theme'; ALTER TABLE users DROP COLUMN theme_item_id;
    ALTER TABLE items DROP CONSTRAINT items_type_check;
    ALTER TABLE items ADD CONSTRAINT items_type_check CHECK (type IN ('nickname_color'))`);
  await db.initialize();
  await db.initialize();
  assert.equal((await db.query("SELECT * FROM items WHERE code='theme_garden' AND price=30")).rowCount, 1);

  for (const [path, method] of [["/shop/items"], ["/shop/items/1/purchase", "POST"], ["/me/items"],
    ["/me/nickname-color", "PUT"], ["/me/theme", "PUT"], ["/me/free-token", "POST"]]) await api(path, method, undefined, 401);

  await api("/signup", "POST", user, 201);
  await api("/login", "POST", user);
  let me = await api("/me");
  assert.equal(me.tokenBalance, 3);
  assert.equal(me.nicknameColor, null);
  const { items } = await api("/shop/items");
  const red = items.find(item => item.value === "red"), blue = items.find(item => item.value === "blue");
  assert.equal(red.owned, false);
  const buy = (item, status) => api(`/shop/items/${item.id}/purchase`, "POST", undefined, status);
  const wear = (itemId, status) => api("/me/nickname-color", "PUT", { itemId }, status);

  await setTokens(4);
  await buy(red, 409);
  assert.equal(await balance("buyer"), 4);
  assert.deepEqual(await api("/me/items"), []);
  await wear(red.id, 403);
  await wear(999, 404);
  await api("/me/nickname-color", "PUT", {}, 400);
  await buy({ id: 999 }, 404);
  await buy({ id: "abc" }, 404);

  await setTokens(5);
  assert.equal((await buy(red, 201)).tokenBalance, 0);
  await buy(red, 409);
  await setTokens(20);
  assert.deepEqual((await Promise.all([buy(blue, null), buy(blue, null)])).sort(), [201, 409]);
  assert.equal(await balance("buyer"), 15, "동시에 사도 한 번만 차감");
  assert.equal((await api("/shop/items")).items.filter(item => item.type === "nickname_color").every(item => item.owned), true);

  assert.deepEqual((await api("/me/items")).map(item => item.isUsing), [false, false]);
  assert.equal((await api("/me")).nicknameColor, null);
  await wear(red.id);
  await api("/logout", "POST");
  await api("/login", "POST", user);
  assert.equal((await api("/me")).nicknameColor, "red");
  await wear(blue.id);
  assert.deepEqual((await api("/me/items")).filter(item => item.isUsing).map(item => item.value), ["blue"]);

  // 테마: 구매와 사용은 따로이고, 닉네임 색과 함께 쓸 수 있습니다.
  const garden = (await api("/shop/items")).items.find(item => item.value === "garden");
  const useTheme = (itemId, status) => api("/me/theme", "PUT", { itemId }, status);
  await useTheme(garden.id, 403);
  await setTokens(29);
  await buy(garden, 409);
  assert.equal(await balance("buyer"), 29);
  await setTokens(30);
  assert.deepEqual((await Promise.all([buy(garden, null), buy(garden, null)])).sort(), [201, 409]);
  assert.equal(await balance("buyer"), 0);
  assert.equal((await api("/me")).theme, null);
  assert.match((await useTheme(blue.id, 400)).error.message, /테마 아이템이 아닙니다/);
  await wear(garden.id, 400);
  await useTheme(999, 404);
  await api("/me/theme", "PUT", {}, 400);
  assert.equal((await useTheme(garden.id)).theme, "garden");
  assert.deepEqual((await api("/me/items")).filter(item => item.isUsing).map(item => item.value).sort(), ["blue", "garden"]);
  await api("/logout", "POST");
  const other = { username: "other", nickname: "other", password: "test-pass" };
  await api("/signup", "POST", other, 201);
  await api("/login", "POST", other);
  assert.equal((await api("/me")).theme, null);
  await useTheme(garden.id, 403);
  await api("/logout", "POST");
  await api("/login", "POST", user);
  me = await api("/me");
  assert.deepEqual([me.theme, me.nicknameColor], ["garden", "blue"]);
  assert.equal((await useTheme(null)).theme, null);
  assert.equal((await api("/me")).nicknameColor, "blue");
  await setTokens(15);

  // 랭킹에는 전적이 있어야 나오므로 전적만 직접 넣습니다.
  await db.query(`INSERT INTO binance_candles VALUES ('BTCUSDT',0,1,1,1,1,0,1,1,1,1)`);
  await db.query(`INSERT INTO market_windows VALUES ('BTCUSDT',0)`);
  const addGame = (id, status) => db.query(`INSERT INTO game_sessions(id,user_id,status,snapshot)
    SELECT $1,id,$2,'{"symbol":"BTCUSDT","marketStart":0}' FROM users WHERE username='buyer'`, [id, status]);
  await addGame("done", "ENDED");
  await db.query(`INSERT INTO game_records(game_session_id,user_id,stock_symbol,profit_rate,cleared_round)
    SELECT 'done',id,'BTCUSDT',7,1 FROM users WHERE username='buyer'`);
  assert.equal((await api("/ranking"))[0].nicknameColor, "blue");
  assert.equal((await wear(null)).nicknameColor, null);
  assert.equal((await api("/ranking"))[0].nicknameColor, null);

  const free = status => api("/me/free-token", "POST", undefined, status);
  await free(409);
  await setTokens(0);
  // 진행 중인 게임이 있으면 받을 수 없습니다.
  await db.query("UPDATE game_sessions SET status='RUNNING' WHERE id='done'");
  await free(409);
  await db.query("UPDATE game_sessions SET status='ENDED' WHERE id='done'");
  assert.deepEqual((await Promise.all([free(null), free(null)])).sort(), [200, 409]);
  assert.equal(await balance("buyer"), 1);
  await setTokens(0);
  await free(409);
  await db.query("UPDATE users SET last_free_token_on = last_free_token_on - 1 WHERE username='buyer'");
  assert.equal((await free()).tokenBalance, 1);

  const { spendTokens, addTokens } = require("./services/wallet");
  const { id } = await api("/me");
  await assert.rejects(db.inTransaction(async client => {
    await addTokens(client, id, 2);
    await spendTokens(client, id, 4);
  }), /토큰이 부족/);
  assert.equal(await balance("buyer"), 1, "실패하면 모두 되돌림");
});
