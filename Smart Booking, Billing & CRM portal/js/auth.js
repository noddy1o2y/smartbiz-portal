/**
 * SmartBiz Portal — Owner Authentication Module (Supabase Auth)
 * --------------------------------------------------------------
 * Uses Supabase Email & Password authentication to protect owner views:
 *   - Public (unauthenticated): Customer Booking Page (`#booking`)
 *   - Protected (owner only):   Dashboard, Billing, Services
 *
 * IMPORTANT:
 * Database / RLS errors (like HTTP 403 / Postgres 42501) NEVER sign the
 * user out or wipe `currentSession`. Only an explicit `SIGNED_OUT` event
 * or clicking Logout clears the session.
 */

window.SmartBiz = window.SmartBiz || {};

(function (app) {
  let currentSession = null;
  let initialized = false;
  let pendingTargetView = null;

  function isAuthenticated() {
    return Boolean(currentSession && currentSession.user);
  }

  function getUser() {
    return currentSession ? currentSession.user : null;
  }

  function getUserEmail() {
    return getUser() ? getUser().email : '';
  }

  /**
   * Restores any existing Supabase auth session and subscribes to auth changes.
   */
  async function initAuth(onAuthChange) {
    const sb = app.getSupabase();
    if (!sb) return null;

    // 1. Register auth listener BEFORE reading session so no transition is missed.
    //    Keep this callback synchronous (no `await sb.from(...)` inside it!) to avoid
    //    the known Supabase JS v2 auth lock deadlock.
    if (!initialized) {
      initialized = true;
      sb.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT') {
          currentSession = null;
          if (app.storage && app.storage.clearPrivateCache) {
            app.storage.clearPrivateCache();
          }
        } else if (session) {
          currentSession = session;
        }
        // Intentionally ignore `null` on non-SIGNED_OUT events so transient
        // hydration/refresh glitches never accidentally log the owner out.

        updateAuthUI();

        if (typeof onAuthChange === 'function') {
          // Defer listener side-effects off the auth lock stack
          setTimeout(() => onAuthChange(event, currentSession), 0);
        }
      });
    }

    // 2. Restore persisted session from localStorage
    try {
      const { data, error } = await sb.auth.getSession();
      if (error) {
        console.warn('[SmartBiz Auth] getSession warning:', error.message);
      } else if (data && data.session) {
        currentSession = data.session;
      }
    } catch (err) {
      console.warn('[SmartBiz Auth] Failed to restore session:', err);
    }

    updateAuthUI();
    return currentSession;
  }

  /**
   * Re-checks the live Supabase session without ever wiping `currentSession`
   * on transient errors.
   */
  async function refreshSessionState() {
    const sb = app.getSupabase();
    if (!sb) return currentSession;
    try {
      const { data, error } = await sb.auth.getSession();
      if (!error && data && data.session) {
        currentSession = data.session;
        updateAuthUI();
      }
    } catch (_) {}
    return currentSession;
  }

  async function signIn(email, password) {
    const sb = app.getSupabase();
    if (!sb) {
      return { ok: false, error: 'Supabase client is unavailable. Check your internet connection.' };
    }
    const { data, error } = await sb.auth.signInWithPassword({
      email: email.trim(),
      password
    });
    if (error) {
      return { ok: false, error: friendlyAuthError(error.message) };
    }
    currentSession = data.session;
    updateAuthUI();
    return { ok: true, session: data.session };
  }

  /**
   * Explicit user-initiated sign out ONLY.
   */
  async function signOut() {
    const sb = app.getSupabase();
    if (!sb) return;
    const { error } = await sb.auth.signOut();
    if (error) {
      app.utils.showToast(`Sign out failed: ${error.message}`, 'error');
      return;
    }
    currentSession = null;
    app.storage.clearPrivateCache();
    updateAuthUI();
    app.utils.showToast('Signed out of Owner Portal.', 'info');
    app.navigate('booking');
  }

  function friendlyAuthError(msg) {
    const lower = String(msg || '').toLowerCase();
    if (lower.includes('invalid login credentials')) {
      return 'Invalid email or password. Please verify your Owner credentials in Supabase Auth.';
    }
    if (lower.includes('email not confirmed')) {
      return 'Please confirm this email address in Supabase Authentication before signing in.';
    }
    return msg || 'Authentication failed. Please try again.';
  }

  /**
   * Updates the header Login/Logout button and lock icons on protected nav tabs.
   */
  function updateAuthUI() {
    const loggedIn = isAuthenticated();
    const loginBtn = document.getElementById('btnOwnerLogin');
    const logoutBtn = document.getElementById('btnOwnerLogout');
    const userChip = document.getElementById('ownerEmailChip');

    if (loginBtn) loginBtn.hidden = loggedIn;
    if (logoutBtn) logoutBtn.hidden = !loggedIn;
    if (userChip) {
      userChip.hidden = !loggedIn;
      userChip.textContent = loggedIn ? getUserEmail() : '';
      userChip.title = loggedIn ? `Signed in as ${getUserEmail()}` : '';
    }

    document.querySelectorAll('[data-protected="true"]').forEach((tab) => {
      tab.classList.toggle('is-locked', !loggedIn);
    });
  }

  /**
   * Opens the polished Owner Login modal. If `targetView` is supplied,
   * automatically navigates there right after successful login.
   */
  function openLoginModal(targetView = null) {
    pendingTargetView = targetView;

    app.utils.openModal(
      'Owner Sign In',
      `
        <div class="auth-modal-intro">
          <div class="auth-icon-badge" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>
          <p class="page-subtitle">
            Sign in with your Supabase Owner email &amp; password to manage
            <strong>Dashboard</strong>, <strong>Billing</strong>, and <strong>Services</strong>.
          </p>
        </div>

        <form id="ownerLoginForm" class="form-grid" novalidate>
          <div class="form-group">
            <label class="form-label" for="loginEmail">Email Address</label>
            <input type="email" id="loginEmail" class="form-control" placeholder="owner@auraluxestudio.in" autocomplete="email" required />
          </div>

          <div class="form-group">
            <label class="form-label" for="loginPassword">Password</label>
            <input type="password" id="loginPassword" class="form-control" placeholder="Enter your password" autocomplete="current-password" required />
          </div>

          <div class="auth-error-banner" id="loginErrorBanner" hidden></div>

          <button type="submit" class="btn btn-primary btn-lg btn-block" id="loginSubmitBtn">
            Sign In to Owner Portal
          </button>

          <p class="form-hint" style="text-align: center;">
            Create an owner account under <strong>Supabase Dashboard &rarr; Authentication &rarr; Users</strong>.
          </p>
        </form>
      `,
      (bodyEl, close) => {
        const form = bodyEl.querySelector('#ownerLoginForm');
        const emailInput = bodyEl.querySelector('#loginEmail');
        const passwordInput = bodyEl.querySelector('#loginPassword');
        const errorBanner = bodyEl.querySelector('#loginErrorBanner');
        const submitBtn = bodyEl.querySelector('#loginSubmitBtn');

        setTimeout(() => emailInput.focus(), 60);

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          errorBanner.hidden = true;

          const email = emailInput.value.trim();
          const password = passwordInput.value;

          if (!email || !password) {
            errorBanner.textContent = 'Please enter both email and password.';
            errorBanner.hidden = false;
            return;
          }

          submitBtn.disabled = true;
          submitBtn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span> Signing in...`;

          const result = await signIn(email, password);
          submitBtn.disabled = false;
          submitBtn.textContent = 'Sign In to Owner Portal';

          if (!result.ok) {
            errorBanner.textContent = result.error;
            errorBanner.hidden = false;
            return;
          }

          const dest = pendingTargetView || 'dashboard';
          pendingTargetView = null;
          close();
          app.utils.showToast(`Welcome back, ${result.session.user.email}!`, 'success');

          // Give the Supabase client one tick to commit the new JWT header
          setTimeout(() => app.navigate(dest), 0);
        });
      }
    );
  }

  /**
   * Renders an inline locked state inside a protected tab view so deep links
   * like `#dashboard` never show a blank page when unauthenticated.
   */
  function renderAuthGate(container, viewLabel) {
    if (!container) return;
    container.innerHTML = `
      <div class="container">
        <div class="card auth-gate-card">
          <div class="auth-icon-badge lg" aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
              <path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          </div>
          <h2>Owner Access Required</h2>
          <p class="page-subtitle" style="max-width: 420px; margin: 6px auto 20px;">
            The <strong>${app.utils.escapeHtml(viewLabel)}</strong> section is protected by Supabase Row Level Security. Sign in as the business owner to view and manage records.
          </p>
          <div class="flex gap-2" style="justify-content: center; flex-wrap: wrap;">
            <button type="button" class="btn btn-primary btn-lg" data-open-login>
              Owner Sign In
            </button>
            <button type="button" class="btn btn-secondary btn-lg" data-go-public>
              Back to Public Booking
            </button>
          </div>
        </div>
      </div>
    `;

    container.querySelector('[data-open-login]').addEventListener('click', () => {
      openLoginModal(app.getCurrentView ? app.getCurrentView() : 'dashboard');
    });
    container.querySelector('[data-go-public]').addEventListener('click', () => {
      app.navigate('booking');
    });
  }

  app.auth = {
    initAuth,
    refreshSessionState,
    isAuthenticated,
    getUser,
    getUserEmail,
    signIn,
    signOut,
    updateAuthUI,
    openLoginModal,
    renderAuthGate
  };
})(window.SmartBiz);
