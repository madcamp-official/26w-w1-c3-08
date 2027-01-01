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

<!-- ERD 이미지 또는 테이블 정의 -->

### 테이블 목록

| 테이블명 | 설명 |
|---|---|
|  |  |
|  |  |

### 주요 테이블 스키마

```sql
-- 예시
CREATE TABLE users (
  id INT PRIMARY KEY AUTO_INCREMENT,
  ...
);
```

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

Node.js 24 이상이 필요합니다. 프로젝트 루트에서 아래 명령을 실행하고
[localhost:3000](http://localhost:3000)을 엽니다.

```powershell
Set-Location backend
npm.cmd ci
npm.cmd start
```

BTCUSDT 또는 ETHUSDT를 골라 시작하면 샘플 시세가 재생됩니다. 재생 중이나 일시정지 상태에서
시장가와 지정가 주문을 낼 수 있습니다. 지정가 주문은 Open Orders에서 취소할 수 있습니다.
세션과 주문 기록은 첫 실행 때 생성되는 `backend/data/prototype.sqlite`에 저장됩니다.
같은 브라우저에서 새로고침하면 진행 중인 세션을 이어갈 수 있습니다.
서버가 종료되거나 브라우저와 연결이 10초 이상 끊기면 세션은 일시정지 상태에서 이어집니다.

시세는 서버에서 생성한 재현 가능한 샘플입니다. Mark 가격, 증거금, 수수료 및 청산은
시연용으로 단순화되어 있습니다.

### 기술 스택

| 분류 | 사용 기술 |
|---|---|
| Frontend | HTML, CSS, Vanilla JavaScript, Canvas 2D |
| Backend | Node.js, Express |
| Database | SQLite (`node:sqlite`) |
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
