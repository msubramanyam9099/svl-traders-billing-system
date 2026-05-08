import { db } from './db';
import { supabase } from './supabaseClient';

/**
 * Pushes all local IndexedDB data to Supabase.
 * Uses `local_id` as the conflict resolution column to safely upsert existing data.
 */
export async function pushFullDatabaseToCloud() {
  try {
    // 0. Process Deletions Queue first
    const deletedRecords = await db.deleted_records.toArray();
    for (const record of deletedRecords) {
      if (record.table_name === 'ALL') {
        const tables = ['customers', 'items', 'bills', 'bill_items', 'payments', 'customer_balance'];
        for (const t of tables) {
          await supabase.from(t).delete().gte('local_id', 0);
        }
      } else if (record.record_local_id === 'ALL') {
        await supabase.from(record.table_name).delete().gte('local_id', 0);
      } else {
        await supabase.from(record.table_name).delete().eq('local_id', record.record_local_id);
      }
      await db.deleted_records.delete(record.id);
    }

    // 1. Fetch current local state
    const [customers, items, bills, bill_items, payments, customer_balance] = await Promise.all([
      db.customers.toArray(),
      db.items.toArray(),
      db.bills.toArray(),
      db.bill_items.toArray(),
      db.payments.toArray(),
      db.customer_balance.toArray(),
    ]);

    // Format for Supabase (mapping 'id' to 'local_id')
    const formatData = (arr) => arr.map(row => {
      const { id, ...rest } = row;
      return { local_id: id, ...rest };
    });

    if (customers.length > 0) {
      const { error } = await supabase.from('customers').upsert(formatData(customers), { onConflict: 'local_id' });
      if (error) throw new Error(`Customers sync failed: ${error.message}`);
    }
    if (items.length > 0) {
      const { error } = await supabase.from('items').upsert(formatData(items), { onConflict: 'local_id' });
      if (error) throw new Error(`Items sync failed: ${error.message}`);
    }
    if (bills.length > 0) {
      const mappedBills = bills.map(b => {
        const { id, customer_id, ...rest } = b;
        return { local_id: id, customer_local_id: customer_id, ...rest };
      });
      const { error } = await supabase.from('bills').upsert(mappedBills, { onConflict: 'local_id' });
      if (error) throw new Error(`Bills sync failed: ${error.message}`);
    }
    if (bill_items.length > 0) {
      const mappedItems = bill_items.map(bi => {
        const { id, bill_id, ...rest } = bi;
        return { local_id: id, bill_local_id: bill_id, ...rest };
      });
      const { error } = await supabase.from('bill_items').upsert(mappedItems, { onConflict: 'local_id' });
      if (error) throw new Error(`Bill Items sync failed: ${error.message}`);
    }
    if (payments.length > 0) {
      const mappedPayments = payments.map(p => {
        const { id, customer_id, bill_id, ...rest } = p;
        return { local_id: id, customer_local_id: customer_id, bill_local_id: bill_id, ...rest };
      });
      const { error } = await supabase.from('payments').upsert(mappedPayments, { onConflict: 'local_id' });
      if (error) throw new Error(`Payments sync failed: ${error.message}`);
    }
    if (customer_balance.length > 0) {
      const mappedBalances = customer_balance.map(cb => {
        const { customer_id, ...rest } = cb;
        return { customer_local_id: customer_id, ...rest };
      });
      const { error } = await supabase.from('customer_balance').upsert(mappedBalances, { onConflict: 'customer_local_id' });
      if (error) throw new Error(`Balance sync failed: ${error.message}`);
    }

    return { success: true };
  } catch (error) {
    console.error('Cloud Sync Error:', error);
    return { success: false, error: error.message };
  }
}

/**
 * atomic reverse-sync: Wipes local database and fully restores from Supabase.
 */
export async function pullFullDatabaseFromCloud() {
  try {
    const tables = ['customers', 'items', 'bills', 'bill_items', 'payments', 'customer_balance'];
    const cloudData = {};
    
    // 1. Fetch all heavily
    for (const t of tables) {
      const { data, error } = await supabase.from(t).select('*');
      if (error) throw new Error(`Download failed for ${t}: ${error.message}`);
      cloudData[t] = data || [];
    }

    // 2. Map Cloud structure back to Local Index structure
    const mapToLocal = (arr, mappings = {}) => arr.map(row => {
      // Remove the randomly generated UUID used for cloud primary key
      const { id: cloudUUID, local_id, ...rest } = row;
      const localRow = { ...rest };
      
      // If it has a local_id, that becomes its actual primary key in Dexie
      if (local_id !== undefined && local_id !== null) {
        localRow.id = Number(local_id);
      }

      // Restore specific foreign-key structures
      for (const [cloudKey, localKey] of Object.entries(mappings)) {
        if (localRow[cloudKey] !== undefined) {
          localRow[localKey] = Number(localRow[cloudKey]);
          delete localRow[cloudKey];
        }
      }
      return localRow;
    });

    const localCustomers = mapToLocal(cloudData.customers);
    const localItems     = mapToLocal(cloudData.items);
    const localBills     = mapToLocal(cloudData.bills, { customer_local_id: 'customer_id' });
    const localBillItems = mapToLocal(cloudData.bill_items, { bill_local_id: 'bill_id' });
    const localPayments  = mapToLocal(cloudData.payments, { customer_local_id: 'customer_id', bill_local_id: 'bill_id' });
    const localBalance   = mapToLocal(cloudData.customer_balance, { customer_local_id: 'customer_id' });

    // 3. Atomically overwrite Dexie storage (If it fails, it rolls back entirely!)
    await db.transaction('rw', [db.customers, db.items, db.bills, db.bill_items, db.payments, db.customer_balance, db.deleted_records], async () => {
      
      await db.customers.clear();
      if (localCustomers.length) await db.customers.bulkAdd(localCustomers);

      await db.items.clear();
      if (localItems.length) await db.items.bulkAdd(localItems);

      await db.bills.clear();
      if (localBills.length) await db.bills.bulkAdd(localBills);

      await db.bill_items.clear();
      if (localBillItems.length) await db.bill_items.bulkAdd(localBillItems);

      await db.payments.clear();
      if (localPayments.length) await db.payments.bulkAdd(localPayments);

      await db.customer_balance.clear();
      if (localBalance.length) await db.customer_balance.bulkAdd(localBalance);

      // Clean the deletion queue perfectly
      await db.deleted_records.clear();
    });

    return { success: true };
  } catch (error) {
    console.error('Cloud Pull Error:', error);
    return { success: false, error: error.message };
  }
}
export async function nuclearWipeEverywhere() {
  const TABLES = ['payments', 'bill_items', 'bills', 'customer_balance', 'customers', 'items'];

  // ── Step 1: Wipe Supabase rows (order matters for FK constraints) ──────────
  for (const table of TABLES) {
    const { error } = await supabase.from(table).delete().gte('local_id', 0);
    if (error) {
      // Try alternative column name for customer_balance (uses customer_local_id)
      if (table === 'customer_balance') {
        const { error: e2 } = await supabase.from(table).delete().gte('customer_local_id', 0);
        if (e2) throw new Error(`Cloud wipe failed for ${table}: ${e2.message}`);
      } else {
        throw new Error(`Cloud wipe failed for ${table}: ${error.message}`);
      }
    }
  }

  // Also clear the deleted_records queue in cloud if it exists
  try { await supabase.from('deleted_records').delete().gte('id', 0); } catch {}

  // ── Step 2: Wipe local IndexedDB ──────────────────────────────────────────
  const { db } = await import('./db');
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
        db.deleted_records.clear(),
      ]);
    }
  );

  return { success: true };
}

/**
 * 🧹 HANDOVER WIPE — Deletes transactions/customers from Supabase AND local.
 * Leaves the ITEM CATALOG (FLOWERS) and SHOP CONFIG safe.
 */
export async function clearUserDataEverywhere() {
  // Order matters for FK constraints
  const TABLES = ['payments', 'bill_items', 'bills', 'customer_balance', 'customers'];

  // 1. Wipe Supabase rows
  for (const table of TABLES) {
    // Note: Use gte 'local_id', 0 to catch all rows. 
    // Supabase .delete() REQUIRES a filter to avoid accidentally wiping a whole table 
    // (though that's exactly what we want here, API enforces safety).
    let query = supabase.from(table).delete();
    
    if (table === 'customer_balance') {
      query = query.gte('customer_local_id', 0);
    } else {
      query = query.gte('local_id', 0);
    }

    const { error } = await query;
    if (error) throw new Error(`Cloud handover wipe failed for ${table}: ${error.message}`);
  }

  // 2. Clear local data
  const { clearUserData } = await import('./db');
  await clearUserData();

  return { success: true };
}
