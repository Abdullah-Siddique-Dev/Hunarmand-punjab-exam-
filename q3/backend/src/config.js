require('dotenv').config();

function parseRollNumber(raw) {
  const parsed = Number.parseInt(raw ?? '0', 10);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`Invalid ROLL_NUMBER "${raw}". Must be a non-negative whole number.`);
  }
  return parsed;
}

const ROLL_NUMBER = parseRollNumber(process.env.ROLL_NUMBER);
const SHIPPING_FEE = 50 + ROLL_NUMBER;
const FREE_SHIPPING_THRESHOLD = 1000 + ROLL_NUMBER;

/**
 * Computes cart/order subtotal, personal-rule shipping, and total in whole currency units.
 */
function calculateOrderTotals(items) {
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shipping =
    items.length === 0 ? 0 : subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
  const total = subtotal + shipping;
  return { subtotal, shipping, total };
}

module.exports = {
  PORT: Number(process.env.PORT || 5000),
  MONGO_URI: process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/cartcraft',
  JWT_SECRET: process.env.JWT_SECRET || 'cartcraft-dev-secret-change-me',
  ROLL_NUMBER,
  SHIPPING_FEE,
  FREE_SHIPPING_THRESHOLD,
  calculateOrderTotals,
};
