import React, { useState, useEffect } from 'react';
import { api } from '../../shared/api';

export default function CouponsView({ refreshTick }) {
  const [coupons, setCoupons] = useState([]);
  const [banners, setBanners] = useState([]);
  const [showCouponForm, setShowCouponForm] = useState(false);
  const [showBannerForm, setShowBannerForm] = useState(false);
  const [couponForm, setCouponForm] = useState({
    code: '',
    discountType: 'percentage',
    discountValue: 10,
    minOrderRupees: 2000,
    maxDiscountRupees: 5000,
  });
  const [bannerForm, setBannerForm] = useState({
    title: '',
    subtitle: '',
    badge: 'FEATURED',
    couponCode: '',
  });

  const loadAll = () => {
    api.getCoupons().then((res) => { if (res) setCoupons(res); }).catch(() => {});
    api.getBanners().then((res) => { if (res) setBanners(res); }).catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, [refreshTick]);

  const handleCreateCoupon = async (e) => {
    e.preventDefault();
    await api.createCoupon({
      code: couponForm.code.trim().toUpperCase(),
      discountType: couponForm.discountType,
      discountValue: Number(couponForm.discountValue),
      minOrderPaise: Number(couponForm.minOrderRupees) * 100,
      maxDiscountPaise: Number(couponForm.maxDiscountRupees) * 100,
      expiresAt: new Date('2027-12-31T23:59:59Z').toISOString(),
    });
    setShowCouponForm(false);
    setCouponForm({ code: '', discountType: 'percentage', discountValue: 10, minOrderRupees: 2000, maxDiscountRupees: 5000 });
    loadAll();
  };

  const handleCreateBanner = async (e) => {
    e.preventDefault();
    await api.createBanner(bannerForm);
    setShowBannerForm(false);
    setBannerForm({ title: '', subtitle: '', badge: 'FEATURED', couponCode: '' });
    loadAll();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="card">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span className="card-title">Coupons & Promotional Offers ({coupons.length})</span>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Live coupon codes validated at Customer Checkout
            </div>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => setShowCouponForm(!showCouponForm)}>
            {showCouponForm ? 'Cancel' : '+ Create Coupon'}
          </button>
        </div>

        {showCouponForm && (
          <form onSubmit={handleCreateCoupon} className="card-body" style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <input className="search-input" placeholder="Code (e.g. FESTIVE15)" value={couponForm.code} onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value })} required />
            <select className="select-input" value={couponForm.discountType} onChange={(e) => setCouponForm({ ...couponForm, discountType: e.target.value })}>
              <option value="percentage">Percentage (%)</option>
              <option value="fixed">Fixed (₹)</option>
            </select>
            <input className="search-input" type="number" placeholder="Value" value={couponForm.discountValue} onChange={(e) => setCouponForm({ ...couponForm, discountValue: e.target.value })} required />
            <input className="search-input" type="number" placeholder="Min Order (₹)" value={couponForm.minOrderRupees} onChange={(e) => setCouponForm({ ...couponForm, minOrderRupees: e.target.value })} />
            <button type="submit" className="btn btn-primary btn-sm">Save Coupon</button>
          </form>
        )}

        <div className="data-table-container">
          <table>
            <thead>
              <tr>
                <th>Coupon Code</th>
                <th>Type</th>
                <th>Discount</th>
                <th>Min. Order</th>
                <th>Max Cap</th>
                <th>Expiry</th>
                <th>Used</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((coupon) => (
                <tr key={coupon.id || coupon.code}>
                  <td><code style={{ fontSize: '13px', fontWeight: 700, color: '#D9531E' }}>{coupon.code}</code></td>
                  <td><span className="badge badge-info">{coupon.discountType}</span></td>
                  <td><strong>{coupon.discountType === 'percentage' ? `${coupon.discountValue}% Off` : `₹${coupon.discountValue} Flat`}</strong></td>
                  <td>₹{(coupon.minOrder || 0).toLocaleString('en-IN')}</td>
                  <td>₹{(coupon.maxDiscount || 0).toLocaleString('en-IN')}</td>
                  <td>{coupon.expiry}</td>
                  <td><strong>{coupon.usageCount || 0} times</strong></td>
                  <td>
                    <button
                      className={`badge ${coupon.isActive ? 'badge-success' : 'badge-neutral'}`}
                      style={{ cursor: 'pointer', border: 'none' }}
                      onClick={() => api.toggleCoupon(coupon.id, !coupon.isActive).then(loadAll)}
                    >
                      {coupon.isActive ? 'Active (Click to Pause)' : 'Paused (Click to Enable)'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span className="card-title">Mobile App Hero Banners CMS ({banners.length})</span>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Displayed live on Customer App Home Screen
            </div>
          </div>
          <button className="btn btn-outline btn-sm" onClick={() => setShowBannerForm(!showBannerForm)}>
            {showBannerForm ? 'Cancel' : '+ Add Banner'}
          </button>
        </div>

        {showBannerForm && (
          <form onSubmit={handleCreateBanner} className="card-body" style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <input className="search-input" style={{ flex: 1 }} placeholder="Banner Title" value={bannerForm.title} onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })} required />
            <input className="search-input" style={{ flex: 2 }} placeholder="Subtitle" value={bannerForm.subtitle} onChange={(e) => setBannerForm({ ...bannerForm, subtitle: e.target.value })} />
            <input className="search-input" placeholder="Coupon Code (optional)" value={bannerForm.couponCode} onChange={(e) => setBannerForm({ ...bannerForm, couponCode: e.target.value })} />
            <button type="submit" className="btn btn-primary btn-sm">Publish Banner</button>
          </form>
        )}

        <div className="card-body">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
            {banners.map((b) => (
              <div key={b.id} style={{ border: '1px solid #E2E8F0', borderRadius: '8px', overflow: 'hidden' }}>
                <div style={{
                  height: '110px',
                  background: `linear-gradient(135deg, ${b.gradientStart || '#173D2E'}, ${b.gradientEnd || '#2B5B46'})`,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: 'white',
                  padding: '16px',
                  textAlign: 'center',
                }}>
                  <div>
                    <div style={{ fontSize: '14px', fontWeight: 800, color: '#FDE68A' }}>{b.title}</div>
                    <div style={{ fontSize: '12px', marginTop: '4px' }}>{b.subtitle}</div>
                  </div>
                </div>
                <div style={{ padding: '10px 14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#F8FAFC' }}>
                  <span className="badge badge-success" style={{ fontSize: '10px' }}>{b.badge}</span>
                  <button className="btn btn-outline btn-sm" style={{ fontSize: '11px' }} onClick={() => api.deleteBanner(b.id).then(loadAll)}>
                    Remove
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
