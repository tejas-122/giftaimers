const jwtSecret = require("../utils/jwtSecret");
const jwt = require("jsonwebtoken");
const Admin = require("../models/Admin");

const protectAdmin = async (req, res, next) => {
  let token;
  if (req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
    try {
      token = req.headers.authorization.split(" ")[1];
      const decoded = jwt.verify(token, jwtSecret(), { algorithms: ["HS256"] });
      if (decoded.type !== "admin") return res.status(401).json({ message: "Not authorized" });
      req.admin = await Admin.findById(decoded.id).select("-password");
      if (!req.admin || (req.admin.tokenVersion || 0) !== (decoded.version || 0)) return res.status(401).json({ message: "Not authorized" });
      return next();
    } catch (err) {
      return res.status(401).json({ message: "Not authorized, invalid token" });
    }
  }
  return res.status(401).json({ message: "Not authorized, no token" });
};

const requireSuperAdmin = (req, res, next) => {
  if (req.admin && req.admin.role === "superadmin") return next();
  return res.status(403).json({ message: "Superadmin access required" });
};

module.exports = { protectAdmin, requireSuperAdmin };
