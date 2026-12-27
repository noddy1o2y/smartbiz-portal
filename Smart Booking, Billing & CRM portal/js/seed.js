/**
 * SmartBiz Portal — Default Demo Seed Data (Salon & Wellness Studio)
 * ------------------------------------------------------------------
 * Dates are generated dynamically relative to the user's current date
 * so the dashboard always looks alive with "today" and "tomorrow" bookings
 * whenever the app is opened for a demo or presentation.
 */

window.SmartBiz = window.SmartBiz || {};

(function (app) {
  /**
   * Returns a local YYYY-MM-DD date string offset by `daysOffset` from today.
   */
  function getRelativeDateISO(daysOffset) {
    const d = new Date();
    d.setDate(d.getDate() + daysOffset);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  /**
   * Business profile used across the Customer Hero and Printable GST Invoice.
   */
  const BUSINESS_INFO = {
    name: 'Aura Luxe Salon & Wellness',
    shortName: 'Aura Luxe Studio',
    tagline: 'Hair, Skin & Holistic Spa Studio',
    description:
      'Premium salon styling, clinical skincare, and relaxing spa rituals delivered by certified specialists in a calm, hygienic studio.',
    timings: 'Mon – Sun: 10:00 AM – 8:00 PM',
    location: '42 Connaught Place, Block B, New Delhi, DL 110001',
    phone: '+91 98765 43210',
    phoneDigits: '919876543210',
    email: 'hello@auraluxestudio.in',
    gstin: '07AABCU9603R1ZM',
    rating: '4.9',
    reviewCount: '340+'
  };

  /**
   * Available appointment time slots in 24-hour "HH:MM" format.
   * Displayed in 12-hour AM/PM format in the UI.
   */
  const TIME_SLOTS = [
    '10:00', '10:30', '11:00', '11:30',
    '12:00', '12:30', '13:00', '14:00',
    '14:30', '15:00', '15:30', '16:00',
    '16:30', '17:00', '17:30', '18:00',
    '18:30', '19:00'
  ];

  const DEFAULT_CATEGORIES = [
    'Hair',
    'Skin & Facial',
    'Spa & Massage',
    'Nails',
    'Grooming',
    'Wellness'
  ];

  function createSeedData() {
    const today = getRelativeDateISO(0);
    const tomorrow = getRelativeDateISO(1);
    const currentYear = new Date().getFullYear();

    const services = [
      {
        id: 'SRV-101',
        name: 'Signature Haircut & Styling',
        category: 'Hair',
        duration: 45,
        price: 699,
        description: 'Consultation, precision cut, relaxing hair wash, and blow-dry finish.',
        active: true
      },
      {
        id: 'SRV-102',
        name: 'Keratin Hair Spa Treatment',
        category: 'Hair',
        duration: 90,
        price: 2499,
        description: 'Deep keratin infusion for frizz control, shine, and smoother hair.',
        active: true
      },
      {
        id: 'SRV-103',
        name: 'Hydra Glow Facial',
        category: 'Skin & Facial',
        duration: 60,
        price: 1899,
        description: 'Multi-step exfoliation, hydration infusion, and soothing LED mask.',
        active: true
      },
      {
        id: 'SRV-104',
        name: 'Aromatherapy Full Body Massage',
        category: 'Spa & Massage',
        duration: 60,
        price: 2199,
        description: 'Tension-relieving full body therapy with warm essential oils.',
        active: true
      },
      {
        id: 'SRV-105',
        name: 'Classic Gel Manicure & Pedicure',
        category: 'Nails',
        duration: 75,
        price: 1299,
        description: 'Cuticle care, exfoliating scrub, massage, and glossy gel polish.',
        active: true
      },
      {
        id: 'SRV-106',
        name: 'Bridal / Party Makeup Trial',
        category: 'Skin & Facial',
        duration: 45,
        price: 1499,
        description: 'Personalized look consultation with skin prep and mini glam trial.',
        active: true
      },
      {
        id: 'SRV-107',
        name: 'Executive Beard Grooming & Hot Towel',
        category: 'Grooming',
        duration: 30,
        price: 499,
        description: 'Precision trim, razor detailing, hot towel wrap, and beard oil finish.',
        active: true
      },
      {
        id: 'SRV-108',
        name: 'Anti-Dandruff Scalp Detox Ritual',
        category: 'Wellness',
        duration: 45,
        price: 1199,
        description: 'Purifying clay mask, steam therapy, and cooling tonic scalp massage.',
        active: true
      }
    ];

    const bookings = [
      {
        id: `BK-${currentYear}-101`,
        customerName: 'Ananya Sharma',
        phone: '9876543211',
        serviceId: 'SRV-103',
        serviceName: 'Hydra Glow Facial',
        duration: 60,
        price: 1899,
        date: today,
        time: '10:00',
        notes: 'Sensitive skin — prefers fragrance-free serum.',
        status: 'Confirmed',
        createdAt: new Date(Date.now() - 1000 * 60 * 180).toISOString()
      },
      {
        id: `BK-${currentYear}-102`,
        customerName: 'Rohan Verma',
        phone: '9876543212',
        serviceId: 'SRV-101',
        serviceName: 'Signature Haircut & Styling',
        duration: 45,
        price: 699,
        date: today,
        time: '11:30',
        notes: 'Regular fade + textured top.',
        status: 'Completed',
        createdAt: new Date(Date.now() - 1000 * 60 * 240).toISOString()
      },
      {
        id: `BK-${currentYear}-103`,
        customerName: 'Priya Nair',
        phone: '9876543213',
        serviceId: 'SRV-104',
        serviceName: 'Aromatherapy Full Body Massage',
        duration: 60,
        price: 2199,
        date: today,
        time: '13:00',
        notes: 'Lavender oil preferred.',
        status: 'Pending',
        createdAt: new Date(Date.now() - 1000 * 60 * 65).toISOString()
      },
      {
        id: `BK-${currentYear}-104`,
        customerName: 'Vikram Mehta',
        phone: '9876543214',
        serviceId: 'SRV-107',
        serviceName: 'Executive Beard Grooming & Hot Towel',
        duration: 30,
        price: 499,
        date: today,
        time: '15:30',
        notes: '',
        status: 'Completed',
        createdAt: new Date(Date.now() - 1000 * 60 * 150).toISOString()
      },
      {
        id: `BK-${currentYear}-105`,
        customerName: 'Sneha Kulkarni',
        phone: '9876543215',
        serviceId: 'SRV-102',
        serviceName: 'Keratin Hair Spa Treatment',
        duration: 90,
        price: 2499,
        date: tomorrow,
        time: '10:30',
        notes: 'First-time keratin treatment.',
        status: 'Confirmed',
        createdAt: new Date(Date.now() - 1000 * 60 * 90).toISOString()
      },
      {
        id: `BK-${currentYear}-106`,
        customerName: 'Arjun Patel',
        phone: '9876543216',
        serviceId: 'SRV-105',
        serviceName: 'Classic Gel Manicure & Pedicure',
        duration: 75,
        price: 1299,
        date: tomorrow,
        time: '14:00',
        notes: 'Booking for anniversary weekend.',
        status: 'Pending',
        createdAt: new Date(Date.now() - 1000 * 60 * 30).toISOString()
      }
    ];

    // Pre-loaded sample invoices linked to the two Completed bookings
    const invoices = [
      {
        id: `INV-${currentYear}-001`,
        bookingId: `BK-${currentYear}-102`,
        customerName: 'Rohan Verma',
        customerPhone: '9876543212',
        customerAddress: 'South Extension II, New Delhi',
        date: today,
        items: [
          { description: 'Signature Haircut & Styling', qty: 1, rate: 699 }
        ],
        discountType: 'flat',
        discountValue: 0,
        gstPercent: 18,
        subtotal: 699,
        discountAmount: 0,
        taxableAmount: 699,
        gstAmount: 125.82,
        grandTotal: 824.82,
        paymentMode: 'UPI',
        paymentStatus: 'Paid',
        notes: 'Thank you for visiting Aura Luxe! We look forward to seeing you again.',
        createdAt: new Date(Date.now() - 1000 * 60 * 120).toISOString()
      },
      {
        id: `INV-${currentYear}-002`,
        bookingId: `BK-${currentYear}-104`,
        customerName: 'Vikram Mehta',
        customerPhone: '9876543214',
        customerAddress: 'Hauz Khas, New Delhi',
        date: today,
        items: [
          { description: 'Executive Beard Grooming & Hot Towel', qty: 1, rate: 499 },
          { description: 'Deep Cleansing Hair Wash (Add-on)', qty: 1, rate: 250 }
        ],
        discountType: 'percent',
        discountValue: 10,
        gstPercent: 18,
        subtotal: 749,
        discountAmount: 74.9,
        taxableAmount: 674.1,
        gstAmount: 121.34,
        grandTotal: 795.44,
        paymentMode: 'Card',
        paymentStatus: 'Paid',
        notes: '10% loyalty member discount applied. Thank you for your visit!',
        createdAt: new Date(Date.now() - 1000 * 60 * 75).toISOString()
      }
    ];

    return { services, bookings, invoices };
  }

  app.seed = {
    BUSINESS_INFO,
    TIME_SLOTS,
    DEFAULT_CATEGORIES,
    getRelativeDateISO,
    createSeedData
  };
})(window.SmartBiz);
