const express = require("express");
const { user } = require("../data");

const router = express.Router();
const FREE_TOKENS = 3;

// 시연용 상품. 실제 결제는 없음
const products = [
  { id: 1, name: "게임 토큰 5개", description: "게임 입장에 사용하는 토큰이에요.", price: 1000 },
  { id: 2, name: "닉네임 색상", description: "순위에 표시되는 닉네임을 꾸며요.", price: 500 },
  { id: 3, name: "서바이버 칭호", description: "프로필에 붙이는 예시 칭호예요.", price: 800 },
];

// GET /api/shop : 상품 목록
router.get("/", (req, res) => {
  res.json(products);
});

// POST /api/shop/free-tokens : 토큰을 3개까지 무료로 채우기
router.post("/free-tokens", (req, res) => {
  if (user.tokens >= FREE_TOKENS) {
    return res.status(400).json({ error: `토큰이 ${FREE_TOKENS}개보다 적을 때 받을 수 있습니다.` });
  }
  user.tokens = FREE_TOKENS;
  res.json({ tokens: user.tokens });
});

module.exports = router;
