// 담당: A | 게임 결과 저장. B는 이 함수만 호출합니다.
const db = require("../db");
require("../tables/users");

const insertRecord = db.prepare(
  "INSERT INTO game_records (user_id, stock_symbol, profit_rate) VALUES (?, ?, ?)"
);

// 예: saveGameResult({ userId: 1, stockSymbol: "005930", profitRate: 12.5 })
// 새 기록의 id를 돌려줍니다. 값이 잘못되었거나 없는 회원이면 Error를 던집니다.
function saveGameResult({ userId, stockSymbol, profitRate }) {
  if (!Number.isInteger(userId) || userId < 1) {
    throw new Error("userId는 1 이상의 정수여야 합니다.");
  }
  if (typeof stockSymbol !== "string" || stockSymbol.trim() === "") {
    throw new Error("stockSymbol은 비어 있지 않은 문자열이어야 합니다.");
  }
  if (!Number.isFinite(profitRate)) {
    throw new Error("profitRate는 숫자여야 합니다.");
  }
  return insertRecord.run(userId, stockSymbol, profitRate).lastInsertRowid;
}

module.exports = { saveGameResult };
