// 담당: A | 마이페이지의 동작
const el = id => document.getElementById(id);
let me;
let items = [];
const sections = { nickname_color: ["nickname-section", "items"], theme: ["theme-section", "theme-items"] };

function add(parent, tag, text, className = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  parent.append(element);
  return element;
}

function report(error) {
  if (error.status === 401) location.replace("login.html");
  else el("message").textContent = error.message;
}

function render() {
  showNickname(el("nickname"), me.nickname, me.nicknameColor);
  el("username").textContent = me.username;
  el("tokens").textContent = me.tokenBalance + "개";
  el("reset").hidden = !me.nicknameColor;
  el("reset-theme").hidden = !me.theme;
  el("reset").disabled = el("reset-theme").disabled = false;
  el("empty").hidden = items.length > 0;
  for (const [type, [section, list]] of Object.entries(sections)) {
    const owned = items.filter(item => item.type === type);
    el(section).hidden = !owned.length;
    el(list).replaceChildren();
    for (const item of owned) addCard(el(list), item);
  }
}

function addCard(list, item) {
  const card = add(list, "div", "", "panel");
  add(card, "h2", item.name);
  if (item.type === "theme") {
    const photo = add(card, "img", "", "photo");
    photo.alt = item.name + " 미리보기";
    photo.src = `images/themes/${encodeURIComponent(item.value)}.jpg`;
  } else {
    showNickname(add(card, "p", "", "preview"), me.nickname, item.value);
  }
  const button = add(card, "button", item.isUsing ? "사용 중" : "사용");
  button.disabled = item.isUsing;
  button.onclick = () => wear(item.type, item.id);
}

// 응답은 { nicknameColor } 또는 { theme }이라 me에 그대로 덮어씁니다.
async function wear(type, itemId) {
  for (const button of document.querySelectorAll("button")) button.disabled = true;
  el("message").textContent = "";
  try {
    const path = type === "theme" ? "/api/me/theme" : "/api/me/nickname-color";
    Object.assign(me, await api(path, { method: "PUT", body: { itemId } }));
    items = items.map(item => item.type === type ? { ...item, isUsing: item.id === itemId } : item);
    applyTheme(me.theme);
  } catch (error) {
    report(error);
  }
  render();
}
el("reset").onclick = () => wear("nickname_color", null);
el("reset-theme").onclick = () => wear("theme", null);

async function init() {
  [me, items] = await Promise.all([api("/api/me"), api("/api/me/items")]);
  applyTheme(me.theme);
  render();
}
init().catch(report);
