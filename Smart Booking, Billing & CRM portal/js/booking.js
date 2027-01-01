/**
 * SmartBiz Portal — View 1: Customer Booking Page (Public View)
 * --------------------------------------------------------------
 * - Fetches active services & booked time slots live from Supabase.
 * - Generates time slots dynamically from the business's open/close hours.
 * - Includes Privacy Policy & Customer Data Consent checkbox + modal.
 * - Allows customers to submit Cancel / Reschedule requests safely via RPC.
 */

window.SmartBiz = window.SmartBiz || {};

(function (app) {
  const state = {
    category: 'All',
    selectedServiceId: '',
    selectedDate: '',
    selectedTime: '',
    lastConfirmation: null,
    isLoading: false,
    isLoadingSlots: false,
    loadError: ''
  };

  function getActiveBusiness() {
    return (app.getCurrentBusiness && app.getCurrentBusiness()) || null;
  }

  /**
   * Generates "HH:MM" time slots from the active business's open_hour,
   * close_hour, and slot_interval_min in Supabase.
   */
  function getDynamicTimeSlots() {
    const biz = getActiveBusiness();
    const openHour = biz && biz.open_hour != null ? Number(biz.open_hour) : 10;
    const closeHour = biz && biz.close_hour != null ? Number(biz.close_hour) : 20;
    const interval = biz && biz.slot_interval_min ? Number(biz.slot_interval_min) : 30;

    if (isNaN(openHour) || isNaN(closeHour) || openHour >= closeHour || interval < 15) {
      return app.seed.TIME_SLOTS;
    }

    const slots = [];
    for (let totalMin = openHour * 60; totalMin < closeHour * 60; totalMin += interval) {
      const h = Math.floor(totalMin / 60);
      const m = totalMin % 60;
      slots.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
    }
    return slots.length > 0 ? slots : app.seed.TIME_SLOTS;
  }

  function ensureDefaults() {
    const today = app.seed.getRelativeDateISO(0);
    if (!state.selectedDate) state.selectedDate = today;

    const services = app.storage.getActiveServices();
    if (
      services.length > 0 &&
      !services.some((s) => s.id === state.selectedServiceId)
    ) {
      state.selectedServiceId = services[0].id;
    }
  }

  async function loadAndRender() {
    ensureDefaults();
    state.isLoading = true;
    state.loadError = '';
    render();

    try {
      await Promise.all([
        app.storage.fetchServices(false),
        app.storage.fetchBookedSlotsForDate(state.selectedDate)
      ]);
      ensureDefaults();
    } catch (err) {
      state.loadError = err.message || 'Unable to connect to Supabase database.';
      app.utils.showToast(state.loadError, 'error', 5000);
    } finally {
      state.isLoading = false;
      render();
    }
  }

  function render() {
    const container = document.getElementById('view-booking');
    if (!container) return;

    ensureDefaults();

    const biz = app.seed.BUSINESS_INFO;
    const liveBiz = getActiveBusiness();
    const displayTimings =
      liveBiz && liveBiz.open_hour != null && liveBiz.close_hour != null
        ? `${app.utils.formatTime(`${String(liveBiz.open_hour).padStart(2, '0')}:00`)} – ${app.utils.formatTime(`${String(liveBiz.close_hour).padStart(2, '0')}:00`)}`
        : biz.timings;

    const activeServices = app.storage.getActiveServices();
    const categories = ['All', ...new Set(activeServices.map((s) => s.category))];
    if (!categories.includes(state.category)) state.category = 'All';

    const filteredServices =
      state.category === 'All'
        ? activeServices
        : activeServices.filter((s) => s.category === state.category);

    const selectedService =
      activeServices.find((s) => s.id === state.selectedServiceId) || null;

    container.innerHTML = `
      <div class="container">
        <!-- Business Hero Header -->
        <section class="hero" aria-label="Business overview">
          <div class="hero-inner">
            <div>
              <span class="hero-kicker">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
                ${biz.rating} Rated (${biz.reviewCount} reviews) · ${app.utils.escapeHtml(biz.tagline)}
              </span>
              <h1 class="hero-title">${app.utils.escapeHtml(biz.name)}</h1>
              <p class="hero-desc">${app.utils.escapeHtml(biz.description)}</p>
              <div class="hero-cta-row">
                <button type="button" class="btn btn-hero-primary btn-lg" id="heroBookBtn">
                  Book Appointment
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <line x1="5" y1="12" x2="19" y2="12" />
                    <polyline points="12 5 19 12 12 19" />
                  </svg>
                </button>
                <a href="tel:${biz.phoneDigits}" class="btn btn-hero-ghost btn-lg">
                  Call ${app.utils.escapeHtml(biz.phone)}
                </a>
              </div>
            </div>

            <div class="hero-info-card">
              <div class="hero-info-row">
                <span class="hero-info-icon" aria-hidden="true">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                  </svg>
                </span>
                <div>
                  <div class="hero-info-label">Opening Hours</div>
                  <div class="hero-info-val">${app.utils.escapeHtml(displayTimings)}</div>
                </div>
              </div>
              <div class="hero-info-row">
                <span class="hero-info-icon" aria-hidden="true">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                </span>
                <div>
                  <div class="hero-info-label">Studio Location</div>
                  <div class="hero-info-val">${app.utils.escapeHtml(biz.location)}</div>
                </div>
              </div>
              <div class="hero-info-row">
                <span class="hero-info-icon" aria-hidden="true">
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
                  </svg>
                </span>
                <div>
                  <div class="hero-info-label">Contact</div>
                  <div class="hero-info-val">${app.utils.escapeHtml(biz.phone)} · ${app.utils.escapeHtml(biz.email)}</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        ${
          state.loadError
            ? `<div class="card db-alert-card mb-4">
                <div>
                  <strong>Could not load live catalog from Supabase</strong>
                  <p class="form-hint" style="margin-top: 3px;">${app.utils.escapeHtml(state.loadError)}</p>
                </div>
                <button type="button" class="btn btn-sm btn-primary" id="btnRetryBookingLoad">Retry</button>
              </div>`
            : ''
        }

        <!-- Main Two-Column Layout: Service Menu + Booking Form -->
        <div class="booking-layout">
          <!-- Left: Service Menu Cards -->
          <div>
            <div class="section-heading">
              <div>
                <h2 class="section-title">Service Menu</h2>
                <p class="page-subtitle">Tap any service to pre-select it in the booking form.</p>
              </div>
              ${
                activeServices.length > 0
                  ? `<div class="chip-row" role="tablist" aria-label="Filter services by category">
                      ${categories
                        .map(
                          (cat) => `
                        <button
                          type="button"
                          class="chip ${cat === state.category ? 'active' : ''}"
                          data-cat="${app.utils.escapeHtml(cat)}"
                        >
                          ${app.utils.escapeHtml(cat)}
                        </button>
                      `
                        )
                        .join('')}
                    </div>`
                  : ''
              }
            </div>

            ${
              state.isLoading && activeServices.length === 0
                ? `<div class="card loading-card">
                    <span class="spinner" aria-hidden="true"></span>
                    <p>Loading live services menu...</p>
                  </div>`
                : filteredServices.length === 0
                ? `<div class="card empty-state">
                    <div class="empty-state-icon">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
                    </div>
                    <h4>No services available</h4>
                    <p>${state.loadError ? 'Run schema.sql in Supabase SQL Editor to seed your services.' : 'Sign in as the Owner to add services from the Services CRM tab.'}</p>
                  </div>`
                : `<div class="service-menu-grid">
                    ${filteredServices
                      .map((service) => {
                        const isSelected = service.id === state.selectedServiceId;
                        return `
                          <article
                            class="service-card ${isSelected ? 'selected' : ''}"
                            data-select-service="${app.utils.escapeHtml(service.id)}"
                            tabindex="0"
                            role="button"
                            aria-pressed="${isSelected}"
                          >
                            <div class="service-card-top">
                              <h3 class="service-card-name">${app.utils.escapeHtml(service.name)}</h3>
                              <span class="badge badge-category badge-no-dot">${app.utils.escapeHtml(service.category)}</span>
                            </div>
                            <p class="service-card-desc">${app.utils.escapeHtml(service.description || 'Tailored studio treatment performed by our specialist team.')}</p>
                            <div class="service-card-meta">
                              <div>
                                <div class="service-price">${app.utils.formatINR(service.price)}</div>
                                <div class="service-duration">
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                                  ${service.duration} min
                                </div>
                              </div>
                              <span class="btn btn-xs ${isSelected ? 'btn-primary' : 'btn-soft-indigo'}">
                                ${isSelected ? 'Selected ✓' : 'Select'}
                              </span>
                            </div>
                          </article>
                        `;
                      })
                      .join('')}
                  </div>`
            }
          </div>

          <!-- Right: Interactive Booking Form OR Confirmation Card -->
          <div class="booking-form-card" id="bookingFormAnchor">
            ${
              state.lastConfirmation
                ? renderConfirmationCard(state.lastConfirmation)
                : renderBookingForm(activeServices, selectedService)
            }
          </div>
        </div>
      </div>
    `;

    bindEvents(container, activeServices);
  }

  function renderSlotsMarkup(date) {
    if (state.isLoadingSlots) {
      return `<div class="slots-loading"><span class="btn-spinner dark"></span> Checking live slot availability...</div>`;
    }
    const bookedSlots = app.storage.getBookedSlotsForDate(date);
    if (state.selectedTime && bookedSlots.has(state.selectedTime)) {
      state.selectedTime = '';
    }
    return getDynamicTimeSlots()
      .map((slot) => {
        const isBooked = bookedSlots.has(slot);
        const isSelected = slot === state.selectedTime && !isBooked;
        return `
          <button
            type="button"
            class="slot-btn ${isSelected ? 'selected' : ''}"
            data-slot="${slot}"
            ${isBooked ? 'disabled aria-label="' + app.utils.formatTime(slot) + ' already booked"' : ''}
          >
            <span>${app.utils.formatTime(slot)}</span>
            ${isBooked ? '<span class="slot-tag">Booked</span>' : ''}
          </button>
        `;
      })
      .join('');
  }

  function renderBookingForm(activeServices, selectedService) {
    const today = app.seed.getRelativeDateISO(0);

    return `
      <div class="card card-pad">
        <div class="card-header" style="margin-bottom: 14px;">
          <div>
            <h2 class="card-title">Book Your Appointment</h2>
            <p class="card-subtitle">Live cloud slot availability · No double-booking</p>
          </div>
          <span class="badge badge-completed">Live DB</span>
        </div>

        <form id="bookingForm" novalidate class="form-grid">
          <div class="form-grid cols-2">
            <div class="form-group">
              <label class="form-label" for="bkName">Full Name <span class="req">*</span></label>
              <input type="text" id="bkName" class="form-control" placeholder="e.g. Meera Iyer" required />
              <span class="form-error" id="errBkName" hidden></span>
            </div>
            <div class="form-group">
              <label class="form-label" for="bkPhone">Phone Number <span class="req">*</span></label>
              <input type="tel" id="bkPhone" class="form-control" placeholder="10-digit mobile number" inputmode="numeric" required />
              <span class="form-error" id="errBkPhone" hidden></span>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label" for="bkService">Select Service <span class="req">*</span></label>
            <select id="bkService" class="form-control" required ${activeServices.length === 0 ? 'disabled' : ''}>
              ${
                activeServices.length === 0
                  ? '<option value="">No services loaded</option>'
                  : activeServices
                      .map(
                        (s) => `
                          <option value="${app.utils.escapeHtml(s.id)}" ${s.id === state.selectedServiceId ? 'selected' : ''}>
                            ${app.utils.escapeHtml(s.name)} — ${app.utils.formatINR(s.price)} (${s.duration} min)
                          </option>
                        `
                      )
                      .join('')
              }
            </select>
            <span class="form-error" id="errBkService" hidden></span>
          </div>

          <div class="form-group">
            <label class="form-label" for="bkDate">Pick Date <span class="req">*</span></label>
            <input type="date" id="bkDate" class="form-control" value="${state.selectedDate}" min="${today}" required />
            <span class="form-error" id="errBkDate" hidden></span>
          </div>

          <div class="form-group">
            <label class="form-label">Pick Available Time Slot <span class="req">*</span></label>
            <div class="slot-grid" id="slotGrid" role="group" aria-label="Available time slots">
              ${renderSlotsMarkup(state.selectedDate)}
            </div>
            <div class="slot-legend">
              <span class="slot-legend-item"><span class="slot-dot"></span> Available</span>
              <span class="slot-legend-item"><span class="slot-dot selected"></span> Selected</span>
              <span class="slot-legend-item"><span class="slot-dot booked"></span> Booked</span>
            </div>
            <span class="form-error" id="errBkTime" hidden></span>
          </div>

          <div class="form-group">
            <label class="form-label" for="bkNotes">Notes <span class="text-muted">(optional)</span></label>
            <textarea id="bkNotes" class="form-control" rows="2" placeholder="Any preferences, allergies, or stylist request..."></textarea>
          </div>

          <div class="booking-summary-box" id="bkSummaryBox">
            <div>
              <div class="booking-summary-label">Appointment Summary</div>
              <div class="booking-summary-detail">
                ${selectedService ? app.utils.escapeHtml(selectedService.name) : 'Choose a service'}
              </div>
              <div class="form-hint" id="bkSummaryMeta">
                ${app.utils.formatFriendlyDate(state.selectedDate)} · ${state.selectedTime ? app.utils.formatTime(state.selectedTime) : 'Pick a slot'}${selectedService ? ` · ${selectedService.duration} min` : ''}
              </div>
            </div>
            <div class="booking-summary-price" id="bkSummaryPrice">
              ${selectedService ? app.utils.formatINR(selectedService.price) : '₹0'}
            </div>
          </div>

          <!-- Privacy Policy & Customer Data Consent -->
          <div class="form-group" style="margin-top: 2px;">
            <label style="display: flex; align-items: flex-start; gap: 8px; font-size: 13px; color: var(--text-muted, #475569); cursor: pointer;">
              <input type="checkbox" id="bkConsent" style="margin-top: 2px;" checked />
              <span>
                I agree to the <a href="#" id="linkPrivacyPolicy" style="color: var(--indigo-600, #2563eb); text-decoration: underline;">Privacy Policy</a> and consent to share my name &amp; phone number with this business for appointment updates.
              </span>
            </label>
            <span class="form-error" id="errBkConsent" hidden></span>
          </div>

          <button type="submit" id="bkSubmitBtn" class="btn btn-primary btn-lg btn-block" ${activeServices.length === 0 ? 'disabled' : ''}>
            Confirm Appointment
          </button>

          <div style="text-align: center; margin-top: 4px;">
            <button type="button" id="btnOpenManageBooking" style="background: none; border: none; color: var(--indigo-600, #2563eb); font-size: 13px; cursor: pointer; text-decoration: underline;">
              Already booked? Cancel or request reschedule
            </button>
          </div>
        </form>
      </div>
    `;
  }

  function renderConfirmationCard(booking) {
    return `
      <div class="card confirm-card">
        <div class="confirm-icon" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>
        <h2 style="font-size: 21px; font-weight: 800;">Booking Confirmed!</h2>
        <p class="page-subtitle" style="margin-top: 4px;">
          Saved in our studio calendar. Show your Booking ID at reception.
        </p>

        <div class="confirm-id-pill">${app.utils.escapeHtml(booking.id)}</div>

        <div class="confirm-details">
          <div class="confirm-row"><span>Customer</span><span>${app.utils.escapeHtml(booking.customerName)}</span></div>
          <div class="confirm-row"><span>Phone</span><span>${app.utils.escapeHtml(booking.phone)}</span></div>
          <div class="confirm-row"><span>Service</span><span>${app.utils.escapeHtml(booking.serviceName)}</span></div>
          <div class="confirm-row"><span>Date</span><span>${app.utils.formatDate(booking.date)}</span></div>
          <div class="confirm-row"><span>Time Slot</span><span>${app.utils.formatTime(booking.time)}</span></div>
          <div class="confirm-row"><span>Estimated Total</span><span style="color: var(--indigo-600);">${app.utils.formatINR(booking.price)}</span></div>
          <div class="confirm-row"><span>Status</span><span><span class="badge badge-pending">${app.utils.escapeHtml(booking.status)}</span></span></div>
        </div>

        <div class="form-grid">
          <button type="button" class="btn btn-primary btn-block" id="btnBookAnother">
            Book Another Appointment
          </button>
          <button type="button" class="btn btn-secondary btn-block" id="btnConfirmRequestChange">
            Cancel / Request Reschedule
          </button>
          <div class="form-grid cols-2">
            <button type="button" class="btn btn-secondary" id="btnGoToDashboard">
              ${app.auth.isAuthenticated() ? 'View in Dashboard' : 'Owner Portal'}
            </button>
            <a
              href="${app.utils.buildWhatsAppUrl(booking)}"
              target="_blank"
              rel="noopener noreferrer"
              class="btn btn-whatsapp"
            >
              WhatsApp Details
            </a>
          </div>
        </div>
      </div>
    `;
  }

  /* ==================== PRIVACY & REQUEST MODALS ==================== */

  function openPrivacyModal() {
    const biz = app.seed.BUSINESS_INFO;
    app.utils.openModal(
      'Privacy Policy & Data Consent',
      `
        <div style="font-size: 14px; line-height: 1.6; color: #334155;">
          <p><strong>1. What we collect:</strong> When you book with <strong>${app.utils.escapeHtml(biz.name)}</strong>, we collect your name, phone number, selected service, appointment date/time, and optional notes.</p>
          <p style="margin-top: 10px;"><strong>2. How we use it:</strong> Your details are used strictly to confirm your appointment, prevent double-booking, contact you regarding changes, and generate billing invoices.</p>
          <p style="margin-top: 10px;"><strong>3. Data security &amp; isolation:</strong> Your booking is stored securely in our cloud database and is accessible only to this business's authorized staff.</p>
          <p style="margin-top: 10px;"><strong>4. Your rights:</strong> You may request cancellation, rescheduling, or deletion of your personal data anytime by contacting ${app.utils.escapeHtml(biz.phone)} or ${app.utils.escapeHtml(biz.email)}.</p>
          <div style="display: flex; justify-content: flex-end; margin-top: 16px;">
            <button type="button" class="btn btn-primary" data-modal-close>Got it</button>
          </div>
        </div>
      `
    );
  }
  
  function openRequestChangeModal(prefillId = '', prefillPhone = '') {
    app.utils.openModal(
      'Cancel or Request Reschedule',
      `
        <form id="changeRequestForm" class="form-grid" novalidate>
          <div class="form-group">
            <label class="form-label" for="reqBookingId">Booking ID <span class="req">*</span></label>
            <input type="text" id="reqBookingId" class="form-control" value="${app.utils.escapeHtml(prefillId)}" placeholder="Paste your Booking ID" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="reqPhone">Phone Number <span class="req">*</span></label>
            <input type="tel" id="reqPhone" class="form-control" value="${app.utils.escapeHtml(prefillPhone)}" placeholder="10-digit mobile used for booking" required />
          </div>
          <div class="form-group">
            <label class="form-label" for="reqType">Request Type</label>
            <select id="reqType" class="form-control">
              <option value="Reschedule Requested">Request Reschedule</option>
              <option value="Cancel Requested">Request Cancellation</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label" for="reqNote">Preferred New Date/Time or Reason</label>
            <textarea id="reqNote" class="form-control" rows="2" placeholder="e.g. Please move to tomorrow at 4:00 PM"></textarea>
          </div>
          <span class="form-error" id="errReqForm" hidden></span>
          <div style="display: flex; justify-content: flex-end; gap: 10px; margin-top: 16px;">
            <button type="button" class="btn btn-secondary" data-modal-close>Close</button>
            <button type="button" class="btn btn-primary" id="btnSubmitChangeRequest">Submit Request</button>
          </div>
        </form>
      `
    );

    const submitBtn = document.getElementById('btnSubmitChangeRequest');
    if (submitBtn) {
      submitBtn.addEventListener('click', async () => {
        const bookingId = document.getElementById('reqBookingId').value.trim();
        const phone = document.getElementById('reqPhone').value.trim();
        const reqType = document.getElementById('reqType').value;
        const note = document.getElementById('reqNote').value.trim();
        const errEl = document.getElementById('errReqForm');

        if (!bookingId || app.utils.cleanPhoneDigits(phone).length < 10) {
          errEl.textContent = 'Please enter a valid Booking ID and 10-digit phone number.';
          errEl.hidden = false;
          return;
        }

        errEl.hidden = true;
        submitBtn.disabled = true;
        submitBtn.textContent = 'Submitting...';

        const res = await app.storage.requestBookingChange(bookingId, phone, reqType, note);
        if (!res.ok) {
          errEl.textContent = res.error;
          errEl.hidden = false;
          submitBtn.disabled = false;
          submitBtn.textContent = 'Submit Request';
          return;
        }

        app.utils.closeModal();
        app.utils.showToast('Request sent! The business will confirm shortly.', 'success', 4500);
      });
    }
  }

  function bindEvents(container, activeServices) {
    const retryBtn = container.querySelector('#btnRetryBookingLoad');
    if (retryBtn) {
      retryBtn.addEventListener('click', loadAndRender);
    }

    const heroBtn = container.querySelector('#heroBookBtn');
    if (heroBtn) {
      heroBtn.addEventListener('click', () => {
        state.lastConfirmation = null;
        render();
        const anchor = document.getElementById('bookingFormAnchor');
        if (anchor) anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    // Category filter chips
    container.querySelectorAll('[data-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.category = btn.getAttribute('data-cat');
        render();
      });
    });

    // Clicking a service card selects it and scrolls to form on mobile
    container.querySelectorAll('[data-select-service]').forEach((card) => {
      const selectHandler = () => {
        state.selectedServiceId = card.getAttribute('data-select-service');
        state.lastConfirmation = null;
        render();
        if (window.innerWidth < 1024) {
          const anchor = document.getElementById('bookingFormAnchor');
          if (anchor) anchor.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      };
      card.addEventListener('click', selectHandler);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectHandler();
        }
      });
    });

    // Confirmation card buttons
    const bookAnotherBtn = container.querySelector('#btnBookAnother');
    if (bookAnotherBtn) {
      bookAnotherBtn.addEventListener('click', async () => {
        state.lastConfirmation = null;
        state.selectedTime = '';
        await loadAndRender();
      });
    }

    const confirmChangeBtn = container.querySelector('#btnConfirmRequestChange');
    if (confirmChangeBtn && state.lastConfirmation) {
      confirmChangeBtn.addEventListener('click', () => {
        openRequestChangeModal(state.lastConfirmation.id, state.lastConfirmation.phone);
      });
    }

    const goDashBtn = container.querySelector('#btnGoToDashboard');
    if (goDashBtn) {
      goDashBtn.addEventListener('click', () => app.navigate('dashboard'));
    }

    const privacyLink = container.querySelector('#linkPrivacyPolicy');
    if (privacyLink) {
      privacyLink.addEventListener('click', (e) => {
        e.preventDefault();
        openPrivacyModal();
      });
    }

    const manageBtn = container.querySelector('#btnOpenManageBooking');
    if (manageBtn) {
      manageBtn.addEventListener('click', () => openRequestChangeModal());
    }

    const form = container.querySelector('#bookingForm');
    if (!form) return;

    const serviceSelect = form.querySelector('#bkService');
    const dateInput = form.querySelector('#bkDate');
    const nameInput = form.querySelector('#bkName');
    const phoneInput = form.querySelector('#bkPhone');
    const notesInput = form.querySelector('#bkNotes');
    const consentInput = form.querySelector('#bkConsent');
    const submitBtn = form.querySelector('#bkSubmitBtn');

    const updateSummaryOnly = () => {
      const svc = activeServices.find((s) => s.id === state.selectedServiceId);
      const detailEl = form.querySelector('.booking-summary-detail');
      const metaEl = form.querySelector('#bkSummaryMeta');
      const priceEl = form.querySelector('#bkSummaryPrice');
      if (detailEl) detailEl.textContent = svc ? svc.name : 'Choose a service';
      if (metaEl) {
        metaEl.textContent = `${app.utils.formatFriendlyDate(state.selectedDate)} · ${
          state.selectedTime ? app.utils.formatTime(state.selectedTime) : 'Pick a slot'
        }${svc ? ` · ${svc.duration} min` : ''}`;
      }
      if (priceEl) priceEl.textContent = svc ? app.utils.formatINR(svc.price) : '₹0';
    };

    serviceSelect.addEventListener('change', () => {
      state.selectedServiceId = serviceSelect.value;
      container.querySelectorAll('.service-card').forEach((card) => {
        const match = card.getAttribute('data-select-service') === state.selectedServiceId;
        card.classList.toggle('selected', match);
        card.setAttribute('aria-pressed', String(match));
        const badgeBtn = card.querySelector('.btn');
        if (badgeBtn) {
          badgeBtn.className = `btn btn-xs ${match ? 'btn-primary' : 'btn-soft-indigo'}`;
          badgeBtn.textContent = match ? 'Selected ✓' : 'Select';
        }
      });
      updateSummaryOnly();
    });

    dateInput.addEventListener('change', async () => {
      state.selectedDate = dateInput.value;
      state.selectedTime = '';
      clearError(form, 'errBkDate', dateInput);

      const slotGrid = form.querySelector('#slotGrid');
      state.isLoadingSlots = true;
      slotGrid.innerHTML = renderSlotsMarkup(state.selectedDate);
      updateSummaryOnly();

      try {
        await app.storage.fetchBookedSlotsForDate(state.selectedDate);
      } catch (err) {
        app.utils.showToast(err.message, 'error');
      } finally {
        state.isLoadingSlots = false;
        slotGrid.innerHTML = renderSlotsMarkup(state.selectedDate);
        bindSlotButtons(form, updateSummaryOnly);
      }
    });

    bindSlotButtons(form, updateSummaryOnly);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      let valid = true;

      const nameVal = nameInput.value.trim();
      const phoneDigits = app.utils.cleanPhoneDigits(phoneInput.value);
      const serviceObj = activeServices.find((s) => s.id === state.selectedServiceId);
      const dateVal = dateInput.value;
      const timeVal = state.selectedTime;

      if (nameVal.length < 2) {
        showError(form, 'errBkName', nameInput, 'Please enter your full name.');
        valid = false;
      } else {
        clearError(form, 'errBkName', nameInput);
      }

      if (phoneDigits.length < 10) {
        showError(form, 'errBkPhone', phoneInput, 'Enter a valid 10-digit mobile number.');
        valid = false;
      } else {
        clearError(form, 'errBkPhone', phoneInput);
      }

      if (!serviceObj) {
        showError(form, 'errBkService', serviceSelect, 'Please choose a service.');
        valid = false;
      } else {
        clearError(form, 'errBkService', serviceSelect);
      }

      if (!dateVal) {
        showError(form, 'errBkDate', dateInput, 'Please select a date.');
        valid = false;
      } else {
        clearError(form, 'errBkDate', dateInput);
      }

      if (!timeVal) {
        showError(form, 'errBkTime', null, 'Please select an available time slot.');
        valid = false;
      } else {
        clearError(form, 'errBkTime');
      }

      if (consentInput && !consentInput.checked) {
        showError(form, 'errBkConsent', null, 'Please accept the Privacy Policy & data consent to continue.');
        valid = false;
      } else {
        clearError(form, 'errBkConsent');
      }

      if (!valid) return;

      // Submit atomically to Supabase with loading state
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<span class="btn-spinner" aria-hidden="true"></span> Checking slot &amp; booking...`;

      const result = await app.storage.createBooking({
        customerName: nameVal,
        phone: phoneDigits,
        serviceId: serviceObj.id,
        date: dateVal,
        time: timeVal,
        notes: notesInput.value
      });

      if (!result.ok) {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Confirm Appointment';
        showError(form, 'errBkTime', null, result.error);
        app.utils.showToast(result.error, 'error', 4800);

        // Refresh slots so any newly taken slot disables immediately
        try {
          await app.storage.fetchBookedSlotsForDate(dateVal);
          const slotGrid = form.querySelector('#slotGrid');
          slotGrid.innerHTML = renderSlotsMarkup(dateVal);
          bindSlotButtons(form, updateSummaryOnly);
        } catch (_) {}
        return;
      }

      state.lastConfirmation = result.booking;
      state.selectedTime = '';
      app.updatePendingBadge();
      app.utils.showToast(`Booking ${result.booking.id} confirmed!`, 'success');
      render();
      const anchor = document.getElementById('bookingFormAnchor');
      if (anchor) anchor.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });
  }

  function bindSlotButtons(form, onSelect) {
    form.querySelectorAll('[data-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.disabled) return;
        state.selectedTime = btn.getAttribute('data-slot');
        form.querySelectorAll('[data-slot]').forEach((b) =>
          b.classList.toggle('selected', b === btn)
        );
        clearError(form, 'errBkTime');
        if (typeof onSelect === 'function') onSelect();
      });
    });
  }

  function showError(form, errId, inputEl, msg) {
    const errEl = form.querySelector(`#${errId}`);
    if (errEl) {
      errEl.textContent = msg;
      errEl.hidden = false;
    }
    if (inputEl) inputEl.classList.add('is-invalid');
  }

  function clearError(form, errId, inputEl) {
    const errEl = form.querySelector(`#${errId}`);
    if (errEl) errEl.hidden = true;
    if (inputEl) inputEl.classList.remove('is-invalid');
  }

  app.views = app.views || {};
  app.views.booking = { render: loadAndRender, renderCached: render };
})(window.SmartBiz);
