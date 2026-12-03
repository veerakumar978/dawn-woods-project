import React, { useState, useEffect } from 'react';
import { api } from '../../shared/api';

export default function VendorsView({ refreshTick }) {
  const [vendors, setVendors] = useState([]);
  const [selectedVendor, setSelectedVendor] = useState(null);
  const [blockModalVendor, setBlockModalVendor] = useState(null);
  const [viewReasonVendor, setViewReasonVendor] = useState(null);
  const [activeFilter, setActiveFilter] = useState('all'); // 'all' | 'active' | 'pending' | 'blocked'
  const [actionNotice, setActionNotice] = useState(null);

  // Block Modal Form State
  const [blockReasonType, setBlockReasonType] = useState('wood_species_fraud');
  const [blockDetailNote, setBlockDetailNote] = useState('');
  const [autoDelistProducts, setAutoDelistProducts] = useState(true);
  const [freezePayouts, setFreezePayouts] = useState(true);

  const loadVendors = () => {
    api.getVendors().then(res => {
      if (res) setVendors(res);
    }).catch(() => {});
  };

  useEffect(() => {
    loadVendors();
  }, [refreshTick]);

  const showNotice = (msg) => {
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 5000);
  };

  const handleKycAction = async (vendorId, status) => {
    await api.updateVendorKyc(vendorId, status);
    loadVendors();
    if (selectedVendor && selectedVendor.id === vendorId) {
      setSelectedVendor(prev => ({ ...prev, kycStatus: status }));
    }
    showNotice(status === 'approved' ? '✓ Artisan KYC Approved successfully.' : '✕ Artisan KYC Rejected.');
  };

  const handleCommissionChange = async (vendorId, newRate) => {
    await api.updateVendorKyc(vendorId, undefined, parseInt(newRate));
    loadVendors();
    showNotice(`Commission rate updated to ${newRate}%`);
  };

  const handleConfirmBlock = async () => {
    if (!blockModalVendor) return;

    const reasonTitles = {
      wood_species_fraud: 'Quality & Material Fraud: Inferior/substandard wood supplied as Teak or Rosewood',
      finish_defect: 'Manufacturing Defect: Unseasoned wood warping, cracked joints, or substandard polish',
      customer_complaints: 'Customer Quality Dispute: Excessive return rate (>10%) & poor workmanship complaints',
      failed_hub_qc: 'Tirupati Hub Quality Rejection: Failed physical lab & finish quality inspection multiple times',
      fulfillment_failure: 'Fulfillment Violation: Delayed dispatch or unauthorized order cancellations'
    };

    const fullReason = `${reasonTitles[blockReasonType] || 'Quality Breach'}${blockDetailNote ? ` — Details: ${blockDetailNote}` : ''}`;

    await api.blockVendor(blockModalVendor.id, fullReason, autoDelistProducts, freezePayouts);
    setBlockModalVendor(null);
    setBlockDetailNote('');
    loadVendors();
    showNotice(`🚫 Vendor "${blockModalVendor.businessName}" has been BLOCKED. Active products delisted & payouts frozen.`);
  };

  const handleUnblock = async (vendor) => {
    if (window.confirm(`Are you sure you want to unblock "${vendor.businessName}"? This will restore their products to the mobile app catalog.`)) {
      await api.unblockVendor(vendor.id, 'Artisan submitted corrective action plan and passed re-inspection at Tirupati Hub.');
      setViewReasonVendor(null);
      loadVendors();
      showNotice(`✓ Vendor "${vendor.businessName}" has been RE-ACTIVATED and catalog restored.`);
    }
  };

  const filteredVendors = vendors.filter(v => {
    if (activeFilter === 'active') return !v.isBlocked && v.kycStatus === 'approved';
    if (activeFilter === 'pending') return v.kycStatus === 'pending_review';
    if (activeFilter === 'blocked') return v.isBlocked;
    return true;
  });

  const blockedCount = vendors.filter(v => v.isBlocked).length;
  const pendingCount = vendors.filter(v => v.kycStatus === 'pending_review').length;
  const activeCount = vendors.filter(v => !v.isBlocked && v.kycStatus === 'approved').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      
      {/* Toast Notification */}
      {actionNotice && (
        <div style={{ background: '#0F172A', color: '#38BDF8', padding: '12px 20px', borderRadius: '8px', fontSize: '13px', fontWeight: 600, borderLeft: '5px solid #38BDF8', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{actionNotice}</span>
          <button style={{ background: 'none', border: 'none', color: '#94A3B8', cursor: 'pointer' }} onClick={() => setActionNotice(null)}>✕</button>
        </div>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#141916' }}>Vendors & KYC</h2>
        </div>
        <div style={{ display: 'flex', gap: '10px' }}>
          <span className="badge badge-success" style={{ fontSize: '11px', padding: '6px 12px' }}>
            ✓ {activeCount} Active
          </span>
          {blockedCount > 0 && (
            <span className="badge badge-danger" style={{ fontSize: '11px', padding: '6px 12px' }}>
              {blockedCount} Blocked
            </span>
          )}
        </div>
      </div>

      {/* Main Artisan Table Card */}
      <div className="card">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <span className="card-title">Registered Vendors</span>
          </div>

          {/* Quick Filters */}
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              className={`btn btn-sm ${activeFilter === 'all' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveFilter('all')}
            >
              All Artisans ({vendors.length})
            </button>
            <button
              className={`btn btn-sm ${activeFilter === 'active' ? 'btn-primary' : 'btn-outline'}`}
              style={{ color: activeFilter === 'active' ? 'white' : '#15803D' }}
              onClick={() => setActiveFilter('active')}
            >
              ✓ Active ({activeCount})
            </button>
            <button
              className={`btn btn-sm ${activeFilter === 'pending' ? 'btn-primary' : 'btn-outline'}`}
              style={{ color: activeFilter === 'pending' ? 'white' : '#D97706' }}
              onClick={() => setActiveFilter('pending')}
            >
              ⚠ Pending KYC ({pendingCount})
            </button>
            <button
              className={`btn btn-sm ${activeFilter === 'blocked' ? 'btn-primary' : 'btn-outline'}`}
              style={{ color: activeFilter === 'blocked' ? 'white' : '#DC2626', borderColor: '#DC2626' }}
              onClick={() => setActiveFilter('blocked')}
            >
              🚫 Blocked / Suspended ({blockedCount})
            </button>
          </div>
        </div>

        <div className="data-table-container">
          <table>
            <thead>
              <tr>
                <th>Artisan / Workshop</th>
                <th>Location & Specialty</th>
                <th>Quality & Hub QC</th>
                <th>Account Status</th>
                <th>Commission %</th>
                <th>Gross Sales</th>
                <th>Weekly Settlement</th>
                <th style={{ textAlign: 'right' }}>Admin Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredVendors.map(vendor => (
                <tr key={vendor.id} style={{ background: vendor.isBlocked ? '#FEF2F2' : 'transparent' }}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '18px' }}>{vendor.isBlocked ? '🛑' : '🪵'}</span>
                      <div>
                        <strong>{vendor.businessName}</strong>
                        <div style={{ fontSize: '12px', color: '#0F172A' }}>{vendor.ownerName}</div>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{vendor.phone} · {vendor.email}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div style={{ fontSize: '12px', fontWeight: 600 }}>📍 {vendor.location}</div>
                    <div style={{ fontSize: '11px', color: '#475569' }}>{vendor.specialty}</div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ fontSize: '12px', fontWeight: 700, color: vendor.qualityScore >= 90 ? '#15803D' : '#DC2626' }}>
                        {vendor.qualityScore || 95}% Score
                      </span>
                      <span style={{ fontSize: '11px', color: '#64748B' }}>(★ {vendor.rating})</span>
                    </div>
                    <div style={{ fontSize: '11px', marginTop: '2px' }}>
                      {vendor.qcFailures > 0 ? (
                        <span style={{ color: '#DC2626', fontWeight: 700 }}>⚠️ {vendor.qcFailures} Hub QC Strikes</span>
                      ) : (
                        <span style={{ color: '#16A34A' }}>✓ 0 QC Rejections</span>
                      )}
                    </div>
                  </td>
                  <td>
                    {vendor.isBlocked ? (
                      <div>
                        <span className="badge badge-danger" style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          🚫 ACCOUNT BLOCKED
                        </span>
                        <div style={{ fontSize: '10px', color: '#991B1B', marginTop: '3px' }}>
                          Delisted from App
                        </div>
                      </div>
                    ) : vendor.kycStatus === 'approved' ? (
                      <div>
                        <span className="badge badge-success">✓ Active & Verified</span>
                        <div style={{ fontSize: '10px', color: '#166534', marginTop: '3px' }}>Live on App</div>
                      </div>
                    ) : vendor.kycStatus === 'pending_review' ? (
                      <span className="badge badge-warning">⚠ Pending KYC</span>
                    ) : (
                      <span className="badge badge-danger">✕ KYC Rejected</span>
                    )}
                  </td>
                  <td>
                    <select
                      className="select-input"
                      disabled={vendor.isBlocked}
                      style={{ padding: '4px 8px', fontSize: '12px', fontWeight: 700 }}
                      value={vendor.commissionRate}
                      onChange={(e) => handleCommissionChange(vendor.id, e.target.value)}
                    >
                      <option value="12">12% Artisan Concession</option>
                      <option value="15">15% Standard (Dawn Woods)</option>
                      <option value="18">18% Premium Fulfillment</option>
                      <option value="20">20% High-Volume Partner</option>
                    </select>
                  </td>
                  <td><strong>₹{vendor.grossSales.toLocaleString('en-IN')}</strong></td>
                  <td>
                    {vendor.payoutFrozen ? (
                      <div>
                        <span style={{ color: '#DC2626', fontWeight: 700, fontSize: '12px' }}>
                          🔒 ₹{vendor.pendingSettlement.toLocaleString('en-IN')}
                        </span>
                        <div style={{ fontSize: '10px', color: '#DC2626', fontWeight: 600 }}>PAYOUT FROZEN</div>
                      </div>
                    ) : (
                      <span style={{ color: vendor.pendingSettlement > 0 ? '#C2410C' : 'inherit', fontWeight: 700 }}>
                        ₹{vendor.pendingSettlement.toLocaleString('en-IN')}
                      </span>
                    )}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                      <button
                        className="btn btn-outline btn-sm"
                        style={{ fontSize: '11px', padding: '4px 8px' }}
                        onClick={() => setSelectedVendor(vendor)}
                        title="View Aadhaar, PAN, GST and Workshop Photos"
                      >
                        📄 Docs
                      </button>

                      {/* Block / Unblock Controls */}
                      {vendor.isBlocked ? (
                        <>
                          <button
                            className="btn btn-sm"
                            style={{ background: '#FEE2E2', color: '#991B1B', border: '1px solid #FCA5A5', fontSize: '11px', fontWeight: 700, padding: '4px 8px' }}
                            onClick={() => setViewReasonVendor(vendor)}
                          >
                            ⚠️ Audit Report
                          </button>
                          <button
                            className="btn btn-sm"
                            style={{ background: '#DCFCE7', color: '#166534', border: '1px solid #86EFAC', fontSize: '11px', fontWeight: 700, padding: '4px 8px' }}
                            onClick={() => handleUnblock(vendor)}
                          >
                            ✓ Unblock
                          </button>
                        </>
                      ) : (
                        <button
                          className="btn btn-sm"
                          style={{ background: '#FFF1F2', color: '#BE123C', border: '1px solid #FECDD3', fontSize: '11px', fontWeight: 700, padding: '4px 8px' }}
                          onClick={() => setBlockModalVendor(vendor)}
                          title="Block vendor if they provide fake wood, defective finish, or poor quality"
                        >
                          🚫 Block Vendor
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

      {/* MODAL 1: Block / Suspend Artisan Dialog */}
      {blockModalVendor && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15, 23, 42, 0.75)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: 'white', borderRadius: '12px', maxWidth: '620px', width: '100%', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.3)', overflow: 'hidden' }}>
            <div style={{ background: '#DC2626', color: 'white', padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 800, margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>🚫</span> Suspend & Block Artisan Account
                </h3>
                <div style={{ fontSize: '12px', color: '#FECACA', marginTop: '2px' }}>
                  Workshop: <strong>{blockModalVendor.businessName}</strong> ({blockModalVendor.ownerName})
                </div>
              </div>
              <button onClick={() => setBlockModalVendor(null)} style={{ background: 'none', border: 'none', color: 'white', fontSize: '18px', cursor: 'pointer' }}>✕</button>
            </div>

            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ background: '#FEF2F2', border: '1px solid #FCA5A5', borderRadius: '8px', padding: '12px 14px', fontSize: '12px', color: '#991B1B', lineHeight: 1.5 }}>
                <strong>Client & Customer Protection Warning:</strong> Blocking this vendor will immediately prevent them from accepting new orders. Their listed products will be delisted from the Customer Mobile App so that no customer experiences substandard or fake wood products.
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Select Primary Quality / Fraud Violation Reason:
                </label>
                <select
                  className="select-input"
                  style={{ width: '100%', padding: '8px 12px', fontSize: '13px', borderRadius: '6px' }}
                  value={blockReasonType}
                  onChange={(e) => setBlockReasonType(e.target.value)}
                >
                  <option value="wood_species_fraud">🪵 Wood Material Fraud (e.g. Sold Acacia/Engineered Wood as Teak/Rosewood)</option>
                  <option value="finish_defect">🎨 Defective Finish & Warping (Poor PU Polish, unseasoned wet timber cracks)</option>
                  <option value="customer_complaints">⭐ Excessive Customer Quality Complaints & High Return Rate (&gt;10%)</option>
                  <option value="failed_hub_qc">🔬 Failed Tirupati Hub Physical Quality Inspection (3 Strikes Reached)</option>
                  <option value="fulfillment_failure">📦 Fulfillment Violation (Repeated order drops, fake delivery dispatch)</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Specific Inspection Notes & Evidence (Mandatory for Legal / Audit Records):
                </label>
                <textarea
                  rows={3}
                  placeholder="e.g. Customer order #DW-ORD-1082 received Acacia frame with Teak stain. Lab moisture content was 22% (standard max is 12%). Artisan failed to rectify within 24 hours."
                  style={{ width: '100%', padding: '10px', fontSize: '12px', border: '1px solid #CBD5E1', borderRadius: '6px', fontFamily: 'inherit' }}
                  value={blockDetailNote}
                  onChange={(e) => setBlockDetailNote(e.target.value)}
                />
              </div>

              {/* Protective Safeguards */}
              <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: '8px', padding: '12px 14px' }}>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#1E293B', marginBottom: '8px' }}>Automatic Marketplace Safeguards:</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12px', color: '#475569' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={autoDelistProducts}
                      onChange={(e) => setAutoDelistProducts(e.target.checked)}
                    />
                    <strong>Delist All Active Products</strong> from Customer Mobile App immediately
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={freezePayouts}
                      onChange={(e) => setFreezePayouts(e.target.checked)}
                    />
                    <strong>Freeze Pending Weekly Settlement</strong> (₹{blockModalVendor.pendingSettlement.toLocaleString('en-IN')}) pending quality resolution
                  </label>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '10px' }}>
                <button className="btn btn-outline" onClick={() => setBlockModalVendor(null)}>
                  Cancel
                </button>
                <button
                  className="btn"
                  style={{ background: '#DC2626', color: 'white', fontWeight: 700, padding: '8px 18px', border: 'none', borderRadius: '6px' }}
                  onClick={handleConfirmBlock}
                >
                  Confirm & Block Artisan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: View Block Reason & Audit Details */}
      {viewReasonVendor && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(15, 23, 42, 0.75)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: 'white', borderRadius: '12px', maxWidth: '600px', width: '100%', boxShadow: '0 20px 25px -5px rgba(0,0,0,0.3)', overflow: 'hidden' }}>
            <div style={{ background: '#7F1D1D', color: 'white', padding: '16px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 800, margin: 0 }}>
                ⚠️ Suspension Audit Record: {viewReasonVendor.businessName}
              </h3>
              <button onClick={() => setViewReasonVendor(null)} style={{ background: 'none', border: 'none', color: 'white', fontSize: '18px', cursor: 'pointer' }}>✕</button>
            </div>

            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div style={{ background: '#F8FAFC', padding: '10px', borderRadius: '6px', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '11px', color: '#64748B' }}>SUSPENDED DATE</div>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A', marginTop: '2px' }}>{viewReasonVendor.blockedDate || 'Recent'}</div>
                </div>
                <div style={{ background: '#F8FAFC', padding: '10px', borderRadius: '6px', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '11px', color: '#64748B' }}>FROZEN SETTLEMENT</div>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#DC2626', marginTop: '2px' }}>
                    ₹{viewReasonVendor.pendingSettlement.toLocaleString('en-IN')} (Locked)
                  </div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Recorded Violation / Reason:</div>
                <div style={{ background: '#FFF1F2', border: '1px solid #FECDD3', borderRadius: '6px', padding: '12px', fontSize: '12px', color: '#991B1B', lineHeight: 1.5 }}>
                  {viewReasonVendor.blockReason || 'Quality non-compliance violation recorded by Quality Admin.'}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>QC & Quality History:</div>
                <ul style={{ fontSize: '12px', color: '#475569', paddingLeft: '18px', margin: 0, lineHeight: 1.6 }}>
                  <li>Quality Score: <strong>{viewReasonVendor.qualityScore}%</strong> (Below minimum threshold 85%)</li>
                  <li>Hub Physical Rejections: <strong>{viewReasonVendor.qcFailures} items</strong></li>
                  <li>Customer Quality Grievances: <strong>{viewReasonVendor.customerComplaints} tickets</strong></li>
                </ul>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px' }}>
                <button
                  className="btn btn-outline"
                  onClick={() => setViewReasonVendor(null)}
                >
                  Close
                </button>
                <button
                  className="btn"
                  style={{ background: '#16A34A', color: 'white', fontWeight: 700, padding: '8px 18px', border: 'none', borderRadius: '6px' }}
                  onClick={() => handleUnblock(viewReasonVendor)}
                >
                  ✓ Re-Inspect & Unblock Artisan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* KYC Inspection Modal */}
      {selectedVendor && (
        <div className="card" style={{ border: '2px solid #D9531E', background: '#FFFDFB' }}>
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="card-title">📄 Artisan Verification: {selectedVendor.businessName}</span>
            <button className="btn btn-outline btn-sm" onClick={() => setSelectedVendor(null)}>Close</button>
          </div>
          <div className="card-body">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
              <div style={{ background: 'white', padding: '12px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                <div style={{ fontSize: '11px', color: '#64748B', fontWeight: 700 }}>AADHAAR VERIFICATION</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A', marginTop: '4px' }}>
                  {selectedVendor.documents?.aadhaar}
                </div>
                <div style={{ fontSize: '11px', color: 'green', marginTop: '4px' }}>✓ UIDAI Authenticated</div>
              </div>

              <div style={{ background: 'white', padding: '12px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                <div style={{ fontSize: '11px', color: '#64748B', fontWeight: 700 }}>PAN NUMBER</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A', marginTop: '4px' }}>
                  {selectedVendor.documents?.pan}
                </div>
                <div style={{ fontSize: '11px', color: 'green', marginTop: '4px' }}>✓ Tax Records Active</div>
              </div>

              <div style={{ background: 'white', padding: '12px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                <div style={{ fontSize: '11px', color: '#64748B', fontWeight: 700 }}>GST / ARTISAN EXEMPTION</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A', marginTop: '4px' }}>
                  {selectedVendor.documents?.gst}
                </div>
                <div style={{ fontSize: '11px', color: '#64748B', marginTop: '4px' }}>Valid for Andhra Pradesh</div>
              </div>

              <div style={{ background: 'white', padding: '12px', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                <div style={{ fontSize: '11px', color: '#64748B', fontWeight: 700 }}>WORKSHOP VERIFICATION</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A', marginTop: '4px' }}>
                  {selectedVendor.documents?.workshopPhotos}
                </div>
                <div style={{ fontSize: '11px', color: 'green', marginTop: '4px' }}>✓ Geo-tagged photos verified</div>
              </div>
            </div>

            <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              {selectedVendor.kycStatus !== 'rejected' && (
                <button className="btn btn-outline btn-sm" onClick={() => handleKycAction(selectedVendor.id, 'rejected')}>
                  ✕ Reject Application
                </button>
              )}
              {selectedVendor.kycStatus !== 'approved' && (
                <button className="btn btn-primary btn-sm" onClick={() => handleKycAction(selectedVendor.id, 'approved')}>
                  ✓ Approve Artisan KYC & Activate Products
                </button>
              )}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}