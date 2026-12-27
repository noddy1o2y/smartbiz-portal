/**
 * SmartBiz Portal — Main Application Shell & Router (Phase 2)
 * ------------------------------------------------------------
 * - Keeps `Booking` publicly accessible for customers.
 * - Protects `Dashboard`, `Billing`, and `Services` behind Supabase Owner Auth.
 * - Restores session automatically on load & syncs live pending booking badges.
 */

window.SmartBiz = window.SmartBiz || {};

(function (app) {
  const VALID_VIEWS = ['booking', 'dashboard', 'billing', 'services'];
  const PROTECTED_VIEWS = new Set(['dashboard', 'billing', 'services']);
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

  function navigate(viewName, updateHash = true) {
    const target = VALID_VIEWS.includes(viewName) ? viewName : 'booking';

    // Gate protected owner tabs with a smooth Login modal prompt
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
        app.views[target].render(); // Renders inline auth gate card
      }
      app.auth.openLoginModal(target);

      if (updateHash && window.location.hash !== `#${target}`) {
        history.replaceState(null, '', `#${target}`);
      }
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

    // Restore Supabase Auth session before deciding whether protected tabs open
    // Note: Keep the auth callback side-effect free of direct DB calls (deferred in auth.js)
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

  document.addEventListener('DOMContentLoaded', init);
})(window.SmartBiz);
