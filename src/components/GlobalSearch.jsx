import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { globalSearch } from '../db/db';

const fmt = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export default function GlobalSearch({ onClose }) {
  const navigate     = useNavigate();
  const inputRef     = useRef(null);
  const [query,   setQuery]   = useState('');
  const [results, setResults] = useState({ customers: [], bills: [], itemBills: [] });
  const [active,  setActive]  = useState(0); // keyboard-selected index across flattened list
  const [loading, setLoading] = useState(false);

  // Focus input on mount
  useEffect(() => { inputRef.current?.focus(); }, []);

  // Debounced search
  useEffect(() => {
    if (!query.trim()) { setResults({ customers: [], bills: [], itemBills: [] }); return; }
    setLoading(true);
    const t = setTimeout(async () => {
      const r = await globalSearch(query);
      setResults(r);
      setActive(0);
      setLoading(false);
    }, 180);
    return () => clearTimeout(t);
  }, [query]);

  // Flatten all results for keyboard nav
  const flat = [
    ...results.customers.map(c  => ({ type: 'CUSTOMER', data: c })),
    ...results.bills.map(b      => ({ type: 'BILL',     data: b })),
    ...results.itemBills.map(ib => ({ type: 'ITEM_BILL',data: ib })),
  ];

  const goTo = useCallback((item) => {
    if (!item) return;
    if (item.type === 'CUSTOMER')  navigate(`/customer/${item.data.id}`);
    if (item.type === 'BILL')      navigate(`/customer/${item.data.customer_id}`);
    if (item.type === 'ITEM_BILL') navigate(`/customer/${item.data.bill.customer_id}`);
    onClose();
  }, [navigate, onClose]);

  // Keyboard handler
  useEffect(() => {
    const handler = (e) => {
      if (e.key === 'Escape')    { onClose(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a + 1, flat.length - 1)); }
      if (e.key === 'ArrowUp')   { e.preventDefault(); setActive(a => Math.max(a - 1, 0)); }
      if (e.key === 'Enter'  )   { e.preventDefault(); goTo(flat[active]); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [flat, active, goTo, onClose]);

  const hasResults = flat.length > 0;
  const isEmpty    = query.trim() && !loading && !hasResults;

  // Index tracker across sections
  let idx = 0;
  const nextIdx = () => idx++;

  const rowStyle = (i) => ({
    padding: '10px 16px',
    cursor: 'pointer',
    background: active === i ? 'var(--gray-50)' : 'transparent',
    borderBottom: 'var(--border-light)',
    display: 'flex',
    alignItems: 'center',
    gap: 12,
    transition: 'background 0.1s',
  });

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 9999,
        background: 'rgba(0,0,0,0.55)',
        display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
        paddingTop: '10vh',
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: 'var(--white)',
          borderRadius: 'var(--radius)',
          boxShadow: '0 24px 64px rgba(0,0,0,0.35)',
          width: '100%', maxWidth: 600,
          overflow: 'hidden',
          margin: '0 16px',
          maxHeight: '70vh',
          display: 'flex',
          flexDirection: 'column',
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* ── Search Input ── */}
        <div style={{ display: 'flex', alignItems: 'center', padding: '4px 16px', borderBottom: 'var(--border)' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--gray-400)" strokeWidth="2.5" style={{ flexShrink: 0 }}>
            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            ref={inputRef}
            id="global-search-input"
            value={query}
            onChange={e => setQuery(e.target.value)}
            
            style={{
              flex: 1, border: 'none', outline: 'none',
              fontFamily: 'var(--font-body)', fontSize: 16,
              padding: '14px 12px', background: 'transparent',
              color: 'var(--black)',
            }}
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--gray-400)', fontSize: 18, padding: '0 4px', lineHeight: 1 }}
            >×</button>
          )}
          <kbd style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--gray-400)', border: 'var(--border)', borderRadius: 4, padding: '2px 6px', marginLeft: 8, whiteSpace: 'nowrap' }}>
            ESC
          </kbd>
        </div>

        {/* ── Results ── */}
        <div style={{ overflowY: 'auto', flex: 1 }}>

          {/* Empty state — no query */}
          {!query.trim() && (
            <div style={{ padding: '32px 16px', textAlign: 'center' }}>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-400)', marginBottom: 16 }}>
                SEARCH BY
              </p>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
              {['Customer name', 'Phone number', 'Receipt / Bill #', 'Item name (marigold…)'].map(h => (
                <span key={h} style={{ fontFamily: 'var(--font-mono)', fontSize: 11, padding: '5px 12px', border: 'var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--gray-500)' }}>{h}</span>
              ))}

              </div>
            </div>
          )}

          {/* Loading */}
          {loading && (
            <div style={{ padding: '20px 16px', textAlign: 'center', fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-400)' }}>
              SEARCHING…
            </div>
          )}

          {/* No results */}
          {isEmpty && (
            <div style={{ padding: '32px 16px', textAlign: 'center' }}>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: 13, color: 'var(--gray-400)' }}>No results for "{query}"</p>
            </div>
          )}

          {/* ── CUSTOMERS ── */}
          {results.customers.length > 0 && (
            <>
              <div style={{ padding: '8px 16px', background: 'var(--gray-50)', borderBottom: 'var(--border-light)' }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-500)' }}>
                  CUSTOMERS
                </span>
              </div>
              {results.customers.map(c => {
                const i = nextIdx();
                const initials = c.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
                return (
                  <div
                    key={`c-${c.id}`}
                    id={`search-result-customer-${c.id}`}
                    style={rowStyle(i)}
                    onClick={() => goTo({ type: 'CUSTOMER', data: c })}
                    onMouseEnter={() => setActive(i)}
                  >
                    <div style={{ width: 36, height: 36, borderRadius: 'var(--radius-sm)', background: 'var(--black)', color: 'var(--white)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, flexShrink: 0 }}>
                      {initials}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontWeight: 600, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</p>
                      {c.phone && <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>{c.phone}</p>}
                    </div>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-400)', flexShrink: 0 }}>→ VIEW</span>
                  </div>
                );
              })}
            </>
          )}

          {/* ── BILLS ── */}
          {results.bills.length > 0 && (
            <>
              <div style={{ padding: '8px 16px', background: 'var(--gray-50)', borderBottom: 'var(--border-light)' }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-500)' }}>
                  BILLS
                </span>
              </div>
              {results.bills.map(b => {
                const i = nextIdx();
                return (
                  <div
                    key={`b-${b.id}`}
                    id={`search-result-bill-${b.id}`}
                    style={rowStyle(i)}
                    onClick={() => goTo({ type: 'BILL', data: b })}
                    onMouseEnter={() => setActive(i)}
                  >
                    <div style={{ width: 36, height: 36, borderRadius: 'var(--radius-sm)', border: 'var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, flexShrink: 0, color: 'var(--gray-600)' }}>
                      #{b.id}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontWeight: 600, fontSize: 14 }}>Bill #{b.id} — {b.customer?.name || '—'}</p>
                      <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>
                        {fmtDate(b.created_at)} · {fmt(b.total_amount)}
                      </p>
                    </div>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-400)', flexShrink: 0 }}>→ HISTORY</span>
                  </div>
                );
              })}
            </>
          )}

          {/* ── ITEM MATCHES ── */}
          {results.itemBills.length > 0 && (
            <>
              <div style={{ padding: '8px 16px', background: 'var(--gray-50)', borderBottom: 'var(--border-light)' }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-500)' }}>
                  ITEM MATCHES
                </span>
              </div>
              {results.itemBills.map(({ bill, customer, items }) => {
                const i = nextIdx();
                return (
                  <div
                    key={`ib-${bill.id}`}
                    id={`search-result-item-bill-${bill.id}`}
                    style={rowStyle(i)}
                    onClick={() => goTo({ type: 'ITEM_BILL', data: { bill, customer } })}
                    onMouseEnter={() => setActive(i)}
                  >
                    <div style={{ width: 36, height: 36, borderRadius: 'var(--radius-sm)', background: 'var(--gray-100)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16, flexShrink: 0 }}>
                      🌸
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p style={{ fontWeight: 600, fontSize: 14 }}>{items.map(it => it.item_name).join(', ')}</p>
                      <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-500)', marginTop: 2 }}>
                        Bill #{bill.id} · {customer?.name || '—'} · {fmtDate(bill.created_at)}
                      </p>
                    </div>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-400)', flexShrink: 0 }}>→ HISTORY</span>
                  </div>
                );
              })}
            </>
          )}

          {/* Bottom hint */}
          {hasResults && (
            <div style={{ padding: '8px 16px', background: 'var(--gray-50)', borderTop: 'var(--border-light)', display: 'flex', gap: 16 }}>
              {[['↑↓', 'Navigate'], ['↵', 'Open'], ['Esc', 'Close']].map(([key, label]) => (
                <span key={key} style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--gray-400)', display: 'flex', alignItems: 'center', gap: 5 }}>
                  <kbd style={{ border: 'var(--border)', borderRadius: 3, padding: '1px 5px', background: 'var(--white)' }}>{key}</kbd>
                  {label}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
