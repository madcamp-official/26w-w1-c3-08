const express = require("express");
const { user } = require("../data");

const router = express.Router();

// GET /api/me : 내 정보
router.get("/", (req, res) => {
  res.json({ nickname: user.nickname, tokens: user.tokens });
});

module.exports = router;
