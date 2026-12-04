const { invalid } = require("../utils/security");
const { errorMessage } = require("../utils/security");
const { address, cart, personalization } = require("../utils/security");
const Order = require("../models/Order");
const Product = require("../models/Product");
const Counter = require("../models/Counter");
const generateInvoicePDF = require("../utils/generateInvoice");
const Customer = require("../models/Customer");
const mongoose = require("mongoose");
const validateProductOptions = require("../utils/productOptions");

// Admin-only account history. Match by account ID, never by shipping name/email.
exports.getCustomerOrders = async (req, res) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.customerId)) {
      return res.status(400).json({ message: "Invalid customer ID" });
    }
    const customer = await Customer.findById(req.params.customerId).select("name email phone createdAt");
    if (!customer) return res.status(404).json({ message: "Customer account not found" });
    const orders = await Order.find({ customerAccount: customer._id }).sort({ createdAt: -1, _id: -1 });
    res.json({ customer, orders });
  } catch (err) {
    res.status(500).json({ message: "Could not load customer order history" });
  }
};

const { shippingFee: resolveShippingFee } = require("../utils/shipping");
const COD_FEE = 30;

// POST /api/orders  (requires a signed-in customer - see protectCustomer middleware)
exports.placeOrder = async (req, res) => {
  let session;
  try {
    const customer = address(req.body.customer);
    const { items, paymentMethod } = req.body;
    cart(items);
    if (paymentMethod && paymentMethod !== "COD") return res.status(400).json({ message: "Only cash on delivery is currently supported" });
    const customerAccount = req.customer._id;
    session = await mongoose.startSession();
    let order;
    await session.withTransaction(async () => {
      let itemsTotal = 0;
      const orderItems = [], totals = new Map();
      for (const item of items) {
        const product = await Product.findById(item.productId, null, { session });
        if (!product || !product.isActive || product.outOfStock) throw invalid("A cart product is no longer available");
        const quantity = (totals.get(item.productId) || 0) + item.quantity;
        if (item.quantity < product.minOrderQty || quantity > Math.min(product.stock, product.maxOrderQty)) throw invalid(`Check the quantity for ${product.name}`);
        totals.set(item.productId, quantity);
        const selectedOptions = validateProductOptions(product, item.selectedOptions || {});
        const selectedColour = product.colours?.find(c => c.name === selectedOptions.colour);
        itemsTotal += product.sellingPrice * item.quantity;
        orderItems.push({ product: product._id, name: product.name, image: selectedColour?.image || product.images?.[0] || "", selectedOptions, quantity: item.quantity, price: product.sellingPrice, personalization: personalization(product, item.personalization) });
      }
      const shippingFee = await resolveShippingFee(customerAccount, customer, items, req.body.shippingQuoteId);
      for (const [id, quantity] of totals) {
        const updated = await Product.findOneAndUpdate({ _id: id, stock: { $gte: quantity }, isActive: true, outOfStock: false }, { $inc: { stock: -quantity } }, { new: true, session });
        if (!updated) throw invalid("Stock changed. Please review your cart.");
        if (updated.stock === 0) await Product.findByIdAndUpdate(id, { $set: { outOfStock: true } }, { session });
      }
      [order] = await Order.create([{ customerAccount, customer, items: orderItems, itemsTotal, shippingFee, codFee: COD_FEE, grandTotal: itemsTotal + shippingFee + COD_FEE, paymentMethod: "COD" }], { session });
    });
    res.status(201).json(order);
  } catch (err) {
    res.status(400).json({ message: errorMessage(err) });
  } finally { if (session) await session.endSession(); }
};

// GET /api/orders/track/:orderNumber  (authenticated customer, own orders only)
exports.trackOrder = async (req, res) => {
  try {
    const order = await Order.findOne({ orderNumber: req.params.orderNumber, customerAccount: req.customer._id }).select(
      "orderNumber status grandTotal paymentMethod -_id"
    );
    if (!order) return res.status(404).json({ message: "Order not found" });
    res.json(order);
  } catch (err) {
    res.status(err.status === 400 ? 400 : 500).json({ message: errorMessage(err) });
  }
};

// GET /api/orders  (admin - list all orders, filter by status)
exports.getOrders = async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const query = { archivedAt: req.query.archived === "true" ? { $ne: null } : null };
    if (status) query.status = status;
    const skip = (Number(page) - 1) * Number(limit);
    const [orders, total] = await Promise.all([
      Order.find(query).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)),
      Order.countDocuments(query),
    ]);
    res.json({ orders, total, page: Number(page), pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(err.status === 400 ? 400 : 500).json({ message: errorMessage(err) });
  }
};

// GET /api/orders/:id  (admin)
exports.setOrderArchived = async (req, res) => {
  try {
    if (!mongoose.isObjectIdOrHexString(req.params.id)) {
      return res.status(400).json({ message: "Invalid order ID" });
    }
    if (typeof req.body.archived !== "boolean") {
      return res.status(400).json({ message: "archived must be true or false" });
    }
    const order = await Order.findByIdAndUpdate(req.params.id,
      { $set: { archivedAt: req.body.archived ? new Date() : null } },
      { new: true, runValidators: true });
    if (!order) return res.status(404).json({ message: "Order not found" });
    res.json(order);
  } catch (err) {
    res.status(500).json({ message: "Could not update removed order" });
  }
};

exports.getOrderById = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });
    res.json(order);
  } catch (err) {
    res.status(err.status === 400 ? 400 : 500).json({ message: errorMessage(err) });
  }
};

// PATCH /api/orders/:id/status  (admin)
exports.updateOrderStatus = async (req, res) => {
  try {
    const { status, note } = req.body;
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });

    order.status = status;
    order.statusHistory.push({ status, note: note || "", changedAt: new Date() });
    await order.save();
    res.json(order);
  } catch (err) {
    res.status(400).json({ message: errorMessage(err) });
  }
};

// GET /api/orders/:id/invoice  (admin - generates invoice number once, streams PDF)
exports.getInvoice = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });

    if (!order.invoiceNumber) {
      const seq = await Counter.getNextSequence("invoice");
      order.invoiceNumber = `GA-INV-${String(seq).padStart(6, "0")}`;
      order.invoiceGeneratedAt = new Date();
      await order.save();
    }

    generateInvoicePDF(order, res);
  } catch (err) {
    res.status(err.status === 400 ? 400 : 500).json({ message: errorMessage(err) });
  }
};

// GET /api/orders/stats/summary (admin dashboard numbers)
exports.getStats = async (req, res) => {
  try {
    const [totalOrders, pendingOrders, deliveredOrders, revenueAgg] = await Promise.all([
      Order.countDocuments({ archivedAt: null }),
      Order.countDocuments({ archivedAt: null, status: { $in: ["placed", "confirmed", "processing", "shipped"] } }),
      Order.countDocuments({ archivedAt: null, status: "delivered" }),
      Order.aggregate([
        { $match: { archivedAt: null, status: { $ne: "cancelled" } } },
        { $group: { _id: null, total: { $sum: "$grandTotal" } } },
      ]),
    ]);
    const lowStockCount = await Product.countDocuments({ stock: { $lte: 5, $gt: 0 }, isActive: true });
    const outOfStockCount = await Product.countDocuments({ outOfStock: true, isActive: true });

    res.json({
      totalOrders,
      pendingOrders,
      deliveredOrders,
      totalRevenue: revenueAgg[0]?.total || 0,
      lowStockCount,
      outOfStockCount,
    });
  } catch (err) {
    res.status(err.status === 400 ? 400 : 500).json({ message: errorMessage(err) });
  }
};
