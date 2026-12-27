# SmartBiz Portal — Phase 2 (Supabase Cloud + Owner Auth)

A clean, modern, mobile-first **Smart Booking, Billing & CRM Portal** for local service businesses, powered by **Supabase PostgreSQL** and **Supabase Email/Password Authentication** — zero build tools required.

**Demo Niche:** *Aura Luxe Salon & Wellness Studio (New Delhi)*

---

## Setup Guide (2 Minutes)

### 1. Create Database Tables & Policies
1. Open your Supabase project dashboard &rarr; **SQL Editor** &rarr; **New Query**.
2. Copy the entire contents of **[`schema.sql`](./schema.sql)** and click **Run**.
   - Creates `services`, `bookings`, and `invoices` tables with primary keys, foreign keys, `updated_at` triggers, and human-readable ID sequences (`SRV-*`, `BK-2026-*`, `INV-2026-*`).
   - Adds an atomic partial unique index (`idx_bookings_unique_active_slot`) that prevents double-booking the same date & time slot (cancelling automatically frees the slot).
   - Enables **Row Level Security (RLS)** on all tables.
   - Adds two safe `SECURITY DEFINER` RPC functions (`get_booked_slots` and `create_public_booking`) so public customers can check slot availability & book **without** exposing other customers' names or phone numbers.
   - Seeds the 8 salon services, 6 sample bookings (today & tomorrow), and 2 sample invoices.

### 2. Create an Owner Account
1. In Supabase Dashboard, go to **Authentication &rarr; Users &rarr; Add User &rarr; Create new user**.
2. Enter an email and password (e.g., `owner@auraluxestudio.in`), toggle **Auto Confirm User** on, and click **Create**.
3. Use those credentials in the **Owner Login** modal inside the app to unlock **Dashboard**, **Billing**, and **Services**.

### 3. Open the App
Open `index.html` in a browser (or serve via `python -m http.server 4173`).

---

## Security & Architecture Highlights

| Role | `services` | `bookings` | `invoices` |
|---|---|---|---|
| **Public (`anon`)** | `SELECT` active only | `INSERT` pending via RPC + check slot times via `get_booked_slots()` (zero PII exposed) | No access |
| **Owner (`authenticated`)** | Full CRUD | Full `SELECT`, `UPDATE`, `DELETE` | Full CRUD |

---

## Project Structure

```text
Smart Booking, Billing & CRM portal/
├── schema.sql              # Supabase PostgreSQL schema, RLS, RPCs & seed data
├── index.html              # App shell, Supabase CDN script, nav & auth controls
├── css/
│   ├── styles.css          # Design system, auth UI, spinners & responsive styles
│   └── print.css           # Dedicated @media print rules for clean A4 invoices
├── js/
│   ├── supabase-client.js  # Supabase project URL & publishable key client setup
│   ├── auth.js             # Owner Login modal, session listener & auth gates
│   ├── seed.js             # Business info (New Delhi), time slots & categories
│   ├── utils.js            # ₹ INR formatting, dates, WhatsApp URL, GST math, toasts
│   ├── storage.js          # Async Supabase PostgreSQL CRUD & error mapping
│   ├── booking.js          # View 1: Public Customer Booking Page
│   ├── dashboard.js        # View 2: Protected Admin / Owner Dashboard
│   ├── billing.js          # View 3: Protected Billing & Invoice Generator
│   ├── services.js         # View 4: Protected Services Management (CRM)
│   └── app.js              # Hash router, auth-gated navigation & pending badge
└── README.md
```
