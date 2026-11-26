const express = require('express');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const Order = require('../models/Order');
const IdempotencyKey = require('../models/IdempotencyKey');
const config = require('../config');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function rollbackStock(decremented) {
  for (const entry of decremented) {
    await Product.updateOne(
      { _id: entry.productId },
      { $inc: { stock: entry.quantity } }
    );
  }
}

async function waitForExistingOrder(userId, key) {
  for (let i = 0; i < 20; i += 1) {
    const existing = await IdempotencyKey.findOne({ user: userId, key });
    if (!existing) {
      return { state: 'missing' };
    }
    if (existing.status === 'completed' && existing.order) {
      const order = await Order.findById(existing.order);
      if (order) {
        return { state: 'completed', order };
      }
    }
    await sleep(50);
  }
  return { state: 'processing' };
}

router.post('/', requireAuth, async (req, res, next) => {
  const rawKey = req.get('Idempotency-Key');
  const idempotencyKey = rawKey ? rawKey.trim() : '';

  if (!idempotencyKey) {
    return res.status(400).json({ message: 'Idempotency-Key header is required' });
  }

  let keyRecord = null;
  try {
    keyRecord = await IdempotencyKey.create({
      user: req.user._id,
      key: idempotencyKey,
      status: 'processing',
    });
  } catch (err) {
    if (err.code !== 11000) {
      return next(err);
    }

    const result = await waitForExistingOrder(req.user._id, idempotencyKey);
    if (result.state === 'completed') {
      return res.status(200).json({ order: result.order, replayed: true });
    }
    if (result.state === 'processing') {
      return res.status(409).json({ message: 'Checkout with this key is still in progress' });
    }
    return res.status(409).json({ message: 'Previous checkout attempt failed; please retry' });
  }

  const decremented = [];
  let orderCreated = false;

  try {
    const cart = await Cart.findOne({ user: req.user._id }).populate('items.product');
    const items = (cart ? cart.items : []).filter((entry) => entry.product != null);

    if (items.length === 0) {
      await IdempotencyKey.deleteOne({ _id: keyRecord._id });
      return res.status(400).json({ message: 'Cart is empty' });
    }

    for (const entry of items) {
      if (!Number.isInteger(entry.quantity) || entry.quantity < 1) {
        await IdempotencyKey.deleteOne({ _id: keyRecord._id });
        return res.status(400).json({ message: `Invalid quantity for ${entry.product.name}` });
      }
    }

    // Reduce stock atomically one item at a time; roll back all if any fails
    for (const entry of items) {
      const updated = await Product.findOneAndUpdate(
        { _id: entry.product._id, stock: { $gte: entry.quantity } },
        { $inc: { stock: -entry.quantity } },
        { new: true }
      );

      if (!updated) {
        await rollbackStock(decremented);
        await IdempotencyKey.deleteOne({ _id: keyRecord._id });
        return res.status(400).json({
          message: `Insufficient stock for ${entry.product.name}`,
        });
      }

      decremented.push({ productId: entry.product._id, quantity: entry.quantity });
    }

    // Build order items and totals strictly from database product prices
    const orderItems = items.map((entry) => ({
      product: entry.product._id,
      name: entry.product.name,
      price: entry.product.price,
      quantity: entry.quantity,
    }));

    const { subtotal, shipping, total } = config.calculateOrderTotals(orderItems);

    const order = await Order.create({
      user: req.user._id,
      items: orderItems,
      subtotal,
      shipping,
      total,
      status: 'placed',
      idempotencyKey,
    });
    orderCreated = true;

    await IdempotencyKey.updateOne(
      { _id: keyRecord._id },
      { $set: { status: 'completed', order: order._id } }
    );

    await Cart.updateOne({ user: req.user._id }, { $set: { items: [] } });

    return res.status(201).json({ order, replayed: false });
  } catch (err) {
    if (!orderCreated) {
      await rollbackStock(decremented);
      await IdempotencyKey.deleteOne({ _id: keyRecord._id });
    }
    return next(err);
  }
});

module.exports = router;
