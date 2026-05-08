// ─── Editable Shop Config Service ────────────────────────────────────────────
// Values are stored in localStorage so they survive rebuilds.
// Falls back to the hardcoded constants if nothing has been saved yet.

import {
  SHOP_NAME       as DEFAULT_NAME,
  SHOP_PROPRIETOR as DEFAULT_PROP,
  SHOP_CATEGORY   as DEFAULT_CAT,
  SHOP_ADDRESS    as DEFAULT_ADDR,
  SHOP_PHONE      as DEFAULT_PHONE,
  SHOP_EMAIL      as DEFAULT_EMAIL,
  SHOP_TRADEMARK  as DEFAULT_TM,
  SHOP_TAGLINE    as DEFAULT_TAGLINE,
  SHOP_MOTTO      as DEFAULT_MOTTO,
} from '../constants/config';

const KEY = 'svl_shop_config';

const DEFAULTS = {
  name:       DEFAULT_NAME,
  proprietor: DEFAULT_PROP,
  category:   DEFAULT_CAT,
  address:    DEFAULT_ADDR,
  phone:      DEFAULT_PHONE,
  email:      DEFAULT_EMAIL,
  trademark:  DEFAULT_TM,
  tagline:    DEFAULT_TAGLINE,
  motto:      DEFAULT_MOTTO,
};

/** Read the current config (localStorage → hardcoded fallback) */
export function getShopConfig() {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored) return { ...DEFAULTS, ...JSON.parse(stored) };
  } catch { /* ignore parse errors */ }
  return { ...DEFAULTS };
}

/** Save an updated config object back to localStorage */
export function saveShopConfig(updates) {
  const merged = { ...getShopConfig(), ...updates };
  localStorage.setItem(KEY, JSON.stringify(merged));
  return merged;
}

/** Reset to hardcoded defaults */
export function resetShopConfig() {
  localStorage.removeItem(KEY);
  return { ...DEFAULTS };
}

