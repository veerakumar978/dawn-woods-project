import React, { useState, useEffect } from 'react';
import { api } from '../../shared/api';

export default function ProductsView({ refreshTick }) {
  const [products, setProducts] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [categories, setCategories] = useState([]);

  const loadProducts = () => {
    api.getProducts().then(res => {
      if (res) {
        setProducts(Array.isArray(res) ? res : res.items || []);
      }
    }).catch(() => {});
    api.getCategories().then(res => {
      if (res) setCategories(res);
    }).catch(() => {});
  };

  useEffect(() => {
    loadProducts();
  }, [refreshTick]);

  const handleStatusChange = async (productId, status) => {
    await api.updateProductStatus(productId, status);
    loadProducts();
  };

  const filtered = products.filter(p => {
    if (categoryFilter === 'All') return true;
    return p.category === categoryFilter || p.categoryName === categoryFilter;
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="filter-bar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          <select
            className="select-input"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
          >
            <option value="All">All Categories</option>
            {categories.map(c => (
              <option key={c.id} value={c.slug}>{c.name}</option>
            ))}
          </select>
          <span style={{ fontSize: '13px', color: 'var(--text-muted)' }}>
            Showing {filtered.length} products
          </span>
        </div>
      </div>

      <div className="card">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span className="card-title">Product Catalog & Quality Moderation</span>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Review timber species, warranties & PU finishes before making live
            </div>
          </div>
          <span className="badge badge-warning">
            {products.filter(p => p.status === 'pending_review').length} Pending QC
          </span>
        </div>

        <div className="data-table-container">
          <table>
            <thead>
              <tr>
                <th>Product Showcase</th>
                <th>Category</th>
                <th>Wood Material & Specs</th>
                <th>Artisan / Vendor</th>
                <th>Pricing & Stock</th>
                <th>Custom Studio?</th>
                <th>Approval Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(product => (
                <tr key={product.id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <img
                        src={product.image}
                        alt={product.title}
                        style={{ width: '54px', height: '54px', borderRadius: '8px', objectFit: 'cover', border: '1px solid #E2E8F0' }}
                        onError={(e) => { e.target.src = 'https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=200&auto=format&fit=crop'; }}
                      />
                      <div>
                        <strong>{product.title}</strong>
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Dimensions: {product.dimensions}</div>
                        <div style={{ fontSize: '11px', color: '#D97706', fontWeight: 600 }}>★ {product.rating}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="badge badge-neutral" style={{ fontSize: '11px' }}>
                      {product.categoryName}
                    </span>
                  </td>
                  <td>
                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#D9531E' }}>{product.woodSpecies}</div>
                    <div style={{ fontSize: '11px', color: '#64748B' }}>{product.finish}</div>
                  </td>
                  <td>
                    <div style={{ fontSize: '12px', fontWeight: 600 }}>{product.vendorName}</div>
                  </td>
                  <td>
                    <div style={{ fontSize: '14px', fontWeight: 800 }}>₹{product.discountPrice?.toLocaleString('en-IN')}</div>
                    <div style={{ fontSize: '11px', color: '#64748B', textDecoration: 'line-through' }}>
                      MRP ₹{product.basePrice?.toLocaleString('en-IN')}
                    </div>
                    <div style={{ fontSize: '11px', color: product.stock < 5 ? '#DC2626' : '#16A34A', fontWeight: 600, marginTop: '2px' }}>
                      {product.stock} Units in Stock
                    </div>
                  </td>
                  <td>
                    {product.customizable ? (
                      <span className="badge badge-success" style={{ fontSize: '10px' }}>✓ Studio Custom</span>
                    ) : (
                      <span className="badge badge-neutral" style={{ fontSize: '10px' }}>Standard</span>
                    )}
                  </td>
                  <td>
                    {product.status === 'approved' && <span className="badge badge-success">✓ Live on App</span>}
                    {product.status === 'pending_review' && <span className="badge badge-warning">⚠ Under Inspection</span>}
                    {product.status === 'rejected' && <span className="badge badge-danger">✕ Rejected</span>}
                    {product.status === 'suspended' && (
                      <div>
                        <span className="badge badge-danger">🛑 Delisted</span>
                        <div style={{ fontSize: '10px', color: '#DC2626', marginTop: '2px', maxWidth: '140px' }}>
                          Vendor Suspended
                        </div>
                      </div>
                    )}
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {product.status !== 'approved' && (
                        <button className="btn btn-primary btn-sm" onClick={() => handleStatusChange(product.id, 'approved')}>
                          Approve
                        </button>
                      )}
                      {product.status !== 'rejected' && product.status !== 'suspended' && (
                        <button className="btn btn-outline btn-sm" onClick={() => handleStatusChange(product.id, 'rejected')}>
                          Reject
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
