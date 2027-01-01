const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json()); // 화면이 보낸 JSON 읽기
app.use(express.static(path.join(__dirname, "../frontend"))); // frontend 폴더 보여주기

// API 연결: 주소 앞부분 → 처리할 파일
app.use("/api/me", require("./routes/user"));
app.use("/api/games", require("./routes/games"));
app.use("/api/rankings", require("./routes/rankings"));
app.use("/api/shop", require("./routes/shop"));

app.listen(PORT, () => {
  console.log(`서버 실행 중: http://localhost:${PORT}`);
});
