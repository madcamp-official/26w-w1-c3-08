function addProduct(product) {
  const card = document.createElement("div");
  card.className = "card";
  card.innerHTML = '<h2></h2><p></p><b></b><button class="plain">상품 선택</button>';
  card.querySelector("h2").textContent = product.name;
  card.querySelector("p").textContent = product.description;
  card.querySelector("b").textContent = `₩${number(product.price)}`;
  card.querySelector("button").onclick = () => {
    $("product-name").textContent = product.name;
    $("product-price").textContent = `₩${number(product.price)}`;
    $("product").showModal();
  };
  $("products").append(card);
}

async function loadShop() {
  try {
    const me = await request("GET", "/api/me");
    $("tokens").textContent = me.tokens;
    const products = await request("GET", "/api/shop");
    products.forEach(addProduct);
  } catch (error) {
    showMessage(error.message);
  }
}

$("free").onclick = async () => {
  try {
    const result = await request("POST", "/api/shop/free-tokens");
    $("tokens").textContent = result.tokens;
    showMessage("토큰을 채웠습니다.");
  } catch (error) {
    showMessage(error.message);
  }
};

loadShop();
