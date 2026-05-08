import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSalesReport, getOutstandingReport } from '../db/db';
import { getShopConfig } from '../utils/configService';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const fmt     = (n)   => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtTime = (iso) => new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

// Returns { from: Date (start of day), to: Date (end of day) } for preset keys
function getPresetRange(preset) {
  const now   = new Date();
  const sod   = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
  const eod   = (d) => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; };

  if (preset === 'TODAY') {
    return { from: sod(now), to: eod(now) };
  }
  if (preset === 'YESTERDAY') {
    const y = new Date(now); y.setDate(y.getDate() - 1);
    return { from: sod(y), to: eod(y) };
  }
  if (preset === 'WEEK') {
    const w = new Date(now); w.setDate(w.getDate() - 6);
    return { from: sod(w), to: eod(now) };
  }
  if (preset === 'MONTH') {
    const m = new Date(now); m.setDate(m.getDate() - 29);
    return { from: sod(m), to: eod(now) };
  }
  return null;
}

// ─── Stat Card ────────────────────────────────────────────────────────────────
function StatCard({ label, value, sub, accent }) {
  return (
    <div style={{
      background: accent ? 'var(--black)' : 'var(--white)',
      color: accent ? 'var(--white)' : 'var(--black)',
      border: accent ? 'none' : 'var(--border)',
      borderRadius: 'var(--radius)',
      padding: '18px 20px',
    }}>
      <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1.2px', opacity: 0.6, marginBottom: 8 }}>
        {label}
      </p>
      <p style={{ fontFamily: 'var(--font-mono)', fontSize: 22, fontWeight: 700, letterSpacing: '0.5px' }}>{value}</p>
      {sub && <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, opacity: 0.55, marginTop: 4 }}>{sub}</p>}
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────
export default function Reports() {
  const navigate = useNavigate();
  const shop = getShopConfig();
  const [tab, setTab] = useState('SALES'); // SALES | OUTSTANDING

  // ── Sales state ──
  const [preset,   setPreset]   = useState('TODAY');
  const [fromStr,  setFromStr]  = useState('');   // yyyy-mm-dd for custom
  const [toStr,    setToStr]    = useState('');
  const [sales,    setSales]    = useState(null);
  const [loadingS, setLoadingS] = useState(false);

  // ── Outstanding state ──
  const [outstanding, setOutstanding] = useState(null);
  const [loadingO,    setLoadingO]    = useState(false);

  // ── Load Sales ──
  const loadSales = useCallback(async () => {
    setLoadingS(true);
    let from, to;
    if (preset === 'CUSTOM') {
      if (!fromStr || !toStr) { setLoadingS(false); return; }
      from = new Date(fromStr + 'T00:00:00');
      to   = new Date(toStr   + 'T23:59:59');
    } else {
      const range = getPresetRange(preset);
      from = range.from;
      to   = range.to;
    }
    const data = await getSalesReport(from, to);
    setSales(data);
    setLoadingS(false);
  }, [preset, fromStr, toStr]);

  // ── Load Outstanding ──
  const loadOutstanding = useCallback(async () => {
    setLoadingO(true);
    const data = await getOutstandingReport();
    setOutstanding(data);
    setLoadingO(false);
  }, []);

  useEffect(() => {
    if (tab === 'SALES') loadSales();
    else loadOutstanding();
  }, [tab, loadSales, loadOutstanding]);

  // ─── Print & Export helpers ────────────────────────────────────────────────
  const printPage = () => window.print();

  const exportOutstandingCSV = async () => {
    if (!outstanding || !outstanding.customers) return;

    const headers = 'Customer Name,Phone,Last Transaction Date,Outstanding Balance\n';
    const rows = outstanding.customers.map(c => {
      const name    = `"${c.name.replace(/"/g, '""')}"`;
      const phone   = c.phone ? `"${c.phone}"` : '""';
      const lastTx  = c.lastDate ? `"${fmtDate(c.lastDate)}"` : '""';
      const bal     = c.balance;
      return `${name},${phone},${lastTx},${bal}`;
    }).join('\n');

    const content     = headers + rows;
    const defaultName = `Outstanding_Dues_${new Date().toISOString().split('T')[0]}.csv`;

    // In Electron: use native Save dialog via IPC
    try {
      const ipcRenderer = window.require('electron').ipcRenderer;
      const result = await ipcRenderer.invoke('dialog:saveCSV', { defaultName, content });
      if (result.success) alert(`✓ File saved to: ${result.filePath}`);
      return;
    } catch { /* not in Electron, fall through to browser download */ }

    // Browser / dev mode fallback
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = defaultName;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };


  // ─── Tab styles ────────────────────────────────────────────────────────────
  const tabStyle = (active) => ({
    flex: 1, padding: '12px', border: 'none', borderBottom: active ? '2px solid var(--black)' : '2px solid transparent',
    background: 'none', fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700,
    letterSpacing: '1px', cursor: 'pointer', color: active ? 'var(--black)' : 'var(--gray-400)',
    transition: 'all 0.15s',
  });

  // ─── Preset label ──────────────────────────────────────────────────────────
  const presetLabel = () => {
    if (preset === 'TODAY')     return 'Today — ' + new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
    if (preset === 'YESTERDAY') { const y = new Date(); y.setDate(y.getDate()-1); return 'Yesterday — ' + y.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' }); }
    if (preset === 'WEEK')      return 'Last 7 days';
    if (preset === 'MONTH')     return 'Last 30 days';
    if (fromStr && toStr)       return `${fmtDate(fromStr + 'T00:00')} — ${fmtDate(toStr + 'T00:00')}`;
    return 'Custom range';
  };

  return (
    <>
      {/* ── Header ── */}
      <div className="page-header no-print" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div>
          <p className="page-title">REPORTS</p>
          <p className="page-subtitle">Sales analysis & outstanding dues</p>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
          {tab === 'OUTSTANDING' && (
            <button
              id="export-csv-btn"
              className="btn btn-primary"
              style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.5px' }}
              onClick={exportOutstandingCSV}
            >
              ⬇ EXPORT CSV
            </button>
          )}
          <button
            id="print-report-btn"
            className="btn btn-secondary"
            style={{ fontFamily: 'var(--font-mono)', fontSize: 11, letterSpacing: '0.5px' }}
            onClick={printPage}
          >
            ⎙ PRINT
          </button>
        </div>
      </div>

      {/* ── Tabs ── */}
      <div className="no-print" style={{ display: 'flex', borderBottom: 'var(--border)', marginBottom: 20 }}>
        <button id="tab-sales"       style={tabStyle(tab === 'SALES')}       onClick={() => setTab('SALES')}>📊  SALES REPORT</button>
        <button id="tab-outstanding" style={tabStyle(tab === 'OUTSTANDING')} onClick={() => setTab('OUTSTANDING')}>📋  OUTSTANDING DUES</button>
      </div>

      {/* ══════════════════════════════════════════════════════════ SALES TAB */}
      {tab === 'SALES' && (
        <div>
          {/* Date filter bar */}
          <div className="card no-print" style={{ padding: '14px 16px', marginBottom: 20, display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            {['TODAY', 'YESTERDAY', 'WEEK', 'MONTH', 'CUSTOM'].map(p => (
              <button
                key={p}
                id={`preset-${p}`}
                onClick={() => { setPreset(p); }}
                style={{
                  padding: '7px 16px', border: 'var(--border)', borderRadius: 'var(--radius-sm)',
                  background: preset === p ? 'var(--black)' : 'var(--white)',
                  color: preset === p ? 'var(--white)' : 'var(--black)',
                  fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.5px', cursor: 'pointer',
                  transition: 'all 0.15s',
                }}
              >{p === 'WEEK' ? 'THIS WEEK' : p === 'MONTH' ? 'THIS MONTH' : p}</button>
            ))}
            {preset === 'CUSTOM' && (
              <>
                <input
                  id="report-from-date"
                  type="date"
                  className="field field-mono"
                  value={fromStr}
                  onChange={e => setFromStr(e.target.value)}
                  style={{ width: 150, padding: '6px 10px' }}
                />
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-400)' }}>TO</span>
                <input
                  id="report-to-date"
                  type="date"
                  className="field field-mono"
                  value={toStr}
                  onChange={e => setToStr(e.target.value)}
                  style={{ width: 150, padding: '6px 10px' }}
                />
                <button
                  id="apply-custom-range"
                  className="btn btn-primary btn-sm"
                  onClick={loadSales}
                  disabled={!fromStr || !toStr}
                >APPLY</button>
              </>
            )}
          </div>

          {/* Print header (only visible on print) */}
          <div className="print-only" style={{ marginBottom: 20, textAlign: 'center', borderBottom: '2px solid var(--black)', paddingBottom: 12 }}>
            <p style={{ fontSize: 16, fontWeight: 700, letterSpacing: '1px' }}>{shop.name} — SALES REPORT</p>
            <p style={{ fontSize: 12, color: 'var(--gray-600)', marginTop: 3 }}>{shop.address} · {shop.phone}</p>
            <p style={{ fontSize: 13, fontWeight: 700, marginTop: 8 }}>{presetLabel()}</p>
            <p style={{ fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>Printed: {new Date().toLocaleString('en-IN')}</p>
          </div>

          {loadingS ? (
            <div className="empty-state"><p className="empty-title">LOADING...</p></div>
          ) : !sales ? (
            <div className="empty-state"><p className="empty-title">SELECT DATE RANGE</p></div>
          ) : (
            <>
              {/* Report label */}
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-500)', marginBottom: 14 }} className="no-print">
                {presetLabel().toUpperCase()}
              </p>

              {/* Stat cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 24 }}>
                <StatCard
                  label="TOTAL BILLED"
                  value={fmt(sales.totalBilled)}
                  sub={`${sales.billCount} bill${sales.billCount !== 1 ? 's' : ''} · ${sales.uniqueCustomers} customer${sales.uniqueCustomers !== 1 ? 's' : ''}`}
                  accent
                />
                <StatCard
                  label="TOTAL COLLECTED"
                  value={fmt(sales.totalCollected)}
                  sub={`CASH ${fmt(sales.cashCollected)} · UPI ${fmt(sales.upiCollected)}`}
                />
                <StatCard
                  label="CREDIT GIVEN (PENDING)"
                  value={fmt(Math.max(0, sales.creditGiven))}
                  sub="Amount billed but not yet collected"
                />
                <StatCard
                  label="PAYMENTS RECEIVED"
                  value={sales.paymentCount}
                  sub={`${sales.billCount} billed · ${sales.uniqueCustomers} customers`}
                />
              </div>

              {/* Cash/UPI breakdown bar */}
              {sales.totalCollected > 0 && (
                <div className="card" style={{ padding: '16px 20px', marginBottom: 20 }}>
                  <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-400)', marginBottom: 12 }}>
                    COLLECTION BREAKDOWN
                  </p>
                  <div style={{ display: 'flex', gap: 24, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 12, height: 12, borderRadius: 3, background: 'var(--black)' }} />
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700 }}>CASH: {fmt(sales.cashCollected)}</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-400)' }}>
                        ({sales.totalCollected > 0 ? Math.round(sales.cashCollected / sales.totalCollected * 100) : 0}%)
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ width: 12, height: 12, borderRadius: 3, background: 'var(--gray-400)' }} />
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700 }}>UPI: {fmt(sales.upiCollected)}</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-400)' }}>
                        ({sales.totalCollected > 0 ? Math.round(sales.upiCollected / sales.totalCollected * 100) : 0}%)
                      </span>
                    </div>
                  </div>
                  {/* Visual bar */}
                  {sales.cashCollected > 0 || sales.upiCollected > 0 ? (
                    <div style={{ display: 'flex', height: 8, borderRadius: 4, overflow: 'hidden', marginTop: 12, background: 'var(--gray-200)' }}>
                      <div style={{ width: `${sales.totalCollected > 0 ? sales.cashCollected / sales.totalCollected * 100 : 0}%`, background: 'var(--black)', transition: 'width 0.4s ease' }} />
                      <div style={{ flex: 1, background: 'var(--gray-400)' }} />
                    </div>
                  ) : null}
                </div>
              )}

              {/* Bills in period */}
              {sales.bills.length > 0 ? (
                <div className="card" style={{ overflow: 'hidden' }}>
                  <div style={{ padding: '12px 16px', borderBottom: 'var(--border-light)', background: 'var(--gray-50)' }}>
                    <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-600)' }}>
                      BILLS IN THIS PERIOD
                    </p>
                  </div>
                  {/* Table header */}
                  <div style={{ display: 'grid', gridTemplateColumns: '60px 1fr 140px 120px 100px', gap: 8, padding: '8px 16px', background: 'var(--gray-50)', borderBottom: 'var(--border-light)' }}>
                    {['BILL #', 'CUSTOMER', 'DATE', 'TIME', 'AMOUNT'].map((h, i) => (
                      <span key={h} style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.8px', color: 'var(--gray-400)', textAlign: i === 4 ? 'right' : 'left' }}>{h}</span>
                    ))}
                  </div>
                  {sales.bills.map(b => (
                    <div
                      key={b.id}
                      style={{ display: 'grid', gridTemplateColumns: '60px 1fr 140px 120px 100px', gap: 8, padding: '10px 16px', borderBottom: 'var(--border-light)', cursor: 'pointer', alignItems: 'center' }}
                      onClick={() => navigate(`/customer/${b.customer_id}`)}
                      className="no-print"
                    >
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-500)' }}>#{b.id}</span>
                      <span style={{ fontSize: 14, fontWeight: 500 }}>{b.customer_name}</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-600)' }}>{fmtDate(b.created_at)}</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)' }}>{fmtTime(b.created_at)}</span>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, textAlign: 'right' }}>{fmt(b.total_amount)}</span>
                    </div>
                  ))}
                  {/* Print-only bill rows */}
                  {sales.bills.map(b => (
                    <div key={`p-${b.id}`} className="print-only" style={{ display: 'grid', gridTemplateColumns: '60px 1fr 140px 120px 100px', gap: 8, padding: '8px 16px', borderBottom: '1px solid #eee', alignItems: 'center' }}>
                      <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#666' }}>#{b.id}</span>
                      <span style={{ fontSize: 12 }}>{b.customer_name}</span>
                      <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#666' }}>{fmtDate(b.created_at)}</span>
                      <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#999' }}>{fmtTime(b.created_at)}</span>
                      <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 700, textAlign: 'right' }}>₹{Number(b.total_amount).toFixed(2)}</span>
                    </div>
                  ))}
                  {/* Total row */}
                  <div style={{ display: 'grid', gridTemplateColumns: '60px 1fr 140px 120px 100px', gap: 8, padding: '10px 16px', background: 'var(--gray-50)', borderTop: '2px solid var(--black)' }}>
                    <span />
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.5px' }}>TOTAL ({sales.billCount} BILLS)</span>
                    <span /><span />
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 14, fontWeight: 700, textAlign: 'right' }}>{fmt(sales.totalBilled)}</span>
                  </div>
                </div>
              ) : (
                <div className="empty-state" style={{ padding: '40px 0' }}>
                  <p className="empty-title">NO BILLS</p>
                  <p className="empty-subtitle">No bills recorded in this period</p>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════ OUTSTANDING TAB */}
      {tab === 'OUTSTANDING' && (
        <div>
          {/* Print header (only visible on print) */}
          <div className="print-only" style={{ marginBottom: 20, textAlign: 'center', borderBottom: '2px solid black', paddingBottom: 12 }}>
            <p style={{ fontSize: 16, fontWeight: 700, letterSpacing: '1px' }}>{shop.name} — OUTSTANDING DUES REPORT</p>
            <p style={{ fontSize: 12, color: '#666', marginTop: 3 }}>{shop.address} · {shop.phone}</p>
            <p style={{ fontSize: 12, color: '#666', marginTop: 2 }}>Printed: {new Date().toLocaleString('en-IN')}</p>
          </div>

          {loadingO ? (
            <div className="empty-state"><p className="empty-title">LOADING...</p></div>
          ) : !outstanding ? null : outstanding.customers.length === 0 ? (
            <div className="empty-state">
              <p className="empty-title">ALL CLEAR</p>
              <p className="empty-subtitle">No outstanding dues — all accounts are settled</p>
            </div>
          ) : (
            <>
              {/* Summary cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 24 }}>
                <StatCard label="TOTAL OUTSTANDING" value={fmt(outstanding.total)} accent />
                <StatCard label="CUSTOMERS WITH DUES" value={outstanding.customers.length} sub="Pending payment" />
                <StatCard label="AVERAGE DUE" value={fmt(outstanding.total / outstanding.customers.length)} sub="Per customer" />
              </div>

              {/* Customer list */}
              <div className="card" style={{ overflow: 'hidden' }}>
                <div style={{ padding: '12px 16px', borderBottom: 'var(--border-light)', background: 'var(--gray-50)' }}>
                  <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-600)' }}>
                    CUSTOMER OUTSTANDING LIST — SORTED BY HIGHEST DUE
                  </p>
                </div>
                {/* Column headers */}
                <div style={{ display: 'grid', gridTemplateColumns: '32px 1fr 140px 160px 120px', gap: 8, padding: '8px 16px', background: 'var(--gray-50)', borderBottom: 'var(--border-light)' }}>
                  {['#', 'CUSTOMER', 'PHONE', 'LAST TRANSACTION', 'OUTSTANDING'].map((h, i) => (
                    <span key={h} style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.8px', color: 'var(--gray-400)', textAlign: i === 4 ? 'right' : 'left' }}>{h}</span>
                  ))}
                </div>
                {outstanding.customers.map((c, idx) => (
                  <div
                    key={c.id}
                    style={{ display: 'grid', gridTemplateColumns: '32px 1fr 140px 160px 120px', gap: 8, padding: '12px 16px', borderBottom: 'var(--border-light)', cursor: 'pointer', alignItems: 'center', transition: 'background 0.1s' }}
                    onClick={() => navigate(`/customer/${c.id}`)}
                    onMouseOver={e => e.currentTarget.style.background = 'var(--gray-50)'}
                    onMouseOut={e => e.currentTarget.style.background = 'transparent'}
                    className="no-print"
                  >
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-400)', fontWeight: 700 }}>{idx + 1}</span>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{c.name}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--gray-500)' }}>{c.phone || '—'}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-400)' }}>
                      {c.lastDate ? fmtDate(c.lastDate) : '—'}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 14, fontWeight: 700, textAlign: 'right', color: c.balance > 1000 ? '#c53030' : 'var(--black)' }}>
                      {fmt(c.balance)}
                    </span>
                  </div>
                ))}
                {/* Print-only rows */}
                {outstanding.customers.map((c, idx) => (
                  <div key={`po-${c.id}`} className="print-only" style={{ display: 'grid', gridTemplateColumns: '32px 1fr 140px 160px 120px', gap: 8, padding: '8px 16px', borderBottom: '1px solid #eee', alignItems: 'center' }}>
                    <span style={{ fontFamily: 'monospace', fontSize: 11 }}>{idx + 1}</span>
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{c.name}</span>
                    <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#666' }}>{c.phone || '—'}</span>
                    <span style={{ fontFamily: 'monospace', fontSize: 11, color: '#999' }}>{c.lastDate ? fmtDate(c.lastDate) : '—'}</span>
                    <span style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 700, textAlign: 'right' }}>₹{Number(c.balance).toFixed(2)}</span>
                  </div>
                ))}
                {/* Total row */}
                <div style={{ display: 'grid', gridTemplateColumns: '32px 1fr 140px 160px 120px', gap: 8, padding: '12px 16px', background: 'var(--gray-50)', borderTop: '2px solid var(--black)' }}>
                  <span /><span />
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '0.5px', gridColumn: 'span 2' }}>
                    TOTAL ({outstanding.customers.length} CUSTOMERS)
                  </span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 16, fontWeight: 700, textAlign: 'right' }}>{fmt(outstanding.total)}</span>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Print styles */}
      <style>{`
        @media print {
          .no-print { display: none !important; }
          .print-only { display: grid !important; }
          body { margin: 0; font-family: sans-serif; }
        }
        @media screen {
          .print-only { display: none !important; }
        }
      `}</style>
    </>
  );
}
