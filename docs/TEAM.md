# 협업 규칙

A는 회원·홈·랭킹, B는 거래 화면·게임 엔진·시세를 담당합니다.

- A는 frontend의 가입, 로그인, 메인, 랭킹, 상점, 마이페이지와 backend/routes/auth.js, routes/ranking.js, routes/shop.js, routes/me.js, routes/rounds.js, services/gameRecords.js, services/rounds.js, services/wallet.js를 관리합니다.
- B는 frontend/game.html, css/game.css, js/game.js, js/gameChart.js와 backend/routes/game.js, engine.js, market.js, import-binance.js를 관리합니다.
- config/gameRules.js, server.js, store.js, schema.sql, sessionStore.js, middleware, 패키지 설정, 공통 API 및 CSS 변경은 먼저 공유합니다.

회원 식별은 requireLogin을 거친 req.userId를 사용합니다. 로그인 세션은 auth_sessions,
게임은 game_sessions에 저장합니다. 종료 시 store.saveGameResult(session)가 현재 트랜잭션에서
라운드의 성공과 실패를 판정합니다. POST /api/games는 routes/rounds.js가 먼저 처리합니다.
지갑 토큰은 services/wallet.js의 spendTokens(client, userId, amount)와 addTokens(client, userId, amount)로만 바꿉니다. 프론트에서 수익률이나 회원 ID를 받지 않습니다.

[실행 방법](../README.md) · [게임 규칙과 API](SPEC.md) · [배포](DEPLOY.md)
