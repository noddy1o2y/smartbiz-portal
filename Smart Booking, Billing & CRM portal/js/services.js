/**
 * SmartBiz Portal — View 4: Services Management (Protected CRM)
 * -------------------------------------------------------------
 * Full CRUD against the Supabase `services` table (Owner-only RLS).
 * Changes immediately reflect on the public Customer Booking Page.
 */

window.SmartBiz = window.SmartBiz || {};

(function (app) {
  const state = {
    search: '',
    category: 'All',
    isLoading: false,
    loadError: ''
  };

  async function loadAndRender() {
    const container = document.getElementById('view-services');
    if (!container) return;

    if (!app.auth.isAuthenticated()) {
      app.auth.renderAuthGate(container, 'Services Management');
      return;
    }

    state.isLoading = true;
    state.loadError = '';
    render();

    try {
      await app.storage.fetchServices(true);
    } catch (err) {
      state.loadError = err.message || 'Failed to load services from Supabase.';
      app.utils.showToast(state.loadError, 'error', 5000);
    } finally {
      state.isLoading = false;
      render();
    }
  }

  function render() {
    const container = document.getElementById('view-services');
    if (!container) return;

    if (!app.auth.isAuthenticated()) {
      app.auth.renderAuthGate(container, 'Services Management');
      return;
    }

    const services = app.storage.getServices();
    const categories = ['All', ...new Set(services.map((s) => s.category))];
    if (!categories.includes(state.category)) state.category = 'All';

    const activeCount = services.filter((s) => s.active !== false).length;

    container.innerHTML = `
      <div class="container">
        <div class="page-header">
          <div>
            <h1 class="page-title">Services Management</h1>
            <p class="page-subtitle">${activeCount} active of ${services.length} services · Synced live with Supabase &amp; Customer Booking Page</p>
          </div>
          <div class="page-header-actions">
            <button type="button" class="btn btn-primary" id="btnAddService">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
              Add Service
            </button>
          </div>
        </div>

        ${
          state.loadError
            ? `<div class="card db-alert-card mb-4">
                <div>
                  <strong>Unable to load services</strong>
                  <p class="form-hint" style="margin-top: 3px;">${app.utils.escapeHtml(state.loadError)}</p>
                </div>
                <button type="button" class="btn btn-sm btn-primary" id="srvRetryBtn">Retry</button>
              </div>`
            : ''
        }

        <div class="card mb-4">
          <div class="toolbar" style="border-bottom: none;">
            <div class="search-input-wrap">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <input
                type="search"
                id="srvSearchInput"
                class="form-control"
                placeholder="Search service name or category..."
                value="${app.utils.escapeHtml(state.search)}"
              />
            </div>

            <div class="chip-row" role="tablist" aria-label="Filter services by category">
              ${categories
                .map(
                  (cat) => `
                    <button
                      type="button"
                      class="chip ${state.category === cat ? 'active' : ''}"
                      data-srv-cat="${app.utils.escapeHtml(cat)}"
                    >
                      ${app.utils.escapeHtml(cat)}
                    </button>
                  `
                )
                .join('')}
            </div>
          </div>
        </div>

        <div id="srvGridHost">
          ${
            state.isLoading && services.length === 0
              ? `<div class="card loading-card"><span class="spinner"></span><p>Fetching services from Supabase...</p></div>`
              : renderGrid(services)
          }
        </div>
      </div>
    `;

    bindEvents(container);
  }

  function renderGrid(services) {
    const q = state.search.trim().toLowerCase();
    const filtered = services.filter((s) => {
      if (state.category !== 'All' && s.category !== state.category) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        (s.description || '').toLowerCase().includes(q)
      );
    });

    if (filtered.length === 0) {
      return `
        <div class="card empty-state">
          <div class="empty-state-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/></svg>
          </div>
          <h4>No services found</h4>
          <p>Try adjusting your search or add a new service to your catalog.</p>
        </div>
      `;
    }

    return `
      <div class="services-crm-grid">
        ${filtered
          .map(
            (s) => `
              <article class="crm-service-card ${s.active === false ? 'is-hidden' : ''}">
                <div class="service-card-top">
                  <div>
                    <span class="badge badge-category badge-no-dot">${app.utils.escapeHtml(s.category)}</span>
                    ${s.active === false ? '<span class="badge badge-cancelled" style="margin-left: 4px;">Hidden</span>' : ''}
                  </div>
                  <span class="cell-id">${app.utils.escapeHtml(s.id)}</span>
                </div>

                <div style="flex: 1;">
                  <h3 class="service-card-name" style="font-size: 16px; margin-bottom: 5px;">${app.utils.escapeHtml(s.name)}</h3>
                  <p class="service-card-desc">${app.utils.escapeHtml(s.description || 'No description provided.')}</p>
                </div>

                <div class="crm-service-footer">
                  <div>
                    <div class="service-price">${app.utils.formatINR(s.price)}</div>
                    <div class="service-duration">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                      ${s.duration} min
                    </div>
                  </div>
                  <div class="action-group">
                    <button type="button" class="btn btn-xs btn-soft-indigo" data-edit-service="${app.utils.escapeHtml(s.id)}">
                      Edit
                    </button>
                    <button type="button" class="btn btn-xs btn-soft-danger" data-delete-service="${app.utils.escapeHtml(s.id)}">
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            `
          )
          .join('')}
      </div>
    `;
  }

  function openServiceModal(existingService = null) {
    const isEdit = Boolean(existingService);
    const categories = app.seed.DEFAULT_CATEGORIES;
    const currentCat = isEdit ? existingService.category : categories[0];

    app.utils.openModal(
      isEdit ? 'Edit Service' : 'Add New Service',
      `
        <form id="serviceForm" class="form-grid" novalidate>
          <div class="form-group">
            <label class="form-label" for="srvName">Service Name <span class="req">*</span></label>
            <input type="text" id="srvName" class="form-control" placeholder="e.g. Organic Hair Color" value="${app.utils.escapeHtml(isEdit ? existingService.name : '')}" required />
            <span class="form-error" id="errSrvName" hidden></span>
          </div>

          <div class="form-grid cols-2">
            <div class="form-group">
              <label class="form-label" for="srvCategory">Category <span class="req">*</span></label>
              <select id="srvCategory" class="form-control">
                ${categories
                  .map(
                    (cat) => `<option value="${app.utils.escapeHtml(cat)}" ${cat === currentCat ? 'selected' : ''}>${app.utils.escapeHtml(cat)}</option>`
                  )
                  .join('')}
                ${
                  !categories.includes(currentCat)
                    ? `<option value="${app.utils.escapeHtml(currentCat)}" selected>${app.utils.escapeHtml(currentCat)}</option>`
                    : ''
                }
              </select>
            </div>
            <div class="form-group">
              <label class="form-label" for="srvDuration">Duration (min) <span class="req">*</span></label>
              <input type="number" id="srvDuration" class="form-control" min="5" max="480" step="5" value="${isEdit ? existingService.duration : 45}" required />
              <span class="form-error" id="errSrvDuration" hidden></span>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="srvPrice">Price (₹ INR) <span class="req">*</span></label>
            <input type="number" id="srvPrice" class="form-control" min="0" step="1" placeholder="e.g. 999" value="${isEdit ? existingService.price : ''}" required />
            <span class="form-error" id="errSrvPrice" hidden></span>
          </div>

          <div class="form-group">
            <label class="form-label" for="srvDesc">Short Description <span class="text-muted">(optional)</span></label>
            <textarea id="srvDesc" class="form-control" rows="2" placeholder="Briefly describe what's included in this service...">${app.utils.escapeHtml(isEdit ? existingService.description || '' : '')}</textarea>
          </div>

          <label class="switch-row">
            <input type="checkbox" id="srvActive" ${!isEdit || existingService.active !== false ? 'checked' : ''} />
            <span>Visible on Customer Booking Page</span>
          </label>

          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" data-modal-cancel>Cancel</button>
            <button type="submit" class="btn btn-primary" id="srvSubmitBtn">${isEdit ? 'Save Changes' : 'Add Service'}</button>
          </div>
        </form>
      `,
      (bodyEl, close) => {
        bodyEl.querySelector('[data-modal-cancel]').addEventListener('click', close);

        const form = bodyEl.querySelector('#serviceForm');
        const submitBtn = form.querySelector('#srvSubmitBtn');

        form.addEventListener('submit', async (e) => {
          e.preventDefault();
          const nameVal = form.querySelector('#srvName').value.trim();
          const catVal = form.querySelector('#srvCategory').value;
          const durVal = Number(form.querySelector('#srvDuration').value);
          const priceVal = Number(form.querySelector('#srvPrice').value);
          const descVal = form.querySelector('#srvDesc').value.trim();
          const activeVal = form.querySelector('#srvActive').checked;

          let valid = true;
          const errName = form.querySelector('#errSrvName');
          const errDur = form.querySelector('#errSrvDuration');
          const errPrice = form.querySelector('#errSrvPrice');

          errName.hidden = true;
          errDur.hidden = true;
          errPrice.hidden = true;

          if (nameVal.length < 2) {
            errName.textContent = 'Please enter a valid service name.';
            errName.hidden = false;
            valid = false;
          }
          if (!durVal || durVal < 5) {
            errDur.textContent = 'Duration must be at least 5 minutes.';
            errDur.hidden = false;
            valid = false;
          }
          if (isNaN(priceVal) || priceVal < 0 || form.querySelector('#srvPrice').value === '') {
            errPrice.textContent = 'Please enter a valid price in ₹.';
            errPrice.hidden = false;
            valid = false;
          }

          if (!valid) return;

          submitBtn.disabled = true;
          submitBtn.innerHTML = `<span class="btn-spinner"></span> Saving...`;

          try {
            await app.storage.saveService({
              id: isEdit ? existingService.id : undefined,
              name: nameVal,
              category: catVal,
              duration: durVal,
              price: priceVal,
              description: descVal,
              active: activeVal
            });
            close();
            app.utils.showToast(
              isEdit ? `Updated "${nameVal}".` : `Added "${nameVal}" to your service menu!`,
              'success'
            );
            render();
            app.views.booking.renderCached();
          } catch (err) {
            submitBtn.disabled = false;
            submitBtn.textContent = isEdit ? 'Save Changes' : 'Add Service';
            app.utils.showToast(err.message, 'error', 4800);
          }
        });
      }
    );
  }

  function bindEvents(container) {
    const retryBtn = container.querySelector('#srvRetryBtn');
    if (retryBtn) retryBtn.addEventListener('click', loadAndRender);

    container.querySelector('#btnAddService').addEventListener('click', () => {
      openServiceModal(null);
    });

    const searchInput = container.querySelector('#srvSearchInput');
    searchInput.addEventListener('input', () => {
      state.search = searchInput.value;
      const host = container.querySelector('#srvGridHost');
      host.innerHTML = renderGrid(app.storage.getServices());
      bindCardActions(host);
    });

    container.querySelectorAll('[data-srv-cat]').forEach((chip) => {
      chip.addEventListener('click', () => {
        state.category = chip.getAttribute('data-srv-cat');
        render();
      });
    });

    bindCardActions(container.querySelector('#srvGridHost'));
  }

  function bindCardActions(host) {
    if (!host) return;

    host.querySelectorAll('[data-edit-service]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const svc = app.storage.getServiceById(btn.getAttribute('data-edit-service'));
        if (svc) openServiceModal(svc);
      });
    });

    host.querySelectorAll('[data-delete-service]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const svc = app.storage.getServiceById(btn.getAttribute('data-delete-service'));
        if (!svc) return;
        app.utils.confirmDialog({
          title: 'Delete Service',
          message: `Remove "${svc.name}" from your Supabase service catalog? Existing bookings will retain their saved service name.`,
          confirmLabel: 'Delete',
          danger: true,
          onConfirm: async () => {
            try {
              await app.storage.deleteService(svc.id);
              app.utils.showToast(`Deleted "${svc.name}".`, 'info');
              render();
              app.views.booking.renderCached();
            } catch (err) {
              app.utils.showToast(err.message, 'error');
            }
          }
        });
      });
    });
  }

  app.views = app.views || {};
  app.views.services = { render: loadAndRender };
})(window.SmartBiz);
