import React, { useState, useEffect } from 'react';
import { api } from '../../shared/api';

export default function CustomersView({ refreshTick }) {
  const [customers, setCustomers] = useState([]);
  const [activeFilter, setActiveFilter] = useState('all'); // 'all' | 'vip' | 'custom' | 'blocked'
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [notice, setNotice] = useState(null);

  const loadCustomers = () => {
    api.getCustomers().then(res => {
      if (res) setCustomers(res);
    }).catch(() => {});
  };

  useEffect(() => {
    loadCustomers();
  }, [refreshTick]);

  const showToast = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const handleToggleStatus = async (customer, newStatus) => {
    await api.updateCustomerStatus(customer.id, newStatus);
    loadCustomers();
    if (selectedCustomer && selectedCustomer.id === customer.id) {
      setSelectedCustomer(prev => ({ ...prev, status: newStatus }));
    }
    showToast(newStatus === 'blocked' ? `🚫 Account for ${customer.name} has been BLOCKED.` : `✓ Account for ${customer.name} RE-ACTIVATED.`);
  };

  const filtered = customers.filter(c => {
    if (activeFilter === 'vip' && !c.isVip) return false;
    if (activeFilter === 'custom' && !c.hasCustomStudioOrder) return false;
    if (activeFilter === 'blocked' && c.status !== 'blocked') return false;

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const totalRegistered = customers.length;
  const activeCount = customers.filter(c => c.status === 'active').length;
  const blockedCount = customers.filter(c => c.status === 'blocked').length;
  const totalLifetimeSpend = customers.reduce((sum, c) => sum + (c.totalSpent || 0), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Toast Notification */}
      {notice && (
        <div style={{ background: '#0F172A', color: '#38BDF8', padding: '12px 20px', borderRadius: '8px', fontSize: '13px', fontWeight: 600, borderLeft: '5px solid #38BDF8' }}>
          {notice}
        </div>
      )}

      {/* Customer Metrics Overview */}
      <div className="metrics-grid">
        <div className="metric-card" style={{ borderTop: '3px solid #173D2E' }}>
          <div className="metric-label">Total Customers</div>
          <div className="metric-value">{totalRegistered}</div>
          <div className="metric-sub">{activeCount} active</div>
        </div>

        <div className="metric-card" style={{ borderTop: '3px solid #C5A059' }}>
          <div className="metric-label">Custom Studio Buyers</div>
          <div className="metric-value">{customers.filter(c => c.hasCustomStudioOrder).length}</div>
          <div className="metric-sub">Bespoke furniture orders</div>
        </div>

        <div className="metric-card" style={{ borderTop: '3px solid #16A34A' }}>
          <div className="metric-label">Total Customer Spend</div>
          <div className="metric-value">₹{totalLifetimeSpend.toLocaleString('en-IN')}</div>
          <div className="metric-sub">Cumulative order value</div>
        </div>
      </div>

      {/* Main Customers Card */}
      <div className="card">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <span className="card-title">Customer Accounts Directory</span>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Registered Mobile App Users, Buying History & Lifetime Value (LTV)
            </div>
          </div>

          {/* Quick Filters */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              className={`btn btn-sm ${activeFilter === 'all' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveFilter('all')}
            >
              All Registered ({customers.length})
            </button>
            <button
              className={`btn btn-sm ${activeFilter === 'vip' ? 'btn-primary' : 'btn-outline'}`}
              style={{ color: activeFilter === 'vip' ? 'white' : '#C5A059' }}
              onClick={() => setActiveFilter('vip')}
            >
              ★ VIP High-Value (&gt;₹50k)
            </button>
            <button
              className={`btn btn-sm ${activeFilter === 'custom' ? 'btn-primary' : 'btn-outline'}`}
              style={{ color: activeFilter === 'custom' ? 'white' : '#0284C7' }}
              onClick={() => setActiveFilter('custom')}
            >
              📐 Custom Studio Clients
            </button>
            <button
              className={`btn btn-sm ${activeFilter === 'blocked' ? 'btn-primary' : 'btn-outline'}`}
              style={{ color: activeFilter === 'blocked' ? 'white' : '#DC2626', borderColor: '#DC2626' }}
              onClick={() => setActiveFilter('blocked')}
            >
              🚫 Blocked / Spam ({blockedCount})
            </button>
          </div>
        </div>

        {/* Search Bar */}
        <div style={{ padding: '12px 18px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', display: 'flex', gap: '12px', alignItems: 'center' }}>
          <span style={{ fontSize: '14px' }}>🔍</span>
          <input
            type="text"
            placeholder="Search by customer name, phone number (+91), email, or city..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ width: '100%', maxWidth: '450px', padding: '8px 12px', fontSize: '13px', border: '1px solid #CBD5E1', borderRadius: '6px' }}
          />
          <span style={{ fontSize: '12px', color: '#64748B' }}>
            Showing {filtered.length} of {customers.length} users
          </span>
        </div>

        {/* Customer Accounts Table */}
        <div className="data-table-container">
          <table>
            <thead>
              <tr>
                <th>Customer Profile</th>
                <th>Location & Address</th>
                <th>Total Orders</th>
                <th>Lifetime Spend (LTV)</th>
                <th>Preferred Wood Material</th>
                <th>Last Active Order</th>
                <th>Account Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(cust => (
                <tr key={cust.id} style={{ background: cust.status === 'blocked' ? '#FEF2F2' : 'transparent' }}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: cust.isVip ? 'linear-gradient(135deg, #C5A059, #D9531E)' : '#E2E8F0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, color: cust.isVip ? 'white' : '#334155', fontSize: '13px' }}>
                        {cust.name.charAt(0)}
                      </div>
                      <div>
                        <strong>{cust.name}</strong>
                        {cust.isVip && (
                          <span style={{ marginLeft: '6px', fontSize: '10px', background: '#FEF3C7', color: '#92400E', padding: '1px 6px', borderRadius: '10px', fontWeight: 700 }}>
                            ★ VIP
                          </span>
                        )}
                        <div style={{ fontSize: '11px', color: '#0F172A' }}>{cust.phone}</div>
                        <div style={{ fontSize: '11px', color: '#64748B' }}>{cust.email}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: '12px', fontWeight: 600 }}>📍 {cust.city}</div>
                    <div style={{ fontSize: '11px', color: '#64748B', maxWidth: '220px' }}>{cust.address}</div>
                  </td>
                  <td>
                    <strong>{cust.ordersCount} Orders</strong>
                    <div style={{ fontSize: '11px', color: '#64748B' }}>Since {cust.joinedDate}</div>
                  </td>
                  <td>
                    <div style={{ fontSize: '14px', fontWeight: 800, color: cust.totalSpent > 50000 ? '#D9531E' : '#0F172A' }}>
                      ₹{cust.totalSpent.toLocaleString('en-IN')}
                    </div>
                    <div style={{ fontSize: '11px', color: '#16A34A' }}>
                      Rewards Wallet: ₹{cust.walletBalance || 0}
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: '12px', fontWeight: 600, color: '#334155' }}>
                      🪵 {cust.preferredWood || 'Seasoned Teakwood'}
                    </div>
                    {cust.hasCustomStudioOrder && (
                      <span className="badge badge-warning" style={{ fontSize: '10px', marginTop: '2px' }}>
                        📐 Studio CAD Client
                      </span>
                    )}
                  </td>
                  <td>
                    <div style={{ fontSize: '12px', fontWeight: 600 }}>{cust.lastActiveOrder || cust.joinedDate}</div>
                  </td>
                  <td>
                    {cust.status === 'blocked' ? (
                      <span className="badge badge-danger">🚫 BLOCKED</span>
                    ) : (
                      <span className="badge badge-success">✓ Active User</span>
                    )}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: '6px' }}>
                      <button
                        className="btn btn-outline btn-sm"
                        style={{ fontSize: '11px', padding: '4px 8px' }}
                        onClick={() => setSelectedCustomer(cust)}
                      >
                        👁️ View Details
                      </button>
                      {cust.status === 'blocked' ? (
                        <button
                          className="btn btn-sm"
                          style={{ background: '#DCFCE7', color: '#166534', border: '1px solid #86EFAC', fontSize: '11px', fontWeight: 700, padding: '4px 8px' }}
                          onClick={() => handleToggleStatus(cust, 'active')}
                        >
                          ✓ Unblock
                        </button>
                      ) : (
                        <button
                          className="btn btn-sm"
                          style={{ background: '#FFF1F2', color: '#BE123C', border: '1px solid #FECDD3', fontSize: '11px', fontWeight: 700, padding: '4px 8px' }}
                          onClick={() => handleToggleStatus(cust, 'blocked')}
                          title="Block customer if they place fake orders or reject COD deliveries repeatedly"
                        >
                          🚫 Block
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Customer Profile Inspection Modal */}
      {selectedCustomer && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15, 23, 42, 0.75)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: 'white', borderRadius: '12px', maxWidth: '580px', width: '100%', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.3)', overflow: 'hidden' }}>
            <div style={{ background: '#0F172A', color: 'white', padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 800, margin: 0, color: '#C5A059' }}>
                  Customer Profile: {selectedCustomer.name}
                </h3>
                <div style={{ fontSize: '12px', color: '#94A3B8', marginTop: '2px' }}>
                  ID: {selectedCustomer.id} · Registered since {selectedCustomer.joinedDate}
                </div>
              </div>
              <button onClick={() => setSelectedCustomer(null)} style={{ background: 'none', border: 'none', color: 'white', fontSize: '18px', cursor: 'pointer' }}>✕</button>
            </div>

            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px' }}>
                <div style={{ background: '#F8FAFC', padding: '10px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '11px', color: '#64748B' }}>TOTAL SPENT</div>
                  <div style={{ fontSize: '16px', fontWeight: 800, color: '#D9531E', marginTop: '2px' }}>
                    ₹{selectedCustomer.totalSpent.toLocaleString('en-IN')}
                  </div>
                </div>
                <div style={{ background: '#F8FAFC', padding: '10px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '11px', color: '#64748B' }}>ORDERS COMPLETED</div>
                  <div style={{ fontSize: '16px', fontWeight: 800, color: '#0F172A', marginTop: '2px' }}>
                    {selectedCustomer.ordersCount} Orders
                  </div>
                </div>
                <div style={{ background: '#F8FAFC', padding: '10px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '11px', color: '#64748B' }}>LOYALTY WALLET</div>
                  <div style={{ fontSize: '16px', fontWeight: 800, color: '#16A34A', marginTop: '2px' }}>
                    ₹{selectedCustomer.walletBalance || 0}
                  </div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Delivery Address & Verified Phone:</div>
                <div style={{ background: '#F1F5F9', padding: '12px', borderRadius: '6px', fontSize: '13px', lineHeight: 1.5 }}>
                  <strong>Phone:</strong> {selectedCustomer.phone} (OTP Verified)<br />
                  <strong>Email:</strong> {selectedCustomer.email}<br />
                  <strong>Address:</strong> {selectedCustomer.address}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Preferred Wood & Custom Studio:</div>
                <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.6 }}>
                  • Favorite Timber Material: <strong>{selectedCustomer.preferredWood}</strong><br />
                  • Custom Studio Client: <strong>{selectedCustomer.hasCustomStudioOrder ? 'Yes (Has uploaded CAD/Blueprint drawings)' : 'Standard Catalog Buyer'}</strong>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px' }}>
                <button className="btn btn-outline" onClick={() => setSelectedCustomer(null)}>Close</button>
                {selectedCustomer.status === 'blocked' ? (
                  <button
                    className="btn btn-sm"
                    style={{ background: '#16A34A', color: 'white', fontWeight: 700, padding: '8px 16px' }}
                    onClick={() => handleToggleStatus(selectedCustomer, 'active')}
                  >
                    ✓ Unblock Customer
                  </button>
                ) : (
                  <button
                    className="btn btn-sm"
                    style={{ background: '#DC2626', color: 'white', fontWeight: 700, padding: '8px 16px' }}
                    onClick={() => handleToggleStatus(selectedCustomer, 'blocked')}
                  >
                    🚫 Block Customer (Spam / Fake Orders)
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}