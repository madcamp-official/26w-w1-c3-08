// 담당: 공통 | 토큰과 라운드 규칙. 아이템 가격은 DB의 items.price를 사용합니다.
module.exports = {
  signupTokens: 3, // (임시) 기존 회원은 schema.sql의 기본값 3을 받습니다.
  freeTokens: 1, // (임시) 지갑이 0개일 때 하루 한 번
  timeZone: "Asia/Seoul", // 무료 토큰의 하루 기준
  startCost: 1, // 게임 시작에 쓰는 토큰. 다음 라운드는 무료 (임시)
  targetRate: round => 5 * round, // (임시) 목표 수익률(%)
  reward: round => round, // (임시) 성공 보상 토큰
};
