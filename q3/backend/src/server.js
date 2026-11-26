const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const config = require('./config');

const authRoutes = require('./routes/auth');
const productRoutes = require('./routes/products');
const cartRoutes = require('./routes/cart');
const checkoutRoutes = require('./routes/checkout');
const orderRoutes = require('./routes/orders');

function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/api/config', (_req, res) => {
    res.json({
      rollNumber: config.ROLL_NUMBER,
      shippingFee: config.SHIPPING_FEE,
      freeShippingThreshold: config.FREE_SHIPPING_THRESHOLD,
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/products', productRoutes);
  app.use('/api/cart', cartRoutes);
  app.use('/api/checkout', checkoutRoutes);
  app.use('/api/orders', orderRoutes);

  app.use((err, _req, res, _next) => {
    console.error(err);
    const status = err.status || 500;
    res.status(status).json({ message: err.message || 'Internal server error' });
  });

  return app;
}

async function startServer() {
  await mongoose.connect(config.MONGO_URI);
  const app = createApp();
  const server = app.listen(config.PORT, () => {
    console.log(
      `CartCraft API running on http://localhost:${config.PORT} (N=${config.ROLL_NUMBER}, shipping=${config.SHIPPING_FEE}, free>=${config.FREE_SHIPPING_THRESHOLD})`
    );
  });
  return server;
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}

module.exports = { createApp, startServer };
