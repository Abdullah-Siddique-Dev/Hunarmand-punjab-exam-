const express = require('express');
const mongoose = require('mongoose');
const Cart = require('../models/Cart');
const Product = require('../models/Product');
const config = require('../config');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

async function buildCartResponse(userId) {
  const cart = await Cart.findOne({ user: userId }).populate('items.product');
  const activeItems = (cart ? cart.items : []).filter((entry) => entry.product != null);

  const lineItems = activeItems.map((entry) => ({
    productId: entry.product._id.toString(),
    name: entry.product.name,
    price: entry.product.price,
    stock: entry.product.stock,
    quantity: entry.quantity,
    lineTotal: entry.product.price * entry.quantity,
  }));

  const totals = config.calculateOrderTotals(lineItems);
  return {
    items: lineItems,
    ...totals,
    shippingRule: {
      rollNumber: config.ROLL_NUMBER,
      flatFee: config.SHIPPING_FEE,
      freeThreshold: config.FREE_SHIPPING_THRESHOLD,
    },
  };
}

function validateWholeQuantity(quantity) {
  return typeof quantity === 'number' && Number.isInteger(quantity) && quantity >= 1;
}

router.get('/', async (req, res, next) => {
  try {
    const summary = await buildCartResponse(req.user._id);
    return res.json(summary);
  } catch (err) {
    return next(err);
  }
});

router.post('/items', async (req, res, next) => {
  try {
    const { productId, quantity = 1 } = req.body || {};
    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({ message: 'Valid productId is required' });
    }
    if (!validateWholeQuantity(quantity)) {
      return res.status(400).json({ message: 'Quantity must be a whole number of 1 or more' });
    }

    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    let cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
      cart = new Cart({ user: req.user._id, items: [] });
    }

    const existing = cart.items.find((item) => item.product.toString() === productId);
    const nextQty = (existing ? existing.quantity : 0) + quantity;

    if (nextQty > product.stock) {
      return res.status(400).json({
        message: `Requested quantity (${nextQty}) exceeds available stock (${product.stock}) for ${product.name}`,
      });
    }

    if (existing) {
      existing.quantity = nextQty;
    } else {
      cart.items.push({ product: product._id, quantity });
    }

    await cart.save();
    const summary = await buildCartResponse(req.user._id);
    return res.json(summary);
  } catch (err) {
    return next(err);
  }
});

router.patch('/items/:productId', async (req, res, next) => {
  try {
    const { productId } = req.params;
    const { quantity } = req.body || {};

    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({ message: 'Invalid productId' });
    }
    if (!validateWholeQuantity(quantity)) {
      return res.status(400).json({ message: 'Quantity must be a whole number of 1 or more' });
    }

    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    if (quantity > product.stock) {
      return res.status(400).json({
        message: `Requested quantity (${quantity}) exceeds available stock (${product.stock}) for ${product.name}`,
      });
    }

    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
      return res.status(404).json({ message: 'Cart not found' });
    }

    const existing = cart.items.find((item) => item.product.toString() === productId);
    if (!existing) {
      return res.status(404).json({ message: 'Item not found in cart' });
    }

    existing.quantity = quantity;
    await cart.save();
    const summary = await buildCartResponse(req.user._id);
    return res.json(summary);
  } catch (err) {
    return next(err);
  }
});

router.delete('/items/:productId', async (req, res, next) => {
  try {
    const { productId } = req.params;
    if (!mongoose.isValidObjectId(productId)) {
      return res.status(400).json({ message: 'Invalid productId' });
    }

    const cart = await Cart.findOne({ user: req.user._id });
    if (!cart) {
      return res.json(await buildCartResponse(req.user._id));
    }

    cart.items = cart.items.filter((item) => item.product.toString() !== productId);
    await cart.save();
    const summary = await buildCartResponse(req.user._id);
    return res.json(summary);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
