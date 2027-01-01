const express = require("express");
const { user, records } = require("../data");

const router = express.Router();

// GET /api/rankings : 수익률이 높은 순서로 20개와 내 최고 전적
router.get("/", (req, res) => {
  const sorted = [...records].sort((a, b) => b.returnRate - a.returnRate);
  res.json({
    rankings: sorted.slice(0, 20),
    myBest: sorted.find((r) => r.nickname === user.nickname) || null,
  });
});

module.exports = router;
