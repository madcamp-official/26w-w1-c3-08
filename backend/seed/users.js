// 담당: A | 테스트 회원과 가짜 게임 결과 넣기: npm run seed:users
const { isProduction } = require("../env");

if (isProduction) {
  console.error("production에서는 seed를 실행할 수 없습니다.");
  process.exit(1);
}

const bcrypt = require("bcrypt");
const db = require("../db");
require("../tables/users");
const { saveGameResult } = require("../services/gameRecords");

// 비밀번호는 모두 test1234
const users = [
  { id: 1, username: "test1", nickname: "테스트1", results: [12.5, -3.2] },
  { id: 2, username: "test2", nickname: "테스트2", results: [8.1, 21.4] },
  { id: 3, username: "test3", nickname: "테스트3", results: [-15.7] },
  { id: 4, username: "test4", nickname: "테스트4", results: [4.6, 0] },
];

const findUser = db.prepare("SELECT id FROM users WHERE username = ?");
const insertUser = db.prepare("INSERT INTO users (id, username, nickname, password_hash) VALUES (?, ?, ?, ?)");
const passwordHash = bcrypt.hashSync("test1234", 10);

const seed = db.transaction(() => {
  let added = 0;
  for (const user of users) {
    if (findUser.get(user.username)) continue; // 이미 있으면 회원도 결과도 넣지 않음
    insertUser.run(user.id, user.username, user.nickname, passwordHash);
    for (const profitRate of user.results) {
      saveGameResult({ userId: user.id, stockSymbol: "0TEST1", profitRate });
    }
    added += 1;
  }
  return added;
});

try {
  console.log(`테스트 회원 ${seed()}명을 추가했습니다.`);
} catch (error) {
  if (!String(error.code).startsWith("SQLITE_CONSTRAINT")) throw error;
  console.error("테스트 회원의 id나 닉네임을 다른 회원이 쓰고 있습니다. 서버를 끄고 game.db를 지운 뒤 다시 실행하세요.");
  process.exitCode = 1;
}
