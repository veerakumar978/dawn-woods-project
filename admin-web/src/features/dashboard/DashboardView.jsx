import React, { useState, useEffect } from 'react';
import { api } from '../../shared/api';

export default function DashboardView({ onNavigate, refreshTick }) {
  const [data, setData] = useState({
    totalCustomers: 0,
    totalVendors: 0,
    activeVendors: 0,
    pendingVendors: 0,
    blockedVendors: 0,
    totalDeliveryStaff: 0,
    activeDeliveryStaff: 0,
    totalProducts: 0,
    pendingProducts: 0,
    orders: { total: 0, today: 0, pending: 0, completed: 0, cancelled: 0 },
    financials: { totalRevenue: 0, vendorSettlementsPending: 0, platformCommissions: 0 },
  });
  const [recentOrders, setRecentOrders] = useState([]);

  useEffect(() => {
    api.getDashboard().then((res) => { if (res) setData(res); }).catch(() => {});
    api.getOrders().then((res) => { if (res) setRecentOrders(res.slice(0, 5)); }).catch(() => {});
  }, [refreshTick]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="metrics-grid">
        <div className="metric-card clickable" onClick={() => onNavigate('reports')} style={{ borderTop: '3px solid #173D2E' }}>
          <div className="metric-label">Total Revenue</div>
          <div className="metric-value">₹{(data.financials?.totalRevenue || 0).toLocaleString('en-IN')}</div>
          <div className="metric-sub">Commission: ₹{(data.financials?.platformCommissions || 0).toLocaleString('en-IN')}</div>
        </div>

        <div className="metric-card clickable" onClick={() => onNavigate('orders')} style={{ borderTop: '3px solid #C5A059' }}>
          <div className="metric-label">Orders</div>
          <div className="metric-value">{data.orders?.total || 0}</div>
          <div className="metric-sub">{data.orders?.pending || 0} active · {data.orders?.completed || 0} delivered</div>
        </div>

        <div className="metric-card clickable" onClick={() => onNavigate('products')} style={{ borderTop: '3px solid #16A34A' }}>
          <div className="metric-label">Products</div>
          <div className="metric-value">{data.totalProducts || 0}</div>
          <div className="metric-sub">{data.pendingProducts || 0} pending review</div>
        </div>

        <div className="metric-card clickable" onClick={() => onNavigate('vendors')} style={{ borderTop: '3px solid #0284C7' }}>
          <div className="metric-label">Accounts</div>
          <div className="metric-value">{(data.totalVendors || 0) + (data.totalCustomers || 0) + (data.totalDeliveryStaff || 0)}</div>
          <div className="metric-sub">{data.totalCustomers || 0} buyers · {data.totalVendors || 0} vendors · {data.totalDeliveryStaff || 0} drivers</div>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <span className="card-title">Quick Actions</span>
        </div>
        <div className="card-body" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          <button type="button" className="quick-action-tile" onClick={() => onNavigate('orders')}>
            <span>📦</span> Manage Orders
          </button>
          <button type="button" className="quick-action-tile" onClick={() => onNavigate('products')}>
            <span>🛋️</span> Product Catalog
          </button>
          <button type="button" className="quick-action-tile" onClick={() => onNavigate('vendors')}>
            <span>🔨</span> Vendor Approvals
          </button>
          <button type="button" className="quick-action-tile" onClick={() => onNavigate('delivery')}>
            <span>🚚</span> Delivery Fleet
          </button>
          <button type="button" className="quick-action-tile" onClick={() => onNavigate('categories')}>
            <span>📁</span> Categories & Wood Pricing
          </button>
          <button type="button" className="quick-action-tile" onClick={() => onNavigate('coupons')}>
            <span>🎟️</span> Coupons & Banners
          </button>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <span className="card-title">Recent Orders</span>
          <button className="btn btn-outline btn-sm" onClick={() => onNavigate('orders')}>View All</button>
        </div>
        <div className="data-table-container">
          <table>
            <thead>
              <tr>
                <th>Order</th>
                <th>Customer</th>
                <th>Product</th>
                <th>Total</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recentOrders.length === 0 ? (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '28px' }}>
                    No orders yet. Orders placed from the app will appear here automatically.
                  </td>
                </tr>
              ) : (
                recentOrders.map((o) => (
                  <tr key={o.id} style={{ cursor: 'pointer' }} onClick={() => onNavigate('orders')}>
                    <td><strong>{o.displayId}</strong></td>
                    <td>{o.customerName}</td>
                    <td>{o.productTitle}</td>
                    <td><strong>₹{o.totalAmount.toLocaleString('en-IN')}</strong></td>
                    <td><span className="badge badge-info">{o.currentStage.replace(/_/g, ' ')}</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
