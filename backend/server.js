const express = require("express");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json()); // 화면이 보낸 JSON 읽기
app.use(express.static(path.join(__dirname, "../frontend"))); // frontend 폴더 보여주기

// 서버가 켜져 있는지 확인
app.get("/api/health", (req, res) => {
  res.json({ message: "서버 연결 성공!" });
});

// 롱 포지션의 손익 계산
app.post("/api/long", (req, res) => {
  const { margin, leverage, change } = req.body || {};

  // 화면에서 온 값은 믿지 않고 서버에서 다시 검사
  if (!Number.isFinite(margin) || margin <= 0) {
    return res.status(400).json({ error: "담보금은 0보다 커야 합니다." });
  }
  if (!Number.isInteger(leverage) || leverage < 1 || leverage > 20) {
    return res.status(400).json({ error: "배율은 1~20 사이의 정수여야 합니다." });
  }
  if (!Number.isFinite(change) || change < -100) {
    return res.status(400).json({ error: "가격 변화를 올바르게 입력하세요." });
  }

  const profit = (margin * leverage * change) / 100;
  const liquidated = profit <= -margin; // 손실이 담보금만큼 커지면 청산
  const pnl = liquidated ? -margin : Math.round(profit * 100) / 100;

  res.json({ pnl, liquidated });
});

app.listen(PORT, () => {
  console.log(`서버 실행 중: http://localhost:${PORT}`);
});
