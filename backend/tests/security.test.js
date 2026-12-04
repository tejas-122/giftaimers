const test = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { credentials, cart, address, personalization, productInput, errorMessage } = require("../utils/security");
const { safeObject, inputGuard } = require("../middleware/inputGuard");
const Admin = require("../models/Admin");
const Order = require("../models/Order");
const Product = require("../models/Product");
const { protectAdmin } = require("../middleware/auth");
const { trackOrder, placeOrder } = require("../controllers/orderController");
const response = () => ({ code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; } });
const id = "123456789012345678901234";
const shipping = { name: "Customer", phone: "9999999999", address: "Test address", city: "Sehore", state: "MP", pincode: "466001" };

test("rejects operator/prototype injection, nested and duplicate query values, and unbounded pagination", () => {
  for (const value of [{ email: { $ne: null } }, JSON.parse('{"__proto__":{"admin":true}}'), { "a.b": 1 }]) assert.equal(safeObject(value), false);
  for (const query of [{ category: { $ne: "" } }, { search: ["one", "two"] }, { limit: "0" }, { limit: "100000" }, { page: "-1" }, { minPrice: "NaN" }, { "category[$ne]": "" }]) {
    const res = response(); inputGuard({ body: {}, query }, res, () => assert.fail("must reject")); assert.equal(res.code, 400);
  }
  let next = false; inputGuard({ body: { name: "A gift" }, query: { limit: "40", page: "1" } }, response(), () => { next = true; }); assert.ok(next);
});
test("passwords reject weak creation values, objects, and bcrypt truncation", () => {
  assert.throws(() => credentials({ $ne: null }, "password"));
  assert.throws(() => credentials("a@example.com", {}, true));
  assert.throws(() => credentials("a@example.com", "short", true));
  assert.throws(() => credentials("a@example.com", "a".repeat(73), true));
  assert.equal(credentials("A@example.com", "long password 123", true), "a@example.com");
});
test("cart and shipping enforce types and personalization requirements", () => {
  assert.throws(() => cart({ length: 1 })); assert.throws(() => cart([{ productId: { $ne: null }, quantity: 1 }]));
  assert.throws(() => cart([{ productId: id, quantity: 1.5 }])); assert.throws(() => address({ ...shipping, phone: {} }));
  assert.throws(() => personalization({ personalizationFields: [{ label: "Name", required: true }] }, {}));
  assert.deepEqual(personalization({ personalizationFields: [{ label: "Name", maxLength: 20 }] }, { Name: "Riya", injected: "ignored" }), { Name: "Riya" });
});
test("product updates allow only intended editable fields", () => {
  assert.deepEqual(productInput({ _id: "other", name: "Gift", sellingPrice: 1, createdAt: "yesterday", __v: 999 }), { name: "Gift" });
});
test("database error responses do not expose queries or private values", () => {
  assert.equal(errorMessage({ name: "CastError", message: "secret database details" }), "Invalid request data");
  assert.equal(errorMessage(new Error("secret connection string")), "Could not complete the request. Please try again.");
});
test("admin routes reject customer, legacy, wrong-algorithm and revoked tokens", async () => {
  const previous = process.env.JWT_SECRET; process.env.JWT_SECRET = "test-only-secret-which-is-long-enough";
  const oldFind = Admin.findById; let lookups = 0;
  Admin.findById = () => { lookups++; return { select: async () => ({ _id: id, tokenVersion: 2 }) }; };
  try {
    for (const payload of [{ id, type: "customer" }, { id }, { id, type: "admin", version: 1 }]) {
      const res = response(); await protectAdmin({ headers: { authorization: "Bearer " + jwt.sign(payload, process.env.JWT_SECRET) } }, res, () => assert.fail("unauthorized")); assert.equal(res.code, 401);
    }
    assert.equal(lookups, 1);
    const res = response(); await protectAdmin({ headers: { authorization: "Bearer " + jwt.sign({ id, type: "admin", version: 2 }, process.env.JWT_SECRET, { algorithm: "HS384" }) } }, res, () => assert.fail()); assert.equal(res.code, 401);
    let allowed = false; await protectAdmin({ headers: { authorization: "Bearer " + jwt.sign({ id, type: "admin", version: 2 }, process.env.JWT_SECRET) } }, response(), () => { allowed = true; }); assert.ok(allowed);
  } finally { Admin.findById = oldFind; if (previous === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = previous; }
});
test("tracking query enforces ownership and projects only display fields", async () => {
  const oldFind = Order.findOne;
  Order.findOne = query => ({ select: async fields => {
    assert.equal(query.customerAccount, "owner"); assert.equal(fields, "orderNumber status grandTotal paymentMethod -_id");
    return query.orderNumber === "GA-ORD-000001" ? { orderNumber: query.orderNumber, status: "placed" } : null;
  } });
  try {
    const res = response(); await trackOrder({ customer: { _id: "owner" }, params: { orderNumber: "other-order" } }, res); assert.equal(res.code, 404);
    const ok = response(); await trackOrder({ customer: { _id: "owner" }, params: { orderNumber: "GA-ORD-000001" } }, ok); assert.deepEqual(Object.keys(ok.body), ["orderNumber", "status"]);
  } finally { Order.findOne = oldFind; }
});
test("checkout rejects ONLINE fee bypass and aggregated quantity bypass before writes", async () => {
  const originals = [mongoose.startSession, Product.findById, Product.findOneAndUpdate]; let writes = 0;
  mongoose.startSession = async () => ({ withTransaction: async fn => fn(), endSession: async () => {} });
  Product.findById = async () => ({ _id: id, name: "Gift", isActive: true, stock: 10, minOrderQty: 1, maxOrderQty: 2, sellingPrice: 100 });
  Product.findOneAndUpdate = async () => { writes++; };
  try {
    for (const body of [{ customer: shipping, items: [{ productId: id, quantity: 1 }], paymentMethod: "ONLINE" }, { customer: shipping, items: [{ productId: id, quantity: 2 }, { productId: id, quantity: 1 }] }]) {
      const res = response(); await placeOrder({ customer: { _id: "owner" }, body }, res); assert.equal(res.code, 400); assert.equal(writes, 0);
    }
  } finally { [mongoose.startSession, Product.findById, Product.findOneAndUpdate] = originals; }
});
test("checkout writes share a transaction and abort if order creation fails", async () => {
  const originals = [mongoose.startSession, Product.findById, Product.findOneAndUpdate, Order.create];
  let stock = 10, ended = false;
  const session = { withTransaction: async fn => { const before = stock; try { await fn(); } catch (e) { stock = before; throw e; } }, endSession: async () => { ended = true; } };
  mongoose.startSession = async () => session;
  Product.findById = async (id, fields, options) => { assert.equal(options.session, session); return { _id: id, name: "Gift", isActive: true, stock, minOrderQty: 1, maxOrderQty: 2, sellingPrice: 100 }; };
  Product.findOneAndUpdate = async (query, update, options) => { assert.equal(options.session, session); assert.equal(query.outOfStock, false); stock += update.$inc.stock; return { stock }; };
  Order.create = async (docs, options) => { assert.equal(options.session, session); assert.equal(docs[0].grandTotal, 130); throw new Error("simulated write failure"); };
  try { const res = response(); await placeOrder({ customer: { _id: "owner" }, body: { customer: shipping, items: [{ productId: id, quantity: 1 }] } }, res); assert.equal(res.code, 400); assert.equal(stock, 10); assert.ok(ended); }
  finally { [mongoose.startSession, Product.findById, Product.findOneAndUpdate, Order.create] = originals; }
});
