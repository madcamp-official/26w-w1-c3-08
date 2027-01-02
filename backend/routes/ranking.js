const router = require("express").Router();
const db = require("../store");

router.get("/ranking", async (req, res) => {
  const result = await db.query(`SELECT nickname, max(profit_rate)::float8 AS "profitRate",
      rank() OVER (ORDER BY max(profit_rate) DESC)::int AS rank
    FROM game_records JOIN users ON users.id = user_id
    GROUP BY users.id ORDER BY rank, users.id LIMIT 10`);
  res.json(result.rows);
});
module.exports = router;
