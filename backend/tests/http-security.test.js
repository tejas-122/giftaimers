const test = require("node:test");
const assert = require("node:assert/strict");
process.env.JWT_SECRET = "test-only-signing-secret-not-for-deployment";
// Keep this suite completely isolated from configured databases.
require.cache[require.resolve("../config/db")] = { id: require.resolve("../config/db"), filename: require.resolve("../config/db"), loaded: true, exports: async () => {} };
const app = require("../app");
test("HTTP protections reject unauthenticated access, malformed bodies, and login flooding", async () => {
  const server = app.listen(0, "127.0.0.1"); await new Promise(resolve => server.once("listening", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    for (const path of ["/api/orders/track/GA-ORD-000001", "/api/orders", "/api/products/admin/all", "/api/shipping/quotes"]) {
      const response = await fetch(origin + path); assert.equal(response.status, 401); assert.equal(response.headers.get("cache-control"), "no-store");
    }
    const malformed = await fetch(origin + "/api/customers/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: '{bad json' }); assert.equal(malformed.status, 400); assert.deepEqual(await malformed.json(), { message: "Invalid request" });
    const injected = await fetch(origin + "/api/customers/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: { $ne: null }, password: "x" }) }); assert.equal(injected.status, 400);
    for (let i = 0; i < 21; i++) {
      const response = await fetch(origin + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: {}, password: {} }) });
      assert.equal(response.status, i < 20 ? 400 : 429);
    }
    const oversized = await fetch(origin + "/api/customers/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value: "a".repeat(300000) }) }); assert.equal(oversized.status, 413);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
