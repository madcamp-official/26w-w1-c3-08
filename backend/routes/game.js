// 담당: B | 게임 시작, 상태, 주문, 다음 날짜, 종료
const express = require("express");
const requireLogin = require("../middleware/requireLogin");

const router = express.Router();
const notReady = (req, res) => res.status(501).json({ error: "아직 구현되지 않았습니다." });

// 이 파일의 모든 API는 로그인이 필요합니다. 사용자는 항상 req.userId로 확인합니다.
router.use(requireLogin);

// TODO(B) 모든 API에서 지킬 점
// - 진행 중인 게임은 서버 메모리에 보관합니다. (임시 기준)
// - 게임마다 주인의 userId를 저장하고, 주인이 아니면 403을 보냅니다.
// - 미래 날짜의 차트는 브라우저로 보내지 않습니다.
// - SQL에 값을 넣을 때는 ?를 사용합니다.

// TODO(B) POST /api/games : 게임 시작
// - stocks에서 종목을 고르고, req.userId를 주인으로 저장합니다.
router.post("/", notReady);

// TODO(B) GET /api/games/:id : 게임 상태와 현재 날짜까지의 차트
router.get("/:id", notReady);

// TODO(B) POST /api/games/:id/orders : 매수, 매도
// - 가격은 브라우저가 보낸 값이 아니라 서버의 현재 날짜 가격을 사용합니다.
router.post("/:id/orders", notReady);

// TODO(B) POST /api/games/:id/next : 다음 날짜로 진행
router.post("/:id/next", notReady);

// TODO(B) POST /api/games/:id/finish : 게임 종료, 결과 저장
// - 수익률은 서버에서 계산하고, 같은 게임을 두 번 저장하지 않습니다.
// - game_records에 직접 INSERT하지 않고 아래 함수를 호출합니다.
//   const { saveGameResult } = require("../services/gameRecords");
//   saveGameResult({ userId: req.userId, stockSymbol, profitRate });
router.post("/:id/finish", notReady);

module.exports = router;
