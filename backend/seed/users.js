const bcrypt = require("bcrypt");
const db = require("../store");

async function seed() {
  if (process.env.NODE_ENV === "production") throw new Error("운영 환경에서는 테스트 계정을 생성할 수 없습니다.");
  await db.initialize();
  const hash = await bcrypt.hash("test1234", 12);
  await db.inTransaction(async client => {
    for (let i = 1; i <= 4; i++) {
      await client.query("INSERT INTO users(username,nickname,password_hash) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING",
        ["test" + i, "테스트" + i, hash]);
    }
  });
}
seed().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(db.close);
