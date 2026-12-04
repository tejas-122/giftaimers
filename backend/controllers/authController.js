const jwtSecret = require("../utils/jwtSecret");
const { errorMessage } = require("../utils/security");
const { credentials } = require("../utils/security");
const jwt = require("jsonwebtoken");
const Admin = require("../models/Admin");

const genToken = (id, version = 0) =>
  jwt.sign({ id, type: "admin", version }, jwtSecret(), { expiresIn: process.env.JWT_EXPIRES_IN || "7d" });

// POST /api/auth/login
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    const admin = await Admin.findOne({ email: credentials(email, password) });
    if (!admin || !(await admin.matchPassword(password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }
    res.json({
      _id: admin._id,
      name: admin.name,
      email: admin.email,
      role: admin.role,
      token: genToken(admin._id, admin.tokenVersion),
    });
  } catch (err) {
    res.status(err.status === 400 ? 400 : 500).json({ message: errorMessage(err) });
  }
};

// GET /api/auth/me
exports.me = async (req, res) => {
  res.json(req.admin);
};

// POST /api/auth/change-password
exports.changePassword = async (req, res) => {
  try {
    const admin = await Admin.findById(req.admin._id);
    const { currentPassword, newPassword } = req.body;
    credentials(admin.email, currentPassword);
    if (!(await admin.matchPassword(currentPassword))) {
      return res.status(400).json({ message: "Current password is incorrect" });
    }
    credentials(admin.email, newPassword, true);
    admin.tokenVersion = (admin.tokenVersion || 0) + 1;
    admin.password = newPassword;
    await admin.save();
    res.json({ message: "Password updated" });
  } catch (err) {
    res.status(err.status === 400 ? 400 : 500).json({ message: errorMessage(err) });
  }
};
