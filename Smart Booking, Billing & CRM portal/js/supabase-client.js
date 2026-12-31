/**
 * SmartBiz Portal — Supabase Client Configuration (Phase 3: Multi-Tenant SaaS)
 * ----------------------------------------------------------------------------
 * Initializes the `@supabase/supabase-js` v2 client loaded via CDN.
 * - `storageKey` + explicit `window.localStorage` keep sessions persistent
 *   across reloads on both `localhost` and `127.0.0.1`.
 * - `detectSessionInUrl: false` prevents Supabase from interfering with
 *   our app's hash-based routing (`#booking`, `#dashboard`, `#billing`, `#services`).
 * - Adds multi-tenant `?biz=slug` helpers for ₹199 Basic / ₹499 Pro plans.
 */

window.SmartBiz = window.SmartBiz || {};

(function (app) {
  const SUPABASE_URL = 'https://lnhuzwgdtmamhfhvland.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_RCyoQ0ge1Npf3jYsoTNHxw_eN_F4eIg';

  let client = null;
  let currentBusiness = null;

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

  // Read ?biz=slug from URL (defaults to 'aura-luxe' so your existing link keeps working)
  function getBusinessSlug() {
    const params = new URLSearchParams(window.location.search);
    const slug = params.get('biz');
    return slug && slug.trim() ? slug.trim().toLowerCase() : 'aura-luxe';
  }

  // Fetch the active business row from Supabase
  async function loadCurrentBusiness(slug) {
    const sb = getClient();
    if (!sb) return null;

    const targetSlug = slug || getBusinessSlug();
    const { data, error } = await sb
      .from('businesses')
      .select('*')
      .eq('slug', targetSlug)
      .single();

    if (error || !data) {
      console.warn('Business not found for slug:', targetSlug, error);
      return null;
    }

    currentBusiness = data;
    return data;
  }

  // Fetch active services for a given business_id (uses your `active` column)
  async function loadActiveServices(businessId) {
    const sb = getClient();
    if (!sb || !businessId) return [];

    const { data, error } = await sb
      .from('services')
      .select('*')
      .eq('business_id', businessId)
      .eq('active', true)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Failed to load services:', error);
      return [];
    }
    return data || [];
  }

  // Helper to check if the current business is on the ₹499 Pro plan
  function isProPlan(business) {
    const biz = business || currentBusiness;
    return Boolean(biz && biz.plan === 'pro');
  }

  app.supabaseConfig = {
    url: SUPABASE_URL,
    publishableKey: SUPABASE_PUBLISHABLE_KEY
  };

  app.getSupabase = getClient;
  app.getBusinessSlug = getBusinessSlug;
  app.loadCurrentBusiness = loadCurrentBusiness;
  app.loadActiveServices = loadActiveServices;
  app.getCurrentBusiness = function () { return currentBusiness; };
  app.isProPlan = isProPlan;
})(window.SmartBiz);
