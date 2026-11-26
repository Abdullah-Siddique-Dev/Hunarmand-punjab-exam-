import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';

export default function CartPage({ onCartUpdated }) {
  const { token, user, shippingConfig } = useAuth();
  const [cart, setCart] = useState(null);
  const [qtyDrafts, setQtyDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Reused across retries when checkout fails; only rotated on success or cart change.
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const [lastOrder, setLastOrder] = useState(null);
  const [lastKey, setLastKey] = useState('');

  useEffect(() => {
    document.title = 'Cart | CartCraft';
  }, []);

  const syncCart = (data) => {
    setCart(data);
    const drafts = {};
    data.items.forEach((item) => {
      drafts[item.productId] = String(item.quantity);
    });
    setQtyDrafts(drafts);
    if (onCartUpdated) {
      onCartUpdated(data);
    }
  };

  const loadCart = async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const data = await apiFetch('/api/cart', { token });
      syncCart(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCart();
  }, [token]);

  const handleUpdateQty = async (productId) => {
    setError('');
    setStatusMsg('');
    const qty = Number(qtyDrafts[productId]);
    if (!Number.isInteger(qty) || qty < 1) {
      setError('Quantity must be a whole number of 1 or more.');
      return;
    }

    try {
      const data = await apiFetch(`/api/cart/items/${productId}`, {
        method: 'PATCH',
        token,
        body: { quantity: qty },
      });
      syncCart(data);
      setIdempotencyKey(crypto.randomUUID());
      setStatusMsg('Quantity updated.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRemove = async (productId) => {
    setError('');
    setStatusMsg('');
    try {
      const data = await apiFetch(`/api/cart/items/${productId}`, {
        method: 'DELETE',
        token,
      });
      syncCart(data);
      setIdempotencyKey(crypto.randomUUID());
      setStatusMsg('Item removed.');
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCheckout = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError('');
    setStatusMsg('');

    try {
      const data = await apiFetch('/api/checkout', {
        method: 'POST',
        token,
        headers: { 'Idempotency-Key': idempotencyKey },
      });
      setLastOrder(data.order);
      setLastKey(idempotencyKey);
      setStatusMsg(
        data.replayed
          ? `Returned existing order ${data.order._id} (idempotent replay).`
          : `Order ${data.order._id} placed successfully.`
      );
      setIdempotencyKey(crypto.randomUUID());
      await loadCart();
    } catch (err) {
      // Keep the same idempotencyKey so retrying reuses the exact same key
      setError(`${err.message} (You can retry with the same Idempotency-Key.)`);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleReplayLastKey = async () => {
    if (!lastKey || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setError('');
    try {
      const data = await apiFetch('/api/checkout', {
        method: 'POST',
        token,
        headers: { 'Idempotency-Key': lastKey },
      });
      setLastOrder(data.order);
      setStatusMsg(
        `Replayed key ${lastKey}: returned same Order ${data.order._id} (replayed=${String(
          data.replayed
        )}), no duplicate order created.`
      );
    } catch (err) {
      setError(err.message);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <div className="card">
        <h1>Shopping Cart</h1>
        <p>
          Please <Link to="/login">sign in</Link> to view your cart.
        </p>
      </div>
    );
  }

  const rule = cart?.shippingRule || {
    rollNumber: shippingConfig.rollNumber,
    flatFee: shippingConfig.shippingFee,
    freeThreshold: shippingConfig.freeShippingThreshold,
  };

  return (
    <div>
      <h1>Shopping Cart</h1>

      {statusMsg && (
        <div className="notice success" role="status">
          {statusMsg}
        </div>
      )}
      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}

      {lastOrder && (
        <div className="card">
          <h2 style={{ marginTop: 0 }}>Latest order confirmation</h2>
          <p style={{ margin: '0.25rem 0' }}>
            Order ID: <span className="mono">{lastOrder._id}</span>
          </p>
          <p style={{ margin: '0.25rem 0' }}>
            Total paid: <strong>{lastOrder.total}</strong> (Subtotal {lastOrder.subtotal} + Shipping{' '}
            {lastOrder.shipping})
          </p>
          <p style={{ margin: '0.25rem 0' }}>
            Key used: <span className="mono">{lastKey}</span>
          </p>
          <div className="row-inline" style={{ marginTop: '0.75rem' }}>
            <Link to="/orders">View my orders</Link>
            <button type="button" disabled={submitting} onClick={handleReplayLastKey}>
              Repeat checkout with same key
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <p>Loading cart...</p>
      ) : !cart || cart.items.length === 0 ? (
        <div className="card">
          <p style={{ marginTop: 0 }}>Your cart is empty.</p>
          <Link to="/">Browse products</Link>
        </div>
      ) : (
        <div className="card">
          <table>
            <caption>Items currently in your server-side cart</caption>
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Price</th>
                <th scope="col">In Stock</th>
                <th scope="col">Quantity</th>
                <th scope="col">Line Total</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {cart.items.map((item) => (
                <tr key={item.productId}>
                  <td>{item.name}</td>
                  <td>{item.price}</td>
                  <td>{item.stock}</td>
                  <td>
                    <div className="row-inline">
                      <label htmlFor={`cart-qty-${item.productId}`} className="muted">
                        Qty
                      </label>
                      <input
                        id={`cart-qty-${item.productId}`}
                        type="number"
                        min="1"
                        max={Math.max(item.stock, 1)}
                        step="1"
                        className="qty-input"
                        value={qtyDrafts[item.productId] ?? String(item.quantity)}
                        onChange={(e) =>
                          setQtyDrafts((prev) => ({
                            ...prev,
                            [item.productId]: e.target.value,
                          }))
                        }
                      />
                      <button type="button" onClick={() => handleUpdateQty(item.productId)}>
                        Update
                      </button>
                    </div>
                  </td>
                  <td>{item.lineTotal}</td>
                  <td>
                    <button
                      type="button"
                      className="danger"
                      onClick={() => handleRemove(item.productId)}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="totals-box">
            <div className="totals-row">
              <span>Subtotal</span>
              <span>{cart.subtotal}</span>
            </div>
            <div className="totals-row">
              <span>
                Shipping (50 + {rule.rollNumber} = {rule.flatFee}, free at {rule.freeThreshold}+)
              </span>
              <span>{cart.shipping}</span>
            </div>
            <div className="totals-row grand">
              <span>Total</span>
              <span>{cart.total}</span>
            </div>

            <p className="muted" style={{ marginTop: '0.75rem', marginBottom: '0.5rem' }}>
              Idempotency-Key: <span className="mono">{idempotencyKey}</span>
            </p>

            <button
              type="button"
              className="primary"
              style={{ width: '100%' }}
              disabled={submitting || cart.items.length === 0}
              onClick={handleCheckout}
            >
              {submitting ? 'Placing order...' : `Checkout (${cart.total})`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
