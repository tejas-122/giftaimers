const mongoose = require("mongoose");
function invalid(message) { const err = new Error(message); err.status = 400; return err; }
function text(value, label, max = 200, required = true) {
  if (typeof value !== "string" || value.length > max || (required && !value.trim())) throw invalid(`Invalid ${label}`);
  return value.trim();
}
function credentials(email, password, creating = false) {
  const normalized = text(email, "email", 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw invalid("Enter a valid email address");
  if (typeof password !== "string" || password.length < (creating ? 12 : 1) || Buffer.byteLength(password, "utf8") > 72) throw invalid(creating ? "Password must be at least 12 characters and at most 72 bytes" : "Invalid email or password");
  return normalized;
}
function address(customer) {
  if (!customer || typeof customer !== "object" || Array.isArray(customer)) throw invalid("Complete your delivery address");
  const result = {};
  for (const key of ["name", "phone", "address", "city", "state", "pincode"]) result[key] = text(customer[key], key, key === "address" ? 1000 : 120);
  if (!/^[+\d ()-]{7,25}$/.test(result.phone)) throw invalid("Enter a valid phone number");
  if (customer.email) result.email = text(customer.email, "email", 254);
  return result;
}
function cart(items) {
  if (!Array.isArray(items) || !items.length || items.length > 100) throw invalid("Cart must contain 1 to 100 items");
  for (const item of items) {
    if (!item || !mongoose.isObjectIdOrHexString(item.productId)) throw invalid("Invalid product ID");
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1 || item.quantity > 10000) throw invalid("Invalid quantity");
  }
}
function personalization(product, input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw invalid("Invalid personalization");
  const result = {};
  for (const field of product.personalizationFields || []) {
    const value = input[field.label];
    if (value === undefined || value === "") { if (field.required) throw invalid(`Please fill in: ${field.label}`); continue; }
    result[field.label] = text(value, field.label, Math.min(field.maxLength || 1000, 1000), field.required);
  }
  return result;
}
const productFields = ["name", "description", "category", "images", "specifications", "colours", "sizes", "model3d", "price", "discountPercent", "offerTag", "isPersonalized", "personalizationFields", "stock", "outOfStock", "minOrderQty", "maxOrderQty", "sku", "tags", "weightGrams", "isActive", "isFeatured"];
function productInput(body) { return Object.fromEntries(productFields.filter(key => Object.hasOwn(body, key)).map(key => [key, body[key]])); }
function errorMessage(err) {
  if (err.status === 400) return err.message;
  if (err.name === "ValidationError" || err.name === "CastError") return "Invalid request data";
  if (err.code === 11000) return "A record with these details already exists";
  return "Could not complete the request. Please try again.";
}
module.exports = { errorMessage, invalid, text, credentials, address, cart, personalization, productInput };
