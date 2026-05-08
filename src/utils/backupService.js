/**
 * backupService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * Three-layer backup system for SVL Traders:
 *
 *  Layer 1 — Manual JSON download / file upload restore (always works)
 *  Layer 2 — Auto-save to a user-chosen local folder (File System Access API)
 *            Point the folder to iCloud / Google Drive / Dropbox → free cloud!
 *  Layer 3 — Last-backup timestamp tracking + staleness warning
 */

import { db } from '../db/db';

const LAST_BACKUP_KEY    = 'svl_last_backup_time';
const DIR_HANDLE_DB_KEY  = 'directoryHandle';
const FOLDER_NAME_KEY    = 'svl_backup_folder_name';

// ─── Timestamp helpers ────────────────────────────────────────────────────────

export function getLastBackupTime() {
  const v = localStorage.getItem(LAST_BACKUP_KEY);
  return v ? new Date(v) : null;
}

function setLastBackupTime() {
  localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString());
}

export function getBackupStaleness() {
  const last = getLastBackupTime();
  if (!last) return 'NEVER';
  const diffHours = (Date.now() - last.getTime()) / 36e5;
  if (diffHours < 1)    return 'RECENT';   // < 1 hour  — all good
  if (diffHours < 24)   return 'OK';        // < 24 hours — fine
  return 'STALE';                            // > 24 hours — show warning
}

export function formatLastBackup() {
  const last = getLastBackupTime();
  if (!last) return 'Never backed up';
  const diff = Date.now() - last.getTime();
  const mins  = Math.floor(diff / 6e4);
  const hours = Math.floor(diff / 36e5);
  const days  = Math.floor(diff / 864e5);
  if (mins < 1)    return 'Just now';
  if (mins < 60)   return `${mins} min ago`;
  if (hours < 24)  return `${hours} hr ago`;
  return `${days} day${days > 1 ? 's' : ''} ago`;
}

// ─── Layer 1: Export all data to JSON ────────────────────────────────────────

export async function exportAllData() {
  const [customers, items, bills, bill_items, payments, customer_balance] = await Promise.all([
    db.customers.toArray(),
    db.items.toArray(),
    db.bills.toArray(),
    db.bill_items.toArray(),
    db.payments.toArray(),
    db.customer_balance.toArray(),
  ]);

  return {
    app:         'SVL-Traders',
    version:     2,
    exported_at: new Date().toISOString(),
    data:        { customers, items, bills, bill_items, payments, customer_balance },
  };
}

export async function downloadBackupNow() {
  const data     = await exportAllData();
  const json     = JSON.stringify(data, null, 2);
  const blob     = new Blob([json], { type: 'application/json' });
  const url      = URL.createObjectURL(blob);
  const a        = document.createElement('a');
  const dateStr  = new Date().toISOString().slice(0, 10);
  a.href         = url;
  a.download     = `SVL-Traders-backup-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  setLastBackupTime();
}

// ─── Layer 1: Restore from uploaded file ─────────────────────────────────────

export async function restoreFromFile(file) {
  const text   = await file.text();
  const backup = JSON.parse(text);

  if (!backup.data || backup.app !== 'SVL-Traders') {
    throw new Error('This does not look like an SVL Traders backup file.');
  }

  const { customers, items, bills, bill_items, payments, customer_balance } = backup.data;

  await db.transaction('rw',
    [db.customers, db.items, db.bills, db.bill_items, db.payments, db.customer_balance],
    async () => {
      await Promise.all([
        db.customers.clear(),
        db.items.clear(),
        db.bills.clear(),
        db.bill_items.clear(),
        db.payments.clear(),
        db.customer_balance.clear(),
      ]);
      await Promise.all([
        customers?.length        ? db.customers.bulkAdd(customers)               : Promise.resolve(),
        items?.length            ? db.items.bulkAdd(items)                       : Promise.resolve(),
        bills?.length            ? db.bills.bulkAdd(bills)                       : Promise.resolve(),
        bill_items?.length       ? db.bill_items.bulkAdd(bill_items)             : Promise.resolve(),
        payments?.length         ? db.payments.bulkAdd(payments)                 : Promise.resolve(),
        customer_balance?.length ? db.customer_balance.bulkAdd(customer_balance) : Promise.resolve(),
      ]);
    }
  );
}

// ─── Layer 2: File System Access API (folder-based auto-save) ────────────────

async function saveDirectoryHandle(handle) {
  await db.backup_config.put({ key: DIR_HANDLE_DB_KEY,  value: handle });
  localStorage.setItem(FOLDER_NAME_KEY, handle.name);
}

async function loadDirectoryHandle() {
  try {
    const rec = await db.backup_config.get(DIR_HANDLE_DB_KEY);
    return rec ? rec.value : null;
  } catch {
    return null;
  }
}

export function getSavedFolderName() {
  return localStorage.getItem(FOLDER_NAME_KEY) || null;
}

export function isFolderPickerSupported() {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export async function checkBackupConnection() {
  const handle = await loadDirectoryHandle();
  if (!handle) return 'NONE';
  try {
    const perm = await handle.queryPermission({ mode: 'readwrite' });
    return perm === 'granted' ? 'CONNECTED' : 'NEEDS_PERMISSION';
  } catch {
    return 'NONE';
  }
}

export async function requestBackupPermission() {
  const handle = await loadDirectoryHandle();
  if (!handle) return false;
  try {
    const perm = await handle.requestPermission({ mode: 'readwrite' });
    return perm === 'granted';
  } catch {
    return false;
  }
}

/** Opens the folder picker. Returns folder name on success. */
export async function chooseBackupFolder() {
  if (!isFolderPickerSupported()) {
    throw new Error('Folder picker not supported — please use Chrome browser.');
  }
  const handle = await window.showDirectoryPicker({
    id:   'svl-backup',
    mode: 'readwrite',
    startIn: 'documents',
  });
  await saveDirectoryHandle(handle);
  return handle.name;
}

/** Returns confirmed-writable handle, or null if not available / permission denied. */
export async function getVerifiedHandle() {
  const handle = await loadDirectoryHandle();
  if (!handle) return null;
  try {
    // Check existing permission first (silent)
    let perm = await handle.queryPermission({ mode: 'readwrite' });
    if (perm !== 'granted') {
      // Needs user gesture — only call requestPermission from user-initiated flows
      perm = await handle.requestPermission({ mode: 'readwrite' });
    }
    return perm === 'granted' ? handle : null;
  } catch {
    return null;
  }
}

/** Writes a backup JSON file to the chosen folder (named by today's date). */
export async function saveToFolder(handle, data) {
  const dateStr    = new Date().toISOString().slice(0, 10);
  const fileName   = `SVL-Traders-backup-${dateStr}.json`;
  const fileHandle = await handle.getFileHandle(fileName, { create: true });
  const writable   = await fileHandle.createWritable();
  await writable.write(JSON.stringify(data, null, 2));
  await writable.close();
  setLastBackupTime();
}

/** Full auto-backup: reads all data + writes to folder. Returns true on success. */
export async function autoBackup() {
  try {
    const handle = await getVerifiedHandle();
    if (!handle) return false;
    const data = await exportAllData();
    await saveToFolder(handle, data);
    return true;
  } catch (e) {
    console.warn('[SVL Backup] Auto-backup failed:', e.message);
    return false;
  }
}

/** Removes the stored folder handle (disconnect). */
export async function clearBackupFolder() {
  await db.backup_config.delete(DIR_HANDLE_DB_KEY);
  localStorage.removeItem(FOLDER_NAME_KEY);
}
