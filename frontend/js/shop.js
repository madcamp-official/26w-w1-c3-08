// 담당: A | 상점 화면의 동작
const lists = { nickname_color: document.getElementById("items"), theme: document.getElementById("theme-items") };
const message = document.getElementById("message");
let nickname = "";

function add(parent, tag, text, className = "") {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  parent.append(element);
  return element;
}

function addPhoto(card, item) {
  const photo = add(card, "img", "", "photo");
  photo.alt = item.name + " 미리보기";
  photo.src = `images/themes/${encodeURIComponent(item.value)}.jpg`;
}

function report(error) {
  if (error.status === 401) return location.replace("login.html");
  message.classList.add("error");
  message.textContent = error.message;
}

function setBusy(busy) {
  for (const button of document.querySelectorAll(".cards button")) button.disabled = busy || button.dataset.owned === "true";
}

async function load() {
  const { tokenBalance, items } = await api("/api/shop/items");
  document.getElementById("tokens").textContent = tokenBalance + "개";
  for (const list of Object.values(lists)) list.replaceChildren();
  for (const item of items) {
    if (!lists[item.type]) continue;
    const card = add(lists[item.type], "div", "", "panel");
    add(card, "h2", item.name);
    if (item.type === "theme") addPhoto(card, item);
    else showNickname(add(card, "p", "", "preview"), nickname, item.value);
    add(card, "b", "토큰 " + item.price + "개");
    const button = add(card, "button", item.owned ? "보유 중" : "구매");
    button.dataset.owned = item.owned;
    button.disabled = item.owned;
    button.onclick = () => buy(item);
  }
}

async function buy(item) {
  setBusy(true);
  message.classList.remove("error");
  message.textContent = "";
  try {
    await api(`/api/shop/items/${item.id}/purchase`, { method: "POST" });
    message.textContent = item.name + " 구매를 완료했습니다. 마이페이지에서 사용할 수 있습니다. ";
    add(message, "a", "마이페이지로 이동").href = "mypage.html";
  } catch (error) {
    report(error);
  }
  await load().catch(report);
  setBusy(false);
}

async function init() {
  const me = await api("/api/me");
  nickname = me.nickname;
  applyTheme(me.theme);
  await load();
}
init().catch(report);
