// Reject MongoDB operators and prototype keys before user data reaches queries/models.
function safeObject(value, depth = 0) {
  if (depth > 12) return false;
  if (!value || typeof value !== "object") return true;
  return Object.entries(value).every(([key, child]) => !key.startsWith("$") && !key.includes(".") && !["__proto__", "prototype", "constructor"].includes(key) && safeObject(child, depth + 1));
}
function inputGuard(req, res, next) {
  if (!safeObject(req.body) || !safeObject(req.query)) return res.status(400).json({ message: "Invalid request fields" });
  for (const [key, value] of Object.entries(req.query)) {
    if (typeof value !== "string" || value.length > 500 || /[\[\]]/.test(key)) return res.status(400).json({ message: "Invalid query parameter" });
  }
  for (const key of ["page", "limit"]) {
    if (req.query[key] !== undefined && (!/^\d+$/.test(req.query[key]) || Number(req.query[key]) < 1 || Number(req.query[key]) > (key === "limit" ? 1000 : 10000))) return res.status(400).json({ message: "Invalid pagination" });
  }
  for (const key of ["minPrice", "maxPrice"]) if (req.query[key] !== undefined && (!Number.isFinite(Number(req.query[key])) || Number(req.query[key]) < 0)) return res.status(400).json({ message: "Invalid price" });
  next();
}
module.exports = { inputGuard, safeObject };
