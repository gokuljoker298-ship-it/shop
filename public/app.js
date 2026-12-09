// Leave empty when Express serves this page; set to your backend URL if the frontend is hosted elsewhere.
const API_BASE = "";
const $ = (id) => document.getElementById(id);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const money = (n) => "₹" + Number(n).toLocaleString("en-IN", { maximumFractionDigits: 2 });

let token = localStorage.getItem("token");
let user = load("user", null);          // { name, role }
let cart = load("cart", []);            // [{ id, name, price, qty }]
let registerMode = false;

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  kids.forEach(k => n.append(k));
  return n;
}
let toastTimer;
function toast(text, type = "ok") {
  const t = $("toast"); t.className = "msg " + type; t.textContent = text;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.textContent = ""), 4000);
}
async function api(path, method = "GET", body) {
  const res = await fetch(API_BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token) { logout(); throw new Error("Please log in again."); }
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}
const run = (fn) => (...a) => fn(...a).catch(e => toast(e.message, "error"));

// ---- Views ----
const views = { shop: renderShop, cart: renderCart, auth: () => {}, orders: renderOrders, admin: renderAdmin };
function show(name) {
  if ((name === "orders" || name === "admin") && !user) name = "auth";
  if (name === "admin" && user.role !== "admin") name = "shop";
  Object.keys(views).forEach(v => ($("v-" + v).hidden = v !== name));
  views[name]();
}
document.addEventListener("click", (e) => { const v = e.target.closest("[data-view]"); if (v) show(v.dataset.view); });

function refreshNav() {
  $("cart-count").textContent = cart.reduce((s, i) => s + i.qty, 0);
  $("nav-login").hidden = !!user; $("nav-logout").hidden = !user;
  $("nav-orders").hidden = !user; $("nav-admin").hidden = !(user && user.role === "admin");
}
function saveCart() { localStorage.setItem("cart", JSON.stringify(cart)); refreshNav(); }

// ---- Shop ----
const renderShop = run(async () => {
  const list = await api("/api/products?q=" + encodeURIComponent($("search").value.trim()));
  const box = $("products"); box.replaceChildren();
  if (!list.length) box.append(el("p", { className: "muted" }, "No products found."));
  list.forEach(p => {
    const add = el("button", { className: "btn", disabled: p.stock < 1 }, p.stock < 1 ? "Out of stock" : "Add to cart");
    add.onclick = () => {
      const line = cart.find(i => i.id === p._id);
      if (line) line.qty = Math.min(line.qty + 1, p.stock); else cart.push({ id: p._id, name: p.name, price: p.price, qty: 1 });
      saveCart(); toast(p.name + " added to cart.");
    };
    box.append(el("article", { className: "card" },
      p.image ? el("img", { src: p.image, alt: "", loading: "lazy" }) : el("div", { className: "ph" }, p.name[0].toUpperCase()),
      el("h3", {}, p.name), el("p", {}, p.description),
      el("span", { className: "price" }, money(p.price)), el("p", {}, p.stock + " in stock"), add));
  });
});
let searchTimer;
$("search").oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(renderShop, 300); };

// ---- Cart & checkout ----
function renderCart() {
  const box = $("cart-items"); box.replaceChildren();
  $("checkout").hidden = !cart.length;
  if (!cart.length) { box.append(el("p", { className: "muted" }, "Your cart is empty.")); return; }
  cart.forEach(i => {
    const qty = el("input", { type: "number", min: 1, max: 99, value: i.qty, ariaLabel: "Quantity" });
    qty.onchange = () => { i.qty = Math.max(1, Math.min(99, Math.floor(Number(qty.value)) || 1)); saveCart(); renderCart(); };
    const rm = el("button", { className: "link", type: "button" }, "Remove");
    rm.onclick = () => { cart = cart.filter(c => c !== i); saveCart(); renderCart(); };
    box.append(el("div", { className: "row" }, el("span", { className: "grow" }, i.name), qty, el("span", {}, money(i.price * i.qty)), rm));
  });
  box.append(el("p", { className: "price" }, "Total: " + money(cart.reduce((s, i) => s + i.price * i.qty, 0))));
}
$("checkout").onsubmit = run(async (e) => {
  e.preventDefault();
  if (!user) { toast("Log in to place your order.", "error"); return show("auth"); }
  await api("/api/orders", "POST", { items: cart.map(i => ({ productId: i.id, qty: i.qty })), address: new FormData(e.target).get("address") });
  cart = []; saveCart(); e.target.reset(); toast("Order placed. Thank you!"); show("orders");
});

// ---- Login / register ----
function setMode(r) {
  registerMode = r;
  $("auth-title").textContent = r ? "Create account" : "Log in";
  $("auth-submit").textContent = r ? "Register" : "Log in";
  $("name-row").hidden = !r;
  $("switch-text").textContent = r ? "Already have an account?" : "No account?";
  $("switch").textContent = r ? "Log in" : "Register";
}
$("switch").onclick = () => setMode(!registerMode);
$("auth-form").onsubmit = run(async (e) => {
  e.preventDefault();
  const out = await api(registerMode ? "/api/auth/register" : "/api/auth/login", "POST", Object.fromEntries(new FormData(e.target)));
  token = out.token; user = { name: out.name, role: out.role };
  localStorage.setItem("token", token); localStorage.setItem("user", JSON.stringify(user));
  e.target.reset(); refreshNav(); toast("Welcome, " + out.name + "."); show("shop");
});
function logout() {
  token = null; user = null; localStorage.removeItem("token"); localStorage.removeItem("user");
  refreshNav(); show("shop");
}
$("nav-logout").onclick = logout;

// ---- Orders ----
const orderRow = (o, extra) => el("div", { className: "row" },
  el("span", { className: "grow" }, new Date(o.createdAt).toLocaleDateString() + ": " + o.items.map(i => i.name + " x" + i.qty).join(", ")
    + (o.user && o.user.name ? " (" + o.user.name + ", " + o.user.email + ")" : "")),
  el("span", { className: "price" }, money(o.total)), extra || el("span", {}, o.status));
const renderOrders = run(async () => {
  const box = $("my-orders"); box.replaceChildren();
  const list = await api("/api/orders/mine");
  if (!list.length) box.append(el("p", { className: "muted" }, "No orders yet."));
  list.forEach(o => box.append(orderRow(o)));
});

// ---- Admin ----
const renderAdmin = run(async () => {
  const pBox = $("admin-products"); pBox.replaceChildren();
  (await api("/api/products")).forEach(p => {
    const edit = el("button", { className: "link", type: "button" }, "Edit");
    edit.onclick = () => {
      const f = $("product-form");
      ["id", "name", "price", "stock", "image", "description"].forEach(k => (f.elements[k].value = k === "id" ? p._id : (p[k] ?? "")));
      f.scrollIntoView();
    };
    const del = el("button", { className: "link", type: "button" }, "Delete");
    del.onclick = run(async () => { await api("/api/products/" + p._id, "DELETE"); renderAdmin(); });
    pBox.append(el("div", { className: "row" }, el("span", { className: "grow" }, p.name), el("span", {}, money(p.price)), el("span", {}, p.stock + " in stock"), edit, del));
  });
  const oBox = $("admin-orders"); oBox.replaceChildren();
  const orders = await api("/api/orders");
  if (!orders.length) oBox.append(el("p", { className: "muted" }, "No orders yet."));
  orders.forEach(o => {
    const sel = el("select", { ariaLabel: "Order status" });
    ["placed", "shipped", "delivered", "cancelled"].forEach(s => sel.append(el("option", { value: s, selected: s === o.status }, s)));
    sel.onchange = run(async () => { await api("/api/orders/" + o._id + "/status", "PUT", { status: sel.value }); toast("Status updated."); });
    oBox.append(orderRow(o, sel));
  });
});
$("product-form").onsubmit = run(async (e) => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target)); const id = d.id; delete d.id;
  d.price = Number(d.price); d.stock = Number(d.stock);
  await api(id ? "/api/products/" + id : "/api/products", id ? "PUT" : "POST", d);
  e.target.reset(); e.target.elements.id.value = ""; toast("Product saved."); renderAdmin();
});

refreshNav();
show("shop");
