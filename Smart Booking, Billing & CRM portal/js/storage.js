/**
 * SmartBiz Portal — Supabase PostgreSQL Cloud Data Layer (Phase 3: Multi-Tenant SaaS)
 * -----------------------------------------------------------------------------------
 * - Keeps all Phase 2 row mappers, RPCs, and in-memory caching.
 * - Automatically scopes services, bookings, and invoices to the active `business_id`.
 * - Enforces atomic database-level double-booking prevention (error code `23505`).
 */

window.SmartBiz = window.SmartBiz || {};

(function (app) {
  // Lightweight in-memory cache so synchronous view helpers stay snappy
  const cache = {
    services: [],
    bookings: [],
    invoices: [],
    bookedSlotsByDate: new Map()
  };

  function requireClient() {
    const sb = app.getSupabase();
    if (!sb) {
      throw new Error('Supabase SDK is not loaded. Please check your internet connection.');
    }
    return sb;
  }

  // Helper to get the currently loaded business ID (returns null if not yet loaded)
  function getActiveBusinessId() {
    const biz = app.getCurrentBusiness ? app.getCurrentBusiness() : null;
    return biz && biz.id ? biz.id : null;
  }

  /**
   * Translates common Supabase/Postgres errors into helpful user messages.
   */
  function formatDbError(error, fallback = 'Database request failed.') {
    if (!error) return fallback;
    const msg = String(error.message || '');
    const code = String(error.code || '');
    const signedIn = Boolean(app.auth && app.auth.isAuthenticated && app.auth.isAuthenticated());

    console.error('[SmartBiz DB Error]', {
      code,
      message: msg,
      details: error.details,
      hint: error.hint,
      signedIn,
      user: signedIn ? app.auth.getUserEmail() : null
    });

    if (code === '23505' || msg.toLowerCase().includes('idx_bookings_unique_active_slot')) {
      return 'This time slot was just booked by another customer. Please choose another available slot.';
    }
    if (code === 'PGRST205' || code === '42P01' || msg.toLowerCase().includes('could not find the table')) {
      return 'Database tables not found. Please run schema.sql in your Supabase SQL Editor first.';
    }
    if (code === 'PGRST202' || msg.toLowerCase().includes('could not find the function')) {
      return 'Database booking functions not found. Please run schema.sql in your Supabase SQL Editor.';
    }
    if (code === '42501' || msg.toLowerCase().includes('row-level security') || msg.toLowerCase().includes('permission denied')) {
      if (signedIn) {
        return `Database permission/RLS error (${code || '42501'}): ${msg}. You are still signed in as ${app.auth.getUserEmail()} — please check your GRANT & RLS policies in Supabase SQL Editor.`;
      }
      return 'Access denied by database security policy. Please sign in as the Owner.';
    }
    return msg || fallback;
  }

  /* ==================== ROW MAPPERS ==================== */

  function mapServiceFromDb(row) {
    return {
      id: row.id,
      businessId: row.business_id || null,
      name: row.name,
      category: row.category,
      duration: Number(row.duration) || 30,
      price: Number(row.price) || 0,
      description: row.description || '',
      active: row.active !== false,
      createdAt: row.created_at
    };
  }

  function mapBookingFromDb(row) {
    return {
      id: row.id,
      businessId: row.business_id || null,
      customerName: row.customer_name,
      phone: row.phone,
      serviceId: row.service_id,
      serviceName: row.service_name,
      duration: Number(row.duration) || 30,
      price: Number(row.price) || 0,
      date: row.booking_date,
      time: row.booking_time,
      notes: row.notes || '',
      status: row.status,
      createdAt: row.created_at
    };
  }

  function mapInvoiceFromDb(row) {
    return {
      id: row.id,
      businessId: row.business_id || null,
      bookingId: row.booking_id || '',
      customerName: row.customer_name || '',
      customerPhone: row.customer_phone || '',
      customerAddress: row.customer_address || '',
      date: row.invoice_date,
      items: Array.isArray(row.items) ? row.items : [],
      discountType: row.discount_type || 'flat',
      discountValue: Number(row.discount_value) || 0,
      gstPercent: Number(row.gst_percent) || 0,
      subtotal: Number(row.subtotal) || 0,
      discountAmount: Number(row.discount_amount) || 0,
      taxableAmount: Number(row.taxable_amount) || 0,
      gstAmount: Number(row.gst_amount) || 0,
      grandTotal: Number(row.grand_total) || 0,
      paymentMode: row.payment_mode || 'UPI',
      paymentStatus: row.payment_status || 'Paid',
      notes: row.notes || '',
      createdAt: row.created_at
    };
  }

  function clearPrivateCache() {
    cache.bookings = [];
    cache.invoices = [];
  }

  /* ==================== SERVICES ==================== */

  function getServices() {
    return cache.services;
  }

  function getActiveServices() {
    return cache.services.filter((s) => s.active !== false);
  }

  function getServiceById(id) {
    return cache.services.find((s) => s.id === id) || null;
  }

  async function fetchServices(includeInactive = false) {
    const sb = requireClient();
    const businessId = getActiveBusinessId();

    let query = sb.from('services').select('*').order('created_at', { ascending: true });
    if (businessId) {
      query = query.eq('business_id', businessId);
    }
    if (!includeInactive) {
      query = query.eq('active', true);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(formatDbError(error, 'Failed to load services.'));
    }
    cache.services = (data || []).map(mapServiceFromDb);
    return cache.services;
  }

  async function saveService(serviceData) {
    const sb = requireClient();
    const businessId = getActiveBusinessId();

    const payload = {
      name: serviceData.name.trim(),
      category: serviceData.category,
      duration: Number(serviceData.duration),
      price: Number(serviceData.price),
      description: (serviceData.description || '').trim(),
      active: serviceData.active !== false
    };

    if (businessId) {
      payload.business_id = businessId;
    }

    let result;
    if (serviceData.id) {
      result = await sb
        .from('services')
        .update(payload)
        .eq('id', serviceData.id)
        .select()
        .single();
    } else {
      result = await sb
        .from('services')
        .insert(payload)
        .select()
        .single();
    }

    if (result.error) {
      throw new Error(formatDbError(result.error, 'Failed to save service.'));
    }

    const saved = mapServiceFromDb(result.data);
    const idx = cache.services.findIndex((s) => s.id === saved.id);
    if (idx !== -1) {
      cache.services[idx] = saved;
    } else {
      cache.services.push(saved);
    }
    return saved;
  }

  async function deleteService(id) {
    const sb = requireClient();
    const { error } = await sb.from('services').delete().eq('id', id);
    if (error) {
      throw new Error(formatDbError(error, 'Failed to delete service.'));
    }
    cache.services = cache.services.filter((s) => s.id !== id);
  }

  /* ==================== BOOKINGS ==================== */

  function getBookings() {
    return cache.bookings;
  }

  function getBookingById(id) {
    return cache.bookings.find((b) => b.id === id) || null;
  }

  function getBookedSlotsForDate(date) {
    return cache.bookedSlotsByDate.get(date) || new Set();
  }

  async function fetchBookedSlotsForDate(date) {
    if (!date) return new Set();
    const sb = requireClient();
    const { data, error } = await sb.rpc('get_booked_slots', { target_date: date });
    if (error) {
      throw new Error(formatDbError(error, 'Failed to check slot availability.'));
    }
    const set = new Set((data || []).map((row) => row.slot_time));
    cache.bookedSlotsByDate.set(date, set);
    return set;
  }

  async function fetchBookings() {
    const sb = requireClient();
    const businessId = getActiveBusinessId();

    let query = sb
      .from('bookings')
      .select('*')
      .order('booking_date', { ascending: true })
      .order('booking_time', { ascending: true });

    if (businessId) {
      query = query.eq('business_id', businessId);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(formatDbError(error, 'Failed to load bookings.'));
    }
    cache.bookings = (data || []).map(mapBookingFromDb);
    return cache.bookings;
  }

  async function createBooking(data) {
    try {
      const sb = requireClient();
      const { data: created, error } = await sb.rpc('create_public_booking', {
        p_customer_name: data.customerName.trim(),
        p_phone: app.utils.cleanPhoneDigits(data.phone),
        p_service_id: data.serviceId,
        p_booking_date: data.date,
        p_booking_time: data.time,
        p_notes: (data.notes || '').trim(),
        p_business_id: getActiveBusinessId()
      });

      if (error) {
        return {
          ok: false,
          error: formatDbError(error, 'Could not complete booking. Please try again.')
        };
      }

      const set = cache.bookedSlotsByDate.get(data.date) || new Set();
      set.add(data.time);
      cache.bookedSlotsByDate.set(data.date, set);

      if (app.auth && app.auth.isAuthenticated()) {
        cache.bookings.unshift(created);
      }

      return { ok: true, booking: created };
    } catch (err) {
      return { ok: false, error: formatDbError(err, 'Network error while creating booking.') };
    }
  }

  async function updateBookingStatus(id, newStatus) {
    try {
      const sb = requireClient();
      const { data, error } = await sb
        .from('bookings')
        .update({ status: newStatus })
        .eq('id', id)
        .select()
        .single();

      if (error) {
        return { ok: false, error: formatDbError(error, 'Failed to update booking status.') };
      }

      const updated = mapBookingFromDb(data);
      const idx = cache.bookings.findIndex((b) => b.id === id);
      if (idx !== -1) cache.bookings[idx] = updated;

      cache.bookedSlotsByDate.delete(updated.date);

      return { ok: true, booking: updated };
    } catch (err) {
      return { ok: false, error: formatDbError(err, 'Failed to update booking status.') };
    }
  }

  /* ==================== INVOICES ==================== */

  function getInvoices() {
    return cache.invoices;
  }

  function getInvoiceById(id) {
    return cache.invoices.find((inv) => inv.id === id) || null;
  }

  function getInvoiceByBookingId(bookingId) {
    if (!bookingId) return null;
    return cache.invoices.find((inv) => inv.bookingId === bookingId) || null;
  }

  function generateInvoiceNumber() {
    const year = new Date().getFullYear();
    const maxSeq = cache.invoices.reduce((max, inv) => {
      const parts = String(inv.id).split('-');
      const seq = parseInt(parts[parts.length - 1], 10);
      return isNaN(seq) ? max : Math.max(max, seq);
    }, 0);
    return `INV-${year}-${String(maxSeq + 1).padStart(3, '0')}`;
  }

  async function fetchInvoices() {
    const sb = requireClient();
    const businessId = getActiveBusinessId();

    let query = sb
      .from('invoices')
      .select('*')
      .order('created_at', { ascending: false });

    if (businessId) {
      query = query.eq('business_id', businessId);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(formatDbError(error, 'Failed to load invoices.'));
    }
    cache.invoices = (data || []).map(mapInvoiceFromDb);
    return cache.invoices;
  }

  async function saveInvoice(invoiceObj) {
    const sb = requireClient();
    const businessId = getActiveBusinessId();

    const payload = {
      id: invoiceObj.id.trim(),
      booking_id: invoiceObj.bookingId || null,
      customer_name: invoiceObj.customerName || 'Walk-in Customer',
      customer_phone: invoiceObj.customerPhone || '',
      customer_address: invoiceObj.customerAddress || '',
      invoice_date: invoiceObj.date,
      items: invoiceObj.items,
      discount_type: invoiceObj.discountType,
      discount_value: Number(invoiceObj.discountValue) || 0,
      gst_percent: Number(invoiceObj.gstPercent) || 0,
      subtotal: Number(invoiceObj.subtotal) || 0,
      discount_amount: Number(invoiceObj.discountAmount) || 0,
      taxable_amount: Number(invoiceObj.taxableAmount) || 0,
      gst_amount: Number(invoiceObj.gstAmount) || 0,
      grand_total: Number(invoiceObj.grandTotal) || 0,
      payment_mode: invoiceObj.paymentMode || 'UPI',
      payment_status: invoiceObj.paymentStatus || 'Paid',
      notes: invoiceObj.notes || ''
    };

    if (businessId) {
      payload.business_id = businessId;
    }

    const { data, error } = await sb
      .from('invoices')
      .upsert(payload, { onConflict: 'id' })
      .select()
      .single();

    if (error) {
      throw new Error(formatDbError(error, 'Failed to save invoice.'));
    }

    const saved = mapInvoiceFromDb(data);
    const idx = cache.invoices.findIndex((inv) => inv.id === saved.id);
    if (idx !== -1) {
      cache.invoices[idx] = saved;
    } else {
      cache.invoices.unshift(saved);
    }
    return saved;
  }

  async function deleteInvoice(id) {
    const sb = requireClient();
    const { error } = await sb.from('invoices').delete().eq('id', id);
    if (error) {
      throw new Error(formatDbError(error, 'Failed to delete invoice.'));
    }
    cache.invoices = cache.invoices.filter((inv) => inv.id !== id);
  }
/* ==================== BUSINESS HOURS & CUSTOMER REQUESTS ==================== */

  async function updateBusinessHours({ openHour, closeHour, slotIntervalMin = 30 }) {
    const sb = requireClient();
    const businessId = getActiveBusinessId();
    if (!businessId) throw new Error('No active business loaded.');

    const { data, error } = await sb
      .from('businesses')
      .update({
        open_hour: Number(openHour),
        close_hour: Number(closeHour),
        slot_interval_min: Number(slotIntervalMin)
      })
      .eq('id', businessId)
      .select()
      .single();

    if (error) throw new Error(formatDbError(error, 'Failed to update business hours.'));
    if (app.getCurrentBusiness) {
      Object.assign(app.getCurrentBusiness(), data);
    }
    return data;
  }

  async function requestBookingChange(bookingId, phone, requestType, note = '') {
    const sb = requireClient();
    const { data, error } = await sb.rpc('request_booking_change', {
      p_booking_id: bookingId,
      p_phone: app.utils.cleanPhoneDigits(phone),
      p_request_type: requestType,
      p_note: note.trim()
    });

    if (error) {
      return { ok: false, error: formatDbError(error, 'Could not submit request.') };
    }
    if (!data) {
      return { ok: false, error: 'Booking ID and phone number did not match.' };
    }
    return { ok: true };
  }
  app.storage = {
    clearPrivateCache,
    formatDbError,
    // Services
    getServices,
    getActiveServices,
    getServiceById,
    fetchServices,
    saveService,
    deleteService,
    // Bookings
    getBookings,
    getBookingById,
    getBookedSlotsForDate,
    fetchBookedSlotsForDate,
    fetchBookings,
    createBooking,
    updateBookingStatus,
    // Invoices
    getInvoices,
    getInvoiceById,
    getInvoiceByBookingId,
    generateInvoiceNumber,
    fetchInvoices,
    saveInvoice,
    deleteInvoice,
    // Business Hours & Customer Requests
    updateBusinessHours,
    requestBookingChange,
  };
})(window.SmartBiz);
