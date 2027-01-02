// 담당: A | 닉네임과 색을 표시하는 공통 함수. 색은 css/common.css의 클래스로 연결합니다.
const nicknameColors = { red: "nick-red", blue: "nick-blue" };

function showNickname(element, nickname, color) {
  element.textContent = nickname;
  element.classList.remove(...Object.values(nicknameColors));
  if (Object.hasOwn(nicknameColors, color ?? "")) element.classList.add(nicknameColors[color]);
}
