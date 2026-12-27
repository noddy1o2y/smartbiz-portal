/**
 * SmartBiz Portal — Shared Utility Helpers
 * -----------------------------------------
 * Formatting (INR currency, dates, 12-hr time), safe HTML escaping,
 * WhatsApp reminder link builder, invoice math, toasts, and modals.
 */

window.SmartBiz = window.SmartBiz || {};

(function (app) {
  /**
   * Formats a number as Indian Rupees (₹), hiding decimals if it's a whole rupee
   * or showing 2 decimals when `showPaise` is true.
   */
  function formatINR(amount, showPaise = false) {
    const num = Number(amount) || 0;
    const hasFraction = Math.abs(num - Math.round(num)) > 0.001;
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: showPaise || hasFraction ? 2 : 0,
      maximumFractionDigits: showPaise || hasFraction ? 2 : 0
    }).format(num);
  }

  /**
   * Converts "YYYY-MM-DD" to readable date like "Sat, 26 Dec 2026".
   */
  function formatDate(dateISO) {
    if (!dateISO) return '—';
    const [y, m, d] = dateISO.split('-').map(Number);
    if (!y || !m || !d) return dateISO;
    const dateObj = new Date(y, m - 1, d);
    return dateObj.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }

  /**
   * Returns a friendly label ("Today", "Tomorrow", or formatted date).
   */
  function formatFriendlyDate(dateISO) {
    const today = app.seed.getRelativeDateISO(0);
    const tomorrow = app.seed.getRelativeDateISO(1);
    if (dateISO === today) return 'Today';
    if (dateISO === tomorrow) return 'Tomorrow';
    return formatDate(dateISO);
  }

  /**
   * Converts 24-hour "HH:MM" (e.g. "14:30") to 12-hour "02:30 PM".
   */
  function formatTime(time24) {
    if (!time24) return '—';
    const [hStr, mStr] = time24.split(':');
    let h = parseInt(hStr, 10);
    const m = mStr || '00';
    if (isNaN(h)) return time24;
    const period = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${m} ${period}`;
  }

  /**
   * Escapes HTML special characters to prevent XSS when injecting user input.
   */
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /**
   * Keeps only digits from a phone string.
   */
  function cleanPhoneDigits(phone) {
    return String(phone || '').replace(/\D/g, '');
  }

  /**
   * Builds a pre-filled WhatsApp reminder URL (`https://wa.me/<phone>?text=...`).
   * Automatically adds India country code "91" for standard 10-digit numbers.
   */
  function buildWhatsAppUrl(booking) {
    let digits = cleanPhoneDigits(booking.phone);
    if (digits.length === 10) {
      digits = '91' + digits;
    }

    const bizName = app.seed.BUSINESS_INFO.name;
    const bizLocation = app.seed.BUSINESS_INFO.location;
    const dateText = formatDate(booking.date);
    const timeText = formatTime(booking.time);

    const message =
      `Hello ${booking.customerName}! 😊\n\n` +
      `This is a gentle reminder from *${bizName}* regarding your upcoming appointment:\n` +
      `• *Booking ID:* ${booking.id}\n` +
      `• *Service:* ${booking.serviceName}\n` +
      `• *Date:* ${dateText}\n` +
      `• *Time:* ${timeText}\n` +
      `• *Location:* ${bizLocation}\n` +
      `• *Status:* ${booking.status}\n\n` +
      `Please reply if you need to reschedule. We look forward to welcoming you! ✨`;

    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  }

  /**
   * Calculates invoice totals cleanly (Subtotal, Discount, Taxable, GST, Grand Total).
   */
  function calculateInvoiceTotals(items, discountType, discountValue, gstPercent) {
    const subtotal = (items || []).reduce((sum, item) => {
      const qty = Math.max(0, Number(item.qty) || 0);
      const rate = Math.max(0, Number(item.rate) || 0);
      return sum + qty * rate;
    }, 0);

    const rawDiscount = Math.max(0, Number(discountValue) || 0);
    let discountAmount = 0;
    if (discountType === 'percent') {
      discountAmount = subtotal * (Math.min(rawDiscount, 100) / 100);
    } else {
      discountAmount = Math.min(rawDiscount, subtotal);
    }

    const taxableAmount = Math.max(0, subtotal - discountAmount);
    const gstRate = Math.max(0, Number(gstPercent) || 0);
    const gstAmount = taxableAmount * (gstRate / 100);
    const grandTotal = taxableAmount + gstAmount;

    return {
      subtotal: round2(subtotal),
      discountAmount: round2(discountAmount),
      taxableAmount: round2(taxableAmount),
      gstPercent: gstRate,
      gstAmount: round2(gstAmount),
      cgstAmount: round2(gstAmount / 2),
      sgstAmount: round2(gstAmount / 2),
      grandTotal: round2(grandTotal)
    };
  }

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  /**
   * Displays a smooth toast notification in the bottom-right corner.
   */
  function showToast(message, type = 'success', durationMs = 3400) {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const icons = {
      success:
        '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>',
      error:
        '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#e11d48" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
      warning:
        '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>',
      info:
        '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#818cf8" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
    };

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <span class="toast-icon" aria-hidden="true">${icons[type] || icons.info}</span>
      <span class="toast-msg">${escapeHtml(message)}</span>
      <button type="button" class="toast-close" aria-label="Dismiss notification">&times;</button>
    `;

    const removeToast = () => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'opacity 0.18s ease, transform 0.18s ease';
      setTimeout(() => toast.remove(), 190);
    };

    toast.querySelector('.toast-close').addEventListener('click', removeToast);
    container.appendChild(toast);

    setTimeout(removeToast, durationMs);
  }

  /**
   * Opens the reusable accessible modal dialog.
   */
  function openModal(title, bodyHtml, onMount) {
    const backdrop = document.getElementById('modalBackdrop');
    const titleEl = document.getElementById('modalTitle');
    const bodyEl = document.getElementById('modalBody');
    if (!backdrop || !titleEl || !bodyEl) return;

    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    backdrop.hidden = false;
    document.body.style.overflow = 'hidden';

    if (typeof onMount === 'function') {
      onMount(bodyEl, closeModal);
    }
  }

  function closeModal() {
    const backdrop = document.getElementById('modalBackdrop');
    if (!backdrop) return;
    backdrop.hidden = true;
    document.body.style.overflow = '';
  }

  /**
   * Clean in-app confirmation modal (replaces native browser confirm()).
   */
  function confirmDialog({ title, message, confirmLabel = 'Confirm', danger = false, onConfirm }) {
    const btnClass = danger ? 'btn-danger' : 'btn-primary';
    openModal(
      title,
      `
        <p style="color: var(--text-secondary); line-height: 1.55;">${escapeHtml(message)}</p>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-modal-cancel>Cancel</button>
          <button type="button" class="btn ${btnClass}" data-modal-confirm>${escapeHtml(confirmLabel)}</button>
        </div>
      `,
      (bodyEl, close) => {
        bodyEl.querySelector('[data-modal-cancel]').addEventListener('click', close);
        bodyEl.querySelector('[data-modal-confirm]').addEventListener('click', () => {
          close();
          if (typeof onConfirm === 'function') onConfirm();
        });
      }
    );
  }

  /**
   * Returns CSS badge class for a booking status.
   */
  function getStatusBadgeClass(status) {
    switch (status) {
      case 'Confirmed': return 'badge-confirmed';
      case 'Completed': return 'badge-completed';
      case 'Cancelled': return 'badge-cancelled';
      default: return 'badge-pending';
    }
  }

  app.utils = {
    formatINR,
    formatDate,
    formatFriendlyDate,
    formatTime,
    escapeHtml,
    cleanPhoneDigits,
    buildWhatsAppUrl,
    calculateInvoiceTotals,
    showToast,
    openModal,
    closeModal,
    confirmDialog,
    getStatusBadgeClass
  };
})(window.SmartBiz);
