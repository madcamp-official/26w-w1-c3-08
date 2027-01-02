# 랭킹 게임

회원가입 → 로그인 → main.html → game.html?id=게임ID → 결과 → ranking.html 순으로 이동합니다.
상점과 토큰은 보류합니다.

- BTCUSDT, 1,000 USDT, 격리 1~105배, 체결 수수료 0.04%, 유지증거금률 0.5%입니다.
- 5분간 초당 1분봉 한 개를 자동 재생합니다. 일시정지와 배속 변경은 없습니다.
- 서버는 실제 경과 시간을 기준으로 빠진 봉을 순서대로 처리합니다. 창을 닫아도 계속 진행하고 재시작 시 누락된 구간을 처리합니다.
- 시장가와 지정가를 지원합니다. 1분봉의 고가·저가로 체결 여부를 판단하고 Mark 가격으로 청산합니다. 실제 거래소 체결과 차이가 있을 수 있습니다.
- 사용자 종료, 시간 만료, 강제 청산 시 주문을 정리하고 잔고와 결과를 한 트랜잭션으로 저장합니다.
- 수익률은 (최종 잔고 − 1,000) ÷ 1,000 × 100입니다. 회원별 최고 수익률 상위 10명을 표시하며 동점은 공동 순위입니다.

## API

회원가입과 로그인은 JSON을 받습니다. 로그인 쿠키는 7일 동안 유지됩니다.

| 메서드와 경로 | 기능 |
|---|---|
| POST /api/signup | username, nickname, password |
| POST /api/login | username, password |
| POST /api/logout | 로그인 세션 삭제 |
| GET /api/me | 내 정보와 bestRate |
| GET /api/ranking | 회원별 최고 수익률과 순위 |
| POST /api/games | 게임 시작 |
| GET /api/games | 내 게임 목록 |
| GET /api/games/active | 진행 중인 게임 또는 null |
| GET /api/games/:id | 잔고, 주문, 포지션, remainingSeconds, 종료 결과 |
| GET /api/games/:id/candles | 공개된 봉만 조회. interval은 1m, 5m, 15m, 1h |
| PATCH /api/games/:id/settings | marginMode ISOLATED, leverage 정수 |
| POST /api/games/:id/orders/quote | 주문 미리보기 |
| POST /api/games/:id/orders | side BUY/SELL, type MARKET/LIMIT, quantity, 지정가 limitPrice, 선택 reduceOnly |
| POST /api/games/:id/orders/:orderId/cancel | 미체결 주문 취소 |
| GET /api/games/:id/orders | 주문 내역 |
| GET /api/games/:id/trades | 체결 내역 |
| POST /api/games/:id/finish | 사용자 종료 |

게임 API는 로그인이 필요하며 성공 응답은 data로 감쌉니다. 미리보기를 제외한 게임 변경 요청에는
매번 새로운 UUID requestId를 넣습니다. 같은 요청을 재시도할 때는 같은 값을 사용합니다.
목록은 limit과 cursor를 받고 items 및 nextCursor를 반환합니다.
