// 담당: A | 기록 저장
const rounds = require("./rounds");

// 기록하기를 선택했을 때만 저장합니다. 종목은 게임 표에서 읽습니다.
function saveRecord(client, { sessionId, userId, clearedRound, profitRate, tokensEarned }) {
  return client.query(`INSERT INTO game_records
      (game_session_id,user_id,stock_symbol,profit_rate,cleared_round,tokens_earned)
    SELECT id,$2,symbol,$3,$4,$5 FROM game_sessions WHERE id=$1`,
  [sessionId, userId, profitRate, clearedRound, tokensEarned]);
}

// 엔진이 게임을 끝내는 트랜잭션 안에서 호출합니다.
async function saveGameResult(client, session) {
  if (await rounds.settle(client, session)) return;
  // 라운드 기능을 추가하기 전에 시작한 게임은 예전처럼 저장합니다.
  await client.query(`INSERT INTO game_records (game_session_id,user_id,stock_symbol,profit_rate)
    VALUES ($1,$2,$3,$4) ON CONFLICT (game_session_id) DO NOTHING`,
  [session.id, session.userId, session.symbol, session.ended.profitRate]);
}
module.exports = { saveRecord, saveGameResult };
