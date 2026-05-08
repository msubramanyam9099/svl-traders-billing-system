import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getPaymentById, getCustomerById, getBalance } from '../db/db';
import {
  SHOP_NAME, SHOP_ADDRESS, SHOP_PHONE, SHOP_PROPRIETOR, SHOP_CATEGORY,
} from '../constants/config';
import { getShopConfig } from '../utils/configService';

function receiptNo(payId, dateStr) {
  const d   = new Date(dateStr);
  const day = String(d.getDate()).padStart(2, '0');
  const mon = d.toLocaleString('en', { month: 'short' }).toUpperCase();
  const yr  = String(d.getFullYear()).slice(2);
  return `RCP-${day}${mon}${yr}#${String(payId).padStart(4, '0')}`;
}

export default function PaymentReceipt() {
  const { paymentId } = useParams();
  const navigate      = useNavigate();
  const shop          = getShopConfig();

  const [payment,  setPayment]  = useState(null);
  const [customer, setCustomer] = useState(null);
  const [balance,  setBalance]  = useState(0);
  const [loading,  setLoading]  = useState(true);

  useEffect(() => {
    getPaymentById(Number(paymentId)).then(async p => {
      if (!p) { navigate('/'); return; }
      const [c, bal] = await Promise.all([
        getCustomerById(p.customer_id),
        getBalance(p.customer_id),
      ]);
      setPayment(p);
      setCustomer(c);
      setBalance(bal);
      setLoading(false);
    });
  }, [paymentId, navigate]);

  const fmt     = (n)   => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  if (loading) return <div className="empty-state"><p className="empty-title">LOADING...</p></div>;

  const rDate   = payment?.created_at ?? new Date().toISOString();
  const receipt = receiptNo(payment?.id ?? paymentId, rDate);
  const paid    = Number(payment?.amount_paid || 0);
  const pType   = payment?.payment_type || '';

  return (
    <>
      {/* ── Action Bar (hidden on print) ── */}
      <div className="no-print" style={{
        padding: '10px 20px', display: 'flex', gap: 10, alignItems: 'center',
        borderBottom: 'var(--border)', background: 'var(--white)',
        position: 'sticky', top: 52, zIndex: 50,
      }}>
        <button className="btn btn-ghost btn-sm" onClick={() => navigate(-1)}>← BACK</button>
        <button id="print-receipt-btn" className="btn btn-primary btn-sm" onClick={() => window.print()}>
          ⎙ PRINT RECEIPT
        </button>
        <button className="btn btn-secondary btn-sm" onClick={() => navigate('/')}>HOME</button>
        {balance > 0 && (
          <span style={{
            marginLeft: 'auto', fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700,
            padding: '4px 12px', background: 'var(--black)', color: 'var(--white)',
            borderRadius: 'var(--radius-sm)', letterSpacing: '0.5px',
          }}>
            REMAINING DUE: {fmt(balance)}
          </span>
        )}
      </div>

      {/* ── Printable Receipt ── */}
      <div id="receipt-print-area" style={{
        padding: '28px 28px 36px',
        maxWidth: 480,
        margin: '0 auto',
        background: 'var(--white)',
        fontFamily: 'var(--font-mono)',
      }}>
        {/* Shop Header */}
        <div style={{ textAlign: 'center', borderBottom: '2px solid var(--black)', paddingBottom: 12, marginBottom: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 6 }}>
            <img src="./svl-logo.jpeg" alt="SVL Traders" style={{ height: 38, width: 'auto' }} />
          </div>
          <p style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.5px' }}>Prop: {shop.proprietor}</p>
          <p style={{ fontSize: 11, color: 'var(--gray-600)', marginTop: 2, textTransform: 'uppercase', letterSpacing: '1px' }}>{shop.category}</p>
          <p style={{ fontSize: 11, color: 'var(--gray-600)', marginTop: 2 }}>{shop.address}</p>
          <p style={{ fontSize: 11, color: 'var(--gray-600)', marginTop: 1 }}>Mob: {shop.phone}</p>
        </div>

        {/* Title */}
        <div style={{ textAlign: 'center', marginBottom: 16 }}>
          <p style={{ fontSize: 16, fontWeight: 700, letterSpacing: '3px', textTransform: 'uppercase' }}>
            PAYMENT RECEIPT
          </p>
        </div>

        {/* Receipt Meta */}
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14, fontSize: 12 }}>
          <span>Receipt: <strong>{receipt}</strong></span>
          <span>{fmtDate(rDate)}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16, fontSize: 11, color: 'var(--gray-500)' }}>
          <span>Time: {fmtTime(rDate)}</span>
        </div>

        {/* Customer */}
        <div style={{
          padding: '10px 14px',
          border: '1px solid var(--black)',
          borderRadius: 'var(--radius-sm)',
          marginBottom: 20,
          background: 'var(--gray-50)',
        }}>
          <p style={{ fontSize: 10, letterSpacing: '1px', color: 'var(--gray-500)', textTransform: 'uppercase' }}>Received From</p>
          <p style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>{customer?.name}</p>
          {customer?.phone && <p style={{ fontSize: 12, color: 'var(--gray-600)', marginTop: 2 }}>{customer.phone}</p>}
        </div>

        {/* Big Amount Box */}
        <div style={{
          background: 'var(--black)', color: 'var(--white)',
          textAlign: 'center', padding: '20px 24px',
          borderRadius: 'var(--radius)', marginBottom: 16,
        }}>
          <p style={{ fontSize: 10, letterSpacing: '2px', color: 'rgba(255,255,255,0.55)', marginBottom: 6 }}>
            AMOUNT RECEIVED
          </p>
          <p style={{ fontSize: 36, fontWeight: 700, letterSpacing: '1px' }}>{fmt(paid)}</p>
          <p style={{ fontSize: 13, marginTop: 6, color: 'rgba(255,255,255,0.7)', letterSpacing: '1.5px' }}>
            VIA {pType}
          </p>
        </div>

        {/* Remaining Balance */}
        <div style={{ padding: '12px 14px', border: '1px solid var(--gray-300)', borderRadius: 'var(--radius-sm)', marginBottom: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.5px' }}>
              {balance > 0 ? 'REMAINING BALANCE DUE' : 'ACCOUNT CLEAR'}
            </span>
            <span style={{ fontSize: 16, fontWeight: 700, color: balance > 0 ? 'var(--black)' : 'var(--gray-400)' }}>
              {balance > 0 ? fmt(balance) : '✓ ZERO'}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div style={{ textAlign: 'center', borderTop: '1px dashed var(--gray-300)', paddingTop: 14 }}>
          <p style={{ fontSize: 10, color: 'var(--gray-400)', letterSpacing: '1.5px' }}>THANK YOU FOR YOUR PAYMENT</p>
          <p style={{ fontSize: 10, color: 'var(--gray-400)', marginTop: 3, fontWeight: 700 }}>{shop.name}</p>
        </div>
      </div>

      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { margin: 0; }
          #receipt-print-area { padding: 12px 16px; max-width: 100%; margin: 0; }
        }
      `}</style>
    </>
  );
}
