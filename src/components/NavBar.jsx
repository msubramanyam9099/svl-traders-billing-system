import { useState, useEffect } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { SHOP_CATEGORY } from '../constants/config';
import { getShopConfig } from '../utils/configService';
import GlobalSearch from './GlobalSearch';

export default function NavBar({ onLogout }) {
  const location  = useLocation();
  const isPrint   = location.pathname.startsWith('/print/');
  const isReceipt = location.pathname.startsWith('/receipt/');
  const shop = getShopConfig();

  const [searchOpen, setSearchOpen] = useState(false);

  // Cmd+K / Ctrl+K to open search from anywhere
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen(s => !s);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  if (isPrint || isReceipt) return null;

  return (
    <>
      <nav className="top-nav no-print">

        {/* ── LEFT: Brand ── */}
        <div className="top-nav-brand">
          <div style={{
            background: 'var(--white)',
            borderRadius: 'var(--radius-sm)',
            padding: '4px 6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            height: 42,
            flexShrink: 0,
          }}>
            <img src="./svl-logo.jpeg" alt="SVL Traders Logo" style={{ height: 34, width: 'auto', display: 'block' }} />
          </div>
          <div className="top-nav-shop">
            <span className="top-nav-shop-name" style={{ fontFamily: 'Inter, sans-serif', letterSpacing: '0.5px' }}>SVL TRADERS</span>
            <span className="top-nav-shop-sub">{shop.category}</span>
          </div>
        </div>

        {/* ── RIGHT: Search + Nav Links ── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>

          {/* Search trigger */}
          <button
            id="global-search-trigger"
            onClick={() => setSearchOpen(true)}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '7px 14px',
              background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.25)',
              borderRadius: 'var(--radius-sm)',
              color: 'rgba(255,255,255,0.65)',
              fontFamily: 'var(--font-mono)',
              fontSize: 11, cursor: 'pointer',
              transition: 'all 0.15s',
              whiteSpace: 'nowrap',
            }}
            onMouseOver={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.14)'; e.currentTarget.style.color = 'var(--white)'; }}
            onMouseOut={e  => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = 'rgba(255,255,255,0.65)'; }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            SEARCH
            <kbd style={{ fontSize: 10, opacity: 0.6, border: '1px solid rgba(255,255,255,0.3)', borderRadius: 3, padding: '1px 5px' }}>
              ⌘K
            </kbd>
          </button>

          {/* Nav links */}
          <div className="top-nav-links">
            <NavLink to="/"         id="nav-dashboard" end       className={({ isActive }) => `top-nav-link ${isActive ? 'active' : ''}`}>DASHBOARD</NavLink>
            <NavLink to="/bill/new" id="nav-new-bill"            className={({ isActive }) => `top-nav-link ${isActive ? 'active' : ''}`}>NEW BILL</NavLink>
            <NavLink to="/reports"  id="nav-reports"             className={({ isActive }) => `top-nav-link ${isActive ? 'active' : ''}`}>REPORTS</NavLink>
            <NavLink to="/items"    id="nav-items"               className={({ isActive }) => `top-nav-link ${isActive ? 'active' : ''}`}>ITEMS</NavLink>
            <NavLink to="/settings" id="nav-settings"            className={({ isActive }) => `top-nav-link ${isActive ? 'active' : ''}`}>⚙ SETTINGS</NavLink>
            <button
              onClick={() => { sessionStorage.clear(); onLogout(); }}
              style={{
                marginLeft: 12, border: '1px solid rgba(255,255,255,0.2)',
                background: 'rgba(255,255,255,0.05)', color: 'rgba(255,255,255,0.6)',
                padding: '5px 10px', fontSize: 9, fontFamily: 'var(--font-mono)',
                borderRadius: 'var(--radius-sm)', cursor: 'pointer', transition: 'all 0.1s'
              }}
              onMouseOver={e => { e.currentTarget.style.color = '#fc8181'; e.currentTarget.style.borderColor = '#c53030'; }}
              onMouseOut={e => { e.currentTarget.style.color = 'rgba(255,255,255,0.6)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)'; }}
            >
              LOGOUT
            </button>
          </div>
        </div>

      </nav>

      {/* Global Search Overlay */}
      {searchOpen && <GlobalSearch onClose={() => setSearchOpen(false)} />}
    </>
  );
}
