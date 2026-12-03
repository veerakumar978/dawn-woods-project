import React, { useState, useEffect } from 'react';
import { api } from '../../shared/api';

export default function CategoriesView({ refreshTick }) {
  const [categories, setCategories] = useState([]);
  const [woodMaterials, setWoodMaterials] = useState([]);
  const [showAddCat, setShowAddCat] = useState(false);
  const [catForm, setCatForm] = useState({ name: '', icon: '🪵', description: '' });
  const [editingWoodId, setEditingWoodId] = useState(null);
  const [multValue, setMultValue] = useState('1.0');

  const loadAll = () => {
    api.getCategories().then((res) => { if (res) setCategories(res); }).catch(() => {});
    api.getWoodMaterials().then((res) => { if (res) setWoodMaterials(res); }).catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, [refreshTick]);

  const handleAddCategory = async (e) => {
    e.preventDefault();
    await api.createCategory(catForm);
    setCatForm({ name: '', icon: '🪵', description: '' });
    setShowAddCat(false);
    loadAll();
  };

  const handleDeleteCategory = async (id) => {
    await api.deleteCategory(id);
    loadAll();
  };

  const handleSaveMultiplier = async (id) => {
    const num = parseFloat(multValue);
    if (!Number.isFinite(num) || num <= 0) return;
    await api.updateWoodMaterial(id, { multiplier: num });
    setEditingWoodId(null);
    loadAll();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <div className="card">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <span className="card-title">Master Product Categories ({categories.length})</span>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Changes sync dynamically to Customer Store and Vendor Add-Product screens
            </div>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => setShowAddCat(!showAddCat)}>
            {showAddCat ? 'Cancel' : '+ Add Category'}
          </button>
        </div>

        {showAddCat && (
          <form onSubmit={handleAddCategory} className="card-body" style={{ background: '#F8FAFC', borderBottom: '1px solid #E2E8F0', display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <input className="search-input" style={{ width: '70px' }} placeholder="Icon" value={catForm.icon} onChange={(e) => setCatForm({ ...catForm, icon: e.target.value })} />
            <input className="search-input" style={{ flex: 1 }} placeholder="Category Name" value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} required />
            <input className="search-input" style={{ flex: 2 }} placeholder="Description" value={catForm.description} onChange={(e) => setCatForm({ ...catForm, description: e.target.value })} />
            <button type="submit" className="btn btn-primary btn-sm">Create Category</button>
          </form>
        )}

        <div className="data-table-container">
          <table>
            <thead>
              <tr>
                <th>Category Name</th>
                <th>System Slug</th>
                <th>Description</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((cat) => (
                <tr key={cat.id}>
                  <td>
                    <span style={{ fontSize: '16px', marginRight: '6px' }}>{cat.icon}</span>
                    <strong>{cat.name}</strong>
                  </td>
                  <td><code>{cat.slug}</code></td>
                  <td style={{ fontSize: '12px', color: '#475569', maxWidth: '320px' }}>{cat.description}</td>
                  <td><span className="badge badge-success">Active in App</span></td>
                  <td>
                    <button className="btn btn-outline btn-sm" onClick={() => handleDeleteCategory(cat.id)}>
                      Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <div>
            <span className="card-title">Certified Wood Species & Custom Studio Price Multipliers</span>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Multipliers apply live in the Customer Custom Furniture Studio & Checkout
            </div>
          </div>
          <span className="badge badge-info" style={{ fontSize: '11px' }}>Live Pricing Engine</span>
        </div>
        <div className="data-table-container">
          <table>
            <thead>
              <tr>
                <th>Wood Material</th>
                <th>Price Multiplier</th>
                <th>Durability</th>
                <th>Termite Guarantee</th>
                <th>Stock Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {woodMaterials.map((w) => (
                <tr key={w.id}>
                  <td><strong>{w.name}</strong></td>
                  <td>
                    {editingWoodId === w.id ? (
                      <input
                        className="search-input"
                        style={{ width: '90px' }}
                        type="number"
                        step="0.05"
                        value={multValue}
                        onChange={(e) => setMultValue(e.target.value)}
                      />
                    ) : (
                      <span style={{ background: '#E0F2F1', color: '#005662', padding: '3px 8px', borderRadius: '4px', fontWeight: 700 }}>
                        {w.multiplier}x Multiplier
                      </span>
                    )}
                  </td>
                  <td>{w.durability}</td>
                  <td>
                    {w.termiteResistant ? (
                      <span className="badge badge-success">✓ 10-Yr Warranty</span>
                    ) : (
                      <span className="badge badge-warning">Standard</span>
                    )}
                  </td>
                  <td>{w.stockStatus}</td>
                  <td>
                    {editingWoodId === w.id ? (
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button className="btn btn-primary btn-sm" onClick={() => handleSaveMultiplier(w.id)}>Save</button>
                        <button className="btn btn-outline btn-sm" onClick={() => setEditingWoodId(null)}>Cancel</button>
                      </div>
                    ) : (
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setEditingWoodId(w.id);
                          setMultValue(String(w.multiplier));
                        }}
                      >
                        Edit Multiplier
                      </button>
                    )}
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
