import React, { useState, useEffect } from 'react';
import { api } from '../../shared/api';

export default function DeliveryStaffView({ refreshTick }) {
  const [staffList, setStaffList] = useState([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({
    name: '',
    email: '',
    mobileNumber: '',
    password: 'Password@123',
    vehicleType: 'Tata Ace Mini Truck',
    vehicleNumber: '',
    capacity: '750 kg',
  });
  const [error, setError] = useState('');

  const loadDrivers = () => {
    api.getDeliveryStaff().then((res) => {
      if (res) setStaffList(res);
    }).catch(() => {});
  };

  useEffect(() => {
    loadDrivers();
  }, [refreshTick]);

  const handleApproval = async (id, accountStatus) => {
    await api.approveDriver(id, accountStatus);
    loadDrivers();
  };

  const handleOnboard = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.onboardDriver(form);
      setShowAdd(false);
      setForm({ name: '', email: '', mobileNumber: '', password: 'Password@123', vehicleType: 'Tata Ace Mini Truck', vehicleNumber: '', capacity: '750 kg' });
      loadDrivers();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="card">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span className="card-title">Delivery Fleet & Logistics Approvals ({staffList.length})</span>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Approve new drivers, onboard fleet staff, and monitor active deliveries
            </div>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => setShowAdd(!showAdd)}>
            {showAdd ? 'Close Form' : '+ Onboard Driver'}
          </button>
        </div>

        {showAdd && (
          <form onSubmit={handleOnboard} className="card-body" style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
            {error && <div style={{ gridColumn: '1 / -1', color: '#DC2626', fontSize: '12px' }}>{error}</div>}
            <input className="search-input" placeholder="Driver Full Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            <input className="search-input" placeholder="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
            <input className="search-input" placeholder="Mobile (+91...)" value={form.mobileNumber} onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })} required />
            <input className="search-input" placeholder="Vehicle Type" value={form.vehicleType} onChange={(e) => setForm({ ...form, vehicleType: e.target.value })} required />
            <input className="search-input" placeholder="Vehicle Reg No (e.g. AP 03 DW 1234)" value={form.vehicleNumber} onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })} />
            <div style={{ display: 'flex', gap: '8px' }}>
              <input className="search-input" style={{ flex: 1 }} placeholder="Capacity" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: e.target.value })} />
              <button type="submit" className="btn btn-primary btn-sm">Save Driver</button>
            </div>
          </form>
        )}

        <div className="data-table-container">
          <table>
            <thead>
              <tr>
                <th>Delivery Personnel</th>
                <th>Contact</th>
                <th>Vehicle & Capacity</th>
                <th>Account Approval</th>
                <th>Duty Status</th>
                <th>Orders</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {staffList.map((staff) => (
                <tr key={staff.id}>
                  <td>
                    <strong>{staff.name}</strong>
                    <div style={{ fontSize: '11px', color: '#64748B' }}>{staff.email}</div>
                  </td>
                  <td>{staff.phone}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{staff.vehicle}</div>
                    <div style={{ fontSize: '11px', color: '#D9531E' }}>{staff.capacity}</div>
                  </td>
                  <td>
                    {staff.accountStatus === 'active' && <span className="badge badge-success">Approved</span>}
                    {staff.accountStatus === 'pending_approval' && <span className="badge badge-warning">Pending Approval</span>}
                    {['blocked', 'rejected'].includes(staff.accountStatus) && <span className="badge badge-danger">{staff.accountStatus}</span>}
                  </td>
                  <td>
                    {staff.status === 'online' ? (
                      <span className="badge badge-success">● On-Duty</span>
                    ) : (
                      <span className="badge badge-neutral">Off-Duty</span>
                    )}
                  </td>
                  <td>
                    <strong>{staff.activeOrders || 0} Active</strong>
                    <div style={{ fontSize: '11px', color: '#64748B' }}>{staff.completedDeliveries || 0} Completed</div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {staff.accountStatus !== 'active' && (
                        <button className="btn btn-primary btn-sm" onClick={() => handleApproval(staff.id, 'active')}>
                          Approve
                        </button>
                      )}
                      {staff.accountStatus === 'active' && (
                        <button className="btn btn-outline btn-sm" onClick={() => handleApproval(staff.id, 'blocked')}>
                          Suspend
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
    </div>
  );
}
