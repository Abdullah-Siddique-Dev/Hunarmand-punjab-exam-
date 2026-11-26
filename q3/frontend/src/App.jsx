import { useEffect, useState } from 'react';
import { BrowserRouter, Link, NavLink, Route, Routes } from 'react-router-dom';
import { apiFetch } from './api';
import { AuthProvider, useAuth } from './context/AuthContext';
import AuthPage from './pages/AuthPage';
import ProductsPage from './pages/ProductsPage';
import CartPage from './pages/CartPage';
import OrdersPage from './pages/OrdersPage';

function Layout() {
  const { token, user, shippingConfig, logout } = useAuth();
  const [cartCount, setCartCount] = useState(0);

  const updateCartCount = (cartData) => {
    const count = (cartData?.items || []).reduce((sum, item) => sum + item.quantity, 0);
    setCartCount(count);
  };

  useEffect(() => {
    if (!token) {
      setCartCount(0);
      return;
    }
    apiFetch('/api/cart', { token })
      .then(updateCartCount)
      .catch(() => {});
  }, [token]);

  return (
    <>
      <header className="site-header">
        <div className="header-inner">
          <Link to="/" className="brand">
            CartCraft
          </Link>

          <nav aria-label="Primary">
            <ul className="nav-links">
              <li>
                <NavLink to="/" end>
                  Products
                </NavLink>
              </li>
              <li>
                <NavLink to="/cart">Cart ({cartCount})</NavLink>
              </li>
              <li>
                <NavLink to="/orders">Orders</NavLink>
              </li>
            </ul>
          </nav>

          <div className="user-bar">
            {user ? (
              <>
                <span>
                  {user.name} ({user.role})
                </span>
                <button type="button" onClick={logout}>
                  Log out
                </button>
              </>
            ) : (
              <Link to="/login">Sign in</Link>
            )}
          </div>
        </div>
        <div className="rule-strip">
          Shipping rule (N = {shippingConfig.rollNumber}): flat fee{' '}
          <strong>{shippingConfig.shippingFee}</strong>, free when subtotal &ge;{' '}
          <strong>{shippingConfig.freeShippingThreshold}</strong>
        </div>
      </header>

      <main className="container">
        <Routes>
          <Route path="/" element={<ProductsPage onCartUpdated={updateCartCount} />} />
          <Route path="/cart" element={<CartPage onCartUpdated={updateCartCount} />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/login" element={<AuthPage />} />
        </Routes>
      </main>
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Layout />
      </BrowserRouter>
    </AuthProvider>
  );
}
