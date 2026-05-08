import { HashRouter, Routes, Route } from 'react-router-dom';
import { useState, useEffect } from 'react';
import NavBar from './components/NavBar';
import Dashboard from './pages/Dashboard';
import CreateBill from './pages/CreateBill';
import Payment from './pages/Payment';
import CustomerHistory from './pages/CustomerHistory';
import PrintBill from './pages/PrintBill';
import ItemsCatalog from './pages/ItemsCatalog';
import Settings from './pages/Settings';
import PaymentReceipt from './pages/PaymentReceipt';
import EditBill from './pages/EditBill';
import Reports from './pages/Reports';
import LoginPage from './pages/LoginPage';
import { checkBackupConnection, requestBackupPermission, autoBackup } from './utils/backupService';
import { seedMissingItems } from './db/db';
import { FLOWER_CATALOG } from './constants/seeds';
import { pushFullDatabaseToCloud } from './db/syncService';

export default function App() {
  const [needsPermission, setNeedsPermission] = useState(false);

  // Auth gate — sessionStorage clears when the Electron app quits
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => sessionStorage.getItem('svl_auth') === 'true'
  );

  // ─── ALL useEffect hooks must be declared BEFORE any conditional return ──────
  // React's rules of hooks: hooks must be called in the same order every render.
  useEffect(() => {
    // 0. Auto-inject missing catalog items
    seedMissingItems(FLOWER_CATALOG).catch(console.error);

    // 1. Check if folder backup permission is required
    checkBackupConnection().then(status => {
      if (status === 'NEEDS_PERMISSION') setNeedsPermission(true);
    });

    // 2. Reliable Electron close handler via IPC ─────────────────────────────
    let ipcRenderer = null;
    try {
      ipcRenderer = window.require('electron').ipcRenderer;
    } catch { /* running in browser dev mode — skip */ }

    const handleElectronQuit = async () => {
      try {
        await Promise.allSettled([
          pushFullDatabaseToCloud(),
          autoBackup(),
        ]);
      } finally {
        // Always signal ready so app never hangs
        ipcRenderer?.send('app:quit-ready');
      }
    };

    if (ipcRenderer) {
      ipcRenderer.on('app:before-quit', handleElectronQuit);
    }

    // 3. Browser / dev-mode fallback
    const handleHide = () => {
      if (document.visibilityState === 'hidden') {
        autoBackup().catch(() => {});
        pushFullDatabaseToCloud().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleHide);

    return () => {
      document.removeEventListener('visibilitychange', handleHide);
      if (ipcRenderer) ipcRenderer.removeListener('app:before-quit', handleElectronQuit);
    };
  }, []); // ← runs once on mount, regardless of auth state

  // ─── NOW it is safe to return early ─────────────────────────────────────────
  if (!isAuthenticated) {
    return <LoginPage onLogin={() => setIsAuthenticated(true)} />;
  }

  const handleGrantPermission = async () => {
    const ok = await requestBackupPermission();
    if (ok) {
      setNeedsPermission(false);
      autoBackup();
    }
  };

  return (
    <HashRouter>
      <div className="app-shell">
        {needsPermission && (
          <div
            style={{ background: '#c53030', color: 'white', padding: '10px', textAlign: 'center', fontWeight: 'bold', cursor: 'pointer' }}
            onClick={handleGrantPermission}
          >
            ⚠️ ACTION REQUIRED: Click here to re-authorize the Auto-Backup folder connection!
          </div>
        )}
        <NavBar onLogout={() => setIsAuthenticated(false)} />
        <main className="page">
          <Routes>
            <Route path="/"                   element={<Dashboard />} />
            <Route path="/bill/new"           element={<CreateBill />} />
            <Route path="/payment"            element={<Payment />} />
            <Route path="/customer/:id"       element={<CustomerHistory />} />
            <Route path="/print/:billId"      element={<PrintBill />} />
            <Route path="/receipt/:paymentId" element={<PaymentReceipt />} />
            <Route path="/bill/edit/:billId"  element={<EditBill />} />
            <Route path="/reports"            element={<Reports />} />
            <Route path="/items"              element={<ItemsCatalog />} />
            <Route path="/settings"           element={<Settings />} />
          </Routes>
        </main>
      </div>
    </HashRouter>
  );
}
