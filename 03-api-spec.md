# API 명세서 — Leverage Survival

v0.1 · 2027-01-01 · 검토용 초안

## 1. 기본 규약

- 기술 스택 제안: React + TypeScript + Vite / Node.js + Express + TypeScript / PostgreSQL.
- API: REST JSON, Base URL **/api/v1**. MVP에서는 HTTP 명령과 상태 폴링을 사용한다. 실시간 푸시는 후속 최적화.
- 서버가 거래·시간·잔고·청산의 유일한 authoritative source이다. 클라이언트가 보낸 가격·잔고·PnL을 신뢰하지 않는다.
- 가격·수량·잔고·수수료·비율은 문자열 decimal로 전송하고, 레버리지·배속·버전은 정수, 시간은 UTC ISO 8601 문자열, 식별자는 UUID를 사용한다.
- 응답 성공: `{"data":{...}}`. 오류: `{"error":{"code":"INSUFFICIENT_BALANCE","message":"가용 잔고가 부족합니다.","details":{}}}`.
- 쿠키 기반 게스트 세션 인증. HttpOnly + Secure(HTTPS) + SameSite=Lax, 동일 출처 또는 개발 프록시. 모든 시뮬레이션 접근 시 소유권 확인.
- 세션 상태 변경은 DB 트랜잭션 및 세션별 잠금 안에서 수행. 주문/취소/종료 등 POST는 클라이언트 생성 UUID `requestId`로 재전송 중복 실행을 막는다.
- 서버 상태의 `version`이 명령·tick마다 증가한다. 프론트는 더 오래된 버전의 응답으로 최신 화면을 덮지 않는다.

## 2. API 목록

| ID | Method | Endpoint | 기능 | 우선순위 |
|---|---|---|---|---|
| A-01 | POST | /users/guest | 게스트 생성 또는 복원 | P0 |
| A-02 | GET | /symbols | 사용 가능 종목과 주문 규칙 | P0 |
| A-03 | GET | /sessions/active | 진행 중 세션 확인 | P0 |
| A-04 | POST | /sessions | 세션 생성·무작위 시작 | P0 |
| A-05 | GET | /sessions/:id/state | 현재 세션·계정·포지션·미체결 주문 상태 | P0 |
| A-06 | GET | /sessions/:id/candles | 공개된 과거 차트 조회 | P0 |
| A-07 | PATCH | /sessions/:id/playback | 일시정지/재개/배속 변경 | P0 |
| A-08 | PATCH | /sessions/:id/settings | 레버리지 설정 변경 | P0 |
| A-09 | POST | /sessions/:id/orders/quote | 주문 견적(실제 주문 없음) | P0 |
| A-10 | POST | /sessions/:id/orders | 시장가·지정가 주문 생성 및 검증 | P0 |
| A-11 | POST | /sessions/:id/orders/:orderId/cancel | 미체결 주문 취소 | P0 |
| A-12 | POST | /sessions/:id/end | 시뮬레이션 종료 | P0 |
| A-13 | GET | /sessions/:id/orders | 주문 기록 목록 | P1 |
| A-14 | GET | /sessions/:id/trades | 체결 기록 목록 | P1 |
| A-15 | GET, PATCH | /users/me | 내 프로필 조회 및 닉네임 변경 | P1 |
| A-16 | GET | /sessions | 내 시뮬레이션 목록 | P1 |

포지션 종료는 A-10의 `reduceOnly:true`로 구현하므로 별도 종료 엔드포인트를 만들지 않는다.

## 3. 요청/응답 상세

### A-01 / A-02 — 사용자 및 종목

- `POST /users/guest`: body 없음. 기존 유효 쿠키가 있으면 동일 사용자 반환. 없으면 생성, 서버 쿠키 발급.
- 응답 200/201: `{"data":{"userId":"<uuid>","isGuest":true}}`.
- `GET /symbols`: 공개 가능한 종목 메타데이터 목록.

```json
{"data":[{"symbol":"BTCUSDT","baseAsset":"BTC","quoteAsset":"USDT",
  "contractType":"PERPETUAL","marginMode":"ISOLATED",
  "tickSize":"0.1","stepSize":"0.001","minQty":"0.001",
  "minNotional":"5","maxLeverage":50}]}
```

예시 값은 게임 설정이며 실제 거래소의 최신 필터와 동일함을 보장하지 않는다.

### A-03 / A-04 — 세션

`GET /sessions/active` → 200, `data`는 본인의 세션 ID/status 또는 null.

`POST /sessions`

```json
{"requestId":"<uuid>","symbol":"BTCUSDT","initialSeed":"1000"}
```

검증: 허용 시드, 종목 활성 상태, 유효한 연속 데이터 구간 존재, 진행 중인 세션 없음. 서버가 무작위 구간을 선정하고 초기 계정을 생성한다. 시작 성공 후 즉시 재생(기본 1×).

응답 201: 전체 State 객체(4절). 중복 요청 시 기존 응답을 반환. 활성 세션이 있으면 409 ACTIVE_SESSION_EXISTS 및 해당 세션 ID.

### A-05 — 상태 조회

`GET /sessions/:id/state` → 200 State. 종료된 세션도 마지막 State와 종료 정보를 조회할 수 있다.

폴링 권장: 재생 중 0.5~1초 간격, 일시정지 상태에서 1~2초 간격. 사용자 동작 후 명령 응답으로 즉시 갱신. 서버는 재생되는 봉 순서에 따라 마지막 처리 시각과 가격을 업데이트한다.

### A-06 — 차트

`GET /sessions/:id/candles?interval=1m&limit=300&before=2024-03-12T14:27:00Z`

| 파라미터 | 규칙 |
|---|---|
| interval | 1m / 5m / 15m / 1h |
| limit | 기본 300, 최대 1000 |
| before | 선택. UTC 캔들 openTime 미만의 데이터 |
| from | 선택. UTC 캔들 openTime 이상. before와 함께 사용 가능 |

응답 200:

```json
{"data":{"interval":"1m","candles":[
  {"openTime":"2024-03-12T14:26:00Z","closeTime":"2024-03-12T14:26:59.999Z",
   "open":"49990","high":"50030","low":"49980","close":"50000",
   "volume":"12.5","complete":true}
],"hasMore":true,"visibleThrough":"2024-03-12T14:26:59.999Z"}}
```

- 결과는 openTime 오름차순. 페이지 기준은 가장 오래된 openTime.
- 요청 시각이 공개 범위를 넘어도 미래 데이터는 반환하지 않는다. 서버 내부 데이터 끝 시각도 노출하지 않는다.
- 상위 인터벌 집계 시 미완성 봉은 `complete:false`. 폴링에서 여러 봉이 추가될 경우 클라이언트가 A-06으로 누락 봉을 보충한다.

### A-07 — 시간 제어

`PATCH /sessions/:id/playback`

```json
{"requestId":"<uuid>","action":"PAUSE","speed":1}
```

`action`: PAUSE / RESUME / SET_SPEED. speed: 1/5/20, SET_SPEED에서 필수. 종료 세션에서는 거절. 응답 200 State.

### A-08 — 거래 설정

`PATCH /sessions/:id/settings`

```json
{"requestId":"<uuid>","marginMode":"ISOLATED","leverage":10}
```

격리마진만 허용. 레버리지는 1~종목 최대값 정수. 열린 포지션 또는 주문이 존재하면 409 SETTINGS_LOCKED. 응답 200 State.

### A-09 / A-10 — 주문 견적 / 주문

```json
{"requestId":"<uuid>","side":"BUY","type":"LIMIT","quantity":"0.020",
 "limitPrice":"50000.0","reduceOnly":false}
```

- side: BUY / SELL. type: MARKET / LIMIT. MARKET이면 limitPrice 생략.
- quantity: 양수, stepSize/최소 수량 검증. 지정가의 최소 명목금액 및 tickSize 검증.
- reduceOnly: 기본 false. true이면 보유 포지션의 반대 방향·수량 범위만 허용.
- 견적 API는 거래 상태를 수정하지 않는다. requestId는 견적에서 선택 사항이다.

A-09 응답 200 예시:

```json
{"data":{"estimatedFillPrice":"50000","requiredMargin":"100","estimatedFee":"0.4",
  "reservedAmount":"100.4","maxQty":"0.199","estimatedLiquidationPrice":"45226.130653",
  "valid":true,"asOfVersion":8}}
```

신규 롱, 10배·수수료율 0.04%·유지증거금률 0.5% 예시. 청산가는 체결·정산 후 바뀔 수 있으며, 포지션을 전량 종료하는 주문의 청산가는 null.

A-10 응답 201: `{"data":{"order":Order,"state":State}}`.

- 지정가는 즉시 체결 조건 충족 시 FILLED, 그렇지 않으면 OPEN.
- 시장가는 현재 공개 Last Price 기준 즉시 FILLED 또는 입력·잔고 검증 실패.
- 밸런스/포지션이 견적 이후 변할 수 있으므로 실제 제출 시 다시 검증한다.

### A-11 — 주문 취소

`POST /sessions/:id/orders/:orderId/cancel`, body: `{"requestId":"<uuid>"}`.
OPEN 주문만 취소 가능. 이미 종료된 주문인 경우 409 ORDER_NOT_OPEN. 성공 시 예약금 해제 후 200 `{"data":{"order":Order,"state":State}}`.

### A-12 — 시뮬레이션 종료

`POST /sessions/:id/end`, body: `{"requestId":"<uuid>"}`.
서버는 미체결 주문 취소, 보유 포지션 종료, 잔고 확정, 세션 종료를 트랜잭션 안에서 처리한다. 응답 200 State. 강제 청산 및 데이터 소진은 서버 엔진이 자동 처리한다.

### A-13 / A-14 — 기록 (P1)

주문은 주문 객체를, 체결은 `orderId, side, quantity, price, fee, realizedPnl, time`을 반환한다.
다른 게스트의 세션은 404로 처리한다.

### A-15 / A-16 — 프로필과 시뮬레이션 목록

- `GET /users/me`는 `userId, nickname, createdAt, lastSeenAt`을 반환한다. 마지막 접속 시각은 게스트 생성·복원 시 갱신한다.
- `PATCH /users/me`에 `{"nickname":"연습생"}`을 보내면 변경된 프로필을 반환한다. 양끝 공백을 제외한 1~24자이며 제어 문자는 허용하지 않는다.
- `GET /sessions`는 본인의 진행·종료 세션을 반환한다. 각 항목은 `sessionId, symbol, status, createdAt, updatedAt, initialSeed, realizedPnl, totalFees, liquidationLoss, ended, marketSource`를 포함한다. 기존 기록에 없는 시각은 null이다.
- State와 세션 목록에서 `marketSource`는 `BINANCE` 또는 `SAMPLE`이다.
- A-13, A-14, A-16은 저장 순서 역순으로 `{"data":{"items":[],"nextCursor":null}}` 형태를 반환한다. `limit`은 1~100이고 기본값은 50이다. 첫 요청에서는 `cursor`를 생략하고 다음 요청에 직전 `nextCursor`를 전달한다. null이면 마지막 페이지다.

## 4. 공통 데이터 객체

### State

```json
{
  "sessionId":"<uuid>","symbol":"BTCUSDT","status":"RUNNING",
  "version":8,"initialSeed":"1000","marginMode":"ISOLATED","leverage":10,
  "speed":1,"simulatedTime":"2024-03-12T14:26:59.999Z",
  "market":{"lastPrice":"50000","markPrice":"50050","latestCandleOpenTime":"2024-03-12T14:26:00Z"},
  "account":{"walletBalance":"999.6","availableBalance":"899.6","equity":"1000.6",
    "unrealizedPnl":"1","realizedPnl":"0","totalFees":"0.4","reservedMargin":"0"},
  "position":{"side":"LONG","quantity":"0.02","entryPrice":"50000",
    "margin":"100","liquidationPrice":"45226.130653","unrealizedPnl":"1",
    "roiPercent":"1","marginRatioPercent":"4.955446","maintenanceMargin":"5.005"},
  "openOrders":[],
  "ended":null
}
```

- `status`: RUNNING / PAUSED / ENDED.
- position은 포지션이 없으면 null. openOrders는 항상 배열.
- 종료 시 `ended`: `{"reason":"USER_ENDED","endedAt":"<UTC>","finalBalance":"999.2"}`; reason은 USER_ENDED / LIQUIDATED / DATA_END.
- 숫자는 계산 및 직렬화 과정에서 고정 소수정밀도를 적용한다. 표시 자리수는 종목 규칙/USDT 기준.

### Order

| 필드 | 타입/값 |
|---|---|
| id, sessionId | UUID |
| side, type | BUY/SELL, MARKET/LIMIT |
| quantity, limitPrice | decimal 문자열; 시장가 가격 null |
| reduceOnly | boolean |
| status | OPEN / FILLED / CANCELLED |
| reservedAmount | decimal 문자열 |
| filledQty, averageFillPrice | decimal 문자열; 미체결 가격 null |
| createdSimTime, updatedSimTime | UTC timestamp |
| cancellationReason | nullable string |

## 5. 오류 코드

| HTTP | code | 의미 |
|---|---|---|
| 400 | INVALID_INPUT | 형식·범위 오류 |
| 400 | INVALID_ORDER | 가격/수량/최소 주문/Reduce-Only 검증 실패 |
| 400 | INVALID_SYMBOL | 지원하지 않는 종목 |
| 401 | UNAUTHENTICATED | 게스트 인증 없음 |
| 404 | NOT_FOUND | 리소스 없음 또는 타인 소유 |
| 409 | ACTIVE_SESSION_EXISTS | 이미 진행 중인 세션 |
| 409 | SESSION_ENDED | 종료된 세션에 변경 요청 |
| 409 | SETTINGS_LOCKED | 설정 변경 제한 |
| 409 | INSUFFICIENT_BALANCE | 가용 잔고 부족 |
| 409 | ORDER_NOT_OPEN | 취소 불가 상태 |
| 409 | IDEMPOTENCY_CONFLICT | 동일 requestId에 다른 요청 |
| 422 | MARKET_DATA_UNAVAILABLE | 연속된 유효 데이터 부족 |
| 500 | INTERNAL_ERROR | 서버 오류; 원자적 롤백 |

## 6. 구현 시 주의점

- 서버는 tick과 주문을 동일 세션 기준으로 serialize한다. 서버 시작 시 RUNNING을 PAUSED로 복구하고, 마지막 저장 봉부터 이어간다.
- 상태 버전 및 requestId로 지연·중복 응답을 안전하게 처리한다.
- 네트워크 끊김 감지는 polling heartbeat로 구현하는 방안을 제안한다. 예시 마지막 인증 상태 조회 10초 초과 시 자동 PAUSED. 새로고침/재접속은 기존 세션 이어하기.
- 거래 규칙은 01-feature-spec.md, DB 저장 구조는 [backend/schema.sql](backend/schema.sql)를 참조한다. 클라이언트의 계산은 화면 미리보기에만 사용한다.
