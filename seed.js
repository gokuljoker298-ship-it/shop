// Run once: npm run seed   (adds sample products; replace with your own)
require("dotenv").config();
const mongoose = require("mongoose");
const { Product } = require("./models");
const products = [
  { name: "Cotton T-Shirt", description: "Soft everyday t-shirt in plain cotton.", price: 399, stock: 25 },
  { name: "Notebook Pack (3)", description: "Three ruled notebooks, 120 pages each.", price: 249, stock: 40 },
  { name: "Steel Water Bottle", description: "750 ml insulated bottle, keeps drinks cold.", price: 599, stock: 15 },
  { name: "Wireless Mouse", description: "Compact mouse with a quiet click.", price: 699, stock: 10 },
  { name: "Backpack", description: "Light 20L backpack with a laptop pocket.", price: 1299, stock: 8 },
  { name: "Desk Lamp", description: "LED lamp with three brightness levels.", price: 899, stock: 12 }
];
mongoose.connect(process.env.MONGODB_URI).then(async () => {
  await Product.deleteMany({});
  await Product.insertMany(products);
  console.log("Seeded", products.length, "products");
  process.exit(0);
}).catch(e => { console.error(e.message); process.exit(1); });
