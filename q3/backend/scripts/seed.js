const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const config = require('../src/config');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const Cart = require('../src/models/Cart');
const Order = require('../src/models/Order');
const IdempotencyKey = require('../src/models/IdempotencyKey');

async function seed() {
  await mongoose.connect(config.MONGO_URI);

  await Promise.all([
    User.deleteMany({}),
    Product.deleteMany({}),
    Cart.deleteMany({}),
    Order.deleteMany({}),
    IdempotencyKey.deleteMany({}),
  ]);

  const [adminHash, customerHash, otherHash] = await Promise.all([
    bcrypt.hash('admin123', 10),
    bcrypt.hash('customer123', 10),
    bcrypt.hash('other123', 10),
  ]);

  await User.insertMany([
    { name: 'Store Admin', email: 'admin@cartcraft.test', passwordHash: adminHash, role: 'admin' },
    { name: 'Ali Customer', email: 'customer@cartcraft.test', passwordHash: customerHash, role: 'customer' },
    { name: 'Sara Customer', email: 'other@cartcraft.test', passwordHash: otherHash, role: 'customer' },
  ]);

  await Product.insertMany([
    { name: 'Wireless Mouse', price: 450, stock: 15 },
    { name: 'Mechanical Keyboard', price: 1200, stock: 8 },
    { name: 'USB-C Hub (Limited)', price: 600, stock: 2 },
    { name: 'Desk Mat', price: 300, stock: 25 },
    { name: '27-inch Monitor', price: 15000, stock: 5 },
  ]);

  console.log(
    `Seeded CartCraft database (N=${config.ROLL_NUMBER}, shipping=${config.SHIPPING_FEE}, free>=${config.FREE_SHIPPING_THRESHOLD})`
  );
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
