import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  getCustomerById, getBalance,
  getBillsByCustomer, getBillItems,
  getPaymentsByCustomer, addPayment, adjustBalance,
} from '../db/db';
import { autoBackup } from '../utils/backupService';
import PinModal from '../components/PinModal';

export default function CustomerHistory() {
  const { id } = useParams();
  const navigate = useNavigate();
  const customerId = Number(id);

  const [customer, setCustomer] = useState(null);
  const [balance, setBalance] = useState(0);
  const [events, setEvents] = useState([]);
  const [expandedBill, setExpandedBill] = useState(null);
  const [billItemsCache, setBillItemsCache] = useState({});
  const [loading, setLoading] = useState(true);

  // Filter state
  const [typeFilter, setTypeFilter]   = useState('ALL');  // ALL | BILL | PAYMENT
  const [payFilter,  setPayFilter]    = useState('ALL');  // ALL | CASH | UPI
  const [dateFilter, setDateFilter]   = useState('ALL');  // ALL | TODAY | WEEK | MONTH | CUSTOM
  const [fromDate,   setFromDate]     = useState('');     // yyyy-mm-dd
  const [toDate,     setToDate]       = useState('');     // yyyy-mm-dd

  // Payment state
  const [showPin,    setShowPin]    = useState(false);
  const [showPay,    setShowPay]    = useState(false);
  const [payAmt,     setPayAmt]     = useState('');
  const [payType,    setPayType]    = useState('CASH');
  const [payNote,    setPayNote]    = useState('');
  const [saving,     setSaving]     = useState(false);
  const [snack,      setSnack]      = useState('');

  // Adjust balance state
  const [showAdjust, setShowAdjust] = useState(false);
  const [adjAmt,     setAdjAmt]     = useState('');
  const [pinMode,    setPinMode]    = useState('PAY'); // PAY | ADJUST

  const flash = (msg) => { setSnack(msg); setTimeout(() => setSnack(''), 2500); };

  const load = useCallback(async () => {
    const c = await getCustomerById(customerId);
    if (!c) { navigate('/'); return; }
    setCustomer(c);
    const [bal, bills, payments] = await Promise.all([
      getBalance(customerId),
      getBillsByCustomer(customerId),
      getPaymentsByCustomer(customerId),
    ]);
    setBalance(bal);
    const allEvents = [
      ...bills.map(b => ({ ...b, _type: 'BILL' })),
      ...payments.map(p => ({ ...p, _type: 'PAYMENT' })),
    ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    setEvents(allEvents);
    setLoading(false);
  }, [customerId, navigate]);

  useEffect(() => { load(); }, [load]);

  const toggleBill = async (billId) => {
    if (expandedBill === billId) { setExpandedBill(null); return; }
    setExpandedBill(billId);
    if (!billItemsCache[billId]) {
      const items = await getBillItems(billId);
      setBillItemsCache(p => ({ ...p, [billId]: items }));
    }
  };

  const handlePayment = async () => {
    const amt = parseFloat(payAmt) || 0;
    if (amt <= 0) { flash('ENTER VALID AMOUNT'); return; }
    setSaving(true);
    try {
      await addPayment({ customer_id: customerId, amount_paid: amt, payment_type: payType });
      autoBackup().catch(() => {});
      setShowPay(false); setPayAmt(''); setPayNote('');
      flash('PAYMENT RECORDED ✓');
      load();
    } catch (e) {
      flash(`ERROR: ${e.message.toUpperCase()}`);
    }
    setSaving(false);
  };

  const handleAdjustBalance = async () => {
    const newBal = parseFloat(adjAmt);
    if (isNaN(newBal) || newBal < 0) { flash('ENTER VALID AMOUNT (≥ 0)'); return; }
    setSaving(true);
    try {
      await adjustBalance(customerId, newBal);
      autoBackup().catch(() => {});
      setShowAdjust(false); setAdjAmt('');
      flash('BALANCE ADJUSTED ✓');
      load();
    } catch (e) {
      flash(`ERROR: ${e.message.toUpperCase()}`);
    }
    setSaving(false);
  };

  const handlePinSuccess = () => {
    setShowPin(false);
    if (pinMode === 'ADJUST') setShowAdjust(true);
    else setShowPay(true);
  };

  const fmt     = (n)   => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  // ── Filter logic ──
  const startOf = (unit) => {
    const d = new Date();
    if (unit === 'TODAY') { d.setHours(0,0,0,0); return d; }
    if (unit === 'WEEK')  { d.setDate(d.getDate() - 6); d.setHours(0,0,0,0); return d; }
    if (unit === 'MONTH') { d.setDate(d.getDate() - 29); d.setHours(0,0,0,0); return d; }
    return null;
  };

  const filteredEvents = events.filter(e => {
    if (typeFilter === 'BILL'    && e._type !== 'BILL')    return false;
    if (typeFilter === 'PAYMENT' && e._type !== 'PAYMENT') return false;
    if (typeFilter === 'PAYMENT' && payFilter !== 'ALL' && e.payment_type !== payFilter) return false;

    const evDate = new Date(e.created_at);
    if (dateFilter === 'CUSTOM') {
      if (fromDate && evDate < new Date(fromDate + 'T00:00:00')) return false;
      if (toDate   && evDate > new Date(toDate   + 'T23:59:59')) return false;
    } else if (dateFilter !== 'ALL') {
      const from = startOf(dateFilter);
      if (from && evDate < from) return false;
    }
    return true;
  });

  if (!customer) return (
    <div className="empty-state">
      <p className="empty-title">{loading ? 'LOADING...' : 'NOT FOUND'}</p>
    </div>
  );

  const initials = customer.name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);

  return (
    <>
      {/* Header */}
      <div className="page-header">
        <div className="page-header-back">
          <button className="btn btn-ghost btn-icon btn-sm" onClick={() => navigate(-1)}>←</button>
          <div>
            <p className="page-title">{customer.name.toUpperCase()}</p>
            {customer.phone && <p className="page-subtitle">{customer.phone}</p>}
          </div>
        </div>
      </div>

      {/* Balance Banner */}
      <div style={{
        background: balance < 0 ? '#276749' : balance > 0 ? 'var(--black)' : 'var(--gray-50)',
        color: balance < 0 ? 'var(--white)' : balance > 0 ? 'var(--white)' : 'var(--black)',
        padding: '20px 16px',
        borderBottom: 'var(--border)',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
      }}>
        <div>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1.5px', opacity: 0.7, textTransform: 'uppercase' }}>
            {balance < 0 ? '✓ CREDIT BALANCE (OVERPAID)' : balance > 0 ? 'OUTSTANDING BALANCE' : '✓ ACCOUNT SETTLED'}
          </p>
          <p className="amount amount-xl" style={{ marginTop: 4 }}>
            {balance < 0 ? fmt(Math.abs(balance)) : fmt(balance)}
          </p>
          {balance < 0 && (
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, marginTop: 4, opacity: 0.7 }}>
              Customer has paid more than billed — adjust if needed
            </p>
          )}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end' }}>
          {balance > 0 && (
            <button
              id="add-payment-btn"
              className="btn"
              style={{
                background: 'var(--white)', color: 'var(--black)',
                fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700,
                letterSpacing: '0.8px', border: '1.5px solid var(--white)',
                padding: '10px 16px',
              }}
              onClick={() => { setPinMode('PAY'); setShowPin(true); }}
            >
              + PAY
            </button>
          )}
          {balance < 0 && (
            <button
              id="adjust-balance-btn"
              className="btn"
              style={{
                background: 'rgba(255,255,255,0.2)', color: 'var(--white)',
                fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700,
                letterSpacing: '0.8px', border: '1.5px solid rgba(255,255,255,0.5)',
                padding: '10px 16px',
              }}
              onClick={() => { setPinMode('ADJUST'); setShowPin(true); }}
            >
              ✎ ADJUST
            </button>
          )}
        </div>
      </div>

      {/* Adjust Balance Sheet */}
      {showAdjust && (
        <div className="overlay" onClick={() => setShowAdjust(false)}>
          <div className="sheet" onClick={e => e.stopPropagation()}>
            <div className="sheet-header">
              <span className="sheet-title">ADJUST BALANCE</span>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setShowAdjust(false)} style={{ border: 'none' }}>✕</button>
            </div>
            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ padding: '12px 14px', background: '#f0fff4', borderRadius: 'var(--radius)', border: '1px solid #9ae6b4' }}>
                <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: '#276749' }}>CURRENT BALANCE</p>
                <p className="amount" style={{ fontSize: 22, marginTop: 4, color: '#276749' }}>CREDIT {fmt(Math.abs(balance))}</p>
                <p style={{ fontSize: 12, color: '#276749', marginTop: 4 }}>Set the correct balance below. Enter 0 if the account is fully settled.</p>
              </div>
              <div className="field-group">
                <label className="field-label">SET CORRECT BALANCE (₹)</label>
                <input
                  id="adjust-balance-input"
                  className="field field-mono"
                  type="number"
                  inputMode="decimal"
                  
                  value={adjAmt}
                  onChange={e => setAdjAmt(e.target.value)}
                  style={{ fontSize: 22, fontWeight: 700 }}
                  autoFocus
                />
              </div>
              <button
                id="confirm-adjust-btn"
                className="btn btn-primary"
                onClick={handleAdjustBalance}
                disabled={saving}
              >
                {saving ? 'SAVING...' : '✓ SET BALANCE'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div style={{ display: 'flex', borderBottom: 'var(--border)' }}>
        <button
          id="new-bill-for-customer"
          className="btn btn-ghost"
          style={{ flex: 1, borderRight: balance > 0 ? 'var(--border-light)' : 'none', borderRadius: 0, padding: '12px', fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '1px' }}
          onClick={() => navigate('/bill/new', { state: { customer } })}
        >
          + NEW BILL
        </button>
        {balance > 0 && (
          <>
            <button
              className="btn btn-ghost"
              style={{ flex: 1, borderRight: 'var(--border-light)', borderRadius: 0, padding: '12px', fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '1px' }}
              onClick={() => { setPinMode('PAY'); setShowPin(true); }}
            >
              + RECORD PAYMENT
            </button>
            <button
              className="btn btn-ghost"
              style={{ flex: 1, borderRadius: 0, padding: '12px', fontFamily: 'var(--font-mono)', fontSize: 10, letterSpacing: '1px', color: '#128c7e' }}
              onClick={() => {
                if (!customer?.phone) { flash('NO PHONE NUMBER RECORDED'); return; }
                const text = `Hello, this is a gentle reminder from SVL Traders regarding an outstanding balance of ${fmt(balance)}. Please arrange for the payment at your earliest convenience.`;
                const phoneStr = customer.phone.replace(/[^0-9+]/g, '');
                const finalPhone = phoneStr.length === 10 ? `91${phoneStr}` : phoneStr;
                const url = `whatsapp://send?phone=${finalPhone}&text=${encodeURIComponent(text)}`;
                window.location.href = url;
              }}
            >
              💬 WHATSAPP REMINDER
            </button>
          </>
        )}
      </div>

      {/* Filter bar */}
      <div style={{ borderBottom: 'var(--border)', background: 'var(--gray-50)' }}>
        {/* Row 1: Type filter */}
        <div style={{ display: 'flex', borderBottom: 'var(--border-light)' }}>
          {[['ALL','ALL'], ['BILL','BILLS'], ['PAYMENT','PAYMENTS']].map(([val, label]) => (
            <button
              key={val}
              onClick={() => { setTypeFilter(val); if (val !== 'PAYMENT') setPayFilter('ALL'); }}
              style={{
                flex: 1, padding: '9px', border: 'none',
                borderRight: val !== 'PAYMENT' ? 'var(--border-light)' : 'none',
                background: typeFilter === val ? 'var(--black)' : 'transparent',
                color: typeFilter === val ? 'var(--white)' : 'var(--gray-600)',
                fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700,
                letterSpacing: '1px', cursor: 'pointer', transition: 'all 0.1s',
              }}
            >{label}</button>
          ))}
        </div>

        {/* Row 2: Date + Pay method */}
        <div style={{ display: 'flex', alignItems: 'center', padding: '8px 12px', gap: 8, flexWrap: 'wrap' }}>
          {/* Date chips */}
          <div style={{ display: 'flex', gap: 4 }}>
            {[['ALL','ALL'], ['TODAY','TODAY'], ['WEEK','7 DAYS'], ['MONTH','30 DAYS']].map(([val, label]) => (
              <button
                key={val}
                onClick={() => { setDateFilter(val); setFromDate(''); setToDate(''); }}
                style={{
                  padding: '4px 10px', border: 'var(--border)',
                  borderRadius: 'var(--radius-sm)', cursor: 'pointer',
                  background: dateFilter === val ? 'var(--black)' : 'var(--white)',
                  color: dateFilter === val ? 'var(--white)' : 'var(--gray-600)',
                  fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.8px',
                  transition: 'all 0.1s',
                }}
              >{label}</button>
            ))}
          </div>

          {/* Pay method — only if PAYMENT filter is active */}
          {typeFilter === 'PAYMENT' && (
            <div style={{ display: 'flex', gap: 4, marginLeft: 'auto' }}>
              {['ALL','CASH','UPI'].map(t => (
                <button
                  key={t}
                  onClick={() => setPayFilter(t)}
                  style={{
                    padding: '4px 10px', border: 'var(--border)',
                    borderRadius: 'var(--radius-sm)', cursor: 'pointer',
                    background: payFilter === t ? 'var(--black)' : 'var(--white)',
                    color: payFilter === t ? 'var(--white)' : 'var(--gray-600)',
                    fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.8px',
                    transition: 'all 0.1s',
                  }}
                >{t === 'ALL' ? 'ALL MODES' : t}</button>
              ))}
            </div>
          )}

          {/* Result count */}
          <span style={{ marginLeft: typeFilter !== 'PAYMENT' ? 'auto' : 0, fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--gray-400)', fontWeight: 700, letterSpacing: '0.5px' }}>
            {filteredEvents.length} RECORD{filteredEvents.length !== 1 ? 'S' : ''}
          </span>
        </div>

        {/* Row 3: Custom date range */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px 8px', borderTop: 'var(--border-light)' }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, color: 'var(--gray-400)', letterSpacing: '0.8px', flexShrink: 0 }}>DATE RANGE</span>
          <input
            type="date"
            value={fromDate}
            onChange={e => { setFromDate(e.target.value); setDateFilter('CUSTOM'); }}
            style={{ fontSize: 12, border: 'var(--border)', borderRadius: 'var(--radius-sm)', padding: '3px 8px', fontFamily: 'var(--font-mono)', background: 'var(--white)', cursor: 'pointer' }}
          />
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-400)' }}>→</span>
          <input
            type="date"
            value={toDate}
            min={fromDate || undefined}
            onChange={e => { setToDate(e.target.value); setDateFilter('CUSTOM'); }}
            style={{ fontSize: 12, border: 'var(--border)', borderRadius: 'var(--radius-sm)', padding: '3px 8px', fontFamily: 'var(--font-mono)', background: 'var(--white)', cursor: 'pointer' }}
          />
          {(fromDate || toDate) && (
            <button
              onClick={() => { setFromDate(''); setToDate(''); setDateFilter('ALL'); }}
              style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, color: 'var(--gray-400)', background: 'none', border: 'none', cursor: 'pointer', letterSpacing: '0.5px', padding: '2px 6px' }}
            >✕ CLEAR</button>
          )}
          {dateFilter === 'CUSTOM' && (fromDate || toDate) && (
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, color: 'var(--black)', background: 'var(--gray-100)', padding: '2px 8px', borderRadius: 'var(--radius-sm)', letterSpacing: '0.5px' }}>CUSTOM RANGE</span>
          )}
        </div>
      </div>

      {/* Transaction History */}
      <p className="section-label">TRANSACTION HISTORY</p>

      {filteredEvents.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">◻</div>
          <p className="empty-title">NO TRANSACTIONS</p>
          <p className="empty-text">Create a bill to get started</p>
        </div>
      ) : (
        <div>
          {filteredEvents.map((event, idx) => (
            <div key={`${event._type}-${event.id}-${idx}`} style={{ borderBottom: 'var(--border-light)' }}>
              {/* Event row */}
              <div
                style={{ display: 'flex', alignItems: 'center', padding: '14px 16px', gap: 12,
                         cursor: 'pointer' }}
                onClick={() => event._type === 'BILL' ? toggleBill(event.id) : navigate(`/receipt/${event.id}`)}
              >
                {/* Type indicator */}
                <div style={{
                  width: 40, height: 40, border: 'var(--border)', borderRadius: 'var(--radius-sm)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: event._type === 'PAYMENT' ? 'var(--gray-50)' : 'var(--black)',
                  flexShrink: 0,
                }}>
                  <span style={{
                    fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700, letterSpacing: '0.5px',
                    color: event._type === 'PAYMENT' ? 'var(--gray-600)' : 'var(--white)',
                    textTransform: 'uppercase',
                  }}>
                    {event._type === 'PAYMENT' ? 'PAY' : 'BILL'}
                  </span>
                </div>

                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontWeight: 600, fontSize: 14 }}>
                    {event._type === 'BILL' ? `Bill #${event.id}` : `Payment — ${event.payment_type}`}
                  </p>
                  <p style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--gray-400)', marginTop: 2 }}>
                    {fmtDate(event.created_at)} · {fmtTime(event.created_at)}
                  </p>
                </div>

                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <p className="amount" style={{
                    fontSize: 15,
                    color: event._type === 'PAYMENT' ? 'var(--gray-600)' : 'var(--black)',
                  }}>
                    {event._type === 'PAYMENT' ? '−' : '+'}{fmt(event._type === 'BILL' ? event.total_amount : event.amount_paid)}
                  </p>
                  <span style={{ fontSize: 12, color: 'var(--gray-400)' }}>
                    {event._type === 'BILL' ? (expandedBill === event.id ? '▲' : '▼') : '→ RECEIPT'}
                  </span>
                </div>
              </div>

              {/* Expanded bill items */}
              {event._type === 'BILL' && expandedBill === event.id && (
                <div style={{ background: 'var(--gray-50)', borderTop: 'var(--border-light)', padding: '12px 16px 12px 68px' }}>
                  {(billItemsCache[event.id] || []).map((item, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 0', fontSize: 13 }}>
                      <span style={{ color: 'var(--gray-600)' }}>{item.item_name} × {item.quantity}</span>
                      <span className="amount amount-sm">₹{item.total_price.toFixed(2)}</span>
                    </div>
                  ))}
                  <div className="divider" style={{ margin: '8px 0' }} />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                    <button
                      className="btn btn-ghost btn-sm"
                      id={`edit-bill-btn-${event.id}`}
                      onClick={() => navigate(`/bill/edit/${event.id}`)}
                    >
                      ✎ EDIT BILL
                    </button>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => navigate(`/print/${event.id}`)}
                    >
                      ⎙ PRINT BILL
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* PIN Modal */}
      {showPin && (
        <PinModal
          onSuccess={handlePinSuccess}
          onCancel={() => setShowPin(false)}
          title={pinMode === 'ADJUST' ? 'ADJUST BALANCE — ENTER PIN' : 'OWNER PIN REQUIRED'}
        />
      )}

      {/* Payment Sheet */}
      {showPay && (
        <div className="overlay" onClick={() => setShowPay(false)}>
          <div className="sheet" onClick={e => e.stopPropagation()}>
            <div className="sheet-header">
              <span className="sheet-title">RECORD PAYMENT</span>
              <button className="btn btn-ghost btn-icon btn-sm" onClick={() => setShowPay(false)} style={{ border: 'none' }}>✕</button>
            </div>
            <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ padding: '12px 14px', background: 'var(--gray-50)', borderRadius: 'var(--radius)', border: 'var(--border-light)' }}>
                <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-600)' }}>OUTSTANDING</p>
                <p className="amount" style={{ fontSize: 22, marginTop: 4 }}>{fmt(balance)}</p>
              </div>
              <div className="field-group">
                <label className="field-label">AMOUNT RECEIVED</label>
                <input
                  id="payment-amount-input"
                  className="field field-mono"
                  type="number"
                  inputMode="decimal"
                  
                  value={payAmt}
                  onChange={e => setPayAmt(e.target.value)}
                  style={{ fontSize: 22, fontWeight: 700 }}
                  autoFocus
                />
              </div>
              <div className="field-group">
                <label className="field-label">PAYMENT TYPE</label>
                <div className="toggle-group">
                  {['CASH','UPI'].map(t => (
                    <button
                      key={t}
                      id={`pay-sheet-type-${t}`}
                      className={`toggle-btn ${payType === t ? 'active' : ''}`}
                      onClick={() => setPayType(t)}
                    >{t}</button>
                  ))}
                </div>
              </div>
              <button
                id="confirm-payment-sheet"
                className="btn btn-primary btn-lg btn-full"
                onClick={handlePayment}
                disabled={saving || !payAmt}
              >
                {saving ? 'SAVING...' : 'CONFIRM PAYMENT'}
              </button>
            </div>
          </div>
        </div>
      )}

      {snack && <div className="snackbar">{snack}</div>}
    </>
  );
}
