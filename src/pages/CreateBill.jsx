import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { getCustomers, createCustomer, searchItems, getItems, getBalance, createBill } from '../db/db';

export default function CreateBill() {
  const navigate = useNavigate();
  const location = useLocation();

  // Customer state
  const [customerQuery, setCustomerQuery] = useState('');
  const [customers, setCustomers] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(location.state?.customer || null);
  const [showCustomerDrop, setShowCustomerDrop] = useState(false);
  const [filteredCustomers, setFilteredCustomers] = useState([]);
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState('');
  const [newCustPhone, setNewCustPhone] = useState('');
  const [customerBalance, setCustomerBalance] = useState(0);

  // Items state
  const [itemQuery, setItemQuery] = useState('');
  const [itemResults, setItemResults] = useState([]);
  const [showItemDrop, setShowItemDrop] = useState(false);
  const [billItems, setBillItems] = useState([]);

  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [gstRate, setGstRate] = useState(0);
  const [localQty, setLocalQty] = useState({}); // idx -> string while editing

  const loadCustomers = useCallback(() => getCustomers().then(setCustomers), []);
  useEffect(() => { loadCustomers(); }, [loadCustomers]);

  // Load balance on customer select
  useEffect(() => {
    if (selectedCustomer) {
      getBalance(selectedCustomer.id).then(setCustomerBalance);
      setCustomerQuery(selectedCustomer.name);
    }
  }, [selectedCustomer]);

  // Customer search
  useEffect(() => {
    if (!customerQuery.trim() || selectedCustomer) { setFilteredCustomers([]); setShowCustomerDrop(false); return; }
    const q = customerQuery.toLowerCase();
    const results = customers.filter(c =>
      c.name.toLowerCase().includes(q) || (c.phone && c.phone.includes(q))
    );
    setFilteredCustomers(results);
    setShowCustomerDrop(true);
  }, [customerQuery, customers, selectedCustomer]);

  // Item search
  useEffect(() => {
    if (!itemQuery.trim()) { setItemResults([]); setShowItemDrop(false); return; }
    searchItems(itemQuery).then(res => {
      setItemResults(res);
      setShowItemDrop(res.length > 0);
    });
  }, [itemQuery]);

  const selectCustomer = (c) => {
    setSelectedCustomer(c);
    setCustomerQuery(c.name);
    setShowCustomerDrop(false);
    setShowNewCustomer(false);
  };

  const clearCustomer = () => {
    setSelectedCustomer(null);
    setCustomerQuery('');
    setCustomerBalance(0);
  };

  const handleCreateCustomer = async () => {
    if (!newCustName.trim()) return;
    try {
      const c = await createCustomer({ name: newCustName, phone: newCustPhone });
      await loadCustomers();
      selectCustomer(c);
      setNewCustName(''); setNewCustPhone('');
      setShowNewCustomer(false);
    } catch (e) { setError(e.message); }
  };

  const addItemFromCatalog = (item) => {
    setBillItems(prev => {
      const existing = prev.findIndex(i => i.item_name === item.name);
      if (existing >= 0) {
        const updated = [...prev];
        updated[existing].quantity += 1;
        updated[existing].total_price = +(updated[existing].quantity * updated[existing].price).toFixed(2);
        return updated;
      }
      return [...prev, { item_name: item.name, quantity: 1, price: item.price, total_price: item.price }];
    });
    setItemQuery(''); setShowItemDrop(false);
  };

  const addManualItem = () => {
    if (!itemQuery.trim()) return;
    setBillItems(prev => [...prev, { item_name: itemQuery.trim(), quantity: 1, price: 0, total_price: 0 }]);
    setItemQuery(''); setShowItemDrop(false);
  };

  const updateQty = (index, qty) => {
    if (qty < 1) { removeItem(index); return; }
    setBillItems(prev => prev.map((item, i) => i === index
      ? { ...item, quantity: qty, total_price: +(qty * item.price).toFixed(2) }
      : item
    ));
  };

  const updatePrice = (index, price) => {
    const p = parseFloat(price) || 0;
    setBillItems(prev => prev.map((item, i) => i === index
      ? { ...item, price: p, total_price: +(item.quantity * p).toFixed(2) }
      : item
    ));
  };

  const removeItem = (index) => setBillItems(prev => prev.filter((_, i) => i !== index));

  const billTotal       = billItems.reduce((s, i) => s + i.total_price, 0);
  const gstAmount       = +(billTotal * gstRate / 100).toFixed(2);
  const billWithGST     = +(billTotal + gstAmount).toFixed(2);
  const grandTotal      = +(billWithGST + customerBalance).toFixed(2);

  const fmt = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const handleProceed = () => {
    if (!selectedCustomer) { setError('Select a customer first'); return; }
    if (billItems.length === 0) { setError('Add at least one item'); return; }
    if (billItems.some(i => i.price <= 0)) { setError('All items must have a price'); return; }
    setError('');
    navigate('/payment', {
      state: {
        customer: selectedCustomer,
        billItems,
        billSubtotal: billTotal,
        gstRate,
        gstAmount,
        billTotal: billWithGST,
        previousBalance: customerBalance,
        grandTotal,
      }
    });
  };

  return (
    <>
      {/* Header */}
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-ghost btn-icon btn-sm" onClick={() => navigate(-1)}>←</button>
          <div>
            <p className="page-title">NEW BILL</p>
            {selectedCustomer && <p className="page-subtitle">{selectedCustomer.name}</p>}
          </div>
        </div>
      </div>

      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* ── SECTION 1: CUSTOMER ── */}
        <div className="card" style={{ overflow: 'visible' }}>
          <div style={{ padding: '14px 16px', borderBottom: 'var(--border-light)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-600)' }}>01 / CUSTOMER</span>
            {selectedCustomer && (
              <button className="btn btn-ghost btn-sm" style={{ fontSize: 10, padding: '4px 8px', border: 'none', color: 'var(--gray-600)' }} onClick={clearCustomer}>CHANGE</button>
            )}
          </div>
          <div style={{ padding: '14px 16px' }}>
            {selectedCustomer ? (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <p style={{ fontWeight: 600, fontSize: 16 }}>{selectedCustomer.name}</p>
                  {selectedCustomer.phone && <p style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-600)', marginTop: 3 }}>{selectedCustomer.phone}</p>}
                </div>
                {customerBalance > 0 && (
                  <div style={{ textAlign: 'right' }}>
                    <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.5px', color: 'var(--gray-600)' }}>PREV DUE</p>
                    <p className="amount" style={{ fontSize: 16 }}>{fmt(customerBalance)}</p>
                  </div>
                )}
              </div>
            ) : (
              <div style={{ position: 'relative' }}>
                <div className="search-wrap">
                  <svg className="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  <input
                    id="bill-customer-search"
                    className="search-input"
                    
                    value={customerQuery}
                    onChange={e => setCustomerQuery(e.target.value)}
                    onFocus={() => { if (filteredCustomers.length) setShowCustomerDrop(true); }}
                    autoComplete="off"
                  />
                </div>
                {showCustomerDrop && (
                  <div style={{
                    position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0,
                    background: 'var(--white)', border: 'var(--border)', borderRadius: 'var(--radius)',
                    zIndex: 30, maxHeight: 200, overflowY: 'auto',
                    boxShadow: 'var(--shadow)',
                  }}>
                    {filteredCustomers.map((c, i) => (
                      <div key={c.id}>
                        <div className="list-item" style={{ padding: '12px 14px' }} onClick={() => selectCustomer(c)}>
                          <div className="avatar" style={{ width: 32, height: 32, fontSize: 12 }}>{c.name.slice(0,2).toUpperCase()}</div>
                          <div style={{ flex: 1 }}>
                            <p style={{ fontWeight: 600, fontSize: 14 }}>{c.name}</p>
                            {c.phone && <p style={{ fontSize: 12, color: 'var(--gray-600)', fontFamily: 'var(--font-mono)' }}>{c.phone}</p>}
                          </div>
                        </div>
                        {i < filteredCustomers.length - 1 && <div className="divider" />}
                      </div>
                    ))}
                    {customerQuery.trim() && !filteredCustomers.some(c => c.name.toLowerCase() === customerQuery.toLowerCase()) && (
                      <>
                        {filteredCustomers.length > 0 && <div className="divider" />}
                        {!showNewCustomer ? (
                          <div className="list-item" style={{ padding: '12px 14px', color: 'var(--black)', fontWeight: 600 }}
                            onClick={() => { setNewCustName(customerQuery); setShowNewCustomer(true); setShowCustomerDrop(false); }}>
                            + CREATE "{customerQuery}"
                          </div>
                        ) : null}
                      </>
                    )}
                  </div>
                )}
                {showNewCustomer && (
                  <div style={{ marginTop: 12, padding: '14px', background: 'var(--gray-50)', borderRadius: 'var(--radius)', border: 'var(--border-light)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px' }}>NEW CUSTOMER</p>
                    <input className="field"  value={newCustName} onChange={e => setNewCustName(e.target.value)} />
                    <input className="field field-mono"  value={newCustPhone} onChange={e => setNewCustPhone(e.target.value)} type="tel" inputMode="numeric" />
                    <div className="grid-2">
                      <button className="btn btn-secondary btn-sm" onClick={() => setShowNewCustomer(false)}>CANCEL</button>
                      <button id="create-new-customer" className="btn btn-primary btn-sm" onClick={handleCreateCustomer}>CREATE</button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── SECTION 2: ITEMS ── */}
        <div className="card" style={{ overflow: 'visible' }}>
          <div style={{ padding: '14px 16px', borderBottom: 'var(--border-light)' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-600)' }}>02 / ITEMS</span>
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
                  
                  value={itemQuery}
                  onChange={e => setItemQuery(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') addManualItem(); }}
                  autoComplete="off"
                />
              </div>
              <button id="add-manual-item" className="btn btn-secondary btn-sm" onClick={addManualItem} disabled={!itemQuery.trim()}>+ ADD</button>
            </div>

            {showItemDrop && (
              <div style={{
                position: 'absolute', top: 'calc(100% - 2px)', left: 16, right: 16,
                background: 'var(--white)', border: 'var(--border)', borderRadius: 'var(--radius)',
                zIndex: 30, maxHeight: 200, overflowY: 'auto', boxShadow: 'var(--shadow)',
              }}>
                {itemResults.map((item, i) => (
                  <div key={item.id}>
                    <div className="list-item" style={{ padding: '11px 14px', gap: 10 }}
                      onClick={() => addItemFromCatalog(item)}>
                      <div style={{ flex: 1 }}>
                        <p style={{ fontWeight: 600, fontSize: 14 }}>{item.name}</p>
                        <p style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--gray-600)' }}>₹{item.price} / {item.unit}</p>
                      </div>
                      <span style={{ fontSize: 18, color: 'var(--gray-400)' }}>+</span>
                    </div>
                    {i < itemResults.length - 1 && <div className="divider" />}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bill Items Table */}
          {billItems.length === 0 ? (
            <div style={{ padding: '24px 16px', textAlign: 'center' }}>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-400)', letterSpacing: '1px' }}>NO ITEMS ADDED</p>
            </div>
          ) : (
            <>
              {/* Header row */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px 80px 80px 32px', gap: 4, padding: '8px 16px', background: 'var(--gray-50)', borderBottom: 'var(--border-light)' }}>
                {['ITEM','QTY','PRICE','TOTAL',''].map((h, i) => (
                  <span key={i} style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-400)' }}>{h}</span>
                ))}
              </div>

              {billItems.map((item, idx) => (
                <div key={idx} style={{ borderBottom: 'var(--border-light)' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 90px 80px 80px 32px', gap: 4, padding: '10px 16px', alignItems: 'center' }}>
                    <p style={{ fontWeight: 500, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.item_name}</p>

                    {/* Qty stepper — editable input with backspace support */}
                    <div className="qty-stepper">
                      <button className="qty-btn" id={`qty-dec-${idx}`}
                        onClick={() => {
                          setLocalQty(p => { const n = {...p}; delete n[idx]; return n; });
                          updateQty(idx, Math.max(1, item.quantity - 1));
                        }}>−</button>
                      <input
                        id={`qty-input-${idx}`}
                        type="number"
                        min="1"
                        value={localQty[idx] !== undefined ? localQty[idx] : item.quantity}
                        onFocus={e => {
                          setLocalQty(p => ({ ...p, [idx]: String(item.quantity) }));
                          setTimeout(() => e.target.select(), 0);
                        }}
                        onChange={e => {
                          setLocalQty(p => ({ ...p, [idx]: e.target.value }));
                        }}
                        onBlur={() => {
                          const raw = localQty[idx] ?? String(item.quantity);
                          const v = parseInt(raw, 10);
                          setLocalQty(p => { const n = {...p}; delete n[idx]; return n; });
                          updateQty(idx, (!isNaN(v) && v >= 1) ? v : 1);
                        }}
                        style={{
                          width: 60, textAlign: 'center', fontFamily: 'var(--font-mono)',
                          fontSize: 14, fontWeight: 700, border: 'none',
                          borderLeft: 'var(--border-light)', borderRight: 'var(--border-light)',
                          height: '100%', background: 'var(--white)', outline: 'none', padding: '0 4px',
                          MozAppearance: 'textfield',
                        }}
                      />
                      <button className="qty-btn" id={`qty-inc-${idx}`}
                        onClick={() => {
                          setLocalQty(p => { const n = {...p}; delete n[idx]; return n; });
                          updateQty(idx, item.quantity + 1);
                        }}>+</button>
                    </div>

                    {/* Price input */}
                    <input
                      id={`item-price-${idx}`}
                      className="field field-mono"
                      style={{ padding: '6px 8px', fontSize: 13, textAlign: 'right' }}
                      type="number"
                      inputMode="decimal"
                      value={item.price || ''}
                      onChange={e => updatePrice(idx, e.target.value)}
                      
                    />

                    {/* Total */}
                    <p className="amount" style={{ fontSize: 13, textAlign: 'right' }}>₹{item.total_price.toFixed(2)}</p>

                    {/* Remove */}
                    <button id={`remove-item-${idx}`} className="btn btn-ghost btn-icon btn-sm"
                      style={{ border: 'none', color: 'var(--gray-400)', fontSize: 16, padding: 0, width: 28, height: 28 }}
                      onClick={() => removeItem(idx)}>✕</button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {/* ── SECTION 3: TOTALS ── */}
        {billItems.length > 0 && (
          <div className="card">
            <div style={{ padding: '14px 16px', borderBottom: 'var(--border-light)' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-600)' }}>03 / TOTALS</span>
            </div>
            <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 2 }}>
              {/* GST Picker */}
              <div style={{ marginBottom: 12, paddingBottom: 12, borderBottom: 'var(--border-light)' }}>
                <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-400)', marginBottom: 8 }}>
                  GST RATE <span style={{ fontWeight: 400, fontSize: 10, color: 'var(--gray-300)', letterSpacing: 0 }}>(fresh flowers: exempt)</span>
                </p>
                <div className="toggle-group">
                  {[0, 5, 12, 18].map(rate => (
                    <button
                      key={rate}
                      className={`toggle-btn ${gstRate === rate ? 'active' : ''}`}
                      onClick={() => setGstRate(rate)}
                    >{rate === 0 ? 'NIL' : `${rate}%`}</button>
                  ))}
                </div>
              </div>

              <div className="summary-row">
                <span className="summary-label">SUBTOTAL</span>
                <span className="amount amount-sm">{fmt(billTotal)}</span>
              </div>
              {gstRate > 0 ? (
                <div className="summary-row">
                  <span className="summary-label">GST ({gstRate}%)</span>
                  <span className="amount amount-sm">{fmt(gstAmount)}</span>
                </div>
              ) : (
                <div className="summary-row">
                  <span className="summary-label">GST</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-400)' }}>EXEMPT</span>
                </div>
              )}
              <div className="summary-row">
                <span className="summary-label">BILL TOTAL</span>
                <span className="amount amount-sm">{fmt(billWithGST)}</span>
              </div>
              {customerBalance > 0 && (
                <div className="summary-row">
                  <span className="summary-label">PREV BALANCE</span>
                  <span className="amount amount-sm">{fmt(customerBalance)}</span>
                </div>
              )}
              <div style={{ height: 8 }} />
              <div className="summary-row" style={{ borderTop: 'var(--border)', paddingTop: 12, borderBottom: 'none' }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, letterSpacing: '0.5px' }}>GRAND TOTAL</span>
                <span className="amount" style={{ fontSize: 22 }}>{fmt(grandTotal)}</span>
              </div>
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.5px' }}>⚠ {error.toUpperCase()}</p>
        )}

        {/* Proceed */}
        <button
          id="proceed-to-payment"
          className="btn btn-primary btn-lg btn-full"
          onClick={handleProceed}
          disabled={saving || billItems.length === 0}
        >
          PROCEED TO PAYMENT →
        </button>
      </div>
    </>
  );
}
