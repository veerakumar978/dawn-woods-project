import React, { useState, useEffect } from 'react';
import { api } from '../../shared/api';

export default function VendorPortalView() {
  const [selectedVendorId, setSelectedVendorId] = useState('v1');
  const [vendorList, setVendorList] = useState([]);
  const [vendorData, setVendorData] = useState(null);
  const [orders, setOrders] = useState([]);

  const loadData = () => {
    api.getVendors().then(list => {
      if (list) setVendorList(list);
    });
    api.getVendorDashboard(selectedVendorId).then(res => {
      if (res) setVendorData(res);
    });
    api.getOrders().then(res => {
      if (res) {
        const vOrders = res.filter(o => o.vendorId === selectedVendorId);
        setOrders(vOrders);
      }
    });
  };

  useEffect(() => {
    loadData();
  }, [selectedVendorId]);

  const handleUpdateStatus = async (orderId, newStatus) => {
    await api.updateOrderStatus(orderId, newStatus, `Artisan workshop updated progress to ${newStatus}`);
    loadData();
  };

  if (!vendorData) return <div>Loading artisan vendor workspace...</div>;

  const { vendor } = vendorData;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Artisan Workshop Selector for Demo Presentation */}
      <div style={{ background: '#F8FAFC', padding: '12px 16px', borderRadius: '8px', border: '1px solid #E2E8F0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '13px', fontWeight: 700, color: '#334155' }}>Switch Demo Workshop Account:</span>
          <select
            className="select-input"
            style={{ padding: '6px 12px', fontSize: '13px', fontWeight: 700 }}
            value={selectedVendorId}
            onChange={(e) => setSelectedVendorId(e.target.value)}
          >
            {vendorList.map(v => (
              <option key={v.id} value={v.id}>
                {v.isBlocked ? '🛑 [BLOCKED] ' : '🪵 [ACTIVE] '} {v.businessName} ({v.location})
              </option>
            ))}
          </select>
        </div>
        <div style={{ fontSize: '12px', color: '#64748B' }}>
          Simulates how artisans interact with DAWN WOODS in their workshop
        </div>
      </div>

      {/* Account Blocked Alert Banner */}
      {vendor.isBlocked && (
        <div style={{ background: '#FEF2F2', border: '2px solid #DC2626', borderRadius: '12px', padding: '18px 20px', color: '#991B1B' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '16px', fontWeight: 800 }}>
            <span style={{ fontSize: '24px' }}>🛑</span>
            <span>ACCOUNT TEMPORARILY SUSPENDED BY DAWN WOODS QUALITY ADMIN</span>
          </div>
          <div style={{ fontSize: '13px', marginTop: '8px', lineHeight: 1.5 }}>
            <strong>Violation Reason:</strong> {vendor.blockReason}
          </div>
          <div style={{ marginTop: '10px', background: 'white', padding: '10px 14px', borderRadius: '6px', border: '1px solid #FECACA', fontSize: '12px', display: 'flex', gap: '20px', flexWrap: 'wrap' }}>
            <div>⚠️ <strong>Product Catalog:</strong> Immediately Delisted from Customer App</div>
            <div>🔒 <strong>Payouts:</strong> Weekly Settlement of ₹{vendor.pendingSettlement.toLocaleString('en-IN')} Frozen</div>
            <div>🔬 <strong>Remedy:</strong> Contact Tirupati Hub Quality Lab for Physical Timber Audit</div>
          </div>
        </div>
      )}

      {/* Vendor Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#0F172A' }}>
            🏢 {vendor.businessName} — Artisan Workspace
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
            Location: <strong>{vendor.location}</strong> · GST: <code>{vendor.documents?.gst}</code> · Status:{' '}
            {vendor.isBlocked ? (
              <span className="badge badge-danger">🛑 Account Suspended</span>
            ) : (
              <span className="badge badge-success">✓ Verified Active</span>
            )}
          </p>
        </div>
        <span className="badge badge-info">Vendor ID: {vendor.id} (Tirupati Cluster)</span>
      </div>

      {/* Vendor Metrics Grid */}
      <div className="metrics-grid">
        <div className="metric-card">
          <div className="metric-label">Total Workshop Sales</div>
          <div className="metric-value">₹{vendor.grossSales.toLocaleString('en-IN')}</div>
          <div className="metric-sub">Platform Fee: {vendor.commissionRate}%</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Net Artisan Earnings</div>
          <div className="metric-value" style={{ color: 'var(--success)' }}>₹{vendor.netEarnings.toLocaleString('en-IN')}</div>
          <div className="metric-sub">
            {vendor.payoutFrozen ? (
              <span style={{ color: '#DC2626', fontWeight: 700 }}>🔒 Payouts Frozen (₹{vendor.pendingSettlement.toLocaleString('en-IN')})</span>
            ) : (
              `Pending settlement: ₹${vendor.pendingSettlement.toLocaleString('en-IN')}`
            )}
          </div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Active Orders</div>
          <div className="metric-value">{orders.length}</div>
          <div className="metric-sub">{vendor.isBlocked ? 'No new orders allowed' : 'In production pipeline'}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">Quality Score & Rating</div>
          <div className="metric-value" style={{ color: vendor.qualityScore >= 90 ? '#16A34A' : '#DC2626' }}>
            {vendor.qualityScore}% (★ {vendor.rating})
          </div>
          <div className="metric-sub">{vendor.qcFailures} Hub Quality Strikes</div>
        </div>
      </div>

      {/* Orders and Custom Studio Blueprint Requests */}
      <div className="card">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span className="card-title">Incoming & Active Orders (Artisan Workshop View)</span>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Inspect Customer Dimensions & Advance Production Stages
            </div>
          </div>
          <span className="badge badge-warning">{orders.length} Active Orders</span>
        </div>

        <div className="data-table-container">
          <table>
            <thead>
              <tr>
                <th>Order ID</th>
                <th>Customer & Address</th>
                <th>Custom Specifications & Blueprint</th>
                <th>Total Value</th>
                <th>Current Status</th>
                <th>Artisan Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '30px', color: '#64748B' }}>
                    {vendor.isBlocked ? 'Account suspended — cannot process new orders.' : 'No active orders for this artisan currently.'}
                  </td>
                </tr>
              ) : (
                orders.map(order => (
                  <tr key={order.id}>
                    <td>
                      <strong>{order.id}</strong>
                      <div style={{ fontSize: '11px', color: '#64748B' }}>{order.placedAt}</div>
                      {order.orderType === 'custom_studio' && (
                        <span className="badge badge-warning" style={{ fontSize: '10px', marginTop: '4px' }}>
                          📐 Custom Studio Order
                        </span>
                      )}
                    </td>
                    <td>
                      <strong>{order.customerName}</strong>
                      <div style={{ fontSize: '11px', color: '#0F172A' }}>{order.customerPhone}</div>
                      <div style={{ fontSize: '11px', color: '#64748B', maxWidth: '200px' }}>📍 {order.deliveryAddress}</div>
                    </td>
                    <td>
                      <strong>{order.productTitle}</strong>
                      <div style={{ fontSize: '11px', color: '#D9531E', fontWeight: 600 }}>🪵 {order.woodSelected}</div>
                      <div style={{ fontSize: '11px', color: '#0F172A' }}>{order.customDimensions}</div>
                      {order.blueprintUploaded && (
                        <div style={{ fontSize: '11px', color: '#2563EB', marginTop: '4px', fontWeight: 600 }}>
                          📄 {order.blueprintUploaded}
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ fontSize: '14px', fontWeight: 800 }}>₹{order.totalAmount.toLocaleString('en-IN')}</div>
                      <div style={{ fontSize: '11px', color: '#16A34A', fontWeight: 600 }}>{order.paymentMethod}</div>
                    </td>
                    <td>
                      <span className="badge badge-info">{order.currentStage}</span>
                    </td>
                    <td>
                      {vendor.isBlocked ? (
                        <span style={{ fontSize: '11px', color: '#DC2626', fontWeight: 700 }}>
                          ✕ Actions Disabled (Account Blocked)
                        </span>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          {order.currentStage === 'preparing' && (
                            <button
                              className="btn btn-primary btn-sm"
                              style={{ fontSize: '11px', whiteSpace: 'nowrap' }}
                              onClick={() => handleUpdateStatus(order.id, 'ready_for_pickup')}
                            >
                              Mark Ready for Hub Pickup ➔
                            </button>
                          )}
                          {order.currentStage === 'order_placed' && (
                            <button
                              className="btn btn-primary btn-sm"
                              style={{ fontSize: '11px' }}
                              onClick={() => handleUpdateStatus(order.id, 'vendor_accepted')}
                            >
                              Accept Order & Procure Wood
                            </button>
                          )}
                          {order.currentStage === 'vendor_accepted' && (
                            <button
                              className="btn btn-primary btn-sm"
                              style={{ fontSize: '11px' }}
                              onClick={() => handleUpdateStatus(order.id, 'preparing')}
                            >
                              Start Carpentry Crafting
                            </button>
                          )}
                          {order.currentStage === 'ready_for_pickup' && (
                            <span style={{ fontSize: '11px', color: '#16A34A', fontWeight: 700 }}>
                              ✓ Awaiting Dawn Woods Hub Pickup
                            </span>
                          )}
                        </div>
                      )}
                    </td>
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