# 📖 SVL Traders Billing Application: User Guide

Welcome to your new billing system! This document provides detailed instructions on how to use every feature of the app, from creating your first bill to managing advanced cloud backups.

---

## 🔐 1. Security & Login

The application is secured to prevent unauthorized access to your transactions.

*   **Standard Credentials**:
    *   **Email**: `svl.traders.admin@gmail.com`
    *   **Password**: `Prajwal@2005`
*   **Logout**: 
    *   Click the **"LOGOUT"** button at the top right of the navigation bar to end your session.
*   **Forgot Password?**:
    *   Click the "Forgot Password?" link on the login screen.
    *   You can reset your password using your **Current Password** OR by entering your registered **Mobile Number** (`94488 28737`).
    *   New passwords are saved securely on your device.

---

## 🧾 2. Creating a Bill

Creating a bill is fast and intuitive.

1.  **Select Customer**: Search for an existing customer by name or phone. If they are new, click **"+ NEW CUSTOMER"** to add them.
2.  **Add Items**:
    *   **Catalog Search**: Type any flower name (e.g., "Marigold", "Rose") to pick from your saved list.
    *   **Manual Entry**: Type a name, qty, and price, then press **Enter** to add something not in your catalog.
3.  **GST Options**: Select the required GST rate (0%, 5%, 12%, 18%) using the dropdown at the bottom.
4.  **Confirm & Pay**: Click **"CONTINUE TO PAYMENT"**.

---

## 💰 3. Payment & Grand Total

The payment screen handles the logic for current bills and past due amounts.

*   **Previous Balance**: If a customer owes money from before, it will be automatically added to the current bill.
*   **Grand Total**: This is the sum of the **Current Bill + Previous Due**.
*   **Paying Partial Amounts**: You can enter any amount up to the Grand Total.
    *   Example: Bill is ₹1,000, Previous Due is ₹4,000. Grand Total = ₹5,000.
    *   If the customer pays ₹3,000, their remaining balance will be ₹2,000.
*   **Payment Modes**: Select Cash, Online, or Credit (if they are not paying anything right now).

---

## ⎙ 4. Printing & WhatsApp

Once a bill is created, you have several options for the customer:

*   **Print**: Click **"PRINT"** to open the system print dialog. The layout is optimized for thermal receipt printers.
*   **WhatsApp Messages**:
    *   Click **"SEND WHATSAPP"**.
    *   The app will automatically format a message with the Invoice ID, Bill Amount, and their current Total Outstanding Balance.
    *   It works on both **Windows and Mac** by opening the official WhatsApp desktop app or web portal.
*   **Invoicing**: Every bill gets a unique ID like `INV-14APR26#0012` (Date + Bill Number).

---

## 📊 5. Reports & Searches

Keep track of your business health.

*   **Global Search**: Click the magnifying glass 🔍 at the top right (or press `Ctrl+K`). You can search for:
    *   Customer Names.
    *   Phone Numbers.
    *   Receipt Numbers (e.g., `0012`).
    *   Items (e.g., "Marigold").
*   **Sales Report**: Filter your sales by Today, Yesterday, Last 7 Days, or a Custom date range.
*   **Outstanding Dues**: A list of every customer who currently owes money.
*   **Export to Excel**: In the Outstanding Dues tab, click **"EXPORT CSV"**. This saves a file that you can open in Excel for your accountant.

---

## 🛡️ 6. The 3 Layers of Backup

This application is designed so you **NEVER** lose your data.

| Layer | Type | Where is it stored? | Why do we need it? |
| :--- | :--- | :--- | :--- |
| **Layer 1** | **Local Database** | Inside the App (Browser/Electron) | For fast, offline usage. |
| **Layer 2** | **Auto-Folder** | A folder you chose on your computer | **CRITICAL**: Saves a separate file every time you make a bill. If the computer crashes, your data is safe here. |
| **Layer 3** | **Cloud Sync** | Secure Online Servers (Supabase) | To sync data between different computers or recover if your laptop is lost. |

### How to manage Layer 2 (Auto-Folder):
1.  Go to **Settings → Backup & Restore**.
2.  Click **"CHOOSE BACKUP FOLDER"**. Select a folder on your Desktop or Documents.
3.  The app will show a **"✅ OK"** status. If it says **"⚠ STALE"**, it means you haven't backed up recently—click "SAVE TO FOLDER".

---

## ⚙️ 7. Advanced Maintenance

Found in the **Settings → Advanced** tab:

*   **Reset Item Catalog**: Clears your flowers but keeps your customers and bills safe.
*   **Factory Reset**: Wipes local data but keeps the Cloud and Auto-Folder safe.
*   **🤝 Client Handover Wipe**: 
    *   **WARNING**: Wipes ALL Customers and Bills from both the computer **AND the Cloud**.
    *   Use this ONLY when handing over the app to a new owner so they start with zero transactions.
    *   Does **not** delete files from the Auto-Folder (Layer 2).
*   **☢️ Total Nuclear Wipe**:
    *   The most dangerous option. Deletes everything (Customers, Bills, AND Flowers) from the computer and Cloud.
    *   Requires typing `WIPE EVERYTHING` to confirm.

---

## 💡 Best Practices

1.  **Sync to Cloud regularly**: Always click "Sync to Cloud" in Settings before closing the app for the day.
2.  **Verify Staleness**: If you see a Red Warning in Settings, perform a backup immediately.
3.  **WhatsApp Numbers**: Ensure customer phone numbers are entered with the country code (or just the 10-digit number) for the WhatsApp link to work perfectly.

---
*SVL Traders Billing System v2.0*
