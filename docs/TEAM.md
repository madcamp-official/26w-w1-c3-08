# 협업 규칙

**B는 게임 창, A는 게임 창을 뺀 나머지 전부**를 맡습니다.
자기 담당 파일만 고치면 서로 충돌하지 않습니다.

## 1. 누가 무엇을 고치나요?

| | A: 게임 창 외 전부 | B: 게임 창 |
|---|---|---|
| 화면 | `index.html`, `signup.html`, `login.html`, `main.html`, `ranking.html`, `shop.html` | `game.html` |
| CSS | `css/auth.css`, `css/main.css` | `css/game.css` |
| 화면 동작 | `js/signup.js`, `js/login.js`, `js/main.js` | `js/game.js` |
| API | `routes/auth.js`, `routes/ranking.js` | `routes/game.js` |
| DB 표 | `tables/users.js` | `tables/charts.js` |
| 테스트 데이터 | `seed/users.js` | `seed/charts.js` |
| 기타 | `services/gameRecords.js` | |

화면, CSS, JS는 `frontend/`에, 나머지는 `backend/`에 있습니다.

**공통 파일** (고치기 전에 상대에게 말하기)

- `backend/`: `server.js`, `env.js`, `db.js`, `sessionStore.js`, `tables/sessions.js`, `backup.js`, `middleware/requireLogin.js`, `.env.example`, `package.json`, `package-lock.json`
- `frontend/`: `css/common.css`, `js/api.js`
- 그 외: `docs/TEAM.md`, `docs/DEPLOY.md`, `README.md`, `.gitignore`

**새 파일이 필요할 때**: B는 이름을 `game`으로 시작합니다(예: `backend/services/gameEngine.js`, `frontend/js/gameChart.js`). A는 `game`으로 시작하는 새 파일을 만들지 않습니다. `services/gameRecords.js`만 예외로 A의 파일입니다.

## 2. 할 일

### A

- [ ] `routes/auth.js`: 회원가입, 로그인, 로그아웃, 내 정보 API
- [ ] `js/signup.js`, `js/login.js`: 화면을 API와 연결하기
- [ ] `routes/ranking.js`: 랭킹 API
- [ ] `main.html`, `js/main.js`: 닉네임, 랭킹, 로그아웃 연결하기

랭킹은 B를 기다리지 않고 `npm run seed:users`의 가짜 결과로 만들 수 있습니다.

### B

- [ ] `routes/game.js`: 게임 시작, 상태, 주문, 다음 날짜, 종료 API
- [ ] `game.html`, `js/game.js`: 브라우저에서 만드는 가짜 시세를 API의 차트로 바꾸기
- [ ] 게임이 끝나면 `saveGameResult` 호출하기
- [ ] `stocks`, `candles` 표에 넣을 실제 차트 데이터 준비하기

로그인은 A를 기다리지 않고 `.env`의 `DEV_USER_ID=1`로 개발할 수 있습니다.

## 3. 두 사람의 약속

두 코드는 아래 두 곳에서만 만납니다. 바꾸려면 먼저 합의합니다.

**로그인한 사용자 (A가 만들고 B가 사용)**

- A는 로그인에 성공하면 `req.session.userId`에 회원 id를 저장합니다.
- 로그인이 필요한 API는 `requireLogin`을 거친 뒤 `req.userId`를 사용합니다.
- 브라우저가 보낸 userId는 믿지 않습니다.

**게임 결과 저장 (B가 A의 함수를 호출)**

```js
const { saveGameResult } = require("../services/gameRecords");
saveGameResult({ userId: req.userId, stockSymbol: "005930", profitRate: 12.5 });
```

- 수익률은 서버에서 계산합니다. `12.5`는 12.5%입니다.
- B는 `game_records` 표에 직접 저장하지 않습니다.
- 화면 이동 주소는 `main.html`과 `game.html`입니다. 파일 이름을 바꾸지 않습니다.

## 4. 설치와 실행

```bash
cd backend
npm install
cp .env.example .env
npm run seed:users
npm run seed:charts
npm run dev
```

브라우저에서 <http://localhost:3000>을 엽니다. 테스트 회원은 `test1` / `test1234`입니다.

- **B**: `.env`에 `DEV_USER_ID=1`을 적습니다.
- **A**: 로그인을 테스트할 때는 `DEV_USER_ID=`로 비워 둡니다.
- `.env`를 고친 뒤에는 서버를 껐다 켭니다. `.env`는 커밋하지 않습니다.
- DB 위치, 포트, 비밀 키처럼 컴퓨터마다 다른 값은 코드가 아니라 `.env`에 적습니다.
- 로그인 정보는 DB에 저장되어 서버를 다시 켜도 7일 동안 유지됩니다. 진행 중인 게임은 사라집니다.
- DB를 백업하려면 `npm run backup`을 실행합니다. 배포와 서버 이전은 [DEPLOY.md](DEPLOY.md)를 봅니다.

## 5. 브랜치

1. 이 뼈대를 먼저 `main`에 합칩니다.
2. 두 사람 모두 최신 `main`에서 브랜치를 만듭니다. A는 `feature/auth`, B는 `feature/game`입니다.

   ```bash
   git switch main
   git pull
   git switch -c feature/auth   # B는 feature/game
   ```

3. 기능 하나가 끝날 때마다 `main`에 합치고, 상대는 `git pull origin main`으로 받습니다.

커밋 전에 `git status`로 자기 담당 파일만 바뀌었는지 확인합니다.

## 6. 표 구조를 바꿨을 때

표를 만드는 코드를 고쳐도 이미 있는 `game.db`는 바뀌지 않습니다.

1. 상대에게 알립니다.
2. 서버를 끕니다.
3. 각자 개발용 `backend/game.db`를 지웁니다. 회원, 기록, 로그인 정보도 함께 사라집니다. **배포 서버의 DB는 지우지 않습니다.**
4. 서버와 두 seed 명령을 다시 실행합니다.
