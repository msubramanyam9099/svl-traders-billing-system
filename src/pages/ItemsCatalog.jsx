import { useState, useEffect, useCallback } from 'react';
import { getItems, createItem, updateItem, deleteItem } from '../db/db';
import { UNITS } from '../constants/config';
import { autoBackup } from '../utils/backupService';

export default function ItemsCatalog() {
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const [showSheet, setShowSheet] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', price: '', unit: UNITS[0] });
  const [saving, setSaving] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(null);
  const [snack, setSnack] = useState('');
  const [error, setError] = useState('');

  const flash = (msg) => { setSnack(msg); setTimeout(() => setSnack(''), 2500); };
  const load  = useCallback(() => getItems().then(setItems), []);
  useEffect(() => { load(); }, [load]);

  const filtered = items.filter(i => i.name.toLowerCase().includes(query.toLowerCase()));

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', price: '', unit: 'piece' });
    setError('');
    setShowSheet(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setForm({ name: item.name, price: String(item.price), unit: item.unit });
    setError('');
    setShowSheet(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) { setError('NAME IS REQUIRED'); return; }
    if (!form.price || parseFloat(form.price) <= 0) { setError('ENTER A VALID PRICE'); return; }
    setSaving(true);
    setError('');
    try {
      if (editing) {
        await updateItem(editing.id, { name: form.name.trim(), price: parseFloat(form.price), unit: form.unit });
        flash('ITEM UPDATED ✓');
      } else {
        await createItem({ name: form.name.trim(), price: parseFloat(form.price), unit: form.unit });
        flash('ITEM ADDED ✓');
      }
      autoBackup().catch(() => {});
      setShowSheet(false);
      load();
    } catch (e) { setError(e.message.toUpperCase()); }
    setSaving(false);
  };

  const handleDelete = async () => {
    await deleteItem(deleteConfirm.id);
    autoBackup().catch(() => {});
    setDeleteConfirm(null);
    flash('ITEM DELETED');
    load();
  };

  const fmt = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;

  return (
    <>
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <p className="page-title">ITEMS CATALOG</p>
          <p className="page-subtitle">{items.length} item{items.length !== 1 ? 's' : ''}</p>
        </div>
        <button id="add-item-btn" className="btn btn-primary btn-sm" onClick={openCreate}>+ ADD</button>
      </div>

      {/* Search */}
      <div style={{ padding: '12px 16px', borderBottom: 'var(--border-light)' }}>
        <div className="search-wrap">
          <svg className="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            id="items-search"
            className="search-input"
            
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
          {query && (
            <button className="btn btn-ghost btn-sm" style={{ border: 'none', padding: '4px' }} onClick={() => setQuery('')}>✕</button>
          )}
        </div>
      </div>

      {/* Items List */}
      {filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">◻</div>
          <p className="empty-title">{query ? 'NO RESULTS' : 'NO ITEMS'}</p>
          <p className="empty-text">{query ? 'Try a different name' : 'Add items to your catalog'}</p>
          {!query && (
            <button id="add-item-empty-btn" className="btn btn-primary btn-sm" style={{ marginTop: 8 }} onClick={openCreate}>
              + ADD ITEM
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Table header */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 80px 60px 72px', gap: 8, padding: '8px 16px', background: 'var(--gray-50)', borderBottom: 'var(--border-light)' }}>
            {['NAME', 'PRICE', 'UNIT', ''].map((h, i) => (
              <span key={i} style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-400)' }}>{h}</span>
            ))}
          </div>

          {filtered.map(item => (
            <div key={item.id} id={`item-row-${item.id}`} style={{ display: 'grid', gridTemplateColumns: '1fr 80px 60px 72px', gap: 8, padding: '13px 16px', borderBottom: 'var(--border-light)', alignItems: 'center' }}>
              <p style={{ fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</p>
              <p className="amount amount-sm">{fmt(item.price)}</p>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-600)', textTransform: 'uppercase' }}>{item.unit}</p>
              <div style={{ display: 'flex', gap: 6 }}>
                <button id={`edit-${item.id}`} className="btn btn-ghost btn-icon btn-sm"
                  style={{ fontSize: 14 }} onClick={() => openEdit(item)} title="Edit">✎</button>
                <button id={`delete-${item.id}`} className="btn btn-ghost btn-icon btn-sm"
                  style={{ fontSize: 14, color: 'var(--gray-400)' }} onClick={() => setDeleteConfirm(item)} title="Delete">✕</button>
              </div>
            </div>
          ))}
        </>
      )}

      {/* Add / Edit Sheet */}
      {showSheet && (
        <div className="overlay" onClick={() => setShowSheet(false)}>
          <div className="sheet" onClick={e => e.stopPropagation()}>
            <div className="sheet-header">
              <span className="sheet-title">{editing ? 'EDIT ITEM' : 'ADD ITEM'}</span>
              <button className="btn btn-ghost btn-icon btn-sm" style={{ border: 'none' }} onClick={() => setShowSheet(false)}>✕</button>
            </div>
            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="field-group">
                <label className="field-label" htmlFor="item-name-input">ITEM NAME *</label>
                <input
                  id="item-name-input"
                  className="field"
                  
                  value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  autoFocus
                />
              </div>
              <div className="grid-2">
                <div className="field-group">
                  <label className="field-label" htmlFor="item-price-input">PRICE *</label>
                  <input
                    id="item-price-input"
                    className="field field-mono"
                    type="number"
                    inputMode="decimal"
                    
                    value={form.price}
                    onChange={e => setForm(f => ({ ...f, price: e.target.value }))}
                  />
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="item-unit-select">UNIT</label>
                  <select
                    id="item-unit-select"
                    className="field"
                    value={form.unit}
                    onChange={e => setForm(f => ({ ...f, unit: e.target.value }))}
                  >
                    {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
              </div>

              {error && (
                <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.5px' }}>⚠ {error}</p>
              )}

              <div className="grid-2" style={{ marginTop: 4 }}>
                <button id="cancel-item-btn" className="btn btn-secondary" onClick={() => setShowSheet(false)}>CANCEL</button>
                <button
                  id="save-item-btn"
                  className="btn btn-primary"
                  onClick={handleSave}
                  disabled={saving}
                >
                  {saving ? '...' : editing ? 'UPDATE' : 'ADD ITEM'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirm */}
      {deleteConfirm && (
        <div className="overlay overlay-center" onClick={() => setDeleteConfirm(null)}>
          <div className="dialog" onClick={e => e.stopPropagation()}>
            <p className="page-title" style={{ marginBottom: 12 }}>DELETE ITEM?</p>
            <p style={{ fontSize: 14, color: 'var(--gray-600)', lineHeight: 1.5 }}>
              "<strong>{deleteConfirm.name}</strong>" will be removed from the catalog.<br />
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>Existing bills are not affected.</span>
            </p>
            <div className="grid-2" style={{ marginTop: 20 }}>
              <button id="cancel-delete-btn" className="btn btn-secondary" onClick={() => setDeleteConfirm(null)}>CANCEL</button>
              <button id="confirm-delete-btn" className="btn btn-primary" onClick={handleDelete}>DELETE</button>
            </div>
          </div>
        </div>
      )}

      {snack && <div className="snackbar">{snack}</div>}
    </>
  );
}
