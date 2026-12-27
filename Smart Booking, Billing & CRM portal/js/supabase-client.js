/**
 * SmartBiz Portal — Supabase Client Configuration (Phase 2)
 * ---------------------------------------------------------
 * Initializes the `@supabase/supabase-js` v2 client loaded via CDN.
 * - `storageKey` + explicit `window.localStorage` keep sessions persistent
 *   across reloads on both `localhost` and `127.0.0.1`.
 * - `detectSessionInUrl: false` prevents Supabase from interfering with
 *   our app's hash-based routing (`#booking`, `#dashboard`, `#billing`, `#services`).
 */

window.SmartBiz = window.SmartBiz || {};

(function (app) {
  const SUPABASE_URL = 'https://lnhuzwgdtmamhfhvland.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_RCyoQ0ge1Npf3jYsoTNHxw_eN_F4eIg';

  let client = null;

  function getClient() {
    if (client) return client;
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      console.error('Supabase JS SDK failed to load from CDN.');
      return null;
    }
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: 'smartbiz_supabase_auth_v1',
        storage: window.localStorage
      }
    });
    return client;
  }

  app.supabaseConfig = {
    url: SUPABASE_URL,
    publishableKey: SUPABASE_PUBLISHABLE_KEY
  };

  app.getSupabase = getClient;
})(window.SmartBiz);
