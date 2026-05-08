import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { getTotalOutstanding, getCustomers, getItems, resetAll, resetItemsOnly, seedItems, exportAllData } from '../db/db';
import { pushFullDatabaseToCloud, pullFullDatabaseFromCloud, nuclearWipeEverywhere, clearUserDataEverywhere } from '../db/syncService';
import { getShopConfig, saveShopConfig, resetShopConfig } from '../utils/configService';
import { FLOWER_CATALOG } from '../constants/seeds';
import {
  downloadBackupNow,
  restoreFromFile,
  chooseBackupFolder,
  getVerifiedHandle,
  getSavedFolderName,
  clearBackupFolder,
  isFolderPickerSupported,
  autoBackup,
  formatLastBackup,
  getBackupStaleness,
} from '../utils/backupService';

// ─── Reusable sub-components ───────────────────────────────────────────────────

function SectionHeader({ icon, title, description }) {
  return (
    <div style={{ marginBottom: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
        <span style={{ fontSize: 20 }}>{icon}</span>
        <p style={{ fontFamily: 'var(--font-mono)', fontSize: 15, fontWeight: 700, letterSpacing: '0.8px' }}>{title}</p>
      </div>
      {description && (
        <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--gray-500)', lineHeight: 1.7, letterSpacing: '0.3px' }}>{description}</p>
      )}
      <div style={{ height: 1, background: 'var(--gray-200)', marginTop: 14 }} />
    </div>
  );
}

function SettingRow({ title, description, children, danger }) {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 20,
      padding: '18px 0',
      borderBottom: '1px solid var(--gray-100)',
    }}>
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{
          fontSize: 14,
          fontWeight: 600,
          color: danger ? '#c53030' : 'var(--black)',
          marginBottom: 3,
        }}>{title}</p>
        {description && (
          <p style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 11,
            color: 'var(--gray-500)',
            lineHeight: 1.65,
          }}>{description}</p>
        )}
      </div>
      <div style={{ flexShrink: 0, display: 'flex', gap: 8, alignItems: 'center' }}>
        {children}
      </div>
    </div>
  );
}

// ─── Factory Reset Confirmation Box ───────────────────────────────────────────
// Top-level component — typing in the input ONLY re-renders this component,
// never the parent Settings, so CollapsibleCard stays open.
function FactoryResetBox({ onReset, resetting }) {
  const [show,    setShow]    = useState(false);
  const [confirm, setConfirm] = useState('');
  const isValid = confirm.trim().toUpperCase() === 'RESET';

  const handleConfirm = () => {
    if (!isValid) return;
    onReset(() => { setShow(false); setConfirm(''); });
  };

  if (show) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
        <div className="field-group">
          <label className="field-label" style={{ color: '#c53030' }}>TYPE "RESET" TO CONFIRM</label>
          <input
            id="reset-confirm-input"
            className="field field-mono"
            value={confirm}
            onChange={e => setConfirm(e.target.value)}
            autoFocus
            placeholder="RESET"
          />
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            id="cancel-reset-btn"
            className="btn btn-secondary"
            style={{ flex: 1 }}
            onClick={() => { setShow(false); setConfirm(''); }}
            disabled={resetting}
          >CANCEL</button>
          <button
            id="confirm-reset-btn"
            className="btn"
            style={{
              flex: 1,
              background: isValid ? '#e53e3e' : 'var(--gray-200)',
              color:      isValid ? 'white'   : 'var(--gray-400)',
              fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '1px',
            }}
            onClick={handleConfirm}
            disabled={resetting || !isValid}
          >
            {resetting ? 'RESETTING...' : '✓ CONFIRM RESET'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <SettingRow title="Wipe All Data" description="Destroys everything permanently. Use only to hand over a fresh device or retire old transaction records." danger>
      <button
        id="show-reset-btn"
        className="btn"
        style={{ background: '#e53e3e', color: 'white', whiteSpace: 'nowrap' }}
        onClick={() => setShow(true)}
      >
        💣 BEGIN FACTORY RESET
      </button>
    </SettingRow>
  );
}

// ─── Total Nuclear Wipe Confirmation Box ──────────────────────────────────────
function NuclearWipeBox({ onWipe, wiping }) {
  const [show,    setShow]    = useState(false);
  const [confirm, setConfirm] = useState('');
  const PHRASE  = 'WIPE EVERYTHING';
  const isValid = confirm.trim().toUpperCase() === PHRASE;

  const handleConfirm = () => {
    if (!isValid) return;
    onWipe(() => { setShow(false); setConfirm(''); });
  };

  if (show) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
        <div style={{ padding: '12px 14px', background: '#1a0000', border: '1px solid #c53030', borderRadius: 'var(--radius-sm)' }}>
           <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: '#fc8181', marginBottom: 6 }}>☢️ TOTAL NUCLEAR WIPE</p>
           <p style={{ fontSize: 12, color: '#fed7d7', lineHeight: 1.6 }}>
             This will permanently delete every single record (Customers, Bills, Payments, AND Flowers) from <strong>BOTH this device and the cloud</strong>.
           </p>
        </div>
        <div className="field-group">
          <label className="field-label" style={{ color: '#fc8181' }}>TYPE "WIPE EVERYTHING" TO CONFIRM</label>
          <input
            id="nuclear-confirm-input"
            className="field field-mono"
            value={confirm}
            onChange={e => setConfirm(e.target.value)}
            autoFocus
            placeholder="WIPE EVERYTHING"
            style={{ background: '#1a0000', color: '#fc8181', borderColor: '#c53030' }}
          />
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            className="btn btn-secondary"
            style={{ flex: 1 }}
            onClick={() => { setShow(false); setConfirm(''); }}
            disabled={wiping}
          >CANCEL</button>
          <button
            className="btn"
            style={{
              flex: 1,
              background: isValid ? '#c53030' : 'var(--gray-200)',
              color:      isValid ? 'white'   : 'var(--gray-400)',
              fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '1px',
            }}
            onClick={handleConfirm}
            disabled={wiping || !isValid}
          >
            {wiping ? 'WIPING...' : '☢️ EXECUTE WIPE'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <SettingRow title="Delete ALL Data Everywhere" description="The most dangerous button. Use only to retire a system completely or reset for a brand new business." danger>
      <button
        id="show-nuclear-btn"
        className="btn"
        style={{ background: '#1a0000', color: '#fc8181', whiteSpace: 'nowrap', border: '1px solid #c53030' }}
        onClick={() => setShow(true)}
      >
        ☢️ TOTAL NUCLEAR WIPE
      </button>
    </SettingRow>
  );
}

// ─── Handover Wipe Confirmation Box ───────────────────────────────────────────
function HandoverWipeBox({ onWipe, wiping }) {
  const [show,    setShow]    = useState(false);
  const [confirm, setConfirm] = useState('');
  const isValid = confirm.trim().toUpperCase() === 'HANDOVER';

  const handleConfirm = () => {
    if (!isValid) return;
    onWipe(() => { setShow(false); setConfirm(''); });
  };

  if (show) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 8 }}>
        <div className="field-group">
          <label className="field-label" style={{ color: '#2b6cb0' }}>TYPE "HANDOVER" TO CONFIRM</label>
          <input
            id="handover-confirm-input"
            className="field field-mono"
            value={confirm}
            onChange={e => setConfirm(e.target.value)}
            autoFocus
            placeholder="HANDOVER"
          />
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            className="btn btn-secondary"
            style={{ flex: 1 }}
            onClick={() => { setShow(false); setConfirm(''); }}
            disabled={wiping}
          >CANCEL</button>
          <button
            className="btn"
            style={{
              flex: 1,
              background: isValid ? '#3182ce' : 'var(--gray-200)',
              color:      isValid ? 'white'   : 'var(--gray-400)',
              fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '1px',
            }}
            onClick={handleConfirm}
            disabled={wiping || !isValid}
          >
            {wiping ? 'WIPING...' : '✓ CONFIRM HANDOVER'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <SettingRow title="Client Handover Wipe" description="Wipes all customers, bills, and payments from Local & Cloud. Items and Shop Info are KEPT.">
      <button
        id="show-handover-wipe-btn"
        className="btn"
        style={{ background: '#3182ce', color: 'white', whiteSpace: 'nowrap' }}
        onClick={() => setShow(true)}
      >
        🧹 BEGIN HANDOVER WIPE
      </button>
    </SettingRow>
  );
}


function CollapsibleCard({ title, icon, badge, badgeColor, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div style={{ border: '1px solid var(--gray-200)', borderRadius: 'var(--radius)', marginBottom: 12, overflow: 'hidden' }}>
      <button
        onClick={() => setOpen(o => !o)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '14px 18px',
          background: open ? 'var(--gray-50)' : 'var(--white)',
          border: 'none',
          cursor: 'pointer',
          transition: 'background 0.15s',
        }}
      >
        {icon && <span style={{ fontSize: 16 }}>{icon}</span>}
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, letterSpacing: '0.8px', flex: 1, textAlign: 'left' }}>{title}</span>
        {badge && (
          <span style={{
            fontFamily: 'var(--font-mono)',
            fontSize: 10,
            fontWeight: 700,
            padding: '2px 8px',
            borderRadius: 20,
            background: badgeColor || 'var(--gray-200)',
            color: badgeColor ? 'white' : 'var(--gray-600)',
          }}>{badge}</span>
        )}
        <span style={{
          fontFamily: 'var(--font-mono)',
          fontSize: 11,
          color: 'var(--gray-400)',
          transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
          transition: 'transform 0.2s',
          display: 'inline-block',
        }}>▼</span>
      </button>
      {open && (
        <div style={{ padding: '16px 18px', borderTop: '1px solid var(--gray-100)' }}>
          {children}
        </div>
      )}
    </div>
  );
}

function InfoRow({ label, value }) {
  return (
    <div style={{ display: 'flex', padding: '11px 0', borderBottom: '1px solid var(--gray-100)', gap: 16 }}>
      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.8px', color: 'var(--gray-400)', width: 110, flexShrink: 0, paddingTop: 2 }}>{label}</span>
      <span style={{ fontSize: 14, color: 'var(--gray-800)', lineHeight: 1.5 }}>{value || '—'}</span>
    </div>
  );
}

// ─── Tab Definitions ──────────────────────────────────────────────────────────
const TABS = [
  { id: 'backup',    icon: '🗄️',  label: 'Backup & Restore' },
  { id: 'cloud',     icon: '☁️',  label: 'Cloud Sync' },
  { id: 'shop',      icon: '🏪',  label: 'Shop Info' },
  { id: 'about',     icon: 'ℹ️',  label: 'About' },
  { id: 'advanced',  icon: '⚙️',  label: 'Advanced' },
];

// ─── Main Component ───────────────────────────────────────────────────────────
export default function Settings() {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('backup');

  const [snack,       setSnack]       = useState('');
  const [snackType,   setSnackType]   = useState('ok');
  const [stats,       setStats]       = useState(null);
  const [resetConfirm, setResetConfirm] = useState('');
  const [resetting,    setResetting]    = useState(false);
  const [showResetBox, setShowResetBox] = useState(false);
  const [resettingItems, setResettingItems] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [pullingCloud, setPullingCloud] = useState(false);
  const [downloading,  setDownloading]  = useState(false);
  const [restoring,    setRestoring]    = useState(false);
  const [folderName,   setFolderName]   = useState(getSavedFolderName());
  const [folderBusy,   setFolderBusy]   = useState(false);
  const [lastBackup,   setLastBackup]   = useState(formatLastBackup());
  const [staleness,    setStaleness]    = useState(getBackupStaleness());
  const restoreRef = useRef(null);

  const flash = (msg, type = 'ok') => {
    setSnack(msg); setSnackType(type);
    setTimeout(() => setSnack(''), 3500);
  };

  useEffect(() => {
    const t = setInterval(() => {
      setLastBackup(formatLastBackup());
      setStaleness(getBackupStaleness());
    }, 30_000);
    return () => clearInterval(t);
  }, []);

  const loadStats = async () => {
    try {
      const data = await exportAllData();
      const outstanding = await getTotalOutstanding();
      setStats({
        customers: data.data.customers.length,
        items:     data.data.items.length,
        bills:     data.data.bills.length,
        payments:  data.data.payments.length,
        outstanding,
      });
    } catch { /* ignore */ }
  };

  useEffect(() => { loadStats(); }, []);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadBackupNow();
      setLastBackup(formatLastBackup()); setStaleness(getBackupStaleness());
      flash('✓ BACKUP DOWNLOADED');
    } catch (e) { flash(`ERROR: ${e.message}`, 'error'); }
    setDownloading(false);
  };

  const handleRestoreFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRestoring(true);
    try {
      await restoreFromFile(file);
      flash('✓ RESTORE COMPLETE — all data is back');
      loadStats();
      setTimeout(() => navigate('/'), 1500);
    } catch (err) { flash(`RESTORE FAILED: ${err.message}`, 'error'); }
    setRestoring(false);
    e.target.value = '';
  };

  const handleChooseFolder = async () => {
    setFolderBusy(true);
    try {
      const name = await chooseBackupFolder();
      setFolderName(name);
      const ok = await autoBackup();
      if (ok) { setLastBackup(formatLastBackup()); setStaleness(getBackupStaleness()); flash(`✓ FOLDER SET: "${name}" — first backup saved`); }
      else flash(`✓ FOLDER SET: "${name}"`);
    } catch (e) { if (e.name !== 'AbortError') flash(`ERROR: ${e.message}`, 'error'); }
    setFolderBusy(false);
  };

  const handleBackupToFolder = async () => {
    setFolderBusy(true);
    try {
      const ok = await autoBackup();
      if (ok) { setLastBackup(formatLastBackup()); setStaleness(getBackupStaleness()); flash('✓ SAVED TO FOLDER'); }
      else flash('PERMISSION DENIED — click "Choose Folder" to re-authorise', 'error');
    } catch (e) { flash(`ERROR: ${e.message}`, 'error'); }
    setFolderBusy(false);
  };

  const handleDisconnectFolder = async () => {
    await clearBackupFolder();
    setFolderName(null);
    flash('Folder disconnected');
  };

  const handleCloudSync = async () => {
    setSyncingCloud(true); setSnack('');
    try {
      const res = await pushFullDatabaseToCloud();
      if (res.success) flash('✓ CLOUD SYNC COMPLETE');
      else flash(`SYNC FAILED: ${res.error}`, 'error');
    } catch { flash('SYNC ERROR', 'error'); }
    setSyncingCloud(false);
  };

  const handleCloudPull = async () => {
    const ok = window.confirm('WARNING: THIS IS DESTRUCTIVE!\n\nThis will completely wipe your local database on this computer and replace it with whatever is currently stored in the cloud.\n\nAre you sure you want to download and overwrite your database?');
    if (!ok) return;
    setPullingCloud(true); setSnack('');
    try {
      const res = await pullFullDatabaseFromCloud();
      if (res.success) {
        flash('✓ CLOUD RECOVERY COMPLETE');
        setTimeout(() => window.location.reload(), 1500);
      } else { flash(`RECOVERY FAILED: ${res.error}`, 'error'); }
    } catch (e) { flash(`FATAL ERROR: ${e.message}`, 'error'); }
    setPullingCloud(false);
  };

  const handleResetItems = async () => {
    if (!confirm('This will clear the Item Catalog and reload the default flowers. Customers and bills will NOT be affected.')) return;
    setResettingItems(true);
    try {
      await resetItemsOnly(); await seedItems(FLOWER_CATALOG);
      await loadStats();
      flash(`✓ ITEMS RESET — ${FLOWER_CATALOG.length} FLOWERS SEEDED`);
    } catch (e) { flash(`ERROR: ${e.message}`, 'error'); }
    setResettingItems(false);
  };

  const handleFactoryReset = async (done) => {
    setResetting(true);
    try {
      await resetAll(); await seedItems(FLOWER_CATALOG);
      setStats(null);
      flash(`✓ RESET COMPLETE`);
      if (typeof done === 'function') done();
      setTimeout(() => navigate('/'), 1500);
    } catch (e) { flash(`ERROR: ${e.message}`, 'error'); }
    setResetting(false);
  };

  const handleHandoverWipe = async (done) => {
    setResetting(true);
    try {
      const res = await clearUserDataEverywhere();
      if (res.success) {
        flash(`✓ HANDOVER WIPE COMPLETE — Customers & Bills cleared`);
        await loadStats();
        if (typeof done === 'function') done();
        setTimeout(() => navigate('/'), 1500);
      }
    } catch (e) { flash(`ERROR: ${e.message}`, 'error'); }
    setResetting(false);
  };


  const handleNuclearWipe = async (done) => {
    setResetting(true);
    try {
      const res = await nuclearWipeEverywhere();
      if (res.success) {
        flash(`☢️ NUCLEAR WIPE COMPLETE — Everything cleared`);
        await loadStats();
        if (typeof done === 'function') done();
        setTimeout(() => navigate('/'), 1500);
      }
    } catch (e) { flash(`ERROR: ${e.message}`, 'error'); }
    setResetting(false);
  };




  const handleExportCSV = async () => {
    try {
      const data = await exportAllData();
      const rows = [
        ['Customer Name', 'Phone', 'Total Due', 'Added On'],
        ...data.data.customers.map(c => {
          const bal = data.data.customer_balance?.find(b => b.customer_id === c.id);
          return [c.name, c.phone || '', bal ? bal.total_due : 0, c.created_at?.slice(0, 10)];
        }),
      ];
      const content     = rows.map(r => r.map(v => `"${v}"`).join(',')).join('\n');
      const defaultName = `svl-traders-customers-${new Date().toISOString().slice(0, 10)}.csv`;

      // Electron: use native save dialog
      try {
        const ipcRenderer = window.require('electron').ipcRenderer;
        const result = await ipcRenderer.invoke('dialog:saveCSV', { defaultName, content });
        if (result.success) flash('✓ CSV SAVED');
        return;
      } catch { /* not in Electron */ }

      // Browser fallback
      const blob = new Blob([content], { type: 'text/csv' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href = url; a.download = defaultName;
      a.click(); URL.revokeObjectURL(url);
      flash('✓ CSV DOWNLOADED');
    } catch (e) { flash(e.message, 'error'); }
  };

  const fmt = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`;
  const stalenessColour = staleness === 'STALE' ? '#c53030' : staleness === 'OK' ? '#276749' : 'var(--gray-500)';
  const stalenessIcon   = staleness === 'STALE' ? '⚠' : staleness === 'NEVER' ? '—' : '✓';

  // ─── Tab Panels ─────────────────────────────────────────────────────────────

  const TabBackup = () => (
    <div>
      <SectionHeader icon="🗄️" title="BACKUP & RESTORE" description="Your data lives on this device. Back up regularly — we recommend once a week at minimum." />

      {/* Staleness banner */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10,
        padding: '12px 16px', borderRadius: 'var(--radius-sm)',
        background: staleness === 'STALE' ? '#fff5f5' : staleness === 'NEVER' ? '#fffbec' : '#f0fff4',
        border: `1px solid ${staleness === 'STALE' ? '#feb2b2' : staleness === 'NEVER' ? '#fbd38d' : '#9ae6b4'}`,
        marginBottom: 24,
      }}>
        <span style={{ fontSize: 18 }}>{stalenessIcon}</span>
        <div style={{ flex: 1 }}>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: stalenessColour }}>LAST BACKUP: </span>
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: stalenessColour }}>{lastBackup}</span>
        </div>
        {staleness === 'STALE' && (
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: '#c53030', fontWeight: 700, letterSpacing: '0.5px' }}>⚠ BACK UP NOW!</span>
        )}
      </div>

      {/* Layer 1 */}
      <CollapsibleCard icon="📥" title="LAYER 1 — MANUAL BACKUP (DOWNLOAD & RESTORE)" defaultOpen={true}>
        <SettingRow
          title="Download Full Backup"
          description="Saves a complete JSON snapshot of all customers, bills, payments and balances. Store it in Google Drive, a USB stick, or email it to yourself."
        >
          <button id="download-backup-btn" className="btn btn-primary" onClick={handleDownload} disabled={downloading} style={{ whiteSpace: 'nowrap' }}>
            {downloading ? 'SAVING...' : '⬇ DOWNLOAD BACKUP'}
          </button>
        </SettingRow>
        <SettingRow
          title="Restore From Backup File"
          description="Choose a previously saved JSON backup file. This will completely overwrite your current local data."
        >
          <button id="restore-backup-btn" className="btn btn-secondary" onClick={() => restoreRef.current?.click()} disabled={restoring} style={{ whiteSpace: 'nowrap' }}>
            {restoring ? 'RESTORING...' : '⬆ RESTORE FROM FILE'}
          </button>
          <input ref={restoreRef} type="file" accept=".json" style={{ display: 'none' }} onChange={handleRestoreFile} autoComplete="off" />
        </SettingRow>
      </CollapsibleCard>

      {/* Layer 2 */}
      <CollapsibleCard icon="📁" title="LAYER 2 — AUTO-BACKUP FOLDER (RECOMMENDED)" badge={folderName ? 'CONNECTED' : 'NOT SET'} badgeColor={folderName ? '#276749' : undefined}>
        {/* tip */}
        <div style={{ padding: '10px 14px', background: '#ebf4ff', border: '1px solid #bee3f8', borderRadius: 'var(--radius-sm)', marginBottom: 16 }}>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, color: '#2b6cb0', letterSpacing: '0.8px', marginBottom: 4 }}>💡 FREE CLOUD BACKUP TRICK</p>
          <p style={{ fontSize: 12, color: '#2c5282', lineHeight: 1.6 }}>Choose a folder inside <strong>iCloud Drive</strong>, <strong>Google Drive</strong> or <strong>Dropbox</strong> on your Mac. Every backup saved there automatically syncs to the cloud — no API keys needed.</p>
        </div>

        {folderName ? (
          <>
            <SettingRow title="Connected Folder" description="The app saves a backup here automatically after every bill is created.">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', background: '#f0fff4', border: '1px solid #9ae6b4', borderRadius: 'var(--radius-sm)' }}>
                <span>📁</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700, color: '#276749' }}>{folderName}</span>
              </div>
            </SettingRow>
            <SettingRow title="Save Now" description="Immediately write today's backup into the chosen folder.">
              <button id="backup-to-folder-btn" className="btn btn-primary" onClick={handleBackupToFolder} disabled={folderBusy} style={{ whiteSpace: 'nowrap' }}>
                {folderBusy ? '...' : '💾 SAVE NOW'}
              </button>
              <button id="change-folder-btn" className="btn btn-secondary" onClick={handleChooseFolder} disabled={folderBusy} style={{ whiteSpace: 'nowrap' }}>CHANGE</button>
              <button id="disconnect-folder-btn" className="btn btn-ghost btn-sm" onClick={handleDisconnectFolder} style={{ color: 'var(--gray-400)' }}>DISCONNECT</button>
            </SettingRow>
          </>
        ) : (
          <SettingRow title="Choose a Backup Folder" description={isFolderPickerSupported() ? 'Pick any folder on your Mac — the app will auto-save there after each bill.' : 'Folder picker is only supported in Chrome browser.'}>
            {isFolderPickerSupported() && (
              <button id="choose-folder-btn" className="btn btn-primary" onClick={handleChooseFolder} disabled={folderBusy} style={{ whiteSpace: 'nowrap' }}>
                {folderBusy ? '...' : '📁 CHOOSE FOLDER'}
              </button>
            )}
          </SettingRow>
        )}
        <div style={{ marginTop: 8 }}>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--gray-400)', lineHeight: 1.7 }}>
            Files are named <code style={{ background: 'var(--gray-100)', padding: '0 4px', borderRadius: 2 }}>SVL-Traders-backup-YYYY-MM-DD.json</code> — one per day, overwrites itself.
          </p>
        </div>
      </CollapsibleCard>

      {/* Layer 3 — CSV */}
      <CollapsibleCard icon="📊" title="LAYER 3 — EXPORT FOR EXCEL / ACCOUNTANT">
        <SettingRow
          title="Download Customer Ledger (CSV)"
          description="Exports all customers with their phone numbers and current outstanding balances. Opens directly in Excel or Google Sheets."
        >
          <button id="export-csv-btn" className="btn btn-secondary" onClick={handleExportCSV} style={{ whiteSpace: 'nowrap' }}>
            ⬇ CUSTOMERS CSV
          </button>
        </SettingRow>
      </CollapsibleCard>
    </div>
  );

  const TabCloud = () => (
    <div>
      <SectionHeader icon="☁️" title="CLOUD SYNCHRONIZATION" description="Uses Supabase to securely store a copy of your database in the cloud. Push your data manually, or recover it fresh onto any new device." />

      {/* DB Stats mini strip */}
      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginBottom: 24 }}>
          {[
            { label: 'CUSTOMERS', value: stats.customers },
            { label: 'ITEMS',     value: stats.items },
            { label: 'BILLS',     value: stats.bills },
            { label: 'PAYMENTS',  value: stats.payments },
            { label: 'TOTAL DUE', value: fmt(stats.outstanding) },
          ].map(({ label, value }) => (
            <div key={label} style={{ textAlign: 'center', padding: '12px 8px', border: '1px solid var(--gray-200)', borderRadius: 'var(--radius-sm)', background: 'var(--gray-50)' }}>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-400)', marginBottom: 6 }}>{label}</p>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: 16, fontWeight: 700 }}>{value}</p>
            </div>
          ))}
        </div>
      )}

      <CollapsibleCard icon="⬆️" title="PUSH TO CLOUD" defaultOpen={true}>
        <SettingRow
          title="Push Database to Cloud"
          description="Uploads all your customers, bills, payments and balances securely to Supabase. Use this before switching devices or as an extra safety backup."
        >
          <button className="btn btn-primary" onClick={handleCloudSync} disabled={syncingCloud || pullingCloud} style={{ whiteSpace: 'nowrap' }}>
            {syncingCloud ? 'SYNCING...' : '☁ PUSH NOW'}
          </button>
        </SettingRow>
      </CollapsibleCard>

      <CollapsibleCard icon="⬇️" title="RECOVER FROM CLOUD" badge="DESTRUCTIVE" badgeColor="#c53030">
        <div style={{ padding: '10px 14px', background: '#fff5f5', border: '1px solid #feb2b2', borderRadius: 'var(--radius-sm)', marginBottom: 16 }}>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: '#c53030', marginBottom: 4 }}>⚠ WARNING</p>
          <p style={{ fontSize: 12, color: '#742a2a', lineHeight: 1.6 }}>This operation completely wipes all local data on this device and replaces it with whatever is currently saved in the cloud. Use this when setting up a new computer.</p>
        </div>
        <SettingRow
          title="Recover Database From Cloud"
          description="Deletes local data and pulls a fresh copy from Supabase. All existing local data will be permanently lost."
          danger
        >
          <button
            className="btn btn-secondary"
            style={{ border: '1px solid #feb2b2', color: '#c53030', whiteSpace: 'nowrap' }}
            onClick={handleCloudPull}
            disabled={syncingCloud || pullingCloud}
          >
            {pullingCloud ? 'DOWNLOADING...' : '⬇ RECOVER NOW'}
          </button>
        </SettingRow>
      </CollapsibleCard>
    </div>
  );

  const TabShop = () => {
    const [cfg, setCfg] = useState(getShopConfig());
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState(cfg);
    const [saved, setSaved] = useState(false);

    const fields = [
      { key: 'name',       label: 'SHOP NAME',  type: 'text' },
      { key: 'proprietor', label: 'PROPRIETOR',  type: 'text' },
      { key: 'category',   label: 'CATEGORY',    type: 'text' },
      { key: 'address',    label: 'ADDRESS',     type: 'text' },
      { key: 'phone',      label: 'PHONE',       type: 'text' },
      { key: 'email',      label: 'EMAIL',       type: 'email' },
      { key: 'trademark',  label: 'TRADEMARK',   type: 'text' },
      { key: 'tagline',    label: 'TAGLINE',     type: 'text' },
      { key: 'motto',      label: 'MOTTO',       type: 'text' },
    ];

    const handleSave = () => {
      const updated = saveShopConfig(draft);
      setCfg(updated);
      setEditing(false);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    };

    const handleReset = () => {
      if (!confirm('Reset shop info back to the original hardcoded defaults?')) return;
      const defaults = resetShopConfig();
      setCfg(defaults);
      setDraft(defaults);
      setEditing(false);
    };

    return (
      <div>
        <SectionHeader icon="🏪" title="SHOP INFORMATION" description="Your shop details that appear on every printed bill, WhatsApp message, and PDF invoice. You can edit them here — no rebuild needed!" />

        {/* Preview card */}
        <div style={{ background: 'var(--black)', color: 'var(--white)', padding: '20px 24px', borderRadius: 'var(--radius)', display: 'flex', alignItems: 'center', gap: 20, marginBottom: 20 }}>
          <div style={{ background: 'var(--white)', borderRadius: 'var(--radius-sm)', padding: '6px 10px', flexShrink: 0 }}>
            <img src="./svl-logo.jpeg" alt="SVL" style={{ height: 44, width: 'auto', display: 'block' }} />
          </div>
          <div>
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: 16, fontWeight: 700, letterSpacing: '1.5px' }}>{cfg.name}</p>
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'rgba(255,255,255,0.55)', marginTop: 3 }}>{cfg.category}</p>
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'rgba(255,255,255,0.4)', marginTop: 2 }}>Prop: {cfg.proprietor} · TM: {cfg.trademark}</p>
          </div>
        </div>

        {saved && (
          <div style={{ padding: '10px 14px', background: '#f0fff4', border: '1px solid #9ae6b4', borderRadius: 'var(--radius-sm)', marginBottom: 12 }}>
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: '#276749' }}>✓ SHOP INFO SAVED — changes are live immediately!</p>
          </div>
        )}

        {/* Field rows */}
        <div className="card" style={{ overflow: 'hidden', marginBottom: 16 }}>
          {fields.map(({ key, label, type }) => (
            <div key={key} style={{ display: 'flex', alignItems: 'center', padding: '12px 16px', borderBottom: '1px solid var(--gray-100)', gap: 16 }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '0.8px', color: 'var(--gray-400)', width: 100, flexShrink: 0 }}>{label}</span>
              {editing ? (
                <input
                  type={type}
                  value={draft[key] || ''}
                  onChange={e => setDraft(d => ({ ...d, [key]: e.target.value }))}
                  style={{
                    flex: 1, padding: '6px 10px', fontSize: 13, border: '1px solid var(--gray-300)',
                    borderRadius: 'var(--radius-sm)', fontFamily: 'inherit', outline: 'none',
                  }}
                />
              ) : (
                <span style={{ fontSize: 14, color: 'var(--gray-800)', flex: 1 }}>{cfg[key] || '—'}</span>
              )}
            </div>
          ))}
        </div>

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: 10 }}>
          {!editing ? (
            <button className="btn btn-primary" onClick={() => { setDraft(cfg); setEditing(true); }}>✏ EDIT SHOP INFO</button>
          ) : (
            <>
              <button className="btn btn-primary" onClick={handleSave}>✓ SAVE CHANGES</button>
              <button className="btn btn-secondary" onClick={() => setEditing(false)}>CANCEL</button>
              <button className="btn btn-ghost btn-sm" style={{ color: 'var(--gray-400)', marginLeft: 'auto' }} onClick={handleReset}>RESET TO DEFAULTS</button>
            </>
          )}
        </div>
      </div>
    );
  };

  const TabAbout = () => {
    const cfg = getShopConfig();
    return (
      <div>
        <SectionHeader icon="ℹ️" title="ABOUT" description="Application information, tagline, and motto for SVL Traders." />

        <div className="card" style={{ overflow: 'hidden', marginBottom: 20 }}>
          <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--gray-100)', background: 'var(--gray-50)' }}>
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-400)', marginBottom: 6 }}>TAGLINE</p>
            <p style={{ fontSize: 14, color: 'var(--gray-800)', lineHeight: 1.7, fontStyle: 'italic' }}>"{cfg.tagline}"</p>
          </div>
          <div style={{ padding: '16px 24px', borderBottom: '1px solid var(--gray-100)', textAlign: 'center' }}>
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: 13, fontWeight: 700, letterSpacing: '1.5px', color: 'var(--gray-600)', textTransform: 'uppercase' }}>{cfg.motto}</p>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', borderBottom: '1px solid var(--gray-100)' }}>
            <div style={{ padding: '16px 20px', borderRight: '1px solid var(--gray-100)' }}>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-400)', marginBottom: 6 }}>CONTACT</p>
              <p style={{ fontSize: 13, lineHeight: 1.7 }}>{cfg.phone}</p>
              <p style={{ fontSize: 13, color: 'var(--gray-600)' }}>{cfg.email}</p>
            </div>
            <div style={{ padding: '16px 20px' }}>
              <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-400)', marginBottom: 6 }}>LOCATION</p>
              <p style={{ fontSize: 13, lineHeight: 1.7, color: 'var(--gray-800)' }}>{cfg.address}</p>
            </div>
          </div>
          <div style={{ padding: '12px 24px', background: 'var(--gray-50)' }}>
            <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--gray-400)', letterSpacing: '0.5px' }}>
              SVL Traders Billing System v2.0 · Native Desktop App · Data stored locally with Cloud Backup
            </p>
          </div>
        </div>
      </div>
    );
  };

  const TabAdvanced = () => (
    <div>
      <SectionHeader icon="⚙️" title="ADVANCED SETTINGS" description="Dangerous and developer-level operations. Handle with caution." />

      {/* Reset Items */}
      <CollapsibleCard icon="🌸" title="RESET ITEM CATALOG">
        <SettingRow
          title="Reset Flowers & Items"
          description={`Clears the entire item catalog and re-seeds it with ${FLOWER_CATALOG.length} default SVL Traders flowers. Your customers and bills are completely untouched.`}
        >
          <button
            className="btn btn-secondary"
            style={{ border: '1px solid #e53e3e', color: '#c53030', whiteSpace: 'nowrap' }}
            onClick={handleResetItems}
            disabled={resettingItems}
          >
            {resettingItems ? 'RESETTING...' : '🌸 RESET CATALOG'}
          </button>
        </SettingRow>
      </CollapsibleCard>

      {/* Factory Reset */}
      <CollapsibleCard icon="💣" title="FACTORY RESET" badge="DANGER ZONE" badgeColor="#c53030">
        <div style={{ padding: '12px 14px', background: '#fff5f5', border: '1px solid #feb2b2', borderRadius: 'var(--radius-sm)', marginBottom: 16 }}>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: '#c53030', marginBottom: 6 }}>⚠ THIS CANNOT BE UNDONE</p>
          <p style={{ fontSize: 12, color: '#742a2a', lineHeight: 1.7 }}>
            Permanently deletes ALL local customers, bills, payments and transaction histories. The item catalog is wiped and re-seeded with defaults.
            <br />
            <strong>⚠ Download a backup first!</strong>
            <br />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: '#9b2c2c', letterSpacing: '0.3px' }}>
              ✓ Cloud data (Supabase) is NOT wiped — you can recover from cloud after reset.
              &nbsp;·&nbsp; ✓ Backup folder files are NOT deleted.
            </span>
          </p>
        </div>

        <FactoryResetBox
          resetting={resetting}
          onReset={(done) => handleFactoryReset(done)}
        />
      </CollapsibleCard>

      {/* Client Handover Wipe */}
      <CollapsibleCard icon="🤝" title="CLIENT HANDOVER" badge="RECOMMENDED" badgeColor="#3182ce">
        <div style={{ padding: '12px 14px', background: '#ebf8ff', border: '1px solid #bee3f8', borderRadius: 'var(--radius-sm)', marginBottom: 16 }}>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, fontWeight: 700, color: '#2b6cb0', marginBottom: 6 }}>🎁 CLEAN START FOR CLIENT</p>
          <p style={{ fontSize: 12, color: '#2c5282', lineHeight: 1.7 }}>
            This will permanently delete all your test customers, bills, and payments from <strong>both this computer and the cloud</strong>.
            <br />
            <span style={{ fontWeight: 700 }}>✓ KEPT:</span> Your Flower Catalog and Shop settings.
          </p>
        </div>

        <HandoverWipeBox
          wiping={resetting}
          onWipe={(done) => handleHandoverWipe(done)}
        />
      </CollapsibleCard>
 
      {/* Total Nuclear Wipe */}
      <CollapsibleCard icon="☢️" title="TOTAL NUCLEAR WIPE" badge="DANGER" badgeColor="#1a0000">
        <NuclearWipeBox
          wiping={resetting}
          onWipe={(done) => handleNuclearWipe(done)}
        />
      </CollapsibleCard>


    </div>
  );

  const panels = { backup: TabBackup, cloud: TabCloud, shop: TabShop, about: TabAbout, advanced: TabAdvanced };
  const ActivePanel = panels[activeTab];

  return (
    <>
      {/* Page header */}
      <div className="page-header">
        <p className="page-title">SETTINGS</p>
        <p className="page-subtitle">Manage backup, cloud sync, and shop configuration</p>
      </div>

      <div style={{ display: 'flex', gap: 24, paddingTop: 20, alignItems: 'flex-start' }}>

        {/* ── Sidebar Tab Navigation ── */}
        <div style={{
          width: 210,
          flexShrink: 0,
          position: 'sticky',
          top: 72,
        }}>
          <div style={{ border: '1px solid var(--gray-200)', borderRadius: 'var(--radius)', overflow: 'hidden' }}>
            {TABS.map((tab, i) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`settings-tab-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '13px 16px',
                    background: isActive ? 'var(--black)' : 'var(--white)',
                    color: isActive ? 'var(--white)' : 'var(--gray-700)',
                    border: 'none',
                    borderBottom: i < TABS.length - 1 ? '1px solid var(--gray-100)' : 'none',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'background 0.15s, color 0.15s',
                  }}
                  onMouseOver={e => { if (!isActive) { e.currentTarget.style.background = 'var(--gray-50)'; } }}
                  onMouseOut={e => { if (!isActive) { e.currentTarget.style.background = 'var(--white)'; } }}
                >
                  <span style={{ fontSize: 16, flexShrink: 0 }}>{tab.icon}</span>
                  <span style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11,
                    fontWeight: isActive ? 700 : 500,
                    letterSpacing: '0.5px',
                  }}>{tab.label}</span>
                  {isActive && <span style={{ marginLeft: 'auto', fontSize: 10 }}>›</span>}
                </button>
              );
            })}
          </div>

          {/* Quick Stats sidebar card */}
          {stats && (
            <div style={{ border: '1px solid var(--gray-200)', borderRadius: 'var(--radius)', overflow: 'hidden', marginTop: 12 }}>
              <div style={{ padding: '10px 14px', background: 'var(--gray-50)', borderBottom: '1px solid var(--gray-100)' }}>
                <p style={{ fontFamily: 'var(--font-mono)', fontSize: 9, fontWeight: 700, letterSpacing: '1px', color: 'var(--gray-400)' }}>DATABASE STATS</p>
              </div>
              {[
                { label: 'CUSTOMERS', value: stats.customers },
                { label: 'BILLS', value: stats.bills },
                { label: 'PAYMENTS', value: stats.payments },
                { label: 'TOTAL DUE', value: fmt(stats.outstanding) },
              ].map(({ label, value }) => (
                <div key={label} style={{ padding: '9px 14px', borderBottom: '1px solid var(--gray-100)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '0.8px', color: 'var(--gray-400)', fontWeight: 700 }}>{label}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 700 }}>{value}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Main Panel ── */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <ActivePanel />
        </div>

      </div>

      {/* Toast Snackbar */}
      {snack && (
        <div className="snackbar" style={{ background: snackType === 'error' ? '#c53030' : undefined }}>
          {snack}
        </div>
      )}
    </>
  );
}
