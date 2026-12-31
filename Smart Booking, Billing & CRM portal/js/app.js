/**
 * SmartBiz Portal — Main Application Shell & Router (Phase 3: Multi-Tenant SaaS)
 * ------------------------------------------------------------------------------
 * - Keeps `Booking` publicly accessible for customers (`?biz=salon-slug`).
 * - Protects `Dashboard`, `Billing`, and `Services` behind Supabase Owner Auth.
 * - Gates `Billing` behind the ₹499 Pro plan with a direct UPI/WhatsApp upgrade modal.
 * - Restores session automatically on load & syncs live pending booking badges.
 */

window.SmartBiz = window.SmartBiz || {};

(function (app) {
  const VALID_VIEWS = ['booking', 'dashboard', 'billing', 'services'];
  const PROTECTED_VIEWS = new Set(['dashboard', 'billing', 'services']);
  const PRO_ONLY_VIEWS = new Set(['billing']);

  // Change this to your real WhatsApp number (with 91 country code, no + or spaces)
  const SUPPORT_WHATSAPP = '919876543210';

  let currentView = 'booking';

  function getCurrentView() {
    return currentView;
  }

  function updatePendingBadge() {
    const loggedIn = app.auth && app.auth.isAuthenticated();
    const pendingCount = loggedIn
      ? app.storage.getBookings().filter((b) => b.status === 'Pending').length
      : 0;

    const desktopBadge = document.getElementById('navPendingBadge');
    const mobileBadge = document.getElementById('mobilePendingBadge');

    [desktopBadge, mobileBadge].forEach((el) => {
      if (!el) return;
      if (loggedIn && pendingCount > 0) {
        el.textContent = pendingCount;
        el.hidden = false;
      } else {
        el.hidden = true;
      }
    });
  }

  // Update the page title with the active business name when loaded from Supabase
  function applyBusinessBranding(biz) {
    if (!biz) return;
    if (biz.name) {
      document.title = `${biz.name} — SmartBiz Portal`;
    }
    const modePill = document.getElementById('viewModePill');
    if (modePill && biz.plan === 'pro' && app.auth && app.auth.isAuthenticated()) {
      modePill.title = 'Pro Plan (₹499/mo) Active';
    }
  }

  // Clean upgrade modal for Basic (₹199/mo) owners who tap Pro features
  function openUpgradeModal(featureName) {
    const biz = app.getCurrentBusiness ? app.getCurrentBusiness() : null;
    const bizName = biz && biz.name ? biz.name : 'my business';
    const waText = encodeURIComponent(
      `Hi! I want to upgrade ${bizName} to the SmartBiz Pro Plan (₹499/mo) via UPI to unlock ${featureName}.`
    );
    const waLink = `https://wa.me/${SUPPORT_WHATSAPP}?text=${waText}`;

    const message =
      `GST Billing, PDF Invoices, Customer CRM, and Revenue Reports are part of the SmartBiz Pro Plan (₹499/month).\n\n` +
      `Pay via UPI and send us a quick screenshot on WhatsApp—we'll unlock Pro for your account immediately!`;

    if (app.utils && typeof app.utils.confirmDialog === 'function') {
      app.utils.confirmDialog({
        title: `Unlock ${featureName} — Pro Plan (₹499/mo)`,
        message,
        confirmLabel: 'Upgrade via WhatsApp',
        onConfirm: () => {
          window.open(waLink, '_blank', 'noopener,noreferrer');
        }
      });
    } else {
      alert(message);
    }
  }

  function navigate(viewName, updateHash = true) {
    const target = VALID_VIEWS.includes(viewName) ? viewName : 'booking';

    // 1. Gate protected owner tabs behind Supabase Owner Auth
    if (PROTECTED_VIEWS.has(target) && !app.auth.isAuthenticated()) {
      currentView = target;
      VALID_VIEWS.forEach((v) => {
        const section = document.getElementById(`view-${v}`);
        if (section) section.classList.toggle('active', v === target);
      });
      document.querySelectorAll('[data-nav]').forEach((el) => {
        el.classList.toggle('active', el.getAttribute('data-nav') === target);
      });

      const modePill = document.getElementById('viewModePill');
      if (modePill) {
        modePill.textContent = 'Owner Locked';
        modePill.classList.add('admin');
      }

      if (app.views && app.views[target]) {
        app.views[target].render();
      }
      app.auth.openLoginModal(target);

      if (updateHash && window.location.hash !== `#${target}`) {
        history.replaceState(null, '', `#${target}`);
      }
      return;
    }

    // 2. Gate Pro-only tabs (Billing) if the business is loaded and on the Basic (₹199) plan
    const biz = app.getCurrentBusiness ? app.getCurrentBusiness() : null;
    if (
      PRO_ONLY_VIEWS.has(target) &&
      biz &&
      typeof app.isProPlan === 'function' &&
      !app.isProPlan(biz)
    ) {
      openUpgradeModal('GST Billing & Invoices');
      return;
    }

    currentView = target;

    VALID_VIEWS.forEach((v) => {
      const section = document.getElementById(`view-${v}`);
      if (section) section.classList.toggle('active', v === target);
    });

    document.querySelectorAll('[data-nav]').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-nav') === target);
    });

    const modePill = document.getElementById('viewModePill');
    if (modePill) {
      const isPublic = target === 'booking';
      modePill.textContent = isPublic ? 'Public View' : 'Owner View';
      modePill.classList.toggle('admin', !isPublic);
    }

    if (app.views && app.views[target] && typeof app.views[target].render === 'function') {
      app.views[target].render();
    }

    updatePendingBadge();

    if (updateHash && window.location.hash !== `#${target}`) {
      history.replaceState(null, '', `#${target}`);
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function initModals() {
    const backdrop = document.getElementById('modalBackdrop');
    const closeBtn = document.getElementById('modalCloseBtn');

    if (closeBtn) closeBtn.addEventListener('click', app.utils.closeModal);

    if (backdrop) {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) app.utils.closeModal();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && backdrop && !backdrop.hidden) {
        app.utils.closeModal();
      }
    });
  }

  function initAuthButtons() {
    const loginBtn = document.getElementById('btnOwnerLogin');
    const logoutBtn = document.getElementById('btnOwnerLogout');

    if (loginBtn) {
      loginBtn.addEventListener('click', () => {
        app.auth.openLoginModal('dashboard');
      });
    }

    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => {
        app.utils.confirmDialog({
          title: 'Sign Out?',
          message: 'Sign out of the Owner Portal? You can still view the public booking page.',
          confirmLabel: 'Sign Out',
          onConfirm: () => app.auth.signOut()
        });
      });
    }
  }

  async function init() {
    initModals();
    initAuthButtons();

    document.querySelectorAll('[data-nav]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (el.tagName === 'A') e.preventDefault();
        navigate(el.getAttribute('data-nav'));
      });
    });

    // Load active business from URL (?biz=slug) if supabase-client.js supports it
    if (typeof app.loadCurrentBusiness === 'function') {
      try {
        const biz = await app.loadCurrentBusiness();
        applyBusinessBranding(biz);
      } catch (err) {
        console.warn('Could not load business context:', err);
      }
    }

    // Restore Supabase Auth session before deciding whether protected tabs open
    await app.auth.initAuth((event) => {
      updatePendingBadge();
      if (event === 'SIGNED_OUT') {
        app.updatePendingBadge();
      }
    });

    if (app.auth.isAuthenticated()) {
      app.storage
        .fetchBookings()
        .then(() => updatePendingBadge())
        .catch(() => {});
    }

    const initialHash = window.location.hash.replace('#', '');
    navigate(VALID_VIEWS.includes(initialHash) ? initialHash : 'booking', false);

    window.addEventListener('hashchange', () => {
      const next = window.location.hash.replace('#', '');
      if (VALID_VIEWS.includes(next) && next !== currentView) {
        navigate(next, false);
      }
    });
  }

  app.navigate = navigate;
  app.getCurrentView = getCurrentView;
  app.updatePendingBadge = updatePendingBadge;
  app.openUpgradeModal = openUpgradeModal;

  document.addEventListener('DOMContentLoaded', init);
})(window.SmartBiz);
