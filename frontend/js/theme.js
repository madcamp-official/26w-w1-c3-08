// 담당: A | 화면 테마. <head>에서 불러와 화면이 그려지기 전에 적용합니다.
// 테마를 추가할 때: 아래 목록, css/theme-이름.css, images/themes/이름.jpg, schema.sql의 items
// 테마를 사용하지 않으면 기본 화면인 basic입니다. 모두 css/theme-poster.css와 css/theme-game.css에 있습니다.
const themes = ["garden", "galaxy"];
const themeKey = "theme";

function showTheme(theme) {
  document.documentElement.dataset.theme = themes.includes(theme) ? theme : "basic";
}

// 서버가 알려 준 테마를 적용하고 기억합니다. null이면 기본 테마로 돌아가고 기억도 지웁니다.
function applyTheme(theme) {
  showTheme(theme);
  try {
    if (themes.includes(theme)) localStorage.setItem(themeKey, theme);
    else localStorage.removeItem(themeKey);
  } catch {} // localStorage를 쓸 수 없으면 서버 값만 사용합니다.
}

showTheme(null);
try {
  showTheme(localStorage.getItem(themeKey));
} catch {}

// 내 정보를 따로 부르지 않는 페이지(게임)는 data-sync를 붙여 서버의 테마를 직접 확인합니다.
if (document.currentScript.hasAttribute("data-sync")) {
  fetch("/api/me").then(res => res.ok ? res.json() : null).then(me => { if (me) applyTheme(me.theme); }).catch(() => {});
}
