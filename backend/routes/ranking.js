// 담당: A | 랭킹
const express = require("express");

const router = express.Router();
const notReady = (req, res) => res.status(501).json({ error: "아직 구현되지 않았습니다." });

// TODO(A) GET /api/ranking : 상위 10명
// - 회원별 최고 수익률을 기준으로 높은 순서대로 정렬합니다. (임시 기준)
// - 보내는 값: rank, nickname, profitRate
// - SQL에 값을 넣을 때는 ?를 사용합니다.
router.get("/ranking", notReady);

module.exports = router;
