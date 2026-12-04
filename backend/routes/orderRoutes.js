const express = require("express");
const router = express.Router();
const {
  placeOrder,
  trackOrder,
  getOrders,
  getOrderById,
  updateOrderStatus,
  getInvoice,
  getStats,
  getCustomerOrders,
  setOrderArchived,
} = require("../controllers/orderController");
const { protectAdmin } = require("../middleware/auth");
const { protectCustomer } = require("../middleware/customerAuth");

// Requires a signed-in customer account
router.post("/", protectCustomer, placeOrder);

// Tracking is restricted to the signed-in account that placed the order.
router.get("/track/:orderNumber", protectCustomer, trackOrder);

// Admin
router.get("/stats/summary", protectAdmin, getStats);
router.get("/customer/:customerId", protectAdmin, getCustomerOrders);
router.get("/", protectAdmin, getOrders);
router.get("/:id", protectAdmin, getOrderById);
router.patch("/:id/status", protectAdmin, updateOrderStatus);
router.patch("/:id/archive", protectAdmin, setOrderArchived);
router.get("/:id/invoice", protectAdmin, getInvoice);

module.exports = router;
