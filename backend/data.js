// 데이터 저장소. 지금은 서버를 끄면 사라지고, 나중에 DB로 바꿀 부분입니다.

// 로그인을 만들기 전까지 쓰는 가짜 유저
const user = { nickname: "플레이어01", tokens: 3 };

const games = [];   // 만들어진 게임
const records = []; // 등록한 전적

module.exports = { user, games, records };
