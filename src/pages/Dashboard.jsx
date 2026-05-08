import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { getAllCustomersWithBalance, getTotalOutstanding, searchCustomers, createCustomer } from '../db/db';
import { getBackupStaleness, formatLastBackup, autoBackup } from '../utils/backupService';

export default function Dashboard() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [customers, setCustomers] = useState([]);
  const [totalOutstanding, setTotalOutstanding] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading]           = useState(true);
  const [showCreate, setShowCreate]     = useState(false);
  const [filter, setFilter]             = useState('ALL');
  const [backupStaleness, setBackupStaleness] = useState(getBackupStaleness());
  const [lastBackupFmt, setLastBackupFmt]     = useState(formatLastBackup());

  const load = useCallback(async () => {
    const [all, outstanding] = await Promise.all([
      getAllCustomersWithBalance(),
      getTotalOutstanding(),
    ]);
    setCustomers(all);
    setTotalCount(all.length);
    setTotalOutstanding(outstanding);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  // Refresh backup staleness indicator every minute
  useEffect(() => {
    const t = setInterval(() => {
      setBackupStaleness(getBackupStaleness());
      setLastBackupFmt(formatLastBackup());
    }, 60_000);
    return () => clearInterval(t);
  }, []);

  // Live search
  const [searchResults, setSearchResults] = useState(null);
  useEffect(() => {
    if (!query.trim()) { setSearchResults(null); return; }
    searchCustomers(query).then(res => {
      // attach balances
      setSearchResults(res.map(r => {
        const found = customers.find(c => c.id === r.id);
        return { ...r, balance: found ? found.balance : 0 };
      }));
    });
  }, [query, customers]);

  const displayed = searchResults ?? customers;
  const filtered = filter === 'DUES' ? displayed.filter(c => c.balance > 0)
    : filter === 'CLEAR' ? displayed.filter(c => c.balance <= 0)
    : displayed;

  const fmt = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const timeAgo = (iso) => {
    if (!iso) return null;
    const diff = Math.floor((Date.now() - new Date(iso)) / 1000);
    if (diff < 60)   return 'just now';
    if (diff < 3600) return `${Math.floor(diff/60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff/3600)}h ago`;
    if (diff < 86400*7) return `${Math.floor(diff/86400)}d ago`;
    return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  };

  return (
    <>
      {/* ── Backup Warning Banner (Layer 3) ── */}
      {(backupStaleness === 'STALE' || backupStaleness === 'NEVER') && (
        <div
          onClick={() => navigate('/settings')}
          style={{
            display: 'flex', alignItems: 'center', gap: 10,
            padding: '10px 16px',
            background: backupStaleness === 'NEVER' ? '#fffbec' : '#fff5f5',
            borderBottom: `2px solid ${backupStaleness === 'NEVER' ? '#f6ad55' : '#fc8181'}`,
            cursor: 'pointer',
          }}
        >
          <span style={{ fontSize: 16 }}>{backupStaleness === 'NEVER' ? '⚠️' : '🔴'}</span>
          <div style={{ flex: 1 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: backupStaleness === 'NEVER' ? '#744210' : '#742a2a', letterSpacing: '0.5px' }}>
              {backupStaleness === 'NEVER' ? 'NO BACKUP YET' : 'BACKUP OVERDUE'}
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: backupStaleness === 'NEVER' ? '#92400e' : '#c53030', marginLeft: 8 }}>
              {backupStaleness === 'NEVER' ? 'Your data has never been backed up.' : `Last backup: ${lastBackupFmt}.`}
            </span>
          </div>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, color: backupStaleness === 'NEVER' ? '#92400e' : '#c53030', letterSpacing: '0.5px', textDecoration: 'underline' }}>
            BACK UP NOW →
          </span>
        </div>
      )}

      {/* Summary Strip */}
      <div style={{
        display: 'grid', gridTemplateColumns: '1fr 1fr',
        borderBottom: 'var(--border)',
      }}>
        <div style={{ padding: '18px 16px', borderRight: 'var(--border)' }}>
          <p className="section-label" style={{ padding: 0, marginBottom: 4 }}>TOTAL DUE</p>
          <p className="amount amount-lg" style={{ fontSize: 22 }}>{fmt(totalOutstanding)}</p>
        </div>
        <div style={{ padding: '18px 16px' }}>
          <p className="section-label" style={{ padding: 0, marginBottom: 4 }}>CUSTOMERS</p>
          <p className="amount amount-lg" style={{ fontSize: 22 }}>{totalCount}</p>
        </div>
      </div>

      {/* Primary Action */}
      <div style={{ padding: '16px 16px 4px 16px', borderBottom: 'none' }}>
        <button
          id="add-customer-btn-top"
          className="btn btn-secondary btn-full"
          onClick={() => setShowCreate(true)}
        >
          + ADD NEW CUSTOMER
        </button>
      </div>

      {/* Search */}
      <div style={{ padding: '12px 16px', borderBottom: 'var(--border-light)' }}>
        <div className="search-wrap">
          <svg className="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            id="customer-search"
            className="search-input"
            
            value={query}
            onChange={e => setQuery(e.target.value)}
            autoComplete="off"
          />
          {query && (
            <button className="btn btn-ghost btn-sm btn-icon" onClick={() => setQuery('')} style={{ border: 'none' }}>✕</button>
          )}
        </div>
      </div>

      {/* Filter tabs */}
      <div style={{ display: 'flex', borderBottom: 'var(--border)' }}>
        {['ALL','DUES','CLEAR'].map(f => (
          <button
            key={f}
            id={`filter-${f.toLowerCase()}`}
            onClick={() => setFilter(f)}
            style={{
              flex: 1, padding: '10px', border: 'none', borderRight: f !== 'CLEAR' ? 'var(--border-light)' : 'none',
              background: filter === f ? 'var(--black)' : 'var(--white)',
              color: filter === f ? 'var(--white)' : 'var(--gray-600)',
              fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700,
              letterSpacing: '1px', cursor: 'pointer', transition: 'all 0.1s',
            }}
          >{f}</button>
        ))}
      </div>

      {/* Customer List */}
      <div>
        {loading ? (
          <div className="empty-state">
            <p className="empty-title">LOADING...</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">□</div>
            <p className="empty-title">{query ? 'NO RESULTS' : 'NO CUSTOMERS'}</p>
            <p className="empty-text">{query ? 'Try a different search term' : 'Create a new bill to add a customer'}</p>
            {!query && (
              <button id="create-customer-empty" className="btn btn-primary btn-sm" style={{ marginTop: 8 }} onClick={() => setShowCreate(true)}>
                + ADD CUSTOMER
              </button>
            )}
          </div>
        ) : (
          filtered.map(c => (
            <div
              key={c.id}
              id={`customer-row-${c.id}`}
              className="list-item"
              onClick={() => navigate(`/customer/${c.id}`)}
            >
              <div className="avatar">{c.name.slice(0,2).toUpperCase()}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p style={{ fontWeight: 600, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name}</p>
                <div style={{ display: 'flex', gap: 10, marginTop: 2, alignItems: 'center' }}>
                  {c.phone && <span style={{ fontSize: 12, color: 'var(--gray-600)', fontFamily: 'var(--font-mono)' }}>{c.phone}</span>}
                  {timeAgo(c.lastDate) && (
                    <>
                      {c.phone && <span style={{ fontSize: 11, color: 'var(--gray-300)' }}>·</span>}
                      <span style={{ fontSize: 11, color: 'var(--gray-400)', fontFamily: 'var(--font-mono)' }}>
                        Last: {timeAgo(c.lastDate)}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                {c.balance > 0 ? (
                  <>
                    <p className="amount amount-sm" style={{ color: 'var(--black)' }}>{fmt(c.balance)}</p>
                    <span className="badge badge-dark" style={{ marginTop: 4 }}>DUE</span>
                  </>
                ) : (
                  <span className="badge badge-light">CLEAR</span>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Create Customer Sheet */}
      {showCreate && <CreateCustomerSheet onClose={() => { setShowCreate(false); load(); }} />}
    </>
  );
}

function CreateCustomerSheet({ onClose }) {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async () => {
    if (!name.trim()) { setError('Name is required'); return; }
    setSaving(true);
    setError('');
    try {
      const c = await createCustomer({ name, phone });
      autoBackup().catch(() => {});
      onClose();
      navigate(`/customer/${c.id}`);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={e => e.stopPropagation()}>
        <div className="sheet-header">
          <span className="sheet-title">ADD CUSTOMER</span>
          <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose} style={{ border: 'none' }}>✕</button>
        </div>
        <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="field-group">
            <label className="field-label" htmlFor="new-customer-name">NAME *</label>
            <input
              id="new-customer-name"
              className="field"
              
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Enter name"
              autoComplete="off"
              autoFocus
            />
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="new-customer-phone">PHONE</label>
            <input
              id="new-customer-phone"
              className="field field-mono"
              
              value={phone}
              onChange={e => setPhone(e.target.value)}
              type="tel"
              inputMode="numeric"
              placeholder="Enter phone number"
              autoComplete="off"
            />
          </div>
          {error && (
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: '#000', letterSpacing: '0.5px' }}>
              ⚠ {error.toUpperCase()}
            </p>
          )}
          <div className="grid-2" style={{ marginTop: 4 }}>
            <button id="cancel-create-customer" className="btn btn-secondary" onClick={onClose}>CANCEL</button>
            <button id="confirm-create-customer" className="btn btn-primary" onClick={handleCreate} disabled={saving}>
              {saving ? '...' : 'ADD'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
