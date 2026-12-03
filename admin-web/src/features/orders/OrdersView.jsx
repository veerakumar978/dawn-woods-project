import React, { useState, useEffect } from 'react';
import { api } from '../../shared/api';

const PIPELINE_STAGES = [
  { id: 'order_placed', num: 1, label: '1. Placed' },
  { id: 'vendor_accepted', num: 2, label: '2. Accepted' },
  { id: 'preparing', num: 3, label: '3. Crafting' },
  { id: 'ready_for_pickup', num: 4, label: '4. Ready' },
  { id: 'received_by_admin', num: 5, label: '5. Hub QC' },
  { id: 'out_for_delivery', num: 6, label: '6. Out for Delivery' },
  { id: 'delivered', num: 7, label: '7. Delivered (OTP)' }
];

export default function OrdersView({ refreshTick }) {
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [deliveryStaff, setDeliveryStaff] = useState([]);
  const [assignModalOpen, setAssignModalOpen] = useState(false);
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [activeFilter, setActiveFilter] = useState('all');

  const loadData = () => {
    api.getOrders().then(res => {
      if (res) {
        setOrders(res);
        setSelectedOrder((prev) => {
          if (prev) return res.find((o) => o.id === prev.id) || res[0] || null;
          return res[0] || null;
        });
      }
    }).catch(() => {});
    api.getDeliveryStaff().then(res => {
      if (res) {
        const activeDrivers = res.filter((d) => d.accountStatus === 'active');
        setDeliveryStaff(activeDrivers);
        setSelectedStaffId((prev) => prev || activeDrivers[0]?.id || '');
      }
    }).catch(() => {});
  };

  useEffect(() => {
    loadData();
  }, [refreshTick]);

  const handleAdvanceStatus = async (orderId, nextStatus) => {
    await api.updateOrderStatus(orderId, nextStatus, `Advanced stage via Dawn Woods Admin Hub`);
    loadData();
    if (selectedOrder && selectedOrder.id === orderId) {
      setSelectedOrder(prev => ({ ...prev, currentStage: nextStatus }));
    }
  };

  const handleAssignDelivery = async () => {
    if (!selectedOrder) return;
    await api.assignDelivery(selectedOrder.id, selectedStaffId);
    setAssignModalOpen(false);
    loadData();
  };

  const getStageIndex = (stageId) => {
    const idx = PIPELINE_STAGES.findIndex(s => s.id === stageId);
    return idx >= 0 ? idx : 0;
  };

  const filteredOrders = activeFilter === 'all' 
    ? orders 
    : activeFilter === 'custom' 
      ? orders.filter(o => o.orderType === 'custom_studio') 
      : orders.filter(o => o.currentStage === activeFilter);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* 7-Stage Pipeline Visual Overview Card */}
      <div className="card">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span className="card-title">Order Pipeline</span>
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button 
              className={`btn btn-sm ${activeFilter === 'all' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveFilter('all')}
            >
              All ({orders.length})
            </button>
            <button 
              className={`btn btn-sm ${activeFilter === 'custom' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveFilter('custom')}
            >
              Custom ({orders.filter(o => o.orderType === 'custom_studio').length})
            </button>
          </div>
        </div>

        <div className="card-body" style={{ padding: '14px 20px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '8px' }}>
            {PIPELINE_STAGES.map((stg) => {
              const count = orders.filter(o => o.currentStage === stg.id).length;
              const isActive = activeFilter === stg.id;
              return (
                <div
                  key={stg.id}
                  style={{
                    background: count > 0 ? '#FFF7ED' : '#F8FAFC',
                    border: count > 0 ? '1px solid #FDBA74' : '1px solid #E2E8F0',
                    borderRadius: '8px',
                    padding: '8px',
                    textAlign: 'center',
                    cursor: 'pointer',
                    boxShadow: isActive ? '0 0 0 2px #D9531E' : 'none'
                  }}
                  onClick={() => setActiveFilter(stg.id)}
                >
                  <div style={{ fontSize: '10px', color: count > 0 ? '#C2410C' : '#64748B', fontWeight: 700 }}>Stage {stg.num}</div>
                  <div style={{ fontSize: '11px', fontWeight: 600, marginTop: '2px', color: '#0F172A' }}>{stg.label}</div>
                  <div style={{ fontSize: '13px', fontWeight: 800, marginTop: '4px', color: count > 0 ? '#D9531E' : '#94A3B8' }}>
                    {count} Active
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Orders Table */}
      <div className="card">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="card-title">Live Orders Board</span>
          <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Click an order to inspect custom blueprints or advance stage</span>
        </div>

        <div className="data-table-container">
          <table>
            <thead>
              <tr>
                <th>Order ID & Date</th>
                <th>Customer & Address</th>
                <th>Furniture Details</th>
                <th>Amount & Payment</th>
                <th>Current Stage</th>
                <th>Assigned Delivery</th>
                <th>Admin Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '28px' }}>
                    No orders in this stage yet.
                  </td>
                </tr>
              ) : filteredOrders.map(order => {
                const stageIdx = getStageIndex(order.currentStage);
                const nextStage = PIPELINE_STAGES[stageIdx + 1]?.id;
                const isSelected = selectedOrder?.id === order.id;

                return (
                  <tr 
                    key={order.id} 
                    style={{ background: isSelected ? '#FFF8F5' : 'inherit', cursor: 'pointer' }}
                    onClick={() => setSelectedOrder(order)}
                  >
                    <td>
                      <strong>{order.displayId || order.id}</strong>
                      <div style={{ fontSize: '11px', color: '#64748B' }}>{order.placedAt}</div>
                      {order.orderType === 'custom_studio' && (
                        <span className="badge badge-warning" style={{ fontSize: '10px', marginTop: '4px' }}>
                          📐 Custom Studio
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
                      <div style={{ fontSize: '11px', color: '#64748B' }}>{order.customDimensions}</div>
                    </td>
                    <td>
                      <div style={{ fontSize: '14px', fontWeight: 800 }}>₹{order.totalAmount.toLocaleString('en-IN')}</div>
                      <div style={{ fontSize: '11px', color: '#238636', fontWeight: 600 }}>{order.paymentMethod}</div>
                    </td>
                    <td>
                      <span className="badge badge-info" style={{ fontWeight: 700 }}>
                        {PIPELINE_STAGES[stageIdx]?.label || order.currentStage}
                      </span>
                    </td>
                    <td>
                      <div style={{ fontSize: '12px', fontWeight: 600 }}>{order.deliveryStaffName}</div>
                      <button 
                        className="btn btn-outline btn-sm"
                        style={{ fontSize: '10px', padding: '2px 6px', marginTop: '4px' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedOrder(order);
                          setAssignModalOpen(true);
                        }}
                      >
                        🔄 Reassign Fleet
                      </button>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        {nextStage ? (
                          <button 
                            className="btn btn-primary btn-sm"
                            style={{ fontSize: '11px', whiteSpace: 'nowrap' }}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleAdvanceStatus(order.id, nextStage);
                            }}
                          >
                            Advance ➔ Stage {stageIdx + 2}
                          </button>
                        ) : (
                          <span className="badge badge-success">✓ Completed</span>
                        )}
                        <button
                          className="btn btn-outline btn-sm"
                          style={{ fontSize: '10px', padding: '2px 6px' }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedOrder(order);
                          }}
                        >
                          View Details
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Order Detailed Drawer & Custom Studio Blueprint Inspector */}
      {selectedOrder && (
        <div className="card" style={{ border: '2px solid #D9531E' }}>
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F8FAFC' }}>
            <div>
              <span className="card-title">Order Details & Audit: {selectedOrder.id}</span>
              <span style={{ marginLeft: '12px', fontSize: '12px', color: '#64748B' }}>
                Customer: <strong>{selectedOrder.customerName}</strong> ({selectedOrder.customerPhone})
              </span>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="btn btn-outline btn-sm" onClick={() => setAssignModalOpen(true)}>
                🚚 Assign Delivery Boy
              </button>
              <button className="btn btn-outline btn-sm" onClick={() => setSelectedOrder(null)}>
                Close
              </button>
            </div>
          </div>

          <div className="card-body">
            <div style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr', gap: '24px' }}>
              {/* Left Column: Specifications & Custom Studio details */}
              <div>
                <h4 style={{ fontSize: '14px', color: '#D9531E', marginBottom: '8px' }}>Craftsmanship & Dimensions</h4>
                <div style={{ background: '#FFFDFB', border: '1px solid #E2E8F0', borderRadius: '8px', padding: '14px' }}>
                  <div style={{ fontSize: '15px', fontWeight: 700, color: '#0F172A' }}>{selectedOrder.productTitle}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '10px', fontSize: '12.5px' }}>
                    <div><strong>Wood Species:</strong> {selectedOrder.woodSelected}</div>
                    <div><strong>Dimensions:</strong> {selectedOrder.customDimensions}</div>
                    <div><strong>Polish Finish:</strong> {selectedOrder.customFinish}</div>
                    <div><strong>Artisan Workshop:</strong> {selectedOrder.vendorName}</div>
                  </div>

                  {selectedOrder.customNotes && (
                    <div style={{ marginTop: '10px', padding: '8px', background: '#FEF3C7', borderRadius: '6px', fontSize: '12px', color: '#92400E' }}>
                      <strong>Customer Special Notes:</strong> {selectedOrder.customNotes}
                    </div>
                  )}

                  {selectedOrder.blueprintUploaded && (
                    <div style={{ marginTop: '12px', padding: '10px', border: '1px dashed #D9531E', borderRadius: '6px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#D9531E' }}>📐 Customer Blueprint Uploaded</div>
                        <div style={{ fontSize: '11px', color: '#64748B' }}>{selectedOrder.blueprintUploaded}</div>
                      </div>
                      <button className="btn btn-outline btn-sm" style={{ fontSize: '11px' }}>Inspect Blueprint</button>
                    </div>
                  )}
                </div>

                <div style={{ marginTop: '14px', fontSize: '13px' }}>
                  <strong>Doorstep Delivery Address:</strong> {selectedOrder.deliveryAddress}
                </div>
              </div>

              {/* Right Column: 7-Stage Live Audit Timeline */}
              <div>
                <h4 style={{ fontSize: '14px', color: '#0F172A', marginBottom: '8px' }}>7-Stage Real-Time Audit Log</h4>
                <div style={{ borderLeft: '2px solid #CBD5E1', paddingLeft: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {selectedOrder.timeline?.map((step, sIdx) => (
                    <div key={sIdx} style={{ position: 'relative' }}>
                      <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#D9531E', position: 'absolute', left: '-19px', top: '4px' }}></div>
                      <div style={{ fontSize: '12px', fontWeight: 700, color: '#0F172A' }}>{step.label}</div>
                      <div style={{ fontSize: '11px', color: '#64748B' }}>{step.time} · <i>{step.actor}</i></div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delivery Fleet Assignment Modal */}
      {assignModalOpen && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ background: 'white', borderRadius: '12px', padding: '24px', width: '480px', maxWidth: '90%' }}>
            <h3 style={{ fontSize: '16px', fontWeight: 700, color: '#0F172A', marginBottom: '6px' }}>
              Assign Delivery Personnel (Tirupati Fleet)
            </h3>
            <p style={{ fontSize: '12.5px', color: '#64748B', marginBottom: '16px' }}>
              Order: <strong>{selectedOrder?.id}</strong> ({selectedOrder?.productTitle})
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '18px' }}>
              {deliveryStaff.map(staff => (
                <label 
                  key={staff.id} 
                  style={{ 
                    display: 'flex', 
                    alignItems: 'center', 
                    gap: '10px', 
                    padding: '10px', 
                    borderRadius: '8px', 
                    border: selectedStaffId === staff.id ? '2px solid #D9531E' : '1px solid #E2E8F0',
                    background: selectedStaffId === staff.id ? '#FFF8F5' : 'white',
                    cursor: 'pointer'
                  }}
                >
                  <input 
                    type="radio" 
                    name="deliveryStaff" 
                    checked={selectedStaffId === staff.id} 
                    onChange={() => setSelectedStaffId(staff.id)} 
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: '13px', fontWeight: 700 }}>{staff.name}</div>
                    <div style={{ fontSize: '11px', color: '#64748B' }}>{staff.vehicle} · Capacity: {staff.capacity}</div>
                  </div>
                  <span className={`badge ${staff.status === 'online' ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: '10px' }}>
                    {staff.status}
                  </span>
                </label>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button className="btn btn-outline" onClick={() => setAssignModalOpen(false)}>Cancel</button>
              <button className="btn btn-primary" onClick={handleAssignDelivery}>Confirm & Notify Driver</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
