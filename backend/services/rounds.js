// 담당: A | 라운드 진행(game_runs 표). 5분 게임 한 판이 한 라운드입니다.
const engine = require("../engine");
const { ApiError } = engine;
const { spendTokens, addTokens } = require("./wallet");
const { startCost, targetRate, reward } = require("../config/gameRules");

const plan = round => ({ round, targetRate: targetRate(round), reward: reward(round) });
const notNow = () => new ApiError(409, "INVALID_ACTION", "지금은 할 수 없는 동작입니다.");

function describe(run) {
  return run && {
    id: run.current_session_id, sessionId: run.current_session_id, status: run.status, round: run.round,
    targetRate: Number(run.target_rate), tokenCount: run.token_count, reward: reward(run.round),
    profitRate: run.cleared_rate === null ? null : Number(run.cleared_rate),
    ...(run.status === "dead" && { lostTokens: run.lost_tokens }),
    nextRound: plan(run.round + 1),
  };
}

// 진행 중이거나 선택 대기인 게임
async function current(client, userId) {
  return (await client.query(
    "SELECT * FROM game_runs WHERE user_id=$1 AND status IN ('playing','round_cleared')", [userId])).rows[0];
}

// 가장 최근 게임이 죽음으로 끝났을 때만 알려 줍니다.
async function lastDeath(client, userId) {
  const { rows: [run] } = await client.query(
    "SELECT * FROM game_runs WHERE user_id=$1 ORDER BY id DESC LIMIT 1", [userId]);
  return run?.status === "dead" ? run : undefined;
}

// 이 파일의 트랜잭션은 모두 회원 행을 먼저 잠가 교착 상태를 막습니다.
async function lockUser(store, userId) {
  if (!await store.users.lock(userId)) throw new ApiError(401, "UNAUTHENTICATED", "로그인이 필요합니다.");
}

async function start(store, client, userId) {
  await lockUser(store, userId);
  const existing = await current(client, userId);
  const sessionId = existing?.current_session_id ?? (await store.sessions.active(userId))?.id;
  if (sessionId) {
    const session = await store.sessions.owned(sessionId, userId);
    return { created: false, game: { ...await engine.state(store, session), run: describe(existing) ?? null } };
  }
  await spendTokens(client, userId, startCost);
  const session = await engine.create(store, userId, "BTCUSDT", 1000);
  const { rows: [run] } = await client.query(`INSERT INTO game_runs(user_id,current_session_id,round,target_rate)
    VALUES ($1,$2,1,$3) RETURNING *`, [userId, session.id, targetRate(1)]);
  return { created: true, game: { ...await engine.state(store, session), run: describe(run) } };
}

async function checkOwner(client, userId, sessionId) {
  const { rows: [session] } = await client.query("SELECT user_id FROM game_sessions WHERE id=$1", [sessionId]);
  if (!session) throw new ApiError(404, "NOT_FOUND", "게임을 찾을 수 없습니다.");
  if (session.user_id !== userId) throw new ApiError(403, "FORBIDDEN", "내 게임이 아닙니다.");
}

async function nextRound(store, client, userId, sessionId) {
  await lockUser(store, userId);
  await checkOwner(client, userId, sessionId);
  const run = await current(client, userId);
  if (run?.status !== "round_cleared" || run.current_session_id !== sessionId) throw notNow();
  const session = await engine.create(store, userId, "BTCUSDT", 1000);
  const { rows: [next] } = await client.query(`UPDATE game_runs
    SET status='playing', round=round+1, target_rate=$3, current_session_id=$4
    WHERE id=$1 AND status='round_cleared' AND current_session_id=$2 RETURNING *`,
  [run.id, sessionId, targetRate(run.round + 1), session.id]);
  if (!next) throw notNow();
  return { ...await engine.state(store, session), run: describe(next) };
}

async function cashOut(store, client, userId, sessionId) {
  const { saveRecord } = require("./gameRecords");
  await lockUser(store, userId);
  await checkOwner(client, userId, sessionId);
  const { rows: [run] } = await client.query(`UPDATE game_runs SET status='cashed_out', ended_at=now()
    WHERE user_id=$1 AND current_session_id=$2 AND status='round_cleared' RETURNING *`, [userId, sessionId]);
  if (!run) throw notNow();
  const tokenBalance = await addTokens(client, userId, run.token_count);
  await saveRecord(client, { sessionId, userId, clearedRound: run.round,
    profitRate: run.cleared_rate, tokensEarned: run.token_count });
  return { run: describe(run), tokenBalance };
}

// 게임이 끝나는 트랜잭션 안에서 성공과 죽음을 판정합니다. 라운드에 속하지 않은 예전 게임이면 false입니다.
async function settle(client, session) {
  const { rows: [run] } = await client.query(
    "SELECT * FROM game_runs WHERE current_session_id=$1 FOR UPDATE", [session.id]);
  if (!run) return false;
  if (run.status !== "playing") return true;
  const { reason, profitRate } = session.ended;
  if (reason !== "LIQUIDATED" && profitRate >= Number(run.target_rate)) {
    await client.query(`UPDATE game_runs SET status='round_cleared', token_count=token_count+$2, cleared_rate=$3
      WHERE id=$1`, [run.id, reward(run.round), profitRate]);
  } else {
    await client.query(`UPDATE game_runs SET status='dead', lost_tokens=token_count, token_count=0, ended_at=now()
      WHERE id=$1`, [run.id]);
  }
  return true;
}

module.exports = { plan, describe, current, lastDeath, start, nextRound, cashOut, settle };
