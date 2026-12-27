/**
 * SmartBiz Portal — View 3: Billing & Invoice Generator (Protected)
 * -----------------------------------------------------------------
 * Saves, loads, edits, prints (A4 PDF), and deletes GST invoices in Supabase.
 */

window.SmartBiz = window.SmartBiz || {};

(function (app) {
  let draft = null;
  let isLoading = false;
  let isSaving = false;
  let loadError = '';

  function createEmptyDraft() {
    const today = app.seed.getRelativeDateISO(0);
    return {
      id: app.storage.generateInvoiceNumber(),
      bookingId: '',
      customerName: '',
      customerPhone: '',
      customerAddress: '',
      date: today,
      items: [{ description: '', qty: 1, rate: 0 }],
      discountType: 'flat',
      discountValue: 0,
      gstPercent: 18,
      paymentMode: 'UPI',
      paymentStatus: 'Paid',
      notes: 'Thank you for choosing Aura Luxe Salon & Wellness! Visit us again.'
    };
  }

  function ensureDraft() {
    if (!draft) draft = createEmptyDraft();
  }

  function loadFromBooking(bookingId) {
    const existing = app.storage.getInvoiceByBookingId(bookingId);
    if (existing) {
      draft = JSON.parse(JSON.stringify(existing));
      app.utils.showToast(`Loaded existing invoice ${existing.id}.`, 'info');
      return;
    }

    const booking = app.storage.getBookingById(bookingId);
    if (!booking) return;

    draft = {
      id: app.storage.generateInvoiceNumber(),
      bookingId: booking.id,
      customerName: booking.customerName,
      customerPhone: booking.phone,
      customerAddress: '',
      date: app.seed.getRelativeDateISO(0),
      items: [{ description: booking.serviceName, qty: 1, rate: Number(booking.price) || 0 }],
      discountType: 'flat',
      discountValue: 0,
      gstPercent: 18,
      paymentMode: 'UPI',
      paymentStatus: 'Paid',
      notes: `Invoice for Booking ID ${booking.id}. Thank you for your visit!`
    };
    app.utils.showToast(`Invoice pre-filled from ${booking.id}.`, 'info');
  }

  function startNewCustom() {
    draft = createEmptyDraft();
  }

  async function loadAndRender() {
    const container = document.getElementById('view-billing');
    if (!container) return;

    if (!app.auth.isAuthenticated()) {
      app.auth.renderAuthGate(container, 'Billing & Invoices');
      return;
    }

    isLoading = true;
    loadError = '';
    render();

    try {
      await Promise.all([
        app.storage.fetchInvoices(),
        app.storage.fetchBookings(),
        app.storage.fetchServices(true)
      ]);
      // Ensure fresh invoice number if draft was an unsaved blank one
      if (!draft) {
        draft = createEmptyDraft();
      }
    } catch (err) {
      loadError = err.message || 'Failed to load billing records from Supabase.';
      app.utils.showToast(loadError, 'error', 5000);
    } finally {
      isLoading = false;
      render();
    }
  }

  function render() {
    const container = document.getElementById('view-billing');
    if (!container) return;

    if (!app.auth.isAuthenticated()) {
      app.auth.renderAuthGate(container, 'Billing & Invoices');
      return;
    }

    ensureDraft();

    const bookings = app.storage.getBookings();
    const services = app.storage.getServices();
    const savedInvoices = app.storage.getInvoices();

    container.innerHTML = `
      <div class="container">
        <div class="page-header no-print">
          <div>
            <h1 class="page-title">Billing &amp; Invoice Generator</h1>
            <p class="page-subtitle">Generate GST-ready cloud invoices from bookings or custom bills, and print as A4 PDF.</p>
          </div>
          <div class="page-header-actions">
            <button type="button" class="btn btn-secondary" id="btnNewBlankInvoice">
              New Blank Bill
            </button>
            <button type="button" class="btn btn-emerald" id="btnSaveInvoiceTop" ${isSaving ? 'disabled' : ''}>
              ${
                isSaving
                  ? '<span class="btn-spinner"></span> Saving...'
                  : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg> Save Invoice'
              }
            </button>
            <button type="button" class="btn btn-primary" id="btnPrintInvoice">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
              Print / Save PDF
            </button>
          </div>
        </div>

        ${
          loadError
            ? `<div class="card db-alert-card mb-4 no-print">
                <div>
                  <strong>Unable to sync invoices</strong>
                  <p class="form-hint" style="margin-top: 3px;">${app.utils.escapeHtml(loadError)}</p>
                </div>
                <button type="button" class="btn btn-sm btn-primary" id="billingRetryBtn">Retry</button>
              </div>`
            : ''
        }

        <div class="billing-layout">
          <!-- Left: Invoice Builder Controls (hidden when printing) -->
          <div class="billing-builder-col no-print">
            <div class="card card-pad form-grid">
              <div>
                <h2 class="card-title">Invoice Details</h2>
                <p class="card-subtitle">Pick a booking to auto-fill or enter custom details below.</p>
              </div>

              <div class="form-group">
                <label class="form-label" for="invBookingPicker">Pull from Booking (optional)</label>
                <select id="invBookingPicker" class="form-control">
                  <option value="">— Custom Bill (Manual Entry) —</option>
                  ${bookings
                    .map(
                      (b) => `
                        <option value="${app.utils.escapeHtml(b.id)}" ${draft.bookingId === b.id ? 'selected' : ''}>
                          ${app.utils.escapeHtml(b.id)} · ${app.utils.escapeHtml(b.customerName)} — ${app.utils.escapeHtml(b.serviceName)} (${app.utils.formatINR(b.price)})
                        </option>
                      `
                    )
                    .join('')}
                </select>
              </div>

              <div class="form-grid cols-2">
                <div class="form-group">
                  <label class="form-label" for="invNumber">Invoice Number</label>
                  <input type="text" id="invNumber" class="form-control" value="${app.utils.escapeHtml(draft.id)}" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="invDate">Invoice Date</label>
                  <input type="date" id="invDate" class="form-control" value="${app.utils.escapeHtml(draft.date)}" />
                </div>
              </div>

              <div class="form-grid cols-2">
                <div class="form-group">
                  <label class="form-label" for="invCustName">Customer Name</label>
                  <input type="text" id="invCustName" class="form-control" placeholder="Customer name" value="${app.utils.escapeHtml(draft.customerName)}" />
                </div>
                <div class="form-group">
                  <label class="form-label" for="invCustPhone">Phone</label>
                  <input type="tel" id="invCustPhone" class="form-control" placeholder="Mobile number" value="${app.utils.escapeHtml(draft.customerPhone)}" />
                </div>
              </div>

              <div class="form-group">
                <label class="form-label" for="invCustAddr">Address / Area <span class="text-muted">(optional)</span></label>
                <input type="text" id="invCustAddr" class="form-control" placeholder="e.g. Connaught Place, New Delhi" value="${app.utils.escapeHtml(draft.customerAddress || '')}" />
              </div>

              <div class="divider" style="margin: 6px 0;"></div>

              <div>
                <div class="flex items-center justify-between mb-3">
                  <label class="form-label" style="margin: 0;">Line Items</label>
                  <select id="quickAddService" class="status-select" style="max-width: 210px;">
                    <option value="">+ Quick add service…</option>
                    ${services
                      .map(
                        (s) => `
                          <option value="${app.utils.escapeHtml(s.id)}">
                            ${app.utils.escapeHtml(s.name)} (${app.utils.formatINR(s.price)})
                          </option>
                        `
                      )
                      .join('')}
                  </select>
                </div>

                <div class="line-items-list" id="lineItemsEditor">
                  ${renderLineItemRows()}
                </div>

                <button type="button" class="btn btn-soft-indigo btn-sm btn-block" id="btnAddLineItem">
                  + Add Custom Line Item
                </button>
              </div>

              <div class="divider" style="margin: 6px 0;"></div>

              <div class="form-grid cols-2">
                <div class="form-group">
                  <label class="form-label" for="invDiscountVal">Discount</label>
                  <div class="flex gap-2">
                    <input type="number" min="0" step="0.01" id="invDiscountVal" class="form-control" value="${draft.discountValue}" />
                    <div class="inline-toggle" role="group" aria-label="Discount type">
                      <button type="button" data-disc-type="flat" class="${draft.discountType === 'flat' ? 'active' : ''}">₹</button>
                      <button type="button" data-disc-type="percent" class="${draft.discountType === 'percent' ? 'active' : ''}">%</button>
                    </div>
                  </div>
                </div>
                <div class="form-group">
                  <label class="form-label" for="invGst">Tax / GST (%)</label>
                  <input type="number" min="0" max="50" step="0.5" id="invGst" class="form-control" value="${draft.gstPercent}" />
                  <div class="gst-presets">
                    ${[0, 5, 12, 18]
                      .map(
                        (rate) => `
                          <button type="button" class="preset-btn ${Number(draft.gstPercent) === rate ? 'active' : ''}" data-gst-preset="${rate}">
                            ${rate}%
                          </button>
                        `
                      )
                      .join('')}
                  </div>
                </div>
              </div>

              <div class="form-grid cols-2">
                <div class="form-group">
                  <label class="form-label" for="invPayMode">Payment Mode</label>
                  <select id="invPayMode" class="form-control">
                    ${['UPI', 'Cash', 'Card', 'Bank Transfer']
                      .map(
                        (m) => `<option value="${m}" ${draft.paymentMode === m ? 'selected' : ''}>${m}</option>`
                      )
                      .join('')}
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label" for="invPayStatus">Payment Status</label>
                  <select id="invPayStatus" class="form-control">
                    ${['Paid', 'Unpaid']
                      .map(
                        (s) => `<option value="${s}" ${draft.paymentStatus === s ? 'selected' : ''}>${s}</option>`
                      )
                      .join('')}
                  </select>
                </div>
              </div>

              <div class="form-group">
                <label class="form-label" for="invNotes">Invoice Footer Note</label>
                <textarea id="invNotes" class="form-control" rows="2">${app.utils.escapeHtml(draft.notes || '')}</textarea>
              </div>
            </div>
          </div>

          <!-- Right: Live Printable A4 Invoice Preview -->
          <div class="invoice-preview-shell">
            <div class="invoice-toolbar flex items-center justify-between no-print">
              <span class="form-hint" style="font-weight: 600;">Live A4 Print Preview</span>
              <span class="badge ${draft.paymentStatus === 'Paid' ? 'badge-completed' : 'badge-pending'}">
                ${app.utils.escapeHtml(draft.paymentStatus)} · ${app.utils.escapeHtml(draft.paymentMode)}
              </span>
            </div>

            <article class="invoice-sheet" id="printableInvoice">
              ${renderInvoiceSheetHtml()}
            </article>
          </div>
        </div>

        <!-- Saved Invoices List (hidden when printing) -->
        <section class="card saved-invoices-section no-print" aria-label="Saved invoices">
          <div class="card-header" style="padding: 18px 20px; border-bottom: 1px solid var(--border); margin-bottom: 0;">
            <div>
              <h2 class="card-title">Saved Invoices (${savedInvoices.length})</h2>
              <p class="card-subtitle">Synced with Supabase PostgreSQL · Click Load to preview, edit, or print.</p>
            </div>
          </div>
          ${
            isLoading && savedInvoices.length === 0
              ? `<div class="loading-card"><span class="spinner"></span><p>Loading saved invoices...</p></div>`
              : renderSavedInvoicesTable(savedInvoices)
          }
        </section>
      </div>
    `;

    bindEvents(container, services);
  }

  function renderLineItemRows() {
    return draft.items
      .map(
        (item, idx) => `
          <div class="line-item-row" data-item-idx="${idx}">
            <input
              type="text"
              class="form-control"
              placeholder="Service or product description"
              data-item-field="description"
              value="${app.utils.escapeHtml(item.description)}"
            />
            <div class="line-item-nums">
              <input type="number" min="1" step="1" class="form-control" placeholder="Qty" title="Quantity" data-item-field="qty" value="${item.qty}" />
              <input type="number" min="0" step="0.01" class="form-control" placeholder="Rate (₹)" title="Unit price in ₹" data-item-field="rate" value="${item.rate}" />
              <button
                type="button"
                class="icon-btn"
                data-remove-item="${idx}"
                title="Remove item"
                ${draft.items.length === 1 ? 'disabled style="opacity:0.35;cursor:not-allowed;"' : ''}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
              </button>
            </div>
          </div>
        `
      )
      .join('');
  }

  function renderInvoiceSheetHtml() {
    const biz = app.seed.BUSINESS_INFO;
    const totals = app.utils.calculateInvoiceTotals(
      draft.items,
      draft.discountType,
      draft.discountValue,
      draft.gstPercent
    );

    const rowsHtml = draft.items
      .map((item, i) => {
        const qty = Math.max(0, Number(item.qty) || 0);
        const rate = Math.max(0, Number(item.rate) || 0);
        return `
          <tr>
            <td>${i + 1}</td>
            <td>${app.utils.escapeHtml(item.description || 'Service item')}</td>
            <td class="num">${qty}</td>
            <td class="num">${app.utils.formatINR(rate, true)}</td>
            <td class="num"><strong>${app.utils.formatINR(qty * rate, true)}</strong></td>
          </tr>
        `;
      })
      .join('');

    return `
      <div class="inv-header">
        <div>
          <div class="inv-brand-row">
            <span class="brand-mark" style="width: 34px; height: 34px;" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 2L3 7v10l9 5 9-5V7l-9-5z" />
                <path d="M12 22V12" />
                <path d="M21 7l-9 5-9-5" />
              </svg>
            </span>
            <span class="inv-brand-name">${app.utils.escapeHtml(biz.name)}</span>
          </div>
          <div class="inv-biz-meta">
            <div>${app.utils.escapeHtml(biz.location)}</div>
            <div>Phone: ${app.utils.escapeHtml(biz.phone)} · Email: ${app.utils.escapeHtml(biz.email)}</div>
            <div><strong>GSTIN:</strong> ${app.utils.escapeHtml(biz.gstin)}</div>
          </div>
        </div>

        <div class="inv-title-block">
          <div class="inv-label">Tax Invoice</div>
          <div class="inv-biz-meta" style="margin-top: 6px;">
            <div><strong>Invoice #:</strong> ${app.utils.escapeHtml(draft.id || '—')}</div>
            <div><strong>Date:</strong> ${app.utils.formatDate(draft.date)}</div>
            ${draft.bookingId ? `<div><strong>Ref Booking:</strong> ${app.utils.escapeHtml(draft.bookingId)}</div>` : ''}
          </div>
        </div>
      </div>

      <div class="inv-meta-grid">
        <div>
          <div class="inv-meta-heading">Bill To</div>
          <div style="font-size: 15px; font-weight: 700;">${app.utils.escapeHtml(draft.customerName || 'Walk-in Customer')}</div>
          ${draft.customerPhone ? `<div class="inv-biz-meta">Phone: ${app.utils.escapeHtml(draft.customerPhone)}</div>` : ''}
          ${draft.customerAddress ? `<div class="inv-biz-meta">${app.utils.escapeHtml(draft.customerAddress)}</div>` : ''}
        </div>
        <div>
          <div class="inv-meta-heading">Payment Summary</div>
          <div class="inv-biz-meta">
            <div><strong>Status:</strong> ${app.utils.escapeHtml(draft.paymentStatus)}</div>
            <div><strong>Mode:</strong> ${app.utils.escapeHtml(draft.paymentMode)}</div>
            <div><strong>Currency:</strong> INR (₹)</div>
          </div>
        </div>
      </div>

      <table class="inv-table">
        <thead>
          <tr>
            <th style="width: 40px;">#</th>
            <th>Description</th>
            <th class="num" style="width: 64px;">Qty</th>
            <th class="num" style="width: 110px;">Rate (₹)</th>
            <th class="num" style="width: 120px;">Amount (₹)</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <div class="inv-totals-wrap">
        <div class="inv-totals">
          <div class="inv-total-row"><span>Subtotal</span><strong>${app.utils.formatINR(totals.subtotal, true)}</strong></div>
          ${
            totals.discountAmount > 0
              ? `<div class="inv-total-row"><span>Discount ${draft.discountType === 'percent' ? `(${draft.discountValue}%)` : ''}</span><strong style="color: var(--emerald-700);">− ${app.utils.formatINR(totals.discountAmount, true)}</strong></div>`
              : ''
          }
          ${
            totals.gstPercent > 0
              ? `<div class="inv-total-row"><span>CGST (${totals.gstPercent / 2}%)</span><strong>${app.utils.formatINR(totals.cgstAmount, true)}</strong></div>
                 <div class="inv-total-row"><span>SGST (${totals.gstPercent / 2}%)</span><strong>${app.utils.formatINR(totals.sgstAmount, true)}</strong></div>`
              : `<div class="inv-total-row"><span>Tax (GST)</span><strong>Exempt / 0%</strong></div>`
          }
          <div class="inv-total-row inv-grand-total"><span>Grand Total</span><span>${app.utils.formatINR(totals.grandTotal, true)}</span></div>
        </div>
      </div>

      <div class="inv-footer">
        <div style="max-width: 380px;">
          <div style="font-weight: 600; color: var(--text-secondary); margin-bottom: 2px;">Notes &amp; Terms</div>
          <div>${app.utils.escapeHtml(draft.notes || 'Thank you for your business!')}</div>
        </div>
        <div style="text-align: right;">
          <div style="margin-bottom: 22px; font-weight: 600; color: var(--text-secondary);">For ${app.utils.escapeHtml(biz.shortName)}</div>
          <div style="border-top: 1px solid var(--border-strong); padding-top: 4px;">Authorized Signatory</div>
        </div>
      </div>
    `;
  }

  function renderSavedInvoicesTable(invoices) {
    if (invoices.length === 0) {
      return `
        <div class="empty-state">
          <h4>No saved invoices yet</h4>
          <p>Generate and save your first invoice using the builder above.</p>
        </div>
      `;
    }

    return `
      <div class="table-wrap" style="display: block;">
        <table class="data-table">
          <thead>
            <tr>
              <th>Invoice #</th>
              <th>Customer</th>
              <th>Date</th>
              <th>Payment</th>
              <th>Grand Total</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${invoices
              .map(
                (inv) => `
                  <tr>
                    <td>
                      <span class="cell-id">${app.utils.escapeHtml(inv.id)}</span>
                      ${inv.bookingId ? `<div class="cell-sub">${app.utils.escapeHtml(inv.bookingId)}</div>` : ''}
                    </td>
                    <td>
                      <div class="cell-primary">${app.utils.escapeHtml(inv.customerName || 'Walk-in')}</div>
                      <div class="cell-sub">${app.utils.escapeHtml(inv.customerPhone || '—')}</div>
                    </td>
                    <td>${app.utils.formatDate(inv.date)}</td>
                    <td>
                      <span class="badge ${inv.paymentStatus === 'Paid' ? 'badge-completed' : 'badge-pending'}">
                        ${app.utils.escapeHtml(inv.paymentStatus)} · ${app.utils.escapeHtml(inv.paymentMode || 'UPI')}
                      </span>
                    </td>
                    <td><strong style="color: var(--emerald-700);">${app.utils.formatINR(inv.grandTotal, true)}</strong></td>
                    <td>
                      <div class="action-group">
                        <button type="button" class="btn btn-xs btn-soft-indigo" data-load-invoice="${app.utils.escapeHtml(inv.id)}">Load / Edit</button>
                        <button type="button" class="btn btn-xs btn-secondary" data-print-invoice="${app.utils.escapeHtml(inv.id)}">Print</button>
                        <button type="button" class="btn btn-xs btn-soft-danger" data-delete-invoice="${app.utils.escapeHtml(inv.id)}">Delete</button>
                      </div>
                    </td>
                  </tr>
                `
              )
              .join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function refreshPreview() {
    const preview = document.getElementById('printableInvoice');
    if (preview) preview.innerHTML = renderInvoiceSheetHtml();
    const statusBadge = document.querySelector('#view-billing .invoice-toolbar .badge');
    if (statusBadge) {
      statusBadge.className = `badge ${draft.paymentStatus === 'Paid' ? 'badge-completed' : 'badge-pending'}`;
      statusBadge.textContent = `${draft.paymentStatus} · ${draft.paymentMode}`;
    }
  }

  function bindEvents(container, services) {
    const retryBtn = container.querySelector('#billingRetryBtn');
    if (retryBtn) retryBtn.addEventListener('click', loadAndRender);

    container.querySelector('#btnNewBlankInvoice').addEventListener('click', () => {
      startNewCustom();
      render();
      app.utils.showToast('Started a fresh blank invoice.', 'info');
    });

    container.querySelector('#btnSaveInvoiceTop').addEventListener('click', saveCurrentInvoice);
    container.querySelector('#btnPrintInvoice').addEventListener('click', () => window.print());

    const picker = container.querySelector('#invBookingPicker');
    picker.addEventListener('change', () => {
      if (!picker.value) {
        draft.bookingId = '';
        refreshPreview();
        return;
      }
      loadFromBooking(picker.value);
      render();
    });

    const bindField = (id, key) => {
      const el = container.querySelector(`#${id}`);
      if (!el) return;
      el.addEventListener('input', () => {
        draft[key] = el.value;
        refreshPreview();
      });
    };
    bindField('invNumber', 'id');
    bindField('invDate', 'date');
    bindField('invCustName', 'customerName');
    bindField('invCustPhone', 'customerPhone');
    bindField('invCustAddr', 'customerAddress');
    bindField('invPayMode', 'paymentMode');
    bindField('invPayStatus', 'paymentStatus');
    bindField('invNotes', 'notes');

    const quickAdd = container.querySelector('#quickAddService');
    quickAdd.addEventListener('change', () => {
      const svc = services.find((s) => s.id === quickAdd.value);
      if (!svc) return;
      if (draft.items.length === 1 && !draft.items[0].description && !Number(draft.items[0].rate)) {
        draft.items[0] = { description: svc.name, qty: 1, rate: Number(svc.price) || 0 };
      } else {
        draft.items.push({ description: svc.name, qty: 1, rate: Number(svc.price) || 0 });
      }
      quickAdd.value = '';
      rebindLineItems(container);
      refreshPreview();
    });

    container.querySelector('#btnAddLineItem').addEventListener('click', () => {
      draft.items.push({ description: '', qty: 1, rate: 0 });
      rebindLineItems(container);
      refreshPreview();
    });

    bindLineItemListeners(container);

    const discInput = container.querySelector('#invDiscountVal');
    discInput.addEventListener('input', () => {
      draft.discountValue = Number(discInput.value) || 0;
      refreshPreview();
    });

    container.querySelectorAll('[data-disc-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.discountType = btn.getAttribute('data-disc-type');
        container.querySelectorAll('[data-disc-type]').forEach((b) =>
          b.classList.toggle('active', b === btn)
        );
        refreshPreview();
      });
    });

    const gstInput = container.querySelector('#invGst');
    const syncGstPresets = () => {
      container.querySelectorAll('[data-gst-preset]').forEach((b) => {
        b.classList.toggle('active', Number(b.getAttribute('data-gst-preset')) === Number(draft.gstPercent));
      });
    };
    gstInput.addEventListener('input', () => {
      draft.gstPercent = Number(gstInput.value) || 0;
      syncGstPresets();
      refreshPreview();
    });
    container.querySelectorAll('[data-gst-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        draft.gstPercent = Number(btn.getAttribute('data-gst-preset'));
        gstInput.value = draft.gstPercent;
        syncGstPresets();
        refreshPreview();
      });
    });

    container.querySelectorAll('[data-load-invoice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inv = app.storage.getInvoiceById(btn.getAttribute('data-load-invoice'));
        if (!inv) return;
        draft = JSON.parse(JSON.stringify(inv));
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        app.utils.showToast(`Loaded ${inv.id} into editor.`, 'info');
      });
    });

    container.querySelectorAll('[data-print-invoice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inv = app.storage.getInvoiceById(btn.getAttribute('data-print-invoice'));
        if (!inv) return;
        draft = JSON.parse(JSON.stringify(inv));
        render();
        setTimeout(() => window.print(), 80);
      });
    });

    container.querySelectorAll('[data-delete-invoice]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-delete-invoice');
        app.utils.confirmDialog({
          title: 'Delete Invoice',
          message: `Permanently delete invoice ${id} from Supabase?`,
          confirmLabel: 'Delete',
          danger: true,
          onConfirm: async () => {
            try {
              await app.storage.deleteInvoice(id);
              app.utils.showToast(`Invoice ${id} deleted.`, 'info');
              render();
            } catch (err) {
              app.utils.showToast(err.message, 'error');
            }
          }
        });
      });
    });
  }

  function rebindLineItems(container) {
    const editor = container.querySelector('#lineItemsEditor');
    editor.innerHTML = renderLineItemRows();
    bindLineItemListeners(container);
  }

  function bindLineItemListeners(container) {
    container.querySelectorAll('.line-item-row').forEach((row) => {
      const idx = Number(row.getAttribute('data-item-idx'));
      row.querySelectorAll('[data-item-field]').forEach((input) => {
        input.addEventListener('input', () => {
          const field = input.getAttribute('data-item-field');
          if (!draft.items[idx]) return;
          draft.items[idx][field] = field === 'description' ? input.value : Number(input.value) || 0;
          refreshPreview();
        });
      });
    });

    container.querySelectorAll('[data-remove-item]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (draft.items.length <= 1) return;
        const idx = Number(btn.getAttribute('data-remove-item'));
        draft.items.splice(idx, 1);
        rebindLineItems(container);
        refreshPreview();
      });
    });
  }

  async function saveCurrentInvoice() {
    if (!draft.id.trim()) {
      app.utils.showToast('Invoice number cannot be empty.', 'error');
      return;
    }
    const validItems = draft.items.filter((i) => i.description.trim() !== '');
    if (validItems.length === 0) {
      app.utils.showToast('Please enter at least one line item description.', 'error');
      return;
    }

    const totals = app.utils.calculateInvoiceTotals(
      validItems,
      draft.discountType,
      draft.discountValue,
      draft.gstPercent
    );

    isSaving = true;
    render();

    try {
      const saved = await app.storage.saveInvoice({
        ...draft,
        items: validItems,
        ...totals
      });
      draft = JSON.parse(JSON.stringify(saved));
      app.utils.showToast(`Invoice ${saved.id} saved (${app.utils.formatINR(saved.grandTotal, true)}).`, 'success');
    } catch (err) {
      app.utils.showToast(err.message, 'error', 4800);
    } finally {
      isSaving = false;
      render();
    }
  }

  app.views = app.views || {};
  app.views.billing = {
    render: loadAndRender,
    loadFromBooking,
    startNewCustom
  };
})(window.SmartBiz);
