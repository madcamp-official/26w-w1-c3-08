# 랭킹 게임

회원가입 → 로그인 → main.html → game.html?id=게임ID → 결과 → ranking.html 순으로 이동합니다.
회원은 지갑 토큰으로 상점에서 닉네임 색과 테마를 사고 마이페이지에서 사용합니다.
테마는 본인 화면에만 적용됩니다. 테마를 사용하지 않으면 초록색 기본 화면(basic)이 나옵니다. 에스파 윈터와 에스파 카리나 테마는 모든 로그인 화면을 바꿉니다. 테마를 추가하는 방법은 frontend/js/theme.js에 있습니다.

## 라운드

- 토큰 1개로 라운드 1을 시작합니다. 5분 게임 한 판이 한 라운드이며 회원마다 진행 중인 게임은 1개입니다.
- 라운드 n의 목표는 5n%, 보상은 토큰 n개입니다. 값은 backend/config/gameRules.js에 있습니다.
- 게임이 끝났을 때 최종 수익률이 목표 이상이면 성공입니다. 목표에 닿아도 자동으로 멈추지 않으므로 직접 종료해 확정합니다.
- 성공하면 메인에서 기록하기(세션 토큰을 지갑으로, 기록 저장)와 다음 라운드(1,000 USDT로 새로 시작) 중 선택합니다.
- 목표 미달이나 강제 청산은 죽음입니다. 세션 토큰을 잃고 기록하지 않습니다. 지갑 토큰과 아이템은 그대로입니다.
- 라운드 상태는 game_runs에 저장합니다. 라운드 기능 이전 전적은 DB에 남지만 랭킹에서 제외합니다.
- 남은 작업(게임 화면 담당): 목표 도달 즉시 성공, 게임 안의 라운드 표시와 선택 창, 실패 시 "전적 저장 완료" 문구, 라운드마다 다른 시세 구간

## 거래

- BTCUSDT, 1,000 USDT, 격리 1~105배, 체결 수수료 0.04%, 유지증거금률 0.5%입니다.
- 5분간 초당 1분봉 한 개를 자동 재생합니다. 일시정지와 배속 변경은 없습니다.
- 서버는 실제 경과 시간을 기준으로 빠진 봉을 순서대로 처리합니다. 창을 닫아도 계속 진행하고 재시작 시 누락된 구간을 처리합니다.
- 시장가와 지정가를 지원합니다. 1분봉의 고가·저가로 체결 여부를 판단하고 Mark 가격으로 청산합니다. 실제 거래소 체결과 차이가 있을 수 있습니다.
- 사용자 종료, 시간 만료, 강제 청산 시 주문을 정리하고 잔고와 결과를 한 트랜잭션으로 저장합니다.
- 수익률은 (최종 잔고 − 1,000) ÷ 1,000 × 100입니다. 랭킹은 회원별 최고 기록 1개를 높은 라운드, 높은 수익률, 먼저 달성한 순서로 10명까지 표시합니다.

## API

회원가입과 로그인은 JSON을 받습니다. 로그인 쿠키는 7일 동안 유지됩니다.

| 메서드와 경로 | 기능 |
|---|---|
| POST /api/signup | username, nickname, password |
| POST /api/login | username, password |
| POST /api/logout | 로그인 세션 삭제 |
| GET /api/me | 내 정보, bestRound, bestRate, tokenBalance, nicknameColor, theme |
| GET /api/me/items | 내 아이템과 사용 여부 |
| PUT /api/me/nickname-color | itemId로 색 사용, null이면 기본 색 |
| PUT /api/me/theme | itemId로 테마 사용, null이면 기본 테마 |
| POST /api/me/free-token | 토큰이 0개이고 진행 중인 게임이 없으면 하루 한 번(한국 시간) 1개 지급 |
| GET /api/shop/items | 판매 아이템, 보유 여부, 지갑 토큰 |
| POST /api/shop/items/:id/purchase | 아이템 구매 |
| GET /api/ranking | 회원별 최고 기록: clearedRound, profitRate, nicknameColor |
| POST /api/games | 토큰 1개로 시작. 진행 중이거나 선택 대기인 게임이 있으면 그 게임을 반환 |
| GET /api/games/current | 현재 라운드 상태 또는 null, 직전 실패 정보, 시작 비용 |
| POST /api/games/:id/next-round | 다음 라운드. requestId 불필요 |
| POST /api/games/:id/cash-out | 기록하기. requestId 불필요 |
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

게임 API는 로그인이 필요하며 성공 응답은 data로 감쌉니다. 미리보기, 시작, 다음 라운드, 기록하기를 제외한 게임 변경 요청에는
매번 새로운 UUID requestId를 넣습니다. 같은 요청을 재시도할 때는 같은 값을 사용합니다.
목록은 limit과 cursor를 받고 items 및 nextCursor를 반환합니다.
