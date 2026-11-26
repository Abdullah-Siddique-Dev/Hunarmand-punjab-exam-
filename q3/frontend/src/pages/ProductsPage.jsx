import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiFetch } from '../api';
import { useAuth } from '../context/AuthContext';

export default function ProductsPage({ onCartUpdated }) {
  const { token, user } = useAuth();
  const [products, setProducts] = useState([]);
  const [quantities, setQuantities] = useState({});
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Admin create product state
  const [newName, setNewName] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newStock, setNewStock] = useState('');
  const [creating, setCreating] = useState(false);

  // Admin quick stock update state
  const [stockDrafts, setStockDrafts] = useState({});

  useEffect(() => {
    document.title = 'Products | CartCraft';
  }, []);

  const loadProducts = async () => {
    try {
      setLoading(true);
      const data = await apiFetch('/api/products');
      setProducts(data.products);
      const initialQty = {};
      const initialStock = {};
      data.products.forEach((p) => {
        initialQty[p._id] = 1;
        initialStock[p._id] = String(p.stock);
      });
      setQuantities((prev) => ({ ...initialQty, ...prev }));
      setStockDrafts(initialStock);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProducts();
  }, []);

  const handleAddToCart = async (product) => {
    setError('');
    setMessage('');

    if (!token) {
      setError('Please sign in to add items to your cart.');
      return;
    }

    const qty = Number(quantities[product._id]);
    if (!Number.isInteger(qty) || qty < 1) {
      setError('Quantity must be a whole number of 1 or more.');
      return;
    }

    try {
      const cartData = await apiFetch('/api/cart/items', {
        method: 'POST',
        token,
        body: { productId: product._id, quantity: qty },
      });
      setMessage(`Added ${qty} x ${product.name} to cart.`);
      if (onCartUpdated) {
        onCartUpdated(cartData);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const handleCreateProduct = async (e) => {
    e.preventDefault();
    if (creating) return;
    setError('');
    setMessage('');

    const price = Number(newPrice);
    const stock = Number(newStock);
    if (!Number.isInteger(price) || price < 1) {
      setError('Price must be a whole number of 1 or more.');
      return;
    }
    if (!Number.isInteger(stock) || stock < 0) {
      setError('Stock must be a whole number of 0 or more.');
      return;
    }

    setCreating(true);
    try {
      await apiFetch('/api/products', {
        method: 'POST',
        token,
        body: { name: newName.trim(), price, stock },
      });
      setNewName('');
      setNewPrice('');
      setNewStock('');
      setMessage('Product created.');
      await loadProducts();
    } catch (err) {
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateStock = async (productId) => {
    setError('');
    setMessage('');
    const stock = Number(stockDrafts[productId]);
    if (!Number.isInteger(stock) || stock < 0) {
      setError('Stock must be a whole number of 0 or more.');
      return;
    }
    try {
      await apiFetch(`/api/products/${productId}`, {
        method: 'PATCH',
        token,
        body: { stock },
      });
      setMessage('Product stock updated.');
      await loadProducts();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div>
      <h1>Products</h1>

      {!user && (
        <div className="notice">
          <Link to="/login">Sign in</Link> as a customer to add products to your cart and place orders.
        </div>
      )}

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

      {user?.role === 'admin' && (
        <section className="card" aria-labelledby="admin-create-heading">
          <h2 id="admin-create-heading" style={{ marginTop: 0 }}>
            Add product (Admin)
          </h2>
          <form onSubmit={handleCreateProduct} method="POST" className="inline-form-grid">
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="prod-name">Product name</label>
              <input
                id="prod-name"
                name="name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="prod-price">Price (whole units)</label>
              <input
                id="prod-price"
                name="price"
                type="number"
                min="1"
                step="1"
                value={newPrice}
                onChange={(e) => setNewPrice(e.target.value)}
                required
              />
            </div>
            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="prod-stock">Stock</label>
              <input
                id="prod-stock"
                name="stock"
                type="number"
                min="0"
                step="1"
                value={newStock}
                onChange={(e) => setNewStock(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="primary" disabled={creating}>
              {creating ? 'Adding...' : 'Add product'}
            </button>
          </form>
        </section>
      )}

      {loading ? (
        <p>Loading products...</p>
      ) : products.length === 0 ? (
        <p>No products yet.</p>
      ) : (
        <div className="product-grid">
          {products.map((product) => (
            <article key={product._id} className="product-card">
              <div>
                <h2>{product.name}</h2>
                <p style={{ margin: '0.25rem 0' }}>
                  <strong>Price: {product.price}</strong>
                </p>
                <p className="muted" style={{ margin: 0 }}>
                  {product.stock > 0 ? `In stock: ${product.stock}` : 'Out of stock'}
                </p>
              </div>

              <div className="row-inline">
                <label htmlFor={`qty-${product._id}`} className="muted">
                  Qty
                </label>
                <input
                  id={`qty-${product._id}`}
                  type="number"
                  min="1"
                  max={Math.max(product.stock, 1)}
                  step="1"
                  className="qty-input"
                  value={quantities[product._id] ?? 1}
                  disabled={product.stock === 0}
                  onChange={(e) =>
                    setQuantities((prev) => ({ ...prev, [product._id]: e.target.value }))
                  }
                />
                <button
                  type="button"
                  className="primary"
                  disabled={product.stock === 0}
                  onClick={() => handleAddToCart(product)}
                >
                  Add to cart
                </button>
              </div>

              {user?.role === 'admin' && (
                <div
                  className="row-inline"
                  style={{ borderTop: '1px solid #e5e7eb', paddingTop: '0.6rem' }}
                >
                  <label htmlFor={`stock-${product._id}`} className="muted">
                    Set stock
                  </label>
                  <input
                    id={`stock-${product._id}`}
                    type="number"
                    min="0"
                    step="1"
                    className="qty-input"
                    value={stockDrafts[product._id] ?? String(product.stock)}
                    onChange={(e) =>
                      setStockDrafts((prev) => ({ ...prev, [product._id]: e.target.value }))
                    }
                  />
                  <button type="button" onClick={() => handleUpdateStock(product._id)}>
                    Save
                  </button>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
