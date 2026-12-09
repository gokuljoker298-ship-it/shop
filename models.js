const mongoose = require("mongoose");
const { Schema } = mongoose;

exports.User = mongoose.model("User", new Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  role: { type: String, enum: ["user", "admin"], default: "user" }
}, { timestamps: true }));

exports.Product = mongoose.model("Product", new Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, default: "", maxlength: 1000 },
  price: { type: Number, required: true, min: 0 },
  stock: { type: Number, required: true, min: 0, default: 0 },
  image: { type: String, default: "" }
}, { timestamps: true }));

exports.Order = mongoose.model("Order", new Schema({
  user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  items: [{ product: Schema.Types.ObjectId, name: String, price: Number, qty: Number }],
  total: { type: Number, required: true },
  address: { type: String, required: true },
  status: { type: String, enum: ["placed", "shipped", "delivered", "cancelled"], default: "placed" }
}, { timestamps: true }));
