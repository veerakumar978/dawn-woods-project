import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
import { api, clearAdminSession, getStoredAdminUser } from './shared/api';

import DashboardView from './features/dashboard/DashboardView';
import OrdersView from './features/orders/OrdersView';
import VendorsView from './features/vendors/VendorsView';
import CustomersView from './features/customers/CustomersView';
import ProductsView from './features/products/ProductsView';
import DeliveryStaffView from './features/delivery/DeliveryStaffView';
import CategoriesView from './features/categories/CategoriesView';
import CouponsView from './features/coupons/CouponsView';
import ReportsView from './features/reports/ReportsView';
import SupportReviewsView from './features/support/SupportReviewsView';

function AdminLoginScreen({ onLogin }) {
  const [identifier, setIdentifier] = useState('admin@dawnwoods.com');
  const [password, setPassword] = useState('Admin@123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await api.login(identifier.trim(), password);
      onLogin(user);
    } catch (err) {
      setError(err.message || 'Sign in failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #173D2E 0%, #0F291F 100%)',
      padding: '20px',
    }}>
      <form
        onSubmit={handleSubmit}
        className="modal-animate"
        style={{
          background: '#FFFFFF',
          borderRadius: '18px',
          padding: '32px',
          width: '100%',
          maxWidth: '410px',
          boxShadow: '0 24px 48px rgba(0,0,0,0.3)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '20px' }}>
          <div className="brand-icon">🪵</div>
          <div>
            <div style={{ fontSize: '20px', fontWeight: 800, color: '#141916' }}>DAWN WOODS</div>
            <div style={{ fontSize: '11px', color: '#5D625E', fontWeight: 700, letterSpacing: '0.6px' }}>
              ADMIN PORTAL
            </div>
          </div>
        </div>

        {error && (
          <div style={{
            background: '#FEE2E2',
            color: '#991B1B',
            padding: '10px 12px',
            borderRadius: '8px',
            fontSize: '12.5px',
            fontWeight: 600,
            marginBottom: '14px',
          }}>
            {error}
          </div>
        )}

        <div style={{ marginBottom: '12px' }}>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '6px' }}>
            Email or Mobile
          </label>
          <input
            className="search-input"
            style={{ width: '100%', padding: '10px 12px', fontSize: '13px' }}
            value={identifier}
            onChange={(e) => setIdentifier(e.target.value)}
            required
          />
        </div>

        <div style={{ marginBottom: '18px' }}>
          <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '6px' }}>
            Password
          </label>
          <input
            type="password"
            className="search-input"
            style={{ width: '100%', padding: '10px 12px', fontSize: '13px' }}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        <button
          type="submit"
          className="btn btn-primary"
          disabled={loading}
          style={{ width: '100%', justifyContent: 'center', padding: '11px', fontSize: '14px' }}
        >
          {loading ? 'Signing in...' : 'Sign In'}
        </button>
      </form>
    </div>
  );
}

function App() {
  const [adminUser, setAdminUser] = useState(() => getStoredAdminUser());
  const [activeTab, setActiveTab] = useState('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const onUnauthorized = () => setAdminUser(null);
    window.addEventListener('dawn-admin-unauthorized', onUnauthorized);
    return () => window.removeEventListener('dawn-admin-unauthorized', onUnauthorized);
  }, []);

  // Silent background refresh so mobile app updates appear smoothly without UI noise
  useEffect(() => {
    if (!adminUser) return undefined;
    const id = setInterval(() => setRefreshTick((t) => t + 1), 8000);
    return () => clearInterval(id);
  }, [adminUser]);

  if (!adminUser) {
    return <AdminLoginScreen onLogin={(u) => setAdminUser(u)} />;
  }

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: '📊' },
    { id: 'orders', label: 'Orders', icon: '📦' },
    { id: 'vendors', label: 'Vendors', icon: '🔨' },
    { id: 'customers', label: 'Customers', icon: '👥' },
    { id: 'products', label: 'Products', icon: '🛋️' },
    { id: 'delivery', label: 'Delivery', icon: '🚚' },
    { id: 'categories', label: 'Categories', icon: '📁' },
    { id: 'coupons', label: 'Offers & Banners', icon: '🎟️' },
    { id: 'support', label: 'Support & Reviews', icon: '💬' },
    { id: 'reports', label: 'Reports', icon: '📈' },
  ];

  const handleLogout = async () => {
    await api.logout();
    clearAdminSession();
    setAdminUser(null);
  };

  return (
    <div className="app-container">
      <aside className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
        <div className="brand-section">
          <div className="brand-icon">🪵</div>
          <div className="brand-text">
            <div className="brand-title">DAWN WOODS</div>
            <div className="brand-subtitle">Admin Console</div>
          </div>
        </div>

        <ul className="nav-links">
          {navItems.map((item) => (
            <li
              key={item.id}
              title={item.label}
              className={`nav-item ${activeTab === item.id ? 'active' : ''}`}
              onClick={() => setActiveTab(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              <span className="nav-label">{item.label}</span>
            </li>
          ))}
        </ul>

        <div className="sidebar-footer">
          <button
            className="btn btn-outline btn-sm"
            title="Sign Out"
            style={{
              width: '100%',
              justifyContent: 'center',
              background: 'rgba(255,255,255,0.08)',
              borderColor: 'rgba(255,255,255,0.16)',
              color: '#F8F5EF',
            }}
            onClick={handleLogout}
          >
            <span>⎋</span>
            {!sidebarCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      <div className="main-content">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="hamburger-btn"
              aria-label="Toggle navigation menu"
              onClick={() => setSidebarCollapsed((c) => !c)}
            >
              <span className="hamburger-line" />
              <span className="hamburger-line" />
              <span className="hamburger-line" />
            </button>
            <h1 className="page-title">
              {navItems.find((i) => i.id === activeTab)?.label}
            </h1>
          </div>

          <div className="user-profile">
            <div className="avatar">DW</div>
            <div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: '#141916' }}>
                {adminUser.name}
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {adminUser.email}
              </div>
            </div>
          </div>
        </header>

        <main className="content-body">
          <div key={activeTab} className="view-animate">
            {activeTab === 'dashboard' && <DashboardView onNavigate={setActiveTab} refreshTick={refreshTick} />}
            {activeTab === 'orders' && <OrdersView refreshTick={refreshTick} />}
            {activeTab === 'vendors' && <VendorsView refreshTick={refreshTick} />}
            {activeTab === 'customers' && <CustomersView refreshTick={refreshTick} />}
            {activeTab === 'products' && <ProductsView refreshTick={refreshTick} />}
            {activeTab === 'delivery' && <DeliveryStaffView refreshTick={refreshTick} />}
            {activeTab === 'categories' && <CategoriesView refreshTick={refreshTick} />}
            {activeTab === 'coupons' && <CouponsView refreshTick={refreshTick} />}
            {activeTab === 'support' && <SupportReviewsView refreshTick={refreshTick} />}
            {activeTab === 'reports' && <ReportsView refreshTick={refreshTick} />}
          </div>
        </main>
      </div>
    </div>
  );
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(<App />);
}
