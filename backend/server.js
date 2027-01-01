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

// ===== 게임 설정 =====
const START_PRICE = 1000;
const START_ASSET = 10000;
const ROUND_SECONDS = 300; // 5분
const MAX_LEVERAGE = 20;
const MAX_CHANGE = 0.01; // 1초에 최대 ±1%

// ===== 데이터 (나중에 DB로 바꿀 부분) =====
const user = { nickname: "플레이어01", tokens: 999 }; // 로그인을 만들기 전까지 쓰는 가짜 유저
const games = [];

// ===== 계산 함수 =====
const round2 = (n) => Math.round(n * 100) / 100; // 소수 둘째 자리까지

// 지금 정리하면 얼마를 벌거나 잃는지
function getPnl(position, price) {
  const diff = position.side === "long" ? price - position.entryPrice : position.entryPrice - price;
  return round2(diff * position.size);
}

// 총자산 = 남은 돈 + 담보금 + 현재 손익
function getAsset(game) {
  const p = game.position;
  return round2(p ? game.cash + p.margin + getPnl(p, game.price) : game.cash);
}

// 포지션을 끝내고 손익을 남은 돈에 더하기
function closePosition(game, pnl) {
  game.cash = round2(game.cash + game.position.margin + pnl);
  game.position = null;
}

// 지난 시간(초)만큼 가격을 움직이고 청산과 종료를 확인
function updateGame(game) {
  const passed = Math.min(ROUND_SECONDS, Math.floor((Date.now() - game.startedAt) / 1000));

  while (game.status === "playing" && game.tick < passed) {
    const change = (Math.random() * 2 - 1) * MAX_CHANGE;
    game.price = round2(game.price * (1 + change));
    game.prices.push(game.price);
    game.tick += 1;

    const p = game.position;
    if (p) {
      const liquidated = p.side === "long" ? game.price <= p.liquidationPrice : game.price >= p.liquidationPrice;
      if (liquidated) closePosition(game, -p.margin); // 담보금만 잃음 (Isolated)
    }

    if (game.tick >= ROUND_SECONDS || getAsset(game) <= 0) {
      if (game.position) closePosition(game, getPnl(game.position, game.price)); // 끝나면 자동 정리
      game.status = "ended";
    }
  }
}

// 주소의 :id로 게임을 찾아 최신 상태로 만들기
function findGame(req, res) {
  const game = games.find((g) => g.id === Number(req.params.id));
  if (!game) {
    res.status(404).json({ error: "게임이 없습니다." });
    return null;
  }
  updateGame(game);
  return game;
}

// ===== API =====
// 내 정보
app.get("/api/me", (req, res) => {
  res.json(user);
});

// ① 게임 시작
app.post("/api/games", (req, res) => {
  if (user.tokens < 1) {
    return res.status(400).json({ error: "토큰이 부족합니다." });
  }
  user.tokens -= 1;
  const game = {
    id: games.length + 1,
    status: "playing",
    price: START_PRICE,
    prices: [START_PRICE],
    cash: START_ASSET, // 담보금을 뺀 남은 돈
    position: null,
    startedAt: Date.now(),
    tick: 0, // 가격이 움직인 횟수
  };
  games.push(game);
  res.json({ id: game.id, tokens: user.tokens });
});

// ② 게임 상태
app.get("/api/games/:id", (req, res) => {
  const game = findGame(req, res);
  if (!game) return;
  res.json({
    price: game.price,
    prices: game.prices,
    timeLeft: ROUND_SECONDS - game.tick,
    asset: getAsset(game),
    status: game.status,
    position: game.position && { ...game.position, pnl: getPnl(game.position, game.price) },
  });
});

// ③ 주문
app.post("/api/games/:id/order", (req, res) => {
  const game = findGame(req, res);
  if (!game) return;

  const { side, leverage, size } = req.body || {};
  const fail = (error) => res.status(400).json({ error });
  if (game.status !== "playing") return fail("끝난 게임입니다.");
  if (game.position) return fail("이미 열린 포지션이 있습니다.");
  if (side !== "long" && side !== "short") return fail("방향은 long 또는 short여야 합니다.");
  if (!Number.isInteger(leverage) || leverage < 1 || leverage > MAX_LEVERAGE) {
    return fail(`레버리지는 1~${MAX_LEVERAGE} 사이의 정수여야 합니다.`);
  }
  if (!Number.isSafeInteger(size) || size < 1) return fail("Size는 1 이상의 정수여야 합니다.");

  const margin = round2((game.price * size) / leverage);
  if (margin > game.cash) return fail(`담보금이 부족합니다. 필요한 담보금: ${margin} G`);

  const direction = side === "long" ? -1 : 1;
  game.cash = round2(game.cash - margin);
  game.position = {
    side,
    leverage,
    size,
    margin,
    entryPrice: game.price, // 화면이 아니라 서버의 가격을 사용
    liquidationPrice: round2(game.price * (1 + direction / leverage)),
  };
  res.json({ position: { ...game.position, pnl: 0 } });
});

// ④ 정리
app.post("/api/games/:id/close", (req, res) => {
  const game = findGame(req, res);
  if (!game) return;
  if (!game.position) return res.status(400).json({ error: "열린 포지션이 없습니다." });

  const pnl = getPnl(game.position, game.price);
  closePosition(game, pnl);
  res.json({ pnl, asset: getAsset(game) });
});

app.listen(PORT, () => {
  console.log(`서버 실행 중: http://localhost:${PORT}`);
});
