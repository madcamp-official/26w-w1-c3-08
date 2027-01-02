# 26w-w1-c3-08

## 공통과제 I : 웹 기반 프로젝트 (2인 1팀)

**목적:** 공통 과제를 함께 수행하며 웹 개발의 전체 흐름을 빠르게 익히고 협업에 적응하기

**결과물:** 기획부터 배포까지 완료된 웹 서비스와 관련 문서 일체

---

## 팀원

| 이름 | 학교 | GitHub | 역할 |
|---|---|---|---|
| 유지호 | 서울대학교 | mycarmencita |  |
| 최윤 | 한양대학교 | pentree1221-blip |  |

---

## 기획안

- **주제:** (가칭)가상 화폐 선물 거래 연습장
- **목적:** 실제 자산으로 가상화폐 선물거래에 도전하기 전에 연습함으로써 패가망신을 방지한다. 궁극적으로는 매매 실력을 키워 부자가 도록 돕는다.
- **핵심 기능:** 
  - 코인 선물 거래 시뮬레이션
  - 전적 분석
  - 거래 전적을 바탕으로 AI 코칭
  - 랭킹 시스템
- **예상 사용자:** 선물거래 입문자, 선물거래에서 쓴맛을 본 사람, 선물거래를 더 연습하고 싶은 숙련자
- **팀원별 역할:** 


### 개발 일정

| 날짜 | 목표 |
|---|---|
| Day 1 | 아이디어 구상 |
| Day 2 | 주제 확정, 프로토타입 제작 |
| Day 3 | 상세 기획 및 설계, MVP 제작 |
| Day 4 | 제품 발전시키기 |
| Day 5 |  |
| Day 6 |  |
| Day 7 |  |

---

## 기능 명세서

| 기능 | 설명 | 우선순위 |
|---|---|---|
|  |  | 필수 |
|  |  | 필수 |
|  |  | 선택 |
|  |  | 선택 |

---

## IA 및 화면 설계서

### 서비스 구조 (IA)

<!-- Figma 링크 또는 이미지 첨부 -->

### 페이지별 화면 설계

| 페이지 | 주요 UI 요소 | 사용자 행동 | 비고 |
|---|---|---|---|
| 메인 |  |  |  |
|  |  |  |  |
|  |  |  |  |

---

## DB 스키마

| 테이블 | 저장 내용 |
|---|---|
| `guests` | 브라우저 쿠키와 연결되는 게스트 ID, 닉네임, 생성 및 마지막 복원 시각 |
| `sessions` | 종목, 시세 구간, 생성·갱신 시각, 계정 잔고 계산에 필요한 값, 포지션, 재생 위치, 종료 결과 |
| `binance_candles` | 종목과 UTC 시작 시각(ms)별 USDⓈ-M 선물 1분봉 OHLCV와 Mark OHLC |
| `market_windows` | 재생 가능한 2,400분 구간의 종목, 시작 시각, 수집 시각 |
| `orders` | 주문 상태와 상세 내역, 지정가 주문의 등록 순서 |
| `trades` | 체결 가격, 수수료, 실현 손익과 시각 |
| `commands` | 요청 ID, 요청 내용 비교용 값, 재시도에 반환할 응답 |

PostgreSQL은 게스트당 진행 중인 세션을 하나로 제한합니다. 세션 변경, 주문과 체결, 요청 기록은
한 트랜잭션에서 저장합니다. [스키마 SQL](backend/schema.sql)

---

## API 문서

| Method | Endpoint | 설명 | 요청 | 응답 | 인증 |
|---|---|---|---|---|---|
| GET |  |  |  |  |  |
| POST |  |  |  |  |  |
| PUT |  |  |  |  |  |
| DELETE |  |  |  |  |  |

---

## 배포 결과물

- **서비스 URL:**
- **시연 영상:** (선택)

### 실행 방법

Node.js 24 이상과 PostgreSQL이 필요합니다. PostgreSQL 관리자 계정으로 접속해
개발용 역할과 데이터베이스를 준비합니다. 아래 명령은 `psql`에서 실행합니다.

```sql
CREATE ROLE madcamp LOGIN;
\password madcamp
CREATE DATABASE madcamp_sim OWNER madcamp;
```

프로젝트 루트에서 다음 명령으로 접속 설정 파일을 만듭니다.

```powershell
Set-Location backend
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm.cmd ci
```

`backend/.env`의 `DATABASE_URL`에 위에서 설정한 비밀번호와 PostgreSQL 주소를 적습니다.
비밀번호에 URL 예약 문자가 들어가면 퍼센트 인코딩합니다. 배포 시에는 같은 이름의 환경 변수를 설정할 수 있습니다.
기본 앱 포트 3000이 사용 중이면 같은 파일에서 `PORT`를 변경합니다.
서버는 시작할 때 스키마를 적용하므로 새 데이터베이스에서 앱 계정에 테이블 생성 권한이 필요합니다.

```powershell
npm.cmd start
```

[localhost:3000](http://localhost:3000)에서 BTCUSDT 또는 ETHUSDT 시뮬레이션을 시작할 수 있습니다.
재생 중이나 일시정지 상태에서 시장가와 지정가 주문을 낼 수 있습니다. 지정가 주문은 Open Orders에서 취소할 수 있습니다.
같은 브라우저에서 새로고침하면 진행 중인 세션을 이어갈 수 있습니다. 서버를 재시작하거나 브라우저와
10초 이상 연결이 끊기면 마지막으로 저장된 시점에서 일시정지합니다. 데이터베이스당 백엔드 프로세스 하나를 실행합니다.

### 바이낸스 과거 시세 수집

`backend`에서 아래 명령으로 [바이낸스 USDⓈ-M 공개 API](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/market-data)의
거래 가격과 Mark 가격을 가져옵니다. 시작 시각은 UTC 분 단위로 지정하고 40시간 전체가 이미 종료된 구간을 선택합니다.

```powershell
npm.cmd run db:import:binance -- BTCUSDT 2024-03-12T08:00:00Z
npm.cmd run db:import:binance -- ETHUSDT 2024-03-12T08:00:00Z
```

각 명령은 연속된 1분봉 2,400개를 검증한 뒤 한 트랜잭션으로 저장합니다. 겹치는 봉은 기존 값을 유지합니다.
새 세션은 해당 종목에서 시작 시각이 가장 최근인 구간을 선택하고 그 안에서 무작위로 시작합니다.
수집 전에는 샘플을 사용합니다. 기존 세션은 원래 시세를 유지합니다. 증거금·수수료·청산은 시연용 계산입니다.

`npm.cmd test`는 연결된 PostgreSQL에 별도 테스트 스키마를 만들고 검증 후 삭제합니다. 스키마 생성 권한이 필요합니다.

### 기존 SQLite 기록 이전

기존 서버를 종료한 뒤, 빈 PostgreSQL 데이터베이스를 가리키는 `DATABASE_URL`을 설정합니다.
`backend`에서 다음 명령을 실행하면 `data/prototype.sqlite`의 다섯 테이블을 한 트랜잭션에서 옮깁니다.

```powershell
npm.cmd run db:migrate:sqlite
```

다른 SQLite 파일은 명령 뒤에 `-- <파일 경로>`를 붙여 지정합니다. 원본 파일은 읽기 전용으로 열고,
목적지에 기존 기록이 있는 경우 이전을 중단합니다. 완료 후 `npm.cmd start`로 앱을 실행합니다.

### 기술 스택

| 분류 | 사용 기술 |
|---|---|
| Frontend | HTML, CSS, Vanilla JavaScript, Canvas 2D |
| Backend | Node.js, Express |
| Database | PostgreSQL (`pg`) |
| Deployment |  |
| 기타 |  |

---

## 회고 문서

> [KPT 방법론 참고](https://velog.io/@habwa/%EB%8B%A8%EA%B8%B0-%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8-%ED%9A%8C%EA%B3%A0-KPT-%EB%B0%A9%EB%B2%95%EB%A1%A0)

### Keep — 잘 된 점, 다음에도 유지할 것

-
-
-

### Problem — 아쉬웠던 점, 개선이 필요한 것

-
-
-

### Try — 다음번에 시도해볼 것

-
-
-

### 팀원별 소감

**팀원 1:**

> 

**팀원 2:**

> 

---

## 참고 자료

- [SDD(스펙 주도 개발) 이해하기](https://news.hada.io/topic?id=21338)
- [Software Design Document Best Practices](https://www.atlassian.com/work-management/project-management/design-document)
- [IA 정보구조도 작성 방법](https://brunch.co.kr/@nyonyo/7)
- [기획자 화면설계서 작성법](https://brunch.co.kr/@soup/10)
- [Figma 와이어프레임 가이드](https://www.figma.com/ko-kr/resource-library/what-is-wireframing/)
- [무료 Figma 와이어프레임 키트](https://www.figma.com/ko-kr/templates/wireframe-kits/)
- [와이어프레임 실전](https://www.elancer.co.kr/blog/view?seq=164)
- [ERD/DB 설계 총정리](https://inpa.tistory.com/entry/DB-%F0%9F%93%9A-%EB%8D%B0%EC%9D%B4%ED%84%B0-%EB%AA%A8%EB%8D%B8%EB%A7%81-%EA%B0%9C%EB%85%90-ERD-%EB%8B%A4%EC%9D%B4%EC%96%B4%EA%B7%B8%EB%9E%A8)
- [API 명세서 작성 가이드라인](https://velog.io/@sebinChu/BackEnd-API-%EB%AA%85%EC%84%B8%EC%84%9C-%EC%9E%91%EC%84%B1-%EA%B0%80%EC%9D%B4%EB%93%9C-%EB%9D%BC%EC%9D%B8)
- [좋은 README 작성하는 방법](https://velog.io/@sabo/good-readme)
- [단기 프로젝트 회고 KPT 방법론](https://velog.io/@habwa/%EB%8B%A8%EA%B8%B0-%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8-%ED%9A%8C%EA%B3%A0-KPT-%EB%B0%A9%EB%B2%95%EB%A1%A0)
