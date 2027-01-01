// ===== 게임 설정 =====
const START_PRICE = 1000;
const START_ASSET = 10000;
const ROUND_SECONDS = 300; // 5분
const MAX_LEVERAGE = 20;
const MAX_CHANGE = 0.01; // 1초에 최대 ±1%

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

// 처음 자산과 비교한 수익률(%)
function getReturnRate(game) {
  return round2(((getAsset(game) - START_ASSET) / START_ASSET) * 100);
}

// 새 게임 만들기
function createGame(id) {
  return {
    id,
    status: "playing",
    registered: false, // 전적을 등록했는지
    price: START_PRICE,
    prices: [START_PRICE],
    cash: START_ASSET, // 담보금을 뺀 남은 돈
    position: null,
    startedAt: Date.now(),
    tick: 0, // 가격이 움직인 횟수
  };
}

module.exports = {
  ROUND_SECONDS, MAX_LEVERAGE,
  round2, getPnl, getAsset, getReturnRate, createGame, updateGame, closePosition,
};
