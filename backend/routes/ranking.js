const router = require("express").Router();
const db = require("../store");

router.get("/ranking", async (req, res) => {
  // 회원별 최고 기록 1개: 높은 라운드, 높은 수익률, 먼저 달성한 순서
  const result = await db.query(`SELECT row_number() OVER (ORDER BY best.cleared_round DESC, best.profit_rate DESC,
        best.played_at, best.user_id)::int AS rank,
      nickname, items.value AS "nicknameColor", best.cleared_round AS "clearedRound", best.profit_rate::float8 AS "profitRate"
    FROM (SELECT DISTINCT ON (user_id) * FROM game_records WHERE cleared_round IS NOT NULL
      ORDER BY user_id, cleared_round DESC, profit_rate DESC, played_at) best
    JOIN users ON users.id = best.user_id LEFT JOIN items ON items.id = nickname_item_id
    ORDER BY rank LIMIT 10`);
  res.json(result.rows);
});
module.exports = router;
