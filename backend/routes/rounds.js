// 담당: A | 라운드: 시작, 현재 상태, 다음 라운드, 기록하기
// server.js에서 routes/game.js보다 먼저 연결하므로 POST /api/games는 이 파일이 처리합니다.
const router = require("express").Router();
const db = require("../store");
const requireLogin = require("../middleware/requireLogin");
const rounds = require("../services/rounds");
const { ApiError } = require("../engine");
const { startCost } = require("../config/gameRules");

router.post("/", requireLogin, async (req, res) => {
  const { symbol, initialSeed } = req.body ?? {};
  if ((symbol !== undefined && symbol !== "BTCUSDT") ||
      (initialSeed !== undefined && ![1000, "1000"].includes(initialSeed))) {
    throw new ApiError(400, "INVALID_INPUT", "랭킹 게임은 BTCUSDT, 1,000 USDT로 고정됩니다.");
  }
  const { created, game } = await db.transaction((store, client) => rounds.start(store, client, req.userId));
  res.status(created ? 201 : 200).json({ data: game });
});

router.get("/current", requireLogin, async (req, res) => {
  const run = await rounds.current(db, req.userId);
  res.set("Cache-Control", "no-store").json({
    data: rounds.describe(run) ?? null,
    lastDeath: run ? null : rounds.describe(await rounds.lastDeath(db, req.userId)) ?? null,
    start: { cost: startCost, ...rounds.plan(1) },
  });
});

router.post("/:id/next-round", requireLogin, async (req, res) => {
  const data = await db.transaction((store, client) => rounds.nextRound(store, client, req.userId, req.params.id));
  res.status(201).json({ data });
});

router.post("/:id/cash-out", requireLogin, async (req, res) => {
  const data = await db.transaction((store, client) => rounds.cashOut(store, client, req.userId, req.params.id));
  res.json({ data });
});

module.exports = router;
