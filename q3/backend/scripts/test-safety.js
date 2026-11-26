const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');
const config = require('../src/config');
const { createApp } = require('../src/server');
const User = require('../src/models/User');
const Product = require('../src/models/Product');
const Cart = require('../src/models/Cart');
const Order = require('../src/models/Order');
const IdempotencyKey = require('../src/models/IdempotencyKey');

async function req(baseUrl, path, { method = 'GET', token, body, headers = {} } = {}) {
  const reqHeaders = { ...headers };
  if (body !== undefined) reqHeaders['Content-Type'] = 'application/json';
  if (token) reqHeaders.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function run() {
  await mongoose.connect(config.MONGO_URI);
  await Promise.all([
    User.deleteMany({}),
    Product.deleteMany({}),
    Cart.deleteMany({}),
    Order.deleteMany({}),
    IdempotencyKey.deleteMany({}),
  ]);

  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    console.log(
      `Personal shipping config: N=${config.ROLL_NUMBER}, flatFee=${config.SHIPPING_FEE} (50+N), freeThreshold=${config.FREE_SHIPPING_THRESHOLD} (1000+N)`
    );

    // 1. Create users & test role checks
    const adminHash = await bcrypt.hash('admin123', 10);
    await User.create({
      name: 'Test Admin',
      email: 'admin@test.local',
      passwordHash: adminHash,
      role: 'admin',
    });

    const cust1Reg = await req(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Customer One', email: 'c1@test.local', password: 'password123' },
    });
    assert.equal(cust1Reg.status, 201);
    const c1Token = cust1Reg.data.token;

    const cust2Reg = await req(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Customer Two', email: 'c2@test.local', password: 'password123' },
    });
    assert.equal(cust2Reg.status, 201);
    const c2Token = cust2Reg.data.token;

    const adminLogin = await req(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: 'admin@test.local', password: 'admin123' },
    });
    assert.equal(adminLogin.status, 200);
    const adminToken = adminLogin.data.token;

    // Customer cannot create products
    const forbiddenProd = await req(baseUrl, '/api/products', {
      method: 'POST',
      token: c1Token,
      body: { name: 'Fake', price: 100, stock: 5 },
    });
    assert.equal(forbiddenProd.status, 403);

    // Admin creates products
    const p1Res = await req(baseUrl, '/api/products', {
      method: 'POST',
      token: adminToken,
      body: { name: 'Mouse', price: 400, stock: 10 },
    });
    const p2Res = await req(baseUrl, '/api/products', {
      method: 'POST',
      token: adminToken,
      body: { name: 'Keyboard', price: 1200, stock: 2 },
    });
    assert.equal(p1Res.status, 201);
    assert.equal(p2Res.status, 201);
    const mouse = p1Res.data.product;
    const keyboard = p2Res.data.product;
    console.log('PASS 1: JWT auth and Admin/Customer role guards');

    // 2. Cart validation (whole numbers >= 1, <= stock, prices from DB only)
    const badFloat = await req(baseUrl, '/api/cart/items', {
      method: 'POST',
      token: c1Token,
      body: { productId: mouse._id, quantity: 1.5 },
    });
    assert.equal(badFloat.status, 400);

    const badOverStock = await req(baseUrl, '/api/cart/items', {
      method: 'POST',
      token: c1Token,
      body: { productId: keyboard._id, quantity: 5 },
    });
    assert.equal(badOverStock.status, 400);

    const cfgRes = await req(baseUrl, '/api/config');
    assert.equal(cfgRes.status, 200);
    assert.equal(cfgRes.data.shippingFee, config.SHIPPING_FEE);
    assert.equal(cfgRes.data.freeShippingThreshold, config.FREE_SHIPPING_THRESHOLD);

    // Send tampered price in body; server must ignore it
    const addMouse = await req(baseUrl, '/api/cart/items', {
      method: 'POST',
      token: c1Token,
      body: { productId: mouse._id, quantity: 2, price: 1, total: 1 },
    });
    assert.equal(addMouse.status, 200);
    assert.equal(addMouse.data.subtotal, 800);
    assert.equal(addMouse.data.shipping, config.SHIPPING_FEE);
    assert.equal(addMouse.data.total, 800 + config.SHIPPING_FEE);

    const patchCart = await req(baseUrl, `/api/cart/items/${mouse._id}`, {
      method: 'PATCH',
      token: c1Token,
      body: { quantity: 1 },
    });
    assert.equal(patchCart.status, 200);
    assert.equal(patchCart.data.subtotal, 400);

    const patchBad = await req(baseUrl, `/api/cart/items/${mouse._id}`, {
      method: 'PATCH',
      token: c1Token,
      body: { quantity: 0 },
    });
    assert.equal(patchBad.status, 400);

    const delCart = await req(baseUrl, `/api/cart/items/${mouse._id}`, {
      method: 'DELETE',
      token: c1Token,
    });
    assert.equal(delCart.status, 200);
    assert.equal(delCart.data.items.length, 0);

    const reAddMouse = await req(baseUrl, '/api/cart/items', {
      method: 'POST',
      token: c1Token,
      body: { productId: mouse._id, quantity: 2 },
    });
    assert.equal(reAddMouse.status, 200);
    console.log(
      `PASS 2: Cart ignores tampered prices, validates PATCH/DELETE; subtotal=800 -> shipping=${reAddMouse.data.shipping}, total=${reAddMouse.data.total}`
    );

    // 3. Repeated Idempotency-Key (sequential + concurrent)
    const key1 = 'order-key-001';
    const [r1, r2] = await Promise.all([
      req(baseUrl, '/api/checkout', {
        method: 'POST',
        token: c1Token,
        headers: { 'Idempotency-Key': key1 },
        body: { subtotal: 1, shipping: 0, total: 1 },
      }),
      req(baseUrl, '/api/checkout', {
        method: 'POST',
        token: c1Token,
        headers: { 'Idempotency-Key': key1 },
        body: { subtotal: 1, shipping: 0, total: 1 },
      }),
    ]);

    const r3 = await req(baseUrl, '/api/checkout', {
      method: 'POST',
      token: c1Token,
      headers: { 'Idempotency-Key': key1 },
    });

    assert.ok([200, 201].includes(r1.status));
    assert.ok([200, 201].includes(r2.status));
    assert.equal(r3.status, 200);
    assert.equal(r3.data.replayed, true);
    assert.equal(r1.data.order._id, r2.data.order._id);
    assert.equal(r1.data.order._id, r3.data.order._id);
    assert.equal(r3.data.order.total, 800 + config.SHIPPING_FEE);

    const mouseAfterCheckout = await Product.findById(mouse._id);
    assert.equal(mouseAfterCheckout.stock, 8);

    const cartAfter = await req(baseUrl, '/api/cart', { token: c1Token });
    assert.equal(cartAfter.data.items.length, 0);

    const ordersCount = await Order.countDocuments({ user: cust1Reg.data.user._id });
    assert.equal(ordersCount, 1);
    console.log(
      `PASS 3: Same Idempotency-Key (${key1}) sent concurrently & sequentially -> 1 order (${r1.data.order._id}), stock 10 -> 8, cart emptied`
    );

    // 4. Free shipping rule (>= 1000 + N) + all-or-nothing low-stock failure
    // Customer 1 puts Mouse (qty 2, stock 8) + Keyboard (qty 2, stock 2).
    // Before checkout, Customer 2 buys 1 Keyboard so Keyboard stock becomes 1.
    await req(baseUrl, '/api/cart/items', {
      method: 'POST',
      token: c1Token,
      body: { productId: mouse._id, quantity: 2 },
    });
    await req(baseUrl, '/api/cart/items', {
      method: 'POST',
      token: c1Token,
      body: { productId: keyboard._id, quantity: 2 },
    });

    // Customer 2 buys 1 Keyboard (1200 >= 1000+N if N<=200 -> check free shipping if applicable)
    await req(baseUrl, '/api/cart/items', {
      method: 'POST',
      token: c2Token,
      body: { productId: keyboard._id, quantity: 1 },
    });
    const c2Order = await req(baseUrl, '/api/checkout', {
      method: 'POST',
      token: c2Token,
      headers: { 'Idempotency-Key': 'c2-key-001' },
    });
    assert.equal(c2Order.status, 201);
    const expectedC2Shipping = 1200 >= config.FREE_SHIPPING_THRESHOLD ? 0 : config.SHIPPING_FEE;
    assert.equal(c2Order.data.order.shipping, expectedC2Shipping);

    // Now Customer 1 tries to check out (Mouse=2 OK, Keyboard=2 FAILS since stock is 1)
    const failCheckout = await req(baseUrl, '/api/checkout', {
      method: 'POST',
      token: c1Token,
      headers: { 'Idempotency-Key': 'order-key-lowstock' },
    });
    assert.equal(failCheckout.status, 400);

    // Verify Mouse stock was NOT partially deducted (still 8) and Keyboard still 1
    const mouseAfterFail = await Product.findById(mouse._id);
    const kbAfterFail = await Product.findById(keyboard._id);
    assert.equal(mouseAfterFail.stock, 8);
    assert.equal(kbAfterFail.stock, 1);
    console.log(
      'PASS 4: All-or-nothing low-stock failure left Mouse stock at 8 and Keyboard stock at 1'
    );

    // 5. Owner-only order access
    const firstOrderId = r1.data.order._id;
    const c2List = await req(baseUrl, '/api/orders', { token: c2Token });
    assert.equal(c2List.data.orders.length, 1);
    assert.notEqual(c2List.data.orders[0]._id, firstOrderId);

    const c2ReadC1Order = await req(baseUrl, `/api/orders/${firstOrderId}`, { token: c2Token });
    assert.equal(c2ReadC1Order.status, 403);

    const adminReadC1Order = await req(baseUrl, `/api/orders/${firstOrderId}`, {
      token: adminToken,
    });
    assert.equal(adminReadC1Order.status, 200);
    console.log('PASS 5: Order owner-only and Admin access enforced');

    // 6. Cancel order twice (concurrent + sequential) restores stock exactly once
    const [cancel1, cancel2] = await Promise.all([
      req(baseUrl, `/api/orders/${firstOrderId}/cancel`, { method: 'POST', token: c1Token }),
      req(baseUrl, `/api/orders/${firstOrderId}/cancel`, { method: 'POST', token: c1Token }),
    ]);
    const cancelStatuses = [cancel1.status, cancel2.status].sort();
    assert.deepEqual(cancelStatuses, [200, 400]);

    const cancel3 = await req(baseUrl, `/api/orders/${firstOrderId}/cancel`, {
      method: 'POST',
      token: c1Token,
    });
    assert.equal(cancel3.status, 400);

    const mouseAfterCancel = await Product.findById(mouse._id);
    assert.equal(mouseAfterCancel.stock, 10);
    console.log('PASS 6: Cancelling order multiple times restored Mouse stock once (8 -> 10)');
    console.log('ALL SAFETY CHECKS PASSED');
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
