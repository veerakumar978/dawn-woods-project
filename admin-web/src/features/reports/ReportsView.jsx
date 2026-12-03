import React, { useState, useEffect } from 'react';
import { api } from '../../shared/api';

export default function ReportsView({ refreshTick }) {
  const [reports, setReports] = useState(null);

  useEffect(() => {
    api.getReports().then((res) => {
      if (res) setReports(res);
    }).catch(() => {});
  }, [refreshTick]);

  const totals = reports?.totals || { gmv: 0, commission: 0, vendorPayouts: 0, orderCount: 0 };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="card">
        <div className="card-header">
          <div>
            <span className="card-title">DAWN WOODS · Live Profit, Commission & Payout Ledger</span>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Calculated live from non-cancelled orders in MongoDB ({totals.orderCount} active/completed orders)
            </div>
          </div>
          <span className="badge badge-success">15% Standard Platform Take Rate</span>
        </div>

        <div className="card-body">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px' }}>
            <div style={{ background: '#F8FAFC', padding: '14px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: '11px', color: '#64748B', fontWeight: 700 }}>LIVE GROSS MERCHANDISE VALUE (GMV)</div>
              <div style={{ fontSize: '22px', fontWeight: 800, color: '#0F172A', marginTop: '4px' }}>
                ₹{totals.gmv.toLocaleString('en-IN')}
              </div>
            </div>
            <div style={{ background: '#ECFDF5', padding: '14px', borderRadius: '8px', border: '1px solid #A7F3D0' }}>
              <div style={{ fontSize: '11px', color: '#065F46', fontWeight: 700 }}>PLATFORM COMMISSION</div>
              <div style={{ fontSize: '22px', fontWeight: 800, color: '#059669', marginTop: '4px' }}>
                ₹{totals.commission.toLocaleString('en-IN')}
              </div>
            </div>
            <div style={{ background: '#FFF7ED', padding: '14px', borderRadius: '8px', border: '1px solid #FED7AA' }}>
              <div style={{ fontSize: '11px', color: '#9A3412', fontWeight: 700 }}>VENDOR PAYOUTS</div>
              <div style={{ fontSize: '22px', fontWeight: 800, color: '#EA580C', marginTop: '4px' }}>
                ₹{totals.vendorPayouts.toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
        <div className="card">
          <div className="card-header">
            <span className="card-title">Monthly Sales & Commission</span>
          </div>
          <div className="data-table-container">
            <table>
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Orders</th>
                  <th>Gross GMV</th>
                  <th>Commission</th>
                </tr>
              </thead>
              <tbody>
                {(reports?.salesByMonth || []).map((row) => (
                  <tr key={row.month}>
                    <td><strong>{row.month}</strong></td>
                    <td>{row.orders}</td>
                    <td>₹{row.gmv.toLocaleString('en-IN')}</td>
                    <td style={{ color: '#059669', fontWeight: 700 }}>₹{row.commission.toLocaleString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <span className="card-title">Top Performing Categories</span>
          </div>
          <div className="data-table-container">
            <table>
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Sales</th>
                  <th>Share</th>
                </tr>
              </thead>
              <tbody>
                {(reports?.topCategories || []).map((cat) => (
                  <tr key={cat.name}>
                    <td><strong>{cat.name}</strong></td>
                    <td>₹{cat.sales.toLocaleString('en-IN')}</td>
                    <td><span className="badge badge-info">{cat.share}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
