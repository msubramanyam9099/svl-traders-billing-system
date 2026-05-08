import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  getBillById, getBillItems, getCustomerById,
  getItems, searchItems, updateBill, deleteBill,
} from '../db/db';
import { autoBackup } from '../utils/backupService';
import { OWNER_PIN } from '../constants/config';

const fmt = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function EditBill() {
  const { billId } = useParams();
  const navigate   = useNavigate();

  // Auth state
  const [pinInput,  setPinInput]  = useState('');
  const [pinError,  setPinError]  = useState('');
  const [authed,    setAuthed]    = useState(false);
  const [pinMode,   setPinMode]   = useState('EDIT'); // EDIT | DELETE

  // Bill data
  const [bill,     setBill]     = useState(null);
  const [customer, setCustomer] = useState(null);
  const [loading,  setLoading]  = useState(true);

  // Editable state
  const [billItems, setBillItems] = useState([]);
  const [gstRate,   setGstRate]   = useState(0);
  const [localQty,  setLocalQty]  = useState({});

  // Item search
  const [query,       setQuery]       = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [allItems,    setAllItems]    = useState([]);

  // Save / delete state
  const [saving,        setSaving]        = useState(false);
  const [deleting,      setDeleting]      = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error,         setError]         = useState('');
  const [snack,         setSnack]         = useState('');

  const flash = (msg) => { setSnack(msg); setTimeout(() => setSnack(''), 3000); };

  // Load bill
  useEffect(() => {
    Promise.all([
      getBillById(Number(billId)),
      getBillItems(Number(billId)),
      getItems(),
    ]).then(async ([b, bi, items]) => {
      if (!b) { navigate('/'); return; }
      const c = await getCustomerById(b.customer_id);
      setBill(b);
      setCustomer(c);
      setBillItems(bi.map(i => ({ ...i })));
      setGstRate(Number(b.gst_rate) || 0);
      setAllItems(items);
      setLoading(false);
    });
  }, [billId, navigate]);

  // Search
  const handleSearch = useCallback(async (q) => {
    setQuery(q);
    if (!q.trim()) { setSuggestions([]); return; }
    const results = await searchItems(q);
    setSuggestions(results.slice(0, 8));
  }, []);

  const addItem = (item) => {
    setBillItems(prev => {
      const existing = prev.findIndex(i => i.item_name === item.name);
      if (existing >= 0) {
        const next = [...prev];
        next[existing] = { ...next[existing], quantity: next[existing].quantity + 1, total_price: +(next[existing].price * (next[existing].quantity + 1)).toFixed(2) };
        return next;
      }
      return [...prev, { item_name: item.name, quantity: 1, price: item.price, total_price: item.price }];
    });
    setQuery('');
    setSuggestions([]);
  };

  const removeItem = (idx) => setBillItems(prev => prev.filter((_, i) => i !== idx));

  const updateQty = (idx, qty) => {
    setBillItems(prev => {
      const next = [...prev];
      next[idx] = { ...next[idx], quantity: qty, total_price: +(qty * next[idx].price).toFixed(2) };
      return next;
    });
  };

  const updatePrice = (idx, price) => {
    setBillItems(prev => {
      const next = [...prev];
      next[idx] = { ...next[idx], price, total_price: +(next[idx].quantity * price).toFixed(2) };
      return next;
    });
  };

  // Totals
  const subtotal   = billItems.reduce((s, i) => s + i.total_price, 0);
  const gstAmt     = +(subtotal * gstRate / 100).toFixed(2);
  const billTotal  = +(subtotal + gstAmt).toFixed(2);

  // PIN verification
  const verifyPin = (mode) => {
    if (pinInput !== OWNER_PIN) {
      setPinError('INCORRECT PIN');
      setPinInput('');
      return;
    }
    setPinError('');
    setPinInput('');
    setAuthed(true);
    if (mode === 'DELETE') handleDelete();
  };

  const handleSave = async () => {
    if (billItems.length === 0) { setError('Add at least one item'); return; }
    setSaving(true);
    setError('');
    try {
      await updateBill(Number(billId), {
        bill_items_data: billItems,
        gst_rate: gstRate,
        gst_amount: gstAmt,
      });
      autoBackup().catch(() => {});
      flash('BILL UPDATED ✓');
      setTimeout(() => navigate(-1), 1200);
    } catch (e) {
      setError(e.message);
    }
    setSaving(false);
  };

  const handleDelete = async () => {
    setDeleting(true);
    setConfirmDelete(false);
    try {
      await deleteBill(Number(billId));
      autoBackup().catch(() => {});
      navigate(`/customer/${bill.customer_id}`, { replace: true });
    } catch (e) {
      setError(e.message);
      setDeleting(false);
    }
  };

  if (loading) return <div className="empty-state"><p className="empty-title">LOADING...</p></div>;

  // ── PIN Gate ──────────────────────────────────────────────────────────────────
  if (!authed) {
    return (
      <div style={{ maxWidth: 360, margin: '60px auto', padding: '0 16px' }}>
        <div className="card" style={{ padding: 28 }}>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-400)', marginBottom: 4 }}>
            {pinMode === 'DELETE' ? '⚠ DELETE BILL — ENTER PIN' : 'EDIT BILL — ENTER PIN'}
          </p>
          <p style={{ fontSize: 14, color: 'var(--gray-600)', marginBottom: 20 }}>
            Bill #{billId} · {customer?.name}
          </p>

          <div className="field-group" style={{ marginBottom: 12 }}>
            <label className="field-label">PIN</label>
            <input
              id="pin-input"
              className="field field-mono"
              type="password"
              maxLength={6}
              
              value={pinInput}
              onChange={e => { setPinInput(e.target.value); setPinError(''); }}
              onKeyDown={e => e.key === 'Enter' && verifyPin(pinMode)}
              autoFocus
            />
            {pinError && <p style={{ color: '#e53e3e', fontFamily: 'var(--font-mono)', fontSize: 11, marginTop: 4 }}>{pinError}</p>}
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-ghost" style={{ flex: 1 }} onClick={() => navigate(-1)}>CANCEL</button>
            <button
              id="pin-verify-btn"
              className="btn btn-primary"
              style={{ flex: 2 }}
              onClick={() => verifyPin(pinMode)}
            >
              {pinMode === 'DELETE' ? '⚠ DELETE' : 'UNLOCK & EDIT'}
            </button>
          </div>

          {/* Switch to delete mode */}
          {pinMode === 'EDIT' && (
            <button
              id="switch-delete-btn"
              style={{
                marginTop: 16, width: '100%', padding: '8px', border: '1px solid #e53e3e',
                borderRadius: 'var(--radius-sm)', background: 'none', color: '#c53030',
                fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.8px', cursor: 'pointer',
              }}
              onClick={() => setPinMode('DELETE')}
            >
              ✕ DELETE THIS BILL INSTEAD
            </button>
          )}
          {pinMode === 'DELETE' && (
            <button
              style={{ marginTop: 10, width: '100%', background: 'none', border: 'none', color: 'var(--gray-400)', fontFamily: 'var(--font-mono)', fontSize: 11, cursor: 'pointer' }}
              onClick={() => setPinMode('EDIT')}
            >← BACK TO EDIT MODE</button>
          )}
        </div>
      </div>
    );
  }

  // ── Edit UI ───────────────────────────────────────────────────────────────────
  return (
    <>
      {/* Header */}
      <div className="page-header" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button className="btn btn-ghost btn-sm" onClick={() => navigate(-1)}>←</button>
        <div>
          <p className="page-title">EDIT BILL #{billId}</p>
          <p className="page-subtitle">{customer?.name} · originally {fmt(bill.total_amount)}</p>
        </div>
        <button
          id="delete-bill-btn"
          style={{
            marginLeft: 'auto', padding: '8px 18px', border: '1px solid #e53e3e',
            borderRadius: 'var(--radius-sm)', background: confirmDelete ? '#e53e3e' : 'none',
            color: confirmDelete ? 'var(--white)' : '#c53030',
            fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.8px', cursor: 'pointer',
            transition: 'all 0.15s',
          }}
          onClick={() => confirmDelete ? handleDelete() : setConfirmDelete(true)}
          disabled={deleting}
        >
          {deleting ? 'DELETING...' : confirmDelete ? '⚠ CONFIRM DELETE' : '✕ DELETE BILL'}
        </button>
        {confirmDelete && (
          <button
            style={{
              padding: '8px 14px', border: 'none', background: 'none', cursor: 'pointer',
              fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-400)', letterSpacing: '0.5px',
            }}
            onClick={() => setConfirmDelete(false)}
          >
            CANCEL
          </button>
        )}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 340px', gap: 20, paddingTop: 20, alignItems: 'start' }}>

        {/* ── LEFT: Items editor ── */}
        <div className="card" style={{ overflow: 'hidden' }}>
          <div style={{ padding: '12px 16px', borderBottom: 'var(--border-light)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-600)' }}>02 / ITEMS</span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--gray-400)' }}>{billItems.length} item{billItems.length !== 1 ? 's' : ''}</span>
          </div>

          {/* Item search */}
          <div style={{ padding: '14px 16px', borderBottom: 'var(--border-light)', position: 'relative' }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
              <div className="search-wrap" style={{ flex: 1 }}>
                <svg className="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  id="item-search-input"
                  className="search-input"
                  
                  value={query}
                  onChange={e => handleSearch(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && query.trim()) {
                      if (suggestions.length > 0) addItem(suggestions[0]);
                      else addItem({ name: query.trim(), price: 0 });
                    }
                  }}
                />
              </div>
              <button
                id="add-item-btn"
                className="btn btn-secondary btn-sm"
                style={{ whiteSpace: 'nowrap', alignSelf: 'stretch' }}
                onClick={() => {
                  if (!query.trim()) return;
                  if (suggestions.length > 0) addItem(suggestions[0]);
                  else addItem({ name: query.trim(), price: 0 });
                }}
              >+ ADD</button>
            </div>

            {suggestions.length > 0 && (
              <div style={{ position: 'absolute', top: '100%', left: 16, right: 16, background: 'var(--white)', border: 'var(--border)', borderRadius: 'var(--radius-sm)', zIndex: 20, boxShadow: 'var(--shadow-lg)' }}>
                {suggestions.map(s => (
                  <div key={s.id} onClick={() => addItem(s)} style={{ padding: '10px 14px', cursor: 'pointer', borderBottom: 'var(--border-light)', display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                    <span>{s.name}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--gray-500)' }}>{fmt(s.price)}/{s.unit}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Items list */}
          {billItems.length === 0 ? (
            <div style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--gray-400)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
              NO ITEMS — ADD FROM SEARCH ABOVE
            </div>
          ) : (
            <>
              {/* Header */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px 100px 90px 32px', gap: 4, padding: '8px 16px', background: 'var(--gray-50)', borderBottom: 'var(--border-light)' }}>
                {['ITEM', 'QTY', 'PRICE', 'TOTAL', ''].map(h => (
                  <span key={h} style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.8px', color: 'var(--gray-400)', textAlign: h === '' || h === 'TOTAL' || h === 'PRICE' ? 'right' : 'left' }}>{h}</span>
                ))}
              </div>
              {billItems.map((item, idx) => (
                <div key={idx} style={{ borderBottom: 'var(--border-light)' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px 100px 90px 32px', gap: 4, padding: '10px 16px', alignItems: 'center' }}>
                    <p style={{ fontWeight: 500, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.item_name}</p>

                    {/* Qty stepper */}
                    <div className="qty-stepper">
                      <button className="qty-btn" onClick={() => { setLocalQty(p => { const n={...p}; delete n[idx]; return n; }); updateQty(idx, Math.max(1, item.quantity - 1)); }}>−</button>
                      <input
                        type="number" min="1"
                        value={localQty[idx] !== undefined ? localQty[idx] : item.quantity}
                        onFocus={e => { setLocalQty(p => ({ ...p, [idx]: String(item.quantity) })); setTimeout(() => e.target.select(), 0); }}
                        onChange={e => setLocalQty(p => ({ ...p, [idx]: e.target.value }))}
                        onBlur={() => {
                          const raw = localQty[idx] ?? String(item.quantity);
                          const v = parseInt(raw, 10);
                          setLocalQty(p => { const n={...p}; delete n[idx]; return n; });
                          updateQty(idx, (!isNaN(v) && v >= 1) ? v : 1);
                        }}
                        style={{ width: 50, textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, border: 'none', borderLeft: 'var(--border-light)', borderRight: 'var(--border-light)', height: '100%', background: 'var(--white)', outline: 'none', padding: '0 2px', MozAppearance: 'textfield' }}
                      />
                      <button className="qty-btn" onClick={() => { setLocalQty(p => { const n={...p}; delete n[idx]; return n; }); updateQty(idx, item.quantity + 1); }}>+</button>
                    </div>

                    {/* Price input */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 2 }}>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)' }}>₹</span>
                      <input
                        type="number" min="0" step="0.5"
                        value={item.price}
                        onChange={e => updatePrice(idx, parseFloat(e.target.value) || 0)}
                        style={{ width: 68, textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 600, border: 'var(--border)', borderRadius: 'var(--radius-sm)', padding: '4px 6px', outline: 'none', background: 'var(--white)' }}
                      />
                    </div>

                    <p style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, textAlign: 'right' }}>
                      {fmt(item.total_price)}
                    </p>
                    <button onClick={() => removeItem(idx)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--gray-400)', fontSize: 16, padding: 0, textAlign: 'right' }}>×</button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {/* ── RIGHT: Totals + Save ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card" style={{ overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', borderBottom: 'var(--border-light)' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-600)' }}>03 / TOTALS</span>
            </div>
            <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>

              {/* GST */}
              <div style={{ marginBottom: 12, paddingBottom: 12, borderBottom: 'var(--border-light)' }}>
                <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-400)', marginBottom: 8 }}>
                  GST RATE <span style={{ fontWeight: 400, fontSize: 10, color: 'var(--gray-300)' }}>(fresh flowers: exempt)</span>
                </p>
                <div className="toggle-group">
                  {[0, 5, 12, 18].map(rate => (
                    <button key={rate} className={`toggle-btn ${gstRate === rate ? 'active' : ''}`} onClick={() => setGstRate(rate)}>
                      {rate === 0 ? 'NIL' : `${rate}%`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="summary-row">
                <span className="summary-label">SUBTOTAL</span>
                <span className="amount amount-sm">{fmt(subtotal)}</span>
              </div>
              <div className="summary-row">
                <span className="summary-label">{gstRate > 0 ? `GST (${gstRate}%)` : 'GST'}</span>
                {gstRate > 0
                  ? <span className="amount amount-sm">{fmt(gstAmt)}</span>
                  : <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-400)' }}>EXEMPT</span>
                }
              </div>
              <div className="divider-dark" style={{ margin: '6px 0' }} />
              <div className="summary-row">
                <span className="summary-label">NEW BILL TOTAL</span>
                <span className="amount" style={{ fontSize: 20 }}>{fmt(billTotal)}</span>
              </div>
              {billTotal !== bill.total_amount && (
                <div style={{ marginTop: 4, padding: '6px 10px', background: billTotal > bill.total_amount ? '#fff5f5' : '#f0fff4', borderRadius: 'var(--radius-sm)', fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: billTotal > bill.total_amount ? '#c53030' : '#276749', letterSpacing: '0.5px' }}>
                  {billTotal > bill.total_amount ? '▲' : '▼'} DIFF: {fmt(Math.abs(billTotal - bill.total_amount))} {billTotal > bill.total_amount ? '(+BALANCE)' : '(−BALANCE)'}
                </div>
              )}
            </div>
          </div>

          {error && (
            <div style={{ padding: '10px 14px', background: '#fff5f5', border: '1px solid #feb2b2', borderRadius: 'var(--radius-sm)', fontFamily: 'var(--font-mono)', fontSize: 12, color: '#c53030', fontWeight: 700 }}>
              {error.toUpperCase()}
            </div>
          )}

          <button
            id="save-bill-btn"
            className="btn btn-primary"
            style={{ padding: '14px', fontFamily: 'var(--font-mono)', fontSize: 13, letterSpacing: '1px', width: '100%' }}
            onClick={handleSave}
            disabled={saving || billItems.length === 0}
          >
            {saving ? 'SAVING...' : '✓ SAVE CHANGES'}
          </button>
          <button className="btn btn-ghost" style={{ width: '100%' }} onClick={() => navigate(-1)}>
            CANCEL
          </button>
        </div>
      </div>

      {snack && <div className="snackbar">{snack}</div>}
    </>
  );
}
