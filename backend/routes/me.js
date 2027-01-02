// 담당: A | 마이페이지: 내 아이템, 닉네임 색, 테마, 무료 토큰
const router = require("express").Router();
const db = require("../store");
const requireLogin = require("../middleware/requireLogin");
const { ApiError } = require("../engine");
const { freeTokens, timeZone } = require("../config/gameRules");

router.get("/me/items", requireLogin, async (req, res) => {
  const { rows } = await db.query(`SELECT items.id, name, type, value, purchased_at AS "purchasedAt",
      coalesce(items.id IN (users.nickname_item_id, users.theme_item_id), false) AS "isUsing"
    FROM user_items JOIN items ON items.id = item_id JOIN users ON users.id = user_id
    WHERE user_id=$1 ORDER BY purchased_at, items.id`, [req.userId]);
  res.json(rows);
});

// 가진 아이템을 사용하거나(itemId) 기본값으로 되돌립니다(null). column은 아래 두 곳에서만 정합니다.
async function wear(req, type, column, wrongType) {
  const itemId = req.body?.itemId;
  if (itemId === null) {
    await db.query(`UPDATE users SET ${column}=NULL WHERE id=$1`, [req.userId]);
    return null;
  }
  if (!(Number.isInteger(itemId) && itemId > 0 && itemId <= 2147483647)) {
    throw new ApiError(400, "INVALID_INPUT", "사용할 아이템을 확인하세요.");
  }
  const { rows: [item] } = await db.query(`SELECT type, value,
      EXISTS (SELECT 1 FROM user_items WHERE user_id=$1 AND item_id=items.id) AS owned
    FROM items WHERE id=$2`, [req.userId, itemId]);
  if (!item) throw new ApiError(404, "ITEM_NOT_FOUND", "아이템을 찾을 수 없습니다.");
  if (item.type !== type) throw new ApiError(400, "WRONG_ITEM_TYPE", wrongType);
  if (!item.owned) throw new ApiError(403, "ITEM_NOT_OWNED", "먼저 아이템을 구매하세요.");
  await db.query(`UPDATE users SET ${column}=$2 WHERE id=$1`, [req.userId, itemId]);
  return item.value;
}

router.put("/me/nickname-color", requireLogin, async (req, res) => {
  res.json({ nicknameColor: await wear(req, "nickname_color", "nickname_item_id", "닉네임 색 아이템이 아닙니다.") });
});

router.put("/me/theme", requireLogin, async (req, res) => {
  res.json({ theme: await wear(req, "theme", "theme_item_id", "테마 아이템이 아닙니다.") });
});

router.post("/me/free-token", requireLogin, async (req, res) => {
  // 조건 확인과 지급을 한 번에 처리해 동시에 눌러도 한 번만 지급합니다.
  const { rows: [user] } = await db.query(`UPDATE users
    SET token_balance = token_balance + $2, last_free_token_on = (now() AT TIME ZONE $3)::date
    WHERE id=$1 AND token_balance = 0
      AND (last_free_token_on IS NULL OR last_free_token_on < (now() AT TIME ZONE $3)::date)
      AND NOT EXISTS (SELECT 1 FROM game_sessions WHERE user_id=$1 AND status='RUNNING')
      AND NOT EXISTS (SELECT 1 FROM game_runs WHERE user_id=$1 AND status IN ('playing','round_cleared'))
    RETURNING token_balance AS "tokenBalance"`, [req.userId, freeTokens, timeZone]);
  if (!user) throw new ApiError(409, "FREE_TOKEN_UNAVAILABLE", "지금은 무료 토큰을 받을 수 없습니다.");
  res.json(user);
});

module.exports = router;
