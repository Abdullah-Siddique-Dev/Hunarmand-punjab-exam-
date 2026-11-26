import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';

export default function OrdersPage() {
  const { token, user } = useAuth();
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    document.title = 'Orders | CartCraft';
  }, []);

  const loadOrders = async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const data = await apiFetch('/api/orders', { token });
      setOrders(data.orders);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [token]);

  const handleViewDetails = async (orderId) => {
    setError('');
    try {
      const data = await apiFetch(`/api/orders/${orderId}`, { token });
      setSelectedOrder(data.order);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCancel = async (orderId) => {
    if (cancellingId) return;
    setError('');
    setMessage('');
    setCancellingId(orderId);
    try {
      const data = await apiFetch(`/api/orders/${orderId}/cancel`, {
        method: 'POST',
        token,
      });
      setMessage(`Order ${orderId} cancelled and stock restored.`);
      setOrders((prev) => prev.map((o) => (o._id === orderId ? data.order : o)));
      if (selectedOrder && selectedOrder._id === orderId) {
        setSelectedOrder(data.order);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setCancellingId('');
    }
  };

  if (!user) {
    return (
      <div className="card">
        <h1>Orders</h1>
        <p>
          Please <Link to="/login">sign in</Link> to see your orders.
        </p>
      </div>
    );
  }

  return (
    <div>
      <h1>My Orders</h1>

      {message && (
        <div className="notice success" role="status">
          {message}
        </div>
      )}
      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}

      {selectedOrder && (
        <section className="card" aria-labelledby="order-detail-heading">
          <div className="row-inline" style={{ justifyContent: 'space-between' }}>
            <h2 id="order-detail-heading" style={{ margin: 0 }}>
              Order details
            </h2>
            <button type="button" onClick={() => setSelectedOrder(null)}>
              Close
            </button>
          </div>
          <p style={{ margin: '0.5rem 0 0.25rem' }}>
            ID: <span className="mono">{selectedOrder._id}</span>
          </p>
          <p style={{ margin: '0.25rem 0' }}>
            Status:{' '}
            <span className={`badge ${selectedOrder.status}`}>{selectedOrder.status}</span>
          </p>
          <p style={{ margin: '0.25rem 0 0.75rem' }}>
            Idempotency-Key: <span className="mono">{selectedOrder.idempotencyKey}</span>
          </p>
          <table>
            <caption>Items in order {selectedOrder._id}</caption>
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Price</th>
                <th scope="col">Qty</th>
                <th scope="col">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {selectedOrder.items.map((item) => (
                <tr key={item.product}>
                  <td>{item.name}</td>
                  <td>{item.price}</td>
                  <td>{item.quantity}</td>
                  <td>{item.price * item.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p style={{ margin: 0 }}>
            Subtotal: {selectedOrder.subtotal} | Shipping: {selectedOrder.shipping} |{' '}
            <strong>Total: {selectedOrder.total}</strong>
          </p>
        </section>
      )}

      {loading ? (
        <p>Loading orders...</p>
      ) : orders.length === 0 ? (
        <div className="card">
          <p style={{ marginTop: 0 }}>You have not placed any orders yet.</p>
          <Link to="/">Browse products</Link>
        </div>
      ) : (
        <div className="card">
          <table>
            <caption>Orders placed by {user.email}</caption>
            <thead>
              <tr>
                <th scope="col">Order ID</th>
                <th scope="col">Items</th>
                <th scope="col">Subtotal</th>
                <th scope="col">Shipping</th>
                <th scope="col">Total</th>
                <th scope="col">Status</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order._id}>
                  <td className="mono">{order._id}</td>
                  <td>
                    {order.items.map((i) => `${i.name} x${i.quantity}`).join(', ')}
                  </td>
                  <td>{order.subtotal}</td>
                  <td>{order.shipping}</td>
                  <td>
                    <strong>{order.total}</strong>
                  </td>
                  <td>
                    <span className={`badge ${order.status}`}>{order.status}</span>
                  </td>
                  <td>
                    <div className="row-inline">
                      <button type="button" onClick={() => handleViewDetails(order._id)}>
                        Details
                      </button>
                      {order.status === 'placed' && (
                        <button
                          type="button"
                          className="danger"
                          disabled={cancellingId === order._id}
                          onClick={() => handleCancel(order._id)}
                        >
                          {cancellingId === order._id ? 'Cancelling...' : 'Cancel'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
