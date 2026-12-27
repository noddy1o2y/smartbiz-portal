/**
 * SmartBiz Portal — View 2: Admin / Owner Dashboard (Protected)
 * --------------------------------------------------------------
 * Loads live bookings & invoices from Supabase PostgreSQL (Owner-only RLS).
 */

window.SmartBiz = window.SmartBiz || {};

(function (app) {
  const state = {
    search: '',
    statusFilter: 'All',
    isLoading: false,
    loadError: ''
  };

  const STATUS_LIST = ['All', 'Pending', 'Confirmed', 'Completed', 'Cancelled'];
  const EDITABLE_STATUSES = ['Pending', 'Confirmed', 'Completed', 'Cancelled'];

  function computeKPIs(bookings, invoices) {
    const today = app.seed.getRelativeDateISO(0);
    const tomorrow = app.seed.getRelativeDateISO(1);

    const bookingsToday = bookings.filter((b) => b.date === today && b.status !== 'Cancelled').length;
    const bookingsTomorrow = bookings.filter((b) => b.date === tomorrow && b.status !== 'Cancelled').length;
    const pendingCount = bookings.filter((b) => b.status === 'Pending').length;
    const completedBookings = bookings.filter((b) => b.status === 'Completed');

    const invoicedBookingIds = new Set(invoices.map((inv) => inv.bookingId).filter(Boolean));
    const invoiceTotal = invoices.reduce((sum, inv) => sum + (Number(inv.grandTotal) || 0), 0);
    const unbilledCompletedTotal = completedBookings
      .filter((b) => !invoicedBookingIds.has(b.id))
      .reduce((sum, b) => sum + (Number(b.price) || 0), 0);

    return {
      bookingsToday,
      bookingsTomorrow,
      pendingCount,
      completedCount: completedBookings.length,
      totalRevenue: invoiceTotal + unbilledCompletedTotal,
      invoiceCount: invoices.length,
      unbilledCount: completedBookings.filter((b) => !invoicedBookingIds.has(b.id)).length
    };
  }

  function getFilteredBookings(bookings) {
    const q = state.search.trim().toLowerCase();
    return [...bookings]
      .sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.time.localeCompare(b.time);
      })
      .filter((b) => {
        if (state.statusFilter !== 'All' && b.status !== state.statusFilter) return false;
        if (!q) return true;
        return (
          b.customerName.toLowerCase().includes(q) ||
          String(b.phone).includes(q) ||
          b.id.toLowerCase().includes(q) ||
          b.serviceName.toLowerCase().includes(q)
        );
      });
  }

  async function loadAndRender() {
    const container = document.getElementById('view-dashboard');
    if (!container) return;

    if (!app.auth.isAuthenticated()) {
      app.auth.renderAuthGate(container, 'Owner Dashboard');
      return;
    }

    state.isLoading = true;
    state.loadError = '';
    render();

    try {
      await Promise.all([
        app.storage.fetchBookings(),
        app.storage.fetchInvoices(),
        app.storage.fetchServices(true)
      ]);
      app.updatePendingBadge();
    } catch (err) {
      state.loadError = err.message || 'Failed to load dashboard data from Supabase.';
      app.utils.showToast(state.loadError, 'error', 5000);
    } finally {
      state.isLoading = false;
      render();
    }
  }

  function render() {
    const container = document.getElementById('view-dashboard');
    if (!container) return;

    if (!app.auth.isAuthenticated()) {
      app.auth.renderAuthGate(container, 'Owner Dashboard');
      return;
    }

    const bookings = app.storage.getBookings();
    const invoices = app.storage.getInvoices();
    const kpi = computeKPIs(bookings, invoices);
    const filtered = getFilteredBookings(bookings);
    const todayFormatted = app.utils.formatDate(app.seed.getRelativeDateISO(0));

    const statusCounts = {
      All: bookings.length,
      Pending: bookings.filter((b) => b.status === 'Pending').length,
      Confirmed: bookings.filter((b) => b.status === 'Confirmed').length,
      Completed: bookings.filter((b) => b.status === 'Completed').length,
      Cancelled: bookings.filter((b) => b.status === 'Cancelled').length
    };

    const revenueSub =
      kpi.unbilledCount > 0
        ? `${kpi.invoiceCount} invoice${kpi.invoiceCount === 1 ? '' : 's'} + ${kpi.unbilledCount} unbilled`
        : `From ${kpi.invoiceCount} saved invoice${kpi.invoiceCount === 1 ? '' : 's'}`;

    container.innerHTML = `
      <div class="container">
        <div class="page-header">
          <div>
            <h1 class="page-title">Owner Dashboard</h1>
            <p class="page-subtitle">${todayFormatted} · Live cloud bookings, approvals, and WhatsApp reminders</p>
          </div>
          <div class="page-header-actions">
            <button type="button" class="btn btn-ghost" id="dashRefreshBtn" ${state.isLoading ? 'disabled' : ''}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
              Refresh
            </button>
            <button type="button" class="btn btn-secondary" id="dashCreateBillBtn">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              New Invoice
            </button>
            <button type="button" class="btn btn-primary" id="dashNewBookingBtn">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              New Booking
            </button>
          </div>
        </div>

        ${
          state.loadError
            ? `<div class="card db-alert-card mb-4">
                <div>
                  <strong>Unable to load bookings</strong>
                  <p class="form-hint" style="margin-top: 3px;">${app.utils.escapeHtml(state.loadError)}</p>
                </div>
                <button type="button" class="btn btn-sm btn-primary" id="dashRetryBtn">Retry</button>
              </div>`
            : ''
        }

        <!-- KPI Summary Cards -->
        <section class="kpi-grid" aria-label="Key business metrics">
          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Bookings Today</span>
              <span class="kpi-icon indigo" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              </span>
            </div>
            <div class="kpi-value">${state.isLoading && bookings.length === 0 ? '—' : kpi.bookingsToday}</div>
            <div class="kpi-sub">${kpi.bookingsTomorrow} scheduled for tomorrow</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Pending Approvals</span>
              <span class="kpi-icon amber" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              </span>
            </div>
            <div class="kpi-value">${state.isLoading && bookings.length === 0 ? '—' : kpi.pendingCount}</div>
            <div class="kpi-sub">${kpi.pendingCount > 0 ? 'Awaiting confirmation' : 'All caught up!'}</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Completed</span>
              <span class="kpi-icon emerald" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
              </span>
            </div>
            <div class="kpi-value">${state.isLoading && bookings.length === 0 ? '—' : kpi.completedCount}</div>
            <div class="kpi-sub">Total visits completed</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-top">
              <span class="kpi-label">Total Revenue</span>
              <span class="kpi-icon slate" aria-hidden="true">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3h12"/><path d="M6 8h12"/><path d="M6 13l8.5 8"/><path d="M6 13h3"/><path d="M9 13c6.667 0 6.667-10 0-10"/></svg>
              </span>
            </div>
            <div class="kpi-value" style="color: var(--emerald-600);">${state.isLoading && bookings.length === 0 ? '—' : app.utils.formatINR(kpi.totalRevenue)}</div>
            <div class="kpi-sub">${revenueSub}</div>
          </div>
        </section>

        <!-- Bookings Panel -->
        <section class="card" aria-label="Bookings management">
          <div class="toolbar">
            <div class="search-input-wrap">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <input
                type="search"
                id="dashSearchInput"
                class="form-control"
                placeholder="Search customer, phone, service, or ID..."
                value="${app.utils.escapeHtml(state.search)}"
              />
            </div>

            <div class="chip-row" role="tablist" aria-label="Filter bookings by status">
              ${STATUS_LIST.map(
                (st) => `
                  <button
                    type="button"
                    class="chip ${state.statusFilter === st ? 'active' : ''}"
                    data-status-filter="${st}"
                  >
                    ${st} <span class="chip-count">${statusCounts[st]}</span>
                  </button>
                `
              ).join('')}
            </div>
          </div>

          <div id="dashBookingsContent">
            ${
              state.isLoading && bookings.length === 0
                ? `<div class="loading-card"><span class="spinner"></span><p>Fetching live bookings from Supabase...</p></div>`
                : renderBookingsList(filtered, invoices)
            }
          </div>
        </section>
      </div>
    `;

    bindEvents(container);
  }

  function renderBookingsList(filtered, invoices) {
    if (filtered.length === 0) {
      return `
        <div class="empty-state">
          <div class="empty-state-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
          </div>
          <h4>No matching bookings found</h4>
          <p>Try clearing your search query or switching the status filter.</p>
        </div>
      `;
    }

    const invoiceMap = new Map(
      invoices.filter((inv) => inv.bookingId).map((inv) => [inv.bookingId, inv])
    );

    const tableRows = filtered
      .map((b) => {
        const existingInv = invoiceMap.get(b.id);
        return `
          <tr>
            <td>
              <div class="cell-primary">${app.utils.escapeHtml(b.customerName)}</div>
              <div class="cell-sub">${app.utils.escapeHtml(b.phone)} · <span class="cell-id">${app.utils.escapeHtml(b.id)}</span></div>
            </td>
            <td>
              <div class="cell-primary">${app.utils.escapeHtml(b.serviceName)}</div>
              <div class="cell-sub">${app.utils.formatINR(b.price)} · ${b.duration} min</div>
            </td>
            <td>
              <div class="cell-primary">${app.utils.formatFriendlyDate(b.date)}</div>
              <div class="cell-sub">${app.utils.formatTime(b.time)}</div>
            </td>
            <td>
              <span class="badge ${app.utils.getStatusBadgeClass(b.status)}">${app.utils.escapeHtml(b.status)}</span>
            </td>
            <td>
              <div class="action-group">
                <select
                  class="status-select"
                  data-update-status="${app.utils.escapeHtml(b.id)}"
                  aria-label="Update status for ${app.utils.escapeHtml(b.customerName)}"
                >
                  ${EDITABLE_STATUSES.map(
                    (st) => `<option value="${st}" ${b.status === st ? 'selected' : ''}>${st}</option>`
                  ).join('')}
                </select>
                <a
                  href="${app.utils.buildWhatsAppUrl(b)}"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="btn btn-xs btn-whatsapp"
                  title="Send WhatsApp Reminder"
                >
                  ${whatsappIcon()}
                  Remind
                </a>
                <button
                  type="button"
                  class="btn btn-xs ${existingInv ? 'btn-soft-emerald' : 'btn-soft-indigo'}"
                  data-generate-bill="${app.utils.escapeHtml(b.id)}"
                >
                  ${existingInv ? 'View Bill' : 'Bill'}
                </button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    const mobileCards = filtered
      .map((b) => {
        const existingInv = invoiceMap.get(b.id);
        return `
          <article class="booking-mcard">
            <div class="booking-mcard-head">
              <div>
                <div class="cell-primary">${app.utils.escapeHtml(b.customerName)}</div>
                <div class="cell-sub">${app.utils.escapeHtml(b.phone)} · <span class="cell-id">${app.utils.escapeHtml(b.id)}</span></div>
              </div>
              <span class="badge ${app.utils.getStatusBadgeClass(b.status)}">${app.utils.escapeHtml(b.status)}</span>
            </div>

            <div class="booking-mcard-meta">
              <div>
                <div class="form-hint">Service</div>
                <div class="fw-600">${app.utils.escapeHtml(b.serviceName)}</div>
              </div>
              <div>
                <div class="form-hint">Schedule</div>
                <div class="fw-600">${app.utils.formatFriendlyDate(b.date)}, ${app.utils.formatTime(b.time)}</div>
              </div>
              <div>
                <div class="form-hint">Price</div>
                <div class="fw-600" style="color: var(--indigo-600);">${app.utils.formatINR(b.price)}</div>
              </div>
              <div>
                <div class="form-hint">Duration</div>
                <div class="fw-600">${b.duration} min</div>
              </div>
            </div>

            ${b.notes ? `<div class="form-hint"><strong>Note:</strong> ${app.utils.escapeHtml(b.notes)}</div>` : ''}

            <div class="booking-mcard-actions">
              <select
                class="status-select"
                style="flex: 1; min-width: 115px;"
                data-update-status="${app.utils.escapeHtml(b.id)}"
                aria-label="Update status for ${app.utils.escapeHtml(b.customerName)}"
              >
                ${EDITABLE_STATUSES.map(
                  (st) => `<option value="${st}" ${b.status === st ? 'selected' : ''}>${st}</option>`
                ).join('')}
              </select>
              <a
                href="${app.utils.buildWhatsAppUrl(b)}"
                target="_blank"
                rel="noopener noreferrer"
                class="btn btn-xs btn-whatsapp"
              >
                ${whatsappIcon()}
                WhatsApp
              </a>
              <button
                type="button"
                class="btn btn-xs ${existingInv ? 'btn-soft-emerald' : 'btn-soft-indigo'}"
                data-generate-bill="${app.utils.escapeHtml(b.id)}"
              >
                ${existingInv ? 'View Bill' : 'Invoice'}
              </button>
            </div>
          </article>
        `;
      })
      .join('');

    return `
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Customer</th>
              <th>Service</th>
              <th>Date &amp; Time</th>
              <th>Status</th>
              <th>Quick Actions</th>
            </tr>
          </thead>
          <tbody>${tableRows}</tbody>
        </table>
      </div>
      <div class="mobile-cards">${mobileCards}</div>
    `;
  }

  function whatsappIcon() {
    return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>`;
  }

  function bindEvents(container) {
    const refreshBtn = container.querySelector('#dashRefreshBtn');
    if (refreshBtn) refreshBtn.addEventListener('click', loadAndRender);

    const retryBtn = container.querySelector('#dashRetryBtn');
    if (retryBtn) retryBtn.addEventListener('click', loadAndRender);

    const newBookingBtn = container.querySelector('#dashNewBookingBtn');
    if (newBookingBtn) newBookingBtn.addEventListener('click', () => app.navigate('booking'));

    const createBillBtn = container.querySelector('#dashCreateBillBtn');
    if (createBillBtn) {
      createBillBtn.addEventListener('click', () => {
        app.views.billing.startNewCustom();
        app.navigate('billing');
      });
    }

    const searchInput = container.querySelector('#dashSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        state.search = searchInput.value;
        const listHost = container.querySelector('#dashBookingsContent');
        const filtered = getFilteredBookings(app.storage.getBookings());
        listHost.innerHTML = renderBookingsList(filtered, app.storage.getInvoices());
        bindListActions(listHost);
      });
    }

    container.querySelectorAll('[data-status-filter]').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.statusFilter = chip.getAttribute('data-status-filter');
        render();
      });
    });

    bindListActions(container.querySelector('#dashBookingsContent'));
  }

  function bindListActions(scope) {
    if (!scope) return;

    scope.querySelectorAll('[data-update-status]').forEach((select) => {
      select.addEventListener('change', async () => {
        const bookingId = select.getAttribute('data-update-status');
        const newStatus = select.value;
        select.disabled = true;

        const result = await app.storage.updateBookingStatus(bookingId, newStatus);
        if (!result.ok) {
          app.utils.showToast(result.error, 'error', 4800);
        } else {
          app.utils.showToast(`Booking ${bookingId} marked as ${newStatus}.`, 'success');
        }
        app.updatePendingBadge();
        render();
      });
    });

    scope.querySelectorAll('[data-generate-bill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bookingId = btn.getAttribute('data-generate-bill');
        app.views.billing.loadFromBooking(bookingId);
        app.navigate('billing');
      });
    });
  }

  app.views = app.views || {};
  app.views.dashboard = { render: loadAndRender };
})(window.SmartBiz);
