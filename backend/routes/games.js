const express = require("express");
const { user, games, records } = require("../data");
const {
  ROUND_SECONDS, MAX_LEVERAGE,
  round2, getPnl, getAsset, getReturnRate, createGame, updateGame, closePosition,
} = require("../game");

const router = express.Router();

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

// POST /api/games : 토큰 1개를 쓰고 게임 시작
router.post("/", (req, res) => {
  if (user.tokens < 1) {
    return res.status(400).json({ error: "토큰이 부족합니다." });
  }
  user.tokens -= 1;
  const game = createGame(games.length + 1);
  games.push(game);
  res.json({ id: game.id, tokens: user.tokens });
});

// GET /api/games/:id : 게임 상태
router.get("/:id", (req, res) => {
  const game = findGame(req, res);
  if (!game) return;
  res.json({
    price: game.price,
    prices: game.prices,
    timeLeft: ROUND_SECONDS - game.tick,
    asset: getAsset(game),
    returnRate: getReturnRate(game),
    status: game.status,
    registered: game.registered,
    position: game.position && { ...game.position, pnl: getPnl(game.position, game.price) },
  });
});

// POST /api/games/:id/order : Long 또는 Short 주문
router.post("/:id/order", (req, res) => {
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

// POST /api/games/:id/close : 포지션 정리
router.post("/:id/close", (req, res) => {
  const game = findGame(req, res);
  if (!game) return;
  if (!game.position) return res.status(400).json({ error: "열린 포지션이 없습니다." });

  const pnl = getPnl(game.position, game.price);
  closePosition(game, pnl);
  res.json({ pnl, asset: getAsset(game) });
});

// POST /api/games/:id/finish : 끝난 게임의 전적 등록
router.post("/:id/finish", (req, res) => {
  const game = findGame(req, res);
  if (!game) return;
  if (game.status !== "ended") return res.status(400).json({ error: "아직 끝나지 않은 게임입니다." });
  if (game.registered) return res.status(400).json({ error: "이미 등록한 전적입니다." });

  game.registered = true;
  const record = { nickname: user.nickname, returnRate: getReturnRate(game), round: 1 };
  records.push(record);
  res.json(record);
});

module.exports = router;
