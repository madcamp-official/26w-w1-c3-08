// 담당: A | 지갑 토큰. client는 진행 중인 트랜잭션의 DB 연결입니다.
const { ApiError } = require("../engine");

function checkAmount(amount) {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error("토큰 수는 0 이상의 정수여야 합니다.");
}

async function spendTokens(client, userId, amount) {
  checkAmount(amount);
  const { rows: [user] } = await client.query(`UPDATE users SET token_balance = token_balance - $2
    WHERE id = $1 AND token_balance >= $2 RETURNING token_balance`, [userId, amount]);
  if (!user) throw new ApiError(409, "NOT_ENOUGH_TOKENS", "토큰이 부족합니다.");
  return user.token_balance;
}

async function addTokens(client, userId, amount) {
  checkAmount(amount);
  const { rows: [user] } = await client.query(
    "UPDATE users SET token_balance = token_balance + $2 WHERE id = $1 RETURNING token_balance", [userId, amount]);
  if (!user) throw new Error("토큰을 받을 회원이 없습니다.");
  return user.token_balance;
}

module.exports = { spendTokens, addTokens };
