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

## 레버리지 서바이벌 실행

Node.js 24 이상과 PostgreSQL 14 이상을 사용합니다. 로컬 개발 DB를 만든 후 다음 순서로 실행합니다.

```powershell
Set-Location backend
npm.cmd ci
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

`backend/.env`의 DATABASE_URL에 PostgreSQL 접속 주소를 설정합니다. 실행 계정에 테이블 생성 권한이 필요합니다.

```powershell
npm.cmd run seed:charts
npm.cmd start
```

[로컬 앱](http://localhost:3000)에서 회원가입 후 로그인합니다. 테스트 계정이 필요하면 개발 DB에서만
`npm.cmd run seed:users`를 실행합니다. test1~test4의 비밀번호는 test1234입니다. 가짜 전적은 생성하지 않습니다.

- [게임 규칙과 API](docs/SPEC.md) · [협업](docs/TEAM.md) · [배포와 백업](docs/DEPLOY.md) · [DB 구조](backend/schema.sql)
- `npm.cmd test`는 별도 임시 스키마에 테스트 데이터를 만들고 정리합니다. DB의 스키마 생성 권한이 필요합니다.
- 기존 프로토타입의 게스트 기록은 기존 테이블에 남습니다. 회원 전적에 포함하지 않습니다.
- 초기 기능·화면 명세와 SQLite 이전 도구는 feature/leverage-survival-prototype 브랜치에 있습니다.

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
