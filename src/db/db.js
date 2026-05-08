import Dexie from 'dexie';

// ─── Database ─────────────────────────────────────────────────────────────────
export const db = new Dexie('AbhishekTradersDB');

db.version(1).stores({
  customers:        '++id, name, phone, created_at',
  items:            '++id, name, price, unit, created_at',
  bills:            '++id, customer_id, total_amount, created_at',
  bill_items:       '++id, bill_id, item_name, quantity, price, total_price',
  payments:         '++id, customer_id, bill_id, amount_paid, payment_type, created_at',
  customer_balance: 'customer_id, total_due, last_updated',
});

// Version 2 — adds backup_config table (key-value store for auto-backup folder handle)
db.version(2).stores({
  customers:        '++id, name, phone, created_at',
  items:            '++id, name, price, unit, created_at',
  bills:            '++id, customer_id, total_amount, created_at',
  bill_items:       '++id, bill_id, item_name, quantity, price, total_price',
  payments:         '++id, customer_id, bill_id, amount_paid, payment_type, created_at',
  customer_balance: 'customer_id, total_due, last_updated',
  backup_config:    'key',
});

// Version 3 — adds deleted_records queue for robust offline-safe cloud syncing
db.version(3).stores({
  customers:        '++id, name, phone, created_at',
  items:            '++id, name, price, unit, created_at',
  bills:            '++id, customer_id, total_amount, created_at',
  bill_items:       '++id, bill_id, item_name, quantity, price, total_price',
  payments:         '++id, customer_id, bill_id, amount_paid, payment_type, created_at',
  customer_balance: 'customer_id, total_due, last_updated',
  backup_config:    'key',
  deleted_records:  '++id, table_name, record_local_id',
});

// ─── Helpers ──────────────────────────────────────────────────────────────────
const now = () => new Date().toISOString();

// ─── CUSTOMERS ────────────────────────────────────────────────────────────────

export async function getCustomers() {
  return db.customers.orderBy('name').toArray();
}

export async function getCustomerById(id) {
  return db.customers.get(Number(id));
}

export async function searchCustomers(query) {
  const q = query.toLowerCase().trim();
  const all = await db.customers.toArray();
  return all.filter(c =>
    c.name.toLowerCase().includes(q) || (c.phone && c.phone.includes(q))
  );
}

export async function createCustomer({ name, phone = '' }) {
  // Prevent duplicate phone numbers
  if (phone.trim()) {
    const existing = await db.customers.where('phone').equals(phone.trim()).first();
    if (existing) throw new Error(`Phone already used by "${existing.name}"`);
  }
  const id = await db.customers.add({
    name: name.trim(),
    phone: phone.trim(),
    created_at: now(),
  });
  // Initialize balance at 0
  await db.customer_balance.put({ customer_id: id, total_due: 0, last_updated: now() });
  return db.customers.get(id);
}

export async function updateCustomer(id, changes) {
  await db.customers.update(id, changes);
  return db.customers.get(id);
}

// ─── CUSTOMER BALANCE ─────────────────────────────────────────────────────────

export async function getBalance(customer_id) {
  const rec = await db.customer_balance.get(customer_id);
  return rec ? Number(rec.total_due) : 0;
}

export async function getAllCustomersWithBalance() {
  const customers = await getCustomers();
  return Promise.all(customers.map(async c => {
    const [balance, lastDate] = await Promise.all([
      getBalance(c.id),
      getLastTransaction(c.id),
    ]);
    return { ...c, balance, lastDate };
  }));
}

// Returns the ISO string of the most recent bill or payment for a customer
export async function getLastTransaction(customer_id) {
  const [bills, payments] = await Promise.all([
    db.bills.where('customer_id').equals(customer_id).toArray(),
    db.payments.where('customer_id').equals(customer_id).toArray(),
  ]);
  const dates = [
    ...bills.map(b => b.created_at),
    ...payments.map(p => p.created_at),
  ].sort().reverse();
  return dates[0] || null;
}

async function _updateBalance(customer_id, delta) {
  const current = await getBalance(customer_id);
  const newDue = +(current + delta).toFixed(2);
  await db.customer_balance.put({ customer_id, total_due: newDue, last_updated: now() });
  return newDue;
}

// ─── ITEMS (Product Catalog) ──────────────────────────────────────────────────

export async function getItems() {
  return db.items.orderBy('name').toArray();
}

export async function searchItems(query) {
  const q = query.toLowerCase().trim();
  const all = await db.items.toArray();
  return all.filter(i => i.name.toLowerCase().includes(q));
}

export async function createItem({ name, price, unit = 'piece' }) {
  const id = await db.items.add({ name: name.trim(), price: Number(price), unit, created_at: now() });
  return db.items.get(id);
}

export async function updateItem(id, changes) {
  await db.items.update(id, changes);
}

export async function deleteItem(id) {
  await db.transaction('rw', [db.items, db.deleted_records], async () => {
    await db.items.delete(id);
    await db.deleted_records.add({ table_name: 'items', record_local_id: id });
  });
}

// ─── BILLS ────────────────────────────────────────────────────────────────────

export async function createBill({ customer_id, bill_items_data, payment_amount = 0, payment_type = 'CREDIT', gst_rate = 0, gst_amount = 0, previous_balance = 0 }) {
  if (!bill_items_data || bill_items_data.length === 0) throw new Error('Add at least one item');
  if (payment_amount < 0) throw new Error('Payment cannot be negative');

  const subtotal     = bill_items_data.reduce((s, i) => s + i.total_price, 0);
  const total_amount = +(subtotal + gst_amount).toFixed(2);

  // Grand total = current bill + any outstanding previous balance
  const grand_total = +(total_amount + previous_balance).toFixed(2);

  if (payment_amount > grand_total + 0.01) throw new Error(`Payment cannot exceed grand total ${grand_total.toFixed(2)}`);

  // credit_amount is how much of THIS bill is unpaid (can be negative if paying towards old dues too)
  const credit_amount = +(total_amount - payment_amount).toFixed(2);

  // Store credit_amount so deleteBill can accurately reverse it later
  const bill_id = await db.bills.add({
    customer_id, total_amount, gst_rate, gst_amount, subtotal,
    credit_amount,
    created_at: now(),
  });

  for (const item of bill_items_data) {
    await db.bill_items.add({ bill_id, ...item });
  }

  if (payment_amount > 0) {
    await db.payments.add({ customer_id, bill_id, amount_paid: payment_amount, payment_type, created_at: now() });
  }

  await _updateBalance(customer_id, credit_amount);

  return { bill_id, total_amount, subtotal, gst_rate, gst_amount, credit_amount, payment_amount };
}

export async function getBillsByCustomer(customer_id) {
  return db.bills.where('customer_id').equals(customer_id).reverse().sortBy('created_at');
}

export async function getBillById(bill_id) {
  return db.bills.get(bill_id);
}

// Edit a bill: replaces items, recalculates GST, adjusts customer balance by the diff.
// Also updates credit_amount so future deleteBill reverses correctly.
export async function updateBill(bill_id, { bill_items_data, gst_rate = 0, gst_amount = 0 }) {
  const bill = await db.bills.get(bill_id);
  if (!bill) throw new Error('Bill not found');

  const subtotal     = bill_items_data.reduce((s, i) => s + i.total_price, 0);
  const new_total    = +(subtotal + gst_amount).toFixed(2);
  const old_total    = Number(bill.total_amount);
  const delta        = +(new_total - old_total).toFixed(2);

  // Recalculate credit_amount: new total minus what was paid at bill-creation time
  const linkedPayments = await getPaymentsByBill(bill_id);
  const paidAtCreation = linkedPayments.reduce((s, p) => s + Number(p.amount_paid), 0);
  const new_credit_amount = +(new_total - paidAtCreation).toFixed(2);

  await db.transaction('rw', [db.bills, db.bill_items, db.customer_balance], async () => {
    await db.bill_items.where('bill_id').equals(bill_id).delete();
    for (const item of bill_items_data) {
      await db.bill_items.add({ bill_id, ...item });
    }
    await db.bills.update(bill_id, {
      total_amount: new_total, subtotal, gst_rate, gst_amount,
      credit_amount: new_credit_amount,
    });
    if (delta !== 0) await _updateBalance(bill.customer_id, delta);
  });

  return { bill_id, new_total, old_total, delta };
}

// Delete a bill: reverses EXACTLY the credit_amount that was charged to balance when the bill was created.
// Uses stored credit_amount (new bills) or falls back to total - linked-payments (old bills).
export async function deleteBill(bill_id) {
  const bill = await db.bills.get(bill_id);
  if (!bill) throw new Error('Bill not found');

  // Prefer stored credit_amount (accurate) — fallback for bills created before this fix
  let amountToReverse;
  if (bill.credit_amount !== undefined && bill.credit_amount !== null) {
    amountToReverse = +Number(bill.credit_amount).toFixed(2);
  } else {
    const payments   = await getPaymentsByBill(bill_id);
    const paidAmount = payments.reduce((s, p) => s + Number(p.amount_paid), 0);
    amountToReverse  = +(Number(bill.total_amount) - paidAmount).toFixed(2);
  }

  await db.transaction('rw', [db.bills, db.bill_items, db.payments, db.customer_balance, db.deleted_records], async () => {
    // Soft deletion queue tracking
    const itemsToDelete = await db.bill_items.where('bill_id').equals(bill_id).toArray();
    for (const i of itemsToDelete) {
      await db.deleted_records.add({ table_name: 'bill_items', record_local_id: i.id });
    }
    const paymentsToDelete = await db.payments.where('bill_id').equals(bill_id).toArray();
    for (const p of paymentsToDelete) {
      await db.deleted_records.add({ table_name: 'payments', record_local_id: p.id });
    }
    await db.deleted_records.add({ table_name: 'bills', record_local_id: bill_id });

    // Actual local hard deletion
    await db.bill_items.where('bill_id').equals(bill_id).delete();
    await db.payments.where('bill_id').equals(bill_id).delete();
    await db.bills.delete(bill_id);
    await _updateBalance(bill.customer_id, -amountToReverse);
  });

  return { bill_id, reversed: amountToReverse };
}

// Manual balance adjustment — PIN-protected action, use when balance is wrong (e.g., already negative)
export async function adjustBalance(customer_id, newBalance) {
  const current = await getBalance(customer_id);
  const delta = +(newBalance - current).toFixed(2);
  await _updateBalance(customer_id, delta);
  return newBalance;
}

export async function getBillItems(bill_id) {
  return db.bill_items.where('bill_id').equals(bill_id).toArray();
}

export async function getPaymentsByBill(bill_id) {
  return db.payments.where('bill_id').equals(Number(bill_id)).toArray();
}

// ─── PAYMENTS ─────────────────────────────────────────────────────────────────

export async function addPayment({ customer_id, bill_id = null, amount_paid, payment_type = 'CASH' }) {
  if (amount_paid <= 0) throw new Error('Payment amount must be positive');
  const balance = await getBalance(customer_id);
  if (amount_paid > balance) throw new Error('Payment exceeds outstanding balance');

  await db.payments.add({ customer_id, bill_id, amount_paid, payment_type, created_at: now() });
  const newBalance = await _updateBalance(customer_id, -amount_paid);
  return newBalance;
}

export async function getPaymentsByCustomer(customer_id) {
  return db.payments.where('customer_id').equals(customer_id).reverse().sortBy('created_at');
}

// ─── HISTORY (merged bills + payments) ───────────────────────────────────────

export async function getCustomerHistory(customer_id) {
  const bills    = await getBillsByCustomer(customer_id);
  const payments = await getPaymentsByCustomer(customer_id);

  const events = [
    ...bills.map(b => ({ ...b, _type: 'BILL' })),
    ...payments.map(p => ({ ...p, _type: 'PAYMENT' })),
  ];

  return events.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
}

// ─── STATS ────────────────────────────────────────────────────────────────────

export async function getTotalOutstanding() {
  const records = await db.customer_balance.toArray();
  return records.reduce((s, r) => s + Number(r.total_due), 0);
}

export async function getCustomersWithDues() {
  const all = await getAllCustomersWithBalance();
  return all.filter(c => c.balance > 0).sort((a, b) => b.balance - a.balance);
}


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
    exportedAt: new Date().toISOString(),
    version: 1,
    customers, items, bills, bill_items, payments, customer_balance,
  };
}

// ─── PAYMENT RECEIPT ──────────────────────────────────────────────────────────

export async function getPaymentById(id) {
  return db.payments.get(Number(id));
}

// ─── RESET + SEED ─────────────────────────────────────────────────────────────

export async function resetAll() {
  await db.transaction('rw',
    [db.customers, db.items, db.bills, db.bill_items, db.payments, db.customer_balance, db.deleted_records],
    async () => {
      await Promise.all([
        db.customers.clear(),
        db.items.clear(),
        db.bills.clear(),
        db.bill_items.clear(),
        db.payments.clear(),
        db.customer_balance.clear(),
      ]);
      await db.deleted_records.add({ table_name: 'ALL', record_local_id: 'ALL' });
    }
  );
}

/** 
 * Clears ALL transaction history and customer records.
 * Leaves the Items (Flower Catalog) and backup_config safe.
 */
export async function clearUserData() {
  await db.transaction('rw',
    [db.customers, db.bills, db.bill_items, db.payments, db.customer_balance, db.deleted_records],
    async () => {
      await Promise.all([
        db.customers.clear(),
        db.bills.clear(),
        db.bill_items.clear(),
        db.payments.clear(),
        db.customer_balance.clear(),
        db.deleted_records.clear(),
      ]);
    }
  );
}

export async function resetItemsOnly() {
  await db.transaction('rw', [db.items, db.deleted_records], async () => {
    await db.items.clear();
    await db.deleted_records.add({ table_name: 'items', record_local_id: 'ALL' });
  });
}

export async function seedItems(items) {
  const created_at = new Date().toISOString();
  return db.items.bulkAdd(items.map(item => ({ ...item, created_at })));
}

export async function seedMissingItems(catalog) {
  const existing = await db.items.toArray();
  const existingNames = new Set(existing.map(i => i.name.toLowerCase()));
  const missing = catalog.filter(item => !existingNames.has(item.name.toLowerCase()));
  if (missing.length > 0) {
    const created_at = new Date().toISOString();
    await db.items.bulkAdd(missing.map(item => ({ ...item, created_at })));
    return missing.length;
  }
  return 0;
}

// ─── REPORTS ──────────────────────────────────────────────────────────────────

// Sales report for a date range. fromDate and toDate are JS Date objects (start of day / end of day).
export async function getSalesReport(fromDate, toDate) {
  const [allBills, allPayments, allCustomers] = await Promise.all([
    db.bills.toArray(),
    db.payments.toArray(),
    db.customers.toArray(),
  ]);

  // Build a quick customer name lookup
  const customerMap = {};
  allCustomers.forEach(c => { customerMap[c.id] = c.name; });

  const inRange = (iso) => {
    const d = new Date(iso);
    return d >= fromDate && d <= toDate;
  };

  const bills    = allBills.filter(b => inRange(b.created_at));
  const payments = allPayments.filter(p => inRange(p.created_at));

  const totalBilled    = +bills.reduce((s, b) => s + Number(b.total_amount), 0).toFixed(2);
  const totalCollected = +payments.reduce((s, p) => s + Number(p.amount_paid), 0).toFixed(2);
  const cashCollected  = +payments.filter(p => p.payment_type === 'CASH').reduce((s, p) => s + Number(p.amount_paid), 0).toFixed(2);
  const upiCollected   = +payments.filter(p => p.payment_type === 'UPI').reduce((s, p) => s + Number(p.amount_paid), 0).toFixed(2);
  const creditGiven    = +(totalBilled - totalCollected).toFixed(2);

  // Unique customers billed in period
  const uniqueCustomers = new Set(bills.map(b => b.customer_id)).size;

  // Attach customer names to bills for display
  const billsWithNames = bills.map(b => ({ ...b, customer_name: customerMap[b.customer_id] || '—' }))
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  return {
    bills: billsWithNames,
    payments,
    totalBilled,
    totalCollected,
    cashCollected,
    upiCollected,
    creditGiven,
    billCount: bills.length,
    paymentCount: payments.length,
    uniqueCustomers,
  };
}

// Outstanding report: all customers with balance > 0, sorted by highest due
export async function getOutstandingReport() {
  const customers = await getAllCustomersWithBalance();
  const withDues  = customers.filter(c => c.balance > 0).sort((a, b) => b.balance - a.balance);
  const total     = +withDues.reduce((s, c) => s + c.balance, 0).toFixed(2);
  return { customers: withDues, total };
}

// ─── GLOBAL SEARCH ────────────────────────────────────────────────────────────

// Search across customers (name/phone), bills (by ID), and bill_items (by item name).
// Returns { customers, bills, itemBills } — each capped at 5 results.
export async function globalSearch(rawQuery) {
  const q = rawQuery.trim().toLowerCase();
  if (q.length < 1) return { customers: [], bills: [], itemBills: [] };

  const [allCustomers, allBills, allBillItems] = await Promise.all([
    db.customers.toArray(),
    db.bills.toArray(),
    db.bill_items.toArray(),
  ]);

  // Build lookup maps
  const customerMap = {};
  allCustomers.forEach(c => { customerMap[c.id] = c; });
  const billMap = {};
  allBills.forEach(b => { billMap[b.id] = b; });

  // 1. Customer matches (name or phone)
  const customers = allCustomers
    .filter(c => c.name.toLowerCase().includes(q) || (c.phone && c.phone.includes(q)))
    .slice(0, 5);

  // Helper: generate invoice number the same way PrintBill.jsx does
  const buildInvoice = (billId, dateStr) => {
    const d   = new Date(dateStr);
    const day = String(d.getDate()).padStart(2, '0');
    const mon = d.toLocaleString('en', { month: 'short' }).toUpperCase();
    const yr  = String(d.getFullYear()).slice(2);
    return `INV-${day}${mon}${yr}#${String(billId).padStart(4, '0')}`;
  };

  // 2. Bill match — by raw ID (#12 / 12) OR by invoice string (INV-14APR26#0012)
  const billIdQuery = q.replace(/^#/, '');
  const bills = allBills
    .filter(b => {
      const idMatch      = !isNaN(billIdQuery) && billIdQuery !== '' && String(b.id).startsWith(billIdQuery);
      const invoiceMatch = buildInvoice(b.id, b.created_at).toLowerCase().includes(q);
      return idMatch || invoiceMatch;
    })
    .slice(0, 5)
    .map(b => ({ ...b, customer: customerMap[b.customer_id] }));


  // 3. Item name matches — group by bill, each with matching items
  const matchedItems = allBillItems.filter(i => i.item_name.toLowerCase().includes(q));
  const seenBills = new Set();
  const itemBills = [];
  for (const item of matchedItems) {
    if (seenBills.has(item.bill_id)) continue;
    seenBills.add(item.bill_id);
    const bill     = billMap[item.bill_id];
    if (!bill) continue;
    const customer = customerMap[bill.customer_id];
    const items    = matchedItems.filter(i => i.bill_id === item.bill_id);
    itemBills.push({ bill, customer, items });
    if (itemBills.length >= 5) break;
  }

  return { customers, bills, itemBills };
}
