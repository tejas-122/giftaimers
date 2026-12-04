const authLimiter = require("../middleware/authLimiter");
const express = require("express");
const router = express.Router();
const { login, me, changePassword } = require("../controllers/authController");
const { protectAdmin } = require("../middleware/auth");

router.post("/login", authLimiter, login);
router.get("/me", protectAdmin, me);
router.post("/change-password", authLimiter, protectAdmin, changePassword);

module.exports = router;
