import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { createBill } from '../db/db';
import { PAYMENT_TYPES } from '../constants/config';
import { autoBackup } from '../utils/backupService';

export default function Payment() {
  const navigate = useNavigate();
  const location = useLocation();

  const { customer, billItems, billTotal, billSubtotal, gstRate, gstAmount, previousBalance, grandTotal } = location.state || {};

  const [paymentType, setPaymentType] = useState('CASH');    // CASH | UPI | CREDIT
  const [payMode, setPayMode]   = useState('FULL');          // FULL | PARTIAL | CREDIT_ONLY
  const [partialAmt, setPartialAmt] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Redirect if no data
  if (!customer || !billItems) {
    navigate('/bill/new');
    return null;
  }

  const fmt = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const paymentAmount = payMode === 'FULL'
    ? grandTotal                              // pay off everything including previous dues
    : payMode === 'CREDIT_ONLY'
    ? 0
    : Math.min(parseFloat(partialAmt) || 0, grandTotal); // partial can go up to grand total

  const newBalance = +(grandTotal - paymentAmount).toFixed(2);

  const handleConfirm = async () => {
    if (payMode === 'PARTIAL') {
      const amt = parseFloat(partialAmt) || 0;
      if (amt <= 0) { setError('Enter a valid partial amount'); return; }
      if (amt > grandTotal) { setError(`Cannot exceed grand total ${fmt(grandTotal)}`); return; }
    }
    setSaving(true);
    setError('');
    try {
      const result = await createBill({
        customer_id: customer.id,
        bill_items_data: billItems,
        payment_amount: paymentAmount,
        payment_type: payMode === 'CREDIT_ONLY' ? 'CREDIT' : paymentType,
        gst_rate: gstRate || 0,
        gst_amount: gstAmount || 0,
        previous_balance: previousBalance || 0,
      });

      // Fire and forget auto-backup
      autoBackup().catch(() => {});

      // Navigate to print page
      navigate(`/print/${result.bill_id}`, {
        state: {
          customer,
          billItems,
          billTotal,
          paymentAmount,
          newBalance,
          paymentType: payMode === 'CREDIT_ONLY' ? 'CREDIT' : paymentType,
        },
        replace: true,
      });
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  return (
    <>
      {/* Header */}
      <div className="page-header">
        <div className="page-header-back">
          <button className="btn btn-ghost btn-icon btn-sm" onClick={() => navigate(-1)}>←</button>
          <div>
            <p className="page-title">PAYMENT</p>
            <p className="page-subtitle">{customer.name}</p>
          </div>
        </div>
      </div>

      <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* Bill Summary */}
        <div className="card">
          <div style={{ padding: '14px 16px', borderBottom: 'var(--border-light)' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-600)' }}>BILL SUMMARY</span>
          </div>
          <div style={{ padding: '14px 16px' }}>
            {/* Items preview */}
            {billItems.map((item, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0', borderBottom: i < billItems.length - 1 ? 'var(--border-light)' : 'none' }}>
                <span style={{ fontSize: 13, color: 'var(--gray-600)' }}>{item.item_name} × {item.quantity}</span>
                <span className="amount amount-sm">₹{item.total_price.toFixed(2)}</span>
              </div>
            ))}
            <div className="divider-dark" style={{ margin: '12px 0' }} />
            {/* GST breakdown */}
            {gstRate > 0 ? (
              <div className="summary-row" style={{ padding: '4px 0' }}>
                <span className="summary-label">SUBTOTAL</span>
                <span className="amount amount-sm">{fmt(billSubtotal || billTotal)}</span>
              </div>
            ) : null}
            <div className="summary-row" style={{ padding: '4px 0' }}>
              <span className="summary-label">
                {gstRate > 0 ? `GST (${gstRate}%)` : 'GST'}
              </span>
              {gstRate > 0
                ? <span className="amount amount-sm">{fmt(gstAmount)}</span>
                : <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-400)' }}>EXEMPT</span>
              }
            </div>
            <div className="summary-row" style={{ padding: '4px 0' }}>
              <span className="summary-label">THIS BILL</span>
              <span className="amount amount-sm">{fmt(billTotal)}</span>
            </div>
            {previousBalance > 0 && (
              <div className="summary-row" style={{ padding: '4px 0' }}>
                <span className="summary-label">PREV BALANCE</span>
                <span className="amount amount-sm">{fmt(previousBalance)}</span>
              </div>
            )}
            <div className="summary-row" style={{ padding: '8px 0 4px', borderTop: 'var(--border)' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, letterSpacing: '0.5px' }}>GRAND TOTAL</span>
              <span className="amount" style={{ fontSize: 20 }}>{fmt(grandTotal)}</span>
            </div>
          </div>
        </div>

        {/* Payment Mode */}
        <div className="card">
          <div style={{ padding: '14px 16px', borderBottom: 'var(--border-light)' }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-600)' }}>PAYMENT MODE</span>
          </div>
          <div style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="toggle-group">
              {[
                { id: 'FULL',        label: 'PAY FULL' },
                { id: 'PARTIAL',     label: 'PARTIAL'  },
                { id: 'CREDIT_ONLY', label: 'CREDIT'   },
              ].map(opt => (
                <button
                  key={opt.id}
                  id={`pay-mode-${opt.id.toLowerCase()}`}
                  className={`toggle-btn ${payMode === opt.id ? 'active' : ''}`}
                  onClick={() => { setPayMode(opt.id); setPartialAmt(''); setError(''); }}
                >{opt.label}</button>
              ))}
            </div>

            {payMode === 'PARTIAL' && (
              <div className="field-group">
                <label className="field-label">AMOUNT PAYING NOW (MAX: {fmt(grandTotal)})</label>
                <input
                  id="partial-amount-input"
                  className="field field-mono"
                  type="number"
                  autoComplete="off"
                  placeholder={`0 – ${grandTotal}`}
                  value={partialAmt}
                  onChange={e => setPartialAmt(e.target.value)}
                  style={{ fontSize: 20, fontWeight: 700 }}
                />
                {previousBalance > 0 && (
                  <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--gray-500)', marginTop: 4 }}>
                    Includes ₹{previousBalance.toFixed(2)} previous balance. You can pay any amount up to {fmt(grandTotal)}.
                  </p>
                )}
              </div>
            )}

            {payMode !== 'CREDIT_ONLY' && (
              <div className="field-group">
                <label className="field-label">PAYMENT TYPE</label>
                <div className="toggle-group">
                  {['CASH','UPI'].map(t => (
                    <button
                      key={t}
                      id={`pay-type-${t.toLowerCase()}`}
                      className={`toggle-btn ${paymentType === t ? 'active' : ''}`}
                      onClick={() => setPaymentType(t)}
                    >{t}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Result Preview */}
        <div className="card-inset" style={{ padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="summary-row" style={{ padding: '4px 0' }}>
            <span className="summary-label">PAYING NOW</span>
            <span className="amount amount-sm" style={{ color: paymentAmount > 0 ? 'var(--black)' : 'var(--gray-400)' }}>
              {paymentAmount > 0 ? fmt(paymentAmount) : '—'}
            </span>
          </div>
          <div className="summary-row" style={{ padding: '4px 0', borderBottom: 'none' }}>
            <span className="summary-label">REMAINING BALANCE</span>
            <span className="amount amount-sm" style={{ color: newBalance > 0 ? 'var(--black)' : 'var(--gray-600)' }}>
              {fmt(newBalance)}
            </span>
          </div>
        </div>

        {error && (
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.5px' }}>
            ⚠ {error.toUpperCase()}
          </p>
        )}

        {/* Confirm */}
        <button
          id="confirm-payment-btn"
          className="btn btn-primary btn-lg btn-full"
          onClick={handleConfirm}
          disabled={saving}
        >
          {saving ? 'SAVING...' : 'CONFIRM & GENERATE BILL →'}
        </button>
      </div>
    </>
  );
}
