const { app, BrowserWindow, ipcMain, shell, dialog } = require('electron');
const path = require('path');
const fs   = require('fs');

let mainWindow = null;
let quitConfirmed = false; // flag set once renderer says "done syncing"

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    title: 'SVL Traders',
    icon: path.join(__dirname, '../public/svl-logo.jpeg'),
    webPreferences: {
      nodeIntegration: true,
      contextIsolation: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  mainWindow.setMenuBarVisibility(false);

  // ── Intercept the ✕ close button ──────────────────────────────────────────
  mainWindow.on('close', (e) => {
    if (quitConfirmed) return; // renderer already said it's done — let it close

    e.preventDefault(); // hold the window open temporarily

    // Tell the React app to run its final cloud sync + backup
    mainWindow.webContents.send('app:before-quit');

    // Safety timer: if renderer doesn't respond in 6 s, quit anyway
    const forceQuit = setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        quitConfirmed = true;
        mainWindow.close();
      }
    }, 6000);

    // Listen for the renderer's "I'm done" signal
    ipcMain.once('app:quit-ready', () => {
      clearTimeout(forceQuit);
      if (mainWindow && !mainWindow.isDestroyed()) {
        quitConfirmed = true;
        mainWindow.close();
      }
    });
  });
}

// ── IPC Handlers (Register once at startup) ──────────────────────────────────

// Open external URLs safely (WhatsApp, etc.)
ipcMain.handle('shell:openExternal', async (_, url) => {
  await shell.openExternal(url);
});

// Save CSV file via native dialog
ipcMain.handle('dialog:saveCSV', async (_, { defaultName, content }) => {
  const win = BrowserWindow.getFocusedWindow() || mainWindow;
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    defaultPath: defaultName,
    filters: [{ name: 'CSV Files', extensions: ['csv'] }],
  });
  if (canceled || !filePath) return { success: false };
  fs.writeFileSync(filePath, content, 'utf-8');
  shell.showItemInFolder(filePath);
  return { success: true, filePath };
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

