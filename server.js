require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const { User, Product, Order } = require("./models");

const { JWT_SECRET, ADMIN_EMAIL } = process.env;
if (!JWT_SECRET) { console.error("Set JWT_SECRET in your .env file."); process.exit(1); }

const app = express();
app.use(express.json({ limit: "20kb" }));
app.use(cors({ origin: process.env.CORS_ORIGIN || true }));

// ---- Auth ----
const sign = (u) => jwt.sign({ id: u._id, role: u.role }, JWT_SECRET, { expiresIn: "7d" });
const reply = (u) => ({ token: sign(u), name: u.name, role: u.role });

function auth(req, res, next) {
  try { req.user = jwt.verify((req.get("authorization") || "").replace(/^Bearer /, ""), JWT_SECRET); next(); }
  catch { res.status(401).json({ error: "Please log in." }); }
}
const admin = (req, res, next) =>
  req.user.role === "admin" ? next() : res.status(403).json({ error: "Admins only." });

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30 });

app.post("/api/auth/register", limiter, async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !/^\S+@\S+\.\S+$/.test(email || "") || (password || "").length < 6)
    return res.status(400).json({ error: "Enter a name, a valid email and a password of 6+ characters." });
  const isAdmin = ADMIN_EMAIL && email.toLowerCase() === ADMIN_EMAIL.toLowerCase();
  try {
    const u = await User.create({ name, email, password: await bcrypt.hash(password, 10), role: isAdmin ? "admin" : "user" });
    res.status(201).json(reply(u));
  } catch (e) {
    res.status(e.code === 11000 ? 409 : 500).json({ error: e.code === 11000 ? "That email is already registered." : "Could not register." });
  }
});

app.post("/api/auth/login", limiter, async (req, res) => {
  const u = await User.findOne({ email: String((req.body || {}).email || "").toLowerCase() });
  if (!u || !(await bcrypt.compare(String(req.body.password || ""), u.password)))
    return res.status(401).json({ error: "Wrong email or password." });
  res.json(reply(u));
});

// ---- Products (anyone can read, only admins can change) ----
const fields = (b) => {
  const o = Object.fromEntries(["name", "description", "price", "stock", "image"].filter(k => b[k] !== undefined).map(k => [k, b[k]]));
  if (o.image && !/^https?:\/\//.test(o.image)) throw new Error("Image must be a web link starting with http.");
  return o;
};

app.get("/api/products", async (req, res) => {
  const q = String(req.query.q || "").trim();
  const filter = q ? { name: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") } : {};
  res.json(await Product.find(filter).sort({ createdAt: -1 }));
});

app.post("/api/products", auth, admin, async (req, res) => {
  try { res.status(201).json(await Product.create(fields(req.body || {}))); }
  catch (e) { res.status(400).json({ error: e.message }); }
});
app.put("/api/products/:id", auth, admin, async (req, res) => {
  try {
    const p = await Product.findByIdAndUpdate(req.params.id, fields(req.body || {}), { new: true, runValidators: true });
    p ? res.json(p) : res.status(404).json({ error: "Product not found." });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.delete("/api/products/:id", auth, admin, async (req, res) => {
  try { await Product.findByIdAndDelete(req.params.id); res.json({ ok: true }); }
  catch { res.status(400).json({ error: "Invalid product." }); }
});

// ---- Orders: prices and stock are always checked on the server ----
app.post("/api/orders", auth, async (req, res) => {
  const { items, address } = req.body || {};
  if (!Array.isArray(items) || !items.length || String(address || "").trim().length < 5)
    return res.status(400).json({ error: "Add items and enter your delivery address." });
  const taken = [];
  try {
    const lines = []; let total = 0;
    for (const it of items) {
      const qty = Math.floor(Number(it.qty));
      if (!(qty > 0 && qty <= 99)) throw new Error("Invalid quantity.");
      const p = await Product.findOneAndUpdate({ _id: it.productId, stock: { $gte: qty } }, { $inc: { stock: -qty } }, { new: true });
      if (!p) throw new Error("An item is out of stock or no longer available.");
      taken.push({ id: p._id, qty });
      lines.push({ product: p._id, name: p.name, price: p.price, qty });
      total += p.price * qty;
    }
    res.status(201).json(await Order.create({ user: req.user.id, items: lines, total: Math.round(total * 100) / 100, address: String(address).slice(0, 300) }));
  } catch (e) {
    await Promise.all(taken.map(t => Product.updateOne({ _id: t.id }, { $inc: { stock: t.qty } })));
    res.status(400).json({ error: /^(An item|Invalid)/.test(e.message) ? e.message : "Could not place the order." });
  }
});

app.get("/api/orders/mine", auth, async (req, res) => res.json(await Order.find({ user: req.user.id }).sort({ createdAt: -1 })));
app.get("/api/orders", auth, admin, async (req, res) => res.json(await Order.find().populate("user", "name email").sort({ createdAt: -1 })));
app.put("/api/orders/:id/status", auth, admin, async (req, res) => {
  try {
    const o = await Order.findByIdAndUpdate(req.params.id, { status: req.body.status }, { new: true, runValidators: true });
    o ? res.json(o) : res.status(404).json({ error: "Order not found." });
  } catch { res.status(400).json({ error: "Invalid status." }); }
});

app.use(express.static("public"));
const PORT = process.env.PORT || 3000;
mongoose.connect(process.env.MONGODB_URI)
  .then(() => app.listen(PORT, () => console.log(`Running on http://localhost:${PORT}`)))
  .catch(e => { console.error("MongoDB connection failed:", e.message); process.exit(1); });
