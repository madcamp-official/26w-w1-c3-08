// 담당: A | 상점: 아이템 목록, 구매
const router = require("express").Router();
const db = require("../store");
const requireLogin = require("../middleware/requireLogin");
const { ApiError } = require("../engine");
const { spendTokens } = require("../services/wallet");

router.get("/shop/items", requireLogin, async (req, res) => {
  const { rows: [user] } = await db.query("SELECT token_balance FROM users WHERE id=$1", [req.userId]);
  if (!user) throw new ApiError(401, "UNAUTHENTICATED", "로그인이 필요합니다.");
  const { rows: items } = await db.query(`SELECT id, code, name, type, value, price,
      EXISTS (SELECT 1 FROM user_items WHERE user_id=$1 AND item_id=items.id) AS owned
    FROM items WHERE is_active ORDER BY id`, [req.userId]);
  res.json({ tokenBalance: user.token_balance, items });
});

router.post("/shop/items/:id/purchase", requireLogin, async (req, res) => {
  const id = /^[1-9]\d{0,8}$/.test(req.params.id) ? Number(req.params.id) : 0;
  const tokenBalance = await db.inTransaction(async client => {
    const { rows: [item] } = await client.query("SELECT price FROM items WHERE id=$1 AND is_active", [id]);
    if (!item) throw new ApiError(404, "ITEM_NOT_FOUND", "아이템을 찾을 수 없습니다.");
    // 기본키 덕분에 동시에 사도 한 요청만 저장됩니다. 토큰이 부족하면 이 저장도 취소됩니다.
    const added = await client.query(
      "INSERT INTO user_items(user_id,item_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [req.userId, id]);
    if (!added.rowCount) throw new ApiError(409, "ALREADY_OWNED", "이미 구매한 아이템입니다.");
    return spendTokens(client, req.userId, item.price);
  });
  res.status(201).json({ itemId: id, tokenBalance });
});

module.exports = router;
