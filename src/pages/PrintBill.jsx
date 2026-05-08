import { useState, useEffect } from 'react';
import { usePDF } from 'react-to-pdf';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { getBillById, getBillItems, getCustomerById, getPaymentsByBill, getBalance } from '../db/db';
import {
  SHOP_NAME, SHOP_ADDRESS, SHOP_PHONE,
  SHOP_PROPRIETOR, SHOP_CATEGORY,
} from '../constants/config';
import { getShopConfig } from '../utils/configService';

function invoiceNo(billId, dateStr) {
  const d   = new Date(dateStr);
  const day = String(d.getDate()).padStart(2, '0');
  const mon = d.toLocaleString('en', { month: 'short' }).toUpperCase();
  const yr  = String(d.getFullYear()).slice(2);
  const num = String(billId).padStart(4, '0');
  return `${day}${mon}${yr}#${num}`;
}

export default function PrintBill() {
  const { billId } = useParams();
  const location   = useLocation();
  const navigate   = useNavigate();
  
  // Read live shop config (respects edits made in Settings)
  const shop = getShopConfig();

  const [bill, setBill]         = useState(null);
  const [items, setItems]       = useState([]);
  const [customer, setCustomer] = useState(null);
  const [paymentAmt, setPaymentAmt]   = useState(0);
  const [paymentType, setPaymentType] = useState('');
  const [previousBalance, setPreviousBalance] = useState(0);
  const [newBalance, setNewBalance] = useState(0);
  const [loading, setLoading]   = useState(true);

  const { toPDF, targetRef } = usePDF({ filename: `Invoice_${billId}.pdf` });

  const passed = location.state;

  useEffect(() => {
    const load = async () => {
      if (passed?.customer && passed?.billItems) {
        // Came directly from Payment page — use passed state
        setCustomer(passed.customer);
        setItems(passed.billItems);
        setBill({
          id: Number(billId),
          total_amount: passed.billTotal,
          gst_rate: passed.gstRate || 0,
          gst_amount: passed.gstAmount || 0,
          subtotal: passed.billSubtotal || passed.billTotal,
          created_at: new Date().toISOString(),
        });
        setPaymentAmt(passed.paymentAmount ?? 0);
        setPaymentType(passed.paymentType ?? '');
        setPreviousBalance(passed.previousBalance ?? 0);
        setNewBalance(passed.newBalance ?? 0);
        setLoading(false);
      } else {
        // Accessed from history — load everything from DB
        const [b, bi] = await Promise.all([
          getBillById(Number(billId)),
          getBillItems(Number(billId)),
        ]);
        if (!b) { navigate('/'); return; }

        const [c, payments, balance] = await Promise.all([
          getCustomerById(b.customer_id),
          getPaymentsByBill(b.id),
          getBalance(b.customer_id),
        ]);

        // Sum payments specifically for this bill
        const paid = payments.reduce((s, p) => s + Number(p.amount_paid), 0);
        const types = [...new Set(payments.map(p => p.payment_type))].join(', ');

        setBill(b);
        setItems(bi);
        setCustomer(c);
        setPaymentAmt(paid);
        setPaymentType(types);
        setPreviousBalance(0); // historical — not tracking prev bal per bill
        setNewBalance(balance);
        setLoading(false);
      }
    };
    load();
  }, [billId, passed, navigate]);

  const fmt     = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  if (loading) return <div className="empty-state"><p className="empty-title">LOADING...</p></div>;

  const billDate    = bill?.created_at ?? new Date().toISOString();
  const invoice     = invoiceNo(bill?.id ?? billId, billDate);
  const gstRate     = Number(bill?.gst_rate  || 0);
  const gstAmount   = Number(bill?.gst_amount || 0);
  const subtotal    = Number(bill?.subtotal   || bill?.total_amount || 0);
  const billTotal   = Number(bill?.total_amount || 0);
  
  // They requested the final grand total to be shown everywhere
  const grandTotal  = Number(newBalance || 0);

  const tdStyle  = (extra = {}) => ({ padding: '8px 12px', fontSize: 12, borderRight: '1px solid var(--gray-300)', ...extra });
  const tdR      = (extra = {}) => tdStyle({ textAlign: 'right', borderRight: 'none', ...extra });

  return (
    <>
      {/* ── Action Bar (not printed) ── */}
      <div className="no-print" style={{
        padding: '10px 20px', display: 'flex', gap: 10, alignItems: 'center',
        borderBottom: 'var(--border)', background: 'var(--white)',
        position: 'sticky', top: 52, zIndex: 50,
      }}>
        <button className="btn btn-ghost btn-sm" onClick={() => navigate(-1)}>← BACK</button>
        <button id="print-bill-btn" className="btn btn-primary btn-sm" onClick={() => window.print()}>
          ⎙ PRINT
        </button>
        <button className="btn btn-primary btn-sm" onClick={() => toPDF({ filename: `Invoice_${invoice}.pdf` })}>
          ⬇ DOWNLOAD PDF
        </button>
        <button
          className="btn btn-secondary btn-sm"
          style={{ background: '#128C7E', color: 'white', border: 'none' }}
          onClick={() => {
            if (!customer?.phone) { alert('No phone number recorded for this customer.'); return; }
            let text = `Hello, here is your bill ${invoice} from ${shop.name}.\nBill Date: ${fmtDate(billDate)}\nThis Bill Amount: ${fmt(billTotal)}`;
            if (previousBalance > 0) text += `\nPrevious Due: ${fmt(previousBalance)}`;
            if (grandTotal > 0) {
              text += `\n\n📌 GRAND TOTAL OUTSTANDING: ${fmt(grandTotal)}`;
              text += `\nPlease arrange for the payment at your earliest convenience.`;
            } else {
              text += `\n\n✅ ACCOUNT FULLY SETTLED. Thank you!`;
            }
            const phoneStr = customer.phone.replace(/[^0-9+]/g, '');
            const finalPhone = phoneStr.length === 10 ? `91${phoneStr}` : phoneStr;
            const encoded = encodeURIComponent(text);
            const waUrl = `https://wa.me/${finalPhone}?text=${encoded}`;

            // In Electron: use shell.openExternal (works on Mac + Windows reliably)
            try {
              const ipcRenderer = window.require('electron').ipcRenderer;
              ipcRenderer.invoke('shell:openExternal', waUrl);
            } catch {
              // Browser / dev mode fallback
              window.open(waUrl, '_blank');
            }
          }}

        >
          💬 SEND WHATSAPP
        </button>
        <button className="btn btn-secondary btn-sm" onClick={() => navigate('/')}>HOME</button>
        {grandTotal > 0 && (
          <span style={{
            marginLeft: 'auto', fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700,
            padding: '4px 12px', background: 'var(--black)', color: 'var(--white)',
            borderRadius: 'var(--radius-sm)', letterSpacing: '0.5px',
          }}>
            GRAND TOTAL: {fmt(grandTotal)}
          </span>
        )}
      </div>

      {/* ── Printable Bill Area ── */}
      <div id="bill-print-area" ref={targetRef} style={{
        padding: '28px 28px 36px',
        maxWidth: 620,
        margin: '0 auto',
        background: 'var(--white)',
        fontFamily: 'var(--font-mono)',
      }}>

        {/* ── TOP ROW: Phone + Krishna ── */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
          <div style={{ fontSize: 11, color: 'var(--gray-500)', letterSpacing: '0.5px', paddingTop: 4 }}>
            Mob: {shop.phone}
          </div>
          <img src="./krishna.png" alt="" style={{ height: 56, width: 'auto', opacity: 0.85 }} />
        </div>

        {/* ── SHOP HEADER ── */}
        <div style={{ textAlign: 'center', borderTop: '2px solid var(--black)', borderBottom: '2px solid var(--black)', padding: '12px 0', marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
            <img src="./svl-logo.jpeg" alt="SVL Traders" style={{ height: 44, width: 'auto' }} />
          </div>
          <p style={{ fontSize: 13, marginTop: 2 }}>Prop: <strong>{shop.proprietor}</strong></p>
          <p style={{ fontSize: 12, letterSpacing: '1px', textTransform: 'uppercase', color: 'var(--gray-600)', marginTop: 2 }}>{shop.category}</p>
          {shop.address && <p style={{ fontSize: 11, color: 'var(--gray-600)', marginTop: 3 }}>{shop.address}</p>}
        </div>

        {/* ── INVOICE META ── */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10, fontSize: 12 }}>
          <span>Invoice: <strong>{invoice}</strong></span>
          <span><strong>{fmtDate(billDate)}</strong> {fmtTime(billDate)}</span>
        </div>

        {/* ── CUSTOMER + PREV BALANCE ── */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
          padding: '8px 12px', border: '1px solid var(--black)', borderRadius: 'var(--radius-sm)',
          marginBottom: 16, background: 'var(--gray-50)',
        }}>
          <div>
            <span style={{ fontSize: 10, letterSpacing: '1px', color: 'var(--gray-600)', textTransform: 'uppercase' }}>Customer</span>
            <p style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>{customer?.name}</p>
            {customer?.phone && <p style={{ fontSize: 11, color: 'var(--gray-600)' }}>{customer.phone}</p>}
          </div>
          {previousBalance > 0 && (
            <div style={{ textAlign: 'right' }}>
              <span style={{ fontSize: 10, letterSpacing: '1px', color: 'var(--gray-600)', textTransform: 'uppercase' }}>Previous Amount</span>
              <p style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>{fmt(previousBalance)}</p>
            </div>
          )}
        </div>

        {/* ── ITEMS TABLE ── */}
        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 0, border: '1px solid var(--black)' }}>
          <thead>
            <tr style={{ background: 'var(--gray-100)', borderBottom: '1.5px solid var(--black)' }}>
              {[
                { label: 'Flower / Item Name', align: 'left' },
                { label: 'Qty (kg)', align: 'right' },
                { label: 'Rate / kg (₹)', align: 'right' },
                { label: 'Amount (₹)', align: 'right' },
              ].map(h => (
                <th key={h.label} style={{
                  padding: '8px 12px', fontSize: 11, fontWeight: 700, letterSpacing: '0.4px',
                  textAlign: h.align, borderRight: '1px solid var(--gray-300)',
                }}>{h.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((item, i) => (
              <tr key={i} style={{ borderBottom: '1px solid var(--gray-200)' }}>
                <td style={tdStyle()}>{item.item_name}</td>
                <td style={tdStyle({ textAlign: 'right' })}>{Number(item.quantity).toFixed(2)}</td>
                <td style={tdStyle({ textAlign: 'right' })}>{Number(item.price).toFixed(2)}</td>
                <td style={tdR({ fontWeight: 600 })}>{Number(item.total_price).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* ── SUMMARY TABLE ── */}
        <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: 20, border: '1px solid var(--black)', borderTop: '1.5px solid var(--black)' }}>
          <tbody>
            {/* Subtotal row */}
            <tr style={{ borderBottom: '1px solid var(--gray-200)', background: 'var(--gray-50)' }}>
              <td style={tdStyle({ fontWeight: 700, width: '65%' })}>Sub Total</td>
              <td style={tdR()}>{subtotal.toFixed(2)}</td>
            </tr>

            {/* GST row */}
            <tr style={{ borderBottom: '1px solid var(--gray-200)' }}>
              <td style={tdStyle({ fontWeight: 700 })}>
                {gstRate > 0 ? `GST (${gstRate}%)` : 'GST'}
              </td>
              <td style={tdR({ color: gstRate > 0 ? 'inherit' : 'var(--gray-500)' })}>
                {gstRate > 0 ? gstAmount.toFixed(2) : 'EXEMPT'}
              </td>
            </tr>

            {/* Bill Total */}
            <tr style={{ borderBottom: '1px solid var(--gray-300)', background: 'var(--gray-50)' }}>
              <td style={tdStyle({ fontWeight: 700 })}>Bill Total</td>
              <td style={tdR({ fontWeight: 700 })}>{billTotal.toFixed(2)}</td>
            </tr>

            {/* Previous balance */}
            {previousBalance > 0 && (
              <tr style={{ borderBottom: '1px solid var(--gray-200)' }}>
                <td style={tdStyle({ fontWeight: 700 })}>Previous Balance</td>
                <td style={tdR()}>{previousBalance.toFixed(2)}</td>
              </tr>
            )}

            {/* Amount received */}
            <tr style={{ borderBottom: '1px solid var(--gray-300)' }}>
              <td style={tdStyle({ fontWeight: 700 })}>
                Amount Received {paymentType ? `(${paymentType})` : ''}
              </td>
              <td style={tdR({
                fontWeight: 700,
                color: paymentAmt > 0 ? 'var(--black)' : 'var(--gray-400)',
              })}>
                {paymentAmt > 0 ? paymentAmt.toFixed(2) : '—'}
              </td>
            </tr>

            {/* Balance Due */}
            <tr style={{ background: grandTotal > 0 ? 'var(--black)' : 'var(--gray-100)' }}>
              <td style={{
                padding: '10px 12px', fontSize: 13, fontWeight: 700, letterSpacing: '0.5px',
                borderRight: '1px solid var(--gray-300)',
                color: grandTotal > 0 ? 'var(--white)' : 'var(--black)',
              }}>
                {grandTotal > 0 ? 'GRAND TOTAL OUTSTANDING' : 'FULLY SETTLED'}
              </td>
              <td style={{
                padding: '10px 12px', fontSize: 16, fontWeight: 700, textAlign: 'right',
                color: grandTotal > 0 ? 'var(--white)' : 'var(--black)',
              }}>
                {grandTotal > 0 ? grandTotal.toFixed(2) : '✓ CLEARED'}
              </td>
            </tr>
          </tbody>
        </table>

        {/* ── SIGNATURE ── */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 28, borderTop: '1px dashed var(--gray-300)' }}>
          <div style={{ textAlign: 'center', minWidth: 130 }}>
            <div style={{ borderTop: '1px solid var(--black)', paddingTop: 6 }}>
              <p style={{ fontSize: 11, color: 'var(--gray-600)', letterSpacing: '0.5px' }}>Authorised Signature</p>
            </div>
          </div>
        </div>

        {/* ── FOOTER ── */}
        <div style={{ textAlign: 'center', marginTop: 20, paddingTop: 12, borderTop: '1px solid var(--gray-200)', position: 'relative' }}>
          <img src="./flowers.png" alt="" style={{
            height: 90, width: 'auto', opacity: 0.12,
            position: 'absolute', right: 0, bottom: 0, pointerEvents: 'none',
          }} />
          <p style={{ fontSize: 10, color: 'var(--gray-400)', letterSpacing: '1.5px' }}>THANK YOU FOR YOUR BUSINESS</p>
          <p style={{ fontSize: 10, color: 'var(--gray-400)', marginTop: 3, fontWeight: 700 }}>{shop.name} · {shop.phone}</p>
        </div>
      </div>

      {/* Print CSS */}
      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { margin: 0; }
          #bill-print-area { padding: 12px 16px; max-width: 100%; margin: 0; }
          
          /* Prevent cutting text boundaries */
          table, tr, td, th {
            page-break-inside: avoid;
          }
          
          /* Ensures the summary floats perfectly rather than splitting */
          table + table {
            page-break-inside: avoid;
          }
        }
        /* Hide number arrows in qty input */
        input[type=number]::-webkit-inner-spin-button,
        input[type=number]::-webkit-outer-spin-button { opacity: 1; }
      `}</style>
    </>
  );
}
