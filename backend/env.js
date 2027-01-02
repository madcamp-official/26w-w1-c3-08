// 담당: 공통 | .env 읽기. 서버마다 다른 값은 코드가 아니라 .env에 적습니다.
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env"), quiet: true });

module.exports = {
  isProduction: process.env.NODE_ENV === "production",
  port: process.env.PORT || 3000,
  sessionSecret: process.env.SESSION_SECRET,
  // 상대 경로는 backend/ 폴더를 기준으로 합니다.
  dbPath: path.resolve(__dirname, process.env.DB_PATH || "game.db"),
};
