import { createContext, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('cartcraft_token') || '');
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('cartcraft_user');
    try {
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [shippingConfig, setShippingConfig] = useState({
    rollNumber: 0,
    shippingFee: 50,
    freeShippingThreshold: 1000,
  });

  useEffect(() => {
    apiFetch('/api/config')
      .then((data) => setShippingConfig(data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!token) return;
    apiFetch('/api/auth/me', { token })
      .then((data) => {
        setUser(data.user);
        localStorage.setItem('cartcraft_user', JSON.stringify(data.user));
      })
      .catch(() => {
        setToken('');
        setUser(null);
        localStorage.removeItem('cartcraft_token');
        localStorage.removeItem('cartcraft_user');
      });
  }, [token]);

  const saveSession = (nextToken, nextUser) => {
    setToken(nextToken);
    setUser(nextUser);
    localStorage.setItem('cartcraft_token', nextToken);
    localStorage.setItem('cartcraft_user', JSON.stringify(nextUser));
  };

  const logout = () => {
    setToken('');
    setUser(null);
    localStorage.removeItem('cartcraft_token');
    localStorage.removeItem('cartcraft_user');
  };

  return (
    <AuthContext.Provider value={{ token, user, shippingConfig, saveSession, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
