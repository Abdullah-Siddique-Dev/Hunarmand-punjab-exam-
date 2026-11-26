const express = require('express');
const mongoose = require('mongoose');
const Product = require('../models/Product');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

router.get('/', async (_req, res, next) => {
  try {
    const products = await Product.find({}).sort({ createdAt: 1 });
    return res.json({ products });
  } catch (err) {
    return next(err);
  }
});

router.post('/', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    const { name, price, stock } = req.body || {};

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ message: 'Product name is required' });
    }
    if (typeof price !== 'number' || !Number.isInteger(price) || price < 1) {
      return res.status(400).json({ message: 'Price must be a whole number of 1 or more' });
    }
    if (typeof stock !== 'number' || !Number.isInteger(stock) || stock < 0) {
      return res.status(400).json({ message: 'Stock must be a whole number of 0 or more' });
    }

    const product = await Product.create({
      name: name.trim(),
      price,
      stock,
    });
    return res.status(201).json({ product });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id', requireAuth, requireRole('admin'), async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid product ID' });
    }

    const updates = {};
    const { name, price, stock } = req.body || {};

    if (name !== undefined) {
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ message: 'Product name must be non-empty' });
      }
      updates.name = name.trim();
    }
    if (price !== undefined) {
      if (typeof price !== 'number' || !Number.isInteger(price) || price < 1) {
        return res.status(400).json({ message: 'Price must be a whole number of 1 or more' });
      }
      updates.price = price;
    }
    if (stock !== undefined) {
      if (typeof stock !== 'number' || !Number.isInteger(stock) || stock < 0) {
        return res.status(400).json({ message: 'Stock must be a whole number of 0 or more' });
      }
      updates.stock = stock;
    }

    const product = await Product.findByIdAndUpdate(req.params.id, { $set: updates }, { new: true });
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }
    return res.json({ product });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
