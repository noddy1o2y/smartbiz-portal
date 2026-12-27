-- ============================================================================
-- SmartBiz Portal — Phase 2 Supabase PostgreSQL Schema & RLS Policies
-- Business Demo: Aura Luxe Salon & Wellness (New Delhi)
--
-- HOW TO RUN:
--   1. Open your Supabase Dashboard -> SQL Editor -> New Query
--   2. Paste this entire file and click "Run"
--   3. Create an Owner account under Authentication -> Users -> Add User
--      (Email & Password) to unlock Dashboard, Billing & Services tabs.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Helper trigger function to maintain `updated_at` automatically
-- ----------------------------------------------------------------------------
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2. Sequences for clean, human-readable IDs (SRV-101, BK-2026-101, INV-2026-001)
-- ----------------------------------------------------------------------------
create sequence if not exists public.service_id_seq start 109;
create sequence if not exists public.booking_id_seq start 107;
create sequence if not exists public.invoice_id_seq start 3;

-- ----------------------------------------------------------------------------
-- 3. TABLES
-- ----------------------------------------------------------------------------

-- Services Catalog (publicly readable when active; owner manages CRUD)
create table if not exists public.services (
  id          text primary key default ('SRV-' || nextval('public.service_id_seq')),
  name        text not null check (char_length(trim(name)) >= 2),
  category    text not null default 'Wellness',
  duration    integer not null check (duration >= 5 and duration <= 480),
  price       numeric(10, 2) not null check (price >= 0),
  description text default '',
  active      boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

drop trigger if exists trg_services_updated_at on public.services;
create trigger trg_services_updated_at
  before update on public.services
  for each row execute function public.handle_updated_at();

-- Bookings (public can insert pending booking & check occupied slots via RPC;
-- only authenticated owner can read/update/delete full customer records)
create table if not exists public.bookings (
  id            text primary key default ('BK-' || to_char(now(), 'YYYY') || '-' || nextval('public.booking_id_seq')),
  customer_name text not null check (char_length(trim(customer_name)) >= 2),
  phone         text not null check (char_length(regexp_replace(phone, '\D', '', 'g')) >= 10),
  service_id    text references public.services(id) on delete set null,
  service_name  text not null,
  duration      integer not null default 30,
  price         numeric(10, 2) not null default 0 check (price >= 0),
  booking_date  date not null,
  booking_time  text not null check (booking_time ~ '^\d{2}:\d{2}$'),
  notes         text default '',
  status        text not null default 'Pending'
                  check (status in ('Pending', 'Confirmed', 'Completed', 'Cancelled')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

drop trigger if exists trg_bookings_updated_at on public.bookings;
create trigger trg_bookings_updated_at
  before update on public.bookings
  for each row execute function public.handle_updated_at();

-- Atomic Database-Level DOUBLE-BOOKING PREVENTION:
-- Allows only ONE non-cancelled booking per (booking_date, booking_time).
-- Cancelling a booking automatically frees that slot for new customers!
create unique index if not exists idx_bookings_unique_active_slot
  on public.bookings (booking_date, booking_time)
  where status <> 'Cancelled';

create index if not exists idx_bookings_date
  on public.bookings (booking_date, booking_time);

-- Invoices (strictly private to authenticated owner)
create table if not exists public.invoices (
  id               text primary key default ('INV-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.invoice_id_seq')::text, 3, '0')),
  booking_id       text references public.bookings(id) on delete set null,
  customer_name    text not null default 'Walk-in Customer',
  customer_phone   text default '',
  customer_address text default '',
  invoice_date     date not null default current_date,
  items            jsonb not null default '[]'::jsonb,
  discount_type    text not null default 'flat' check (discount_type in ('flat', 'percent')),
  discount_value   numeric(10, 2) not null default 0 check (discount_value >= 0),
  gst_percent      numeric(5, 2) not null default 18 check (gst_percent >= 0 and gst_percent <= 50),
  subtotal         numeric(12, 2) not null default 0,
  discount_amount  numeric(12, 2) not null default 0,
  taxable_amount   numeric(12, 2) not null default 0,
  gst_amount       numeric(12, 2) not null default 0,
  grand_total      numeric(12, 2) not null default 0,
  payment_mode     text not null default 'UPI',
  payment_status   text not null default 'Paid' check (payment_status in ('Paid', 'Unpaid')),
  notes            text default '',
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

drop trigger if exists trg_invoices_updated_at on public.invoices;
create trigger trg_invoices_updated_at
  before update on public.invoices
  for each row execute function public.handle_updated_at();

-- ----------------------------------------------------------------------------
-- 4. SCHEMA GRANTS & ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
-- Explicitly grant schema, table, and sequence privileges so `authenticated`
-- and `anon` roles never hit `42501: permission denied for table ...`.
grant usage on schema public to anon, authenticated;

grant select on table public.services to anon;
grant insert on table public.bookings to anon;

grant select, insert, update, delete on table public.services to authenticated;
grant select, insert, update, delete on table public.bookings to authenticated;
grant select, insert, update, delete on table public.invoices to authenticated;

grant usage, select on sequence public.service_id_seq to authenticated;
grant usage, select on sequence public.booking_id_seq to anon, authenticated;
grant usage, select on sequence public.invoice_id_seq to authenticated;

alter table public.services enable row level security;
alter table public.bookings enable row level security;
alter table public.invoices enable row level security;

-- Drop existing policies first so this script is safely re-runnable
drop policy if exists "Public can view active services" on public.services;
drop policy if exists "Owner can view all services" on public.services;
drop policy if exists "Owner can insert services" on public.services;
drop policy if exists "Owner can update services" on public.services;
drop policy if exists "Owner can delete services" on public.services;

drop policy if exists "Public can insert pending bookings" on public.bookings;
drop policy if exists "Owner can view all bookings" on public.bookings;
drop policy if exists "Owner can insert bookings" on public.bookings;
drop policy if exists "Owner can update bookings" on public.bookings;
drop policy if exists "Owner can delete bookings" on public.bookings;

drop policy if exists "Owner can manage all invoices" on public.invoices;
drop policy if exists "Owner can view all invoices" on public.invoices;
drop policy if exists "Owner can insert invoices" on public.invoices;
drop policy if exists "Owner can update invoices" on public.invoices;
drop policy if exists "Owner can delete invoices" on public.invoices;

-- SERVICES policies
create policy "Public can view active services"
  on public.services for select
  to anon
  using (active = true);

create policy "Owner can view all services"
  on public.services for select
  to authenticated
  using (true);

create policy "Owner can insert services"
  on public.services for insert
  to authenticated
  with check (true);

create policy "Owner can update services"
  on public.services for update
  to authenticated
  using (true)
  with check (true);

create policy "Owner can delete services"
  on public.services for delete
  to authenticated
  using (true);

-- BOOKINGS policies
-- Note: `anon` intentionally has NO direct SELECT access to protect customer PII
-- (names, phone numbers, notes). Public slot availability & booking submission
-- use the SECURITY DEFINER RPC functions defined in Section 5 below.
create policy "Public can insert pending bookings"
  on public.bookings for insert
  to anon
  with check (status = 'Pending');

create policy "Owner can view all bookings"
  on public.bookings for select
  to authenticated
  using (true);

create policy "Owner can insert bookings"
  on public.bookings for insert
  to authenticated
  with check (true);

create policy "Owner can update bookings"
  on public.bookings for update
  to authenticated
  using (true)
  with check (true);

create policy "Owner can delete bookings"
  on public.bookings for delete
  to authenticated
  using (true);

-- INVOICES policies (explicit SELECT/INSERT/UPDATE/DELETE for authenticated owners)
create policy "Owner can view all invoices"
  on public.invoices for select
  to authenticated
  using (true);

create policy "Owner can insert invoices"
  on public.invoices for insert
  to authenticated
  with check (true);

create policy "Owner can update invoices"
  on public.invoices for update
  to authenticated
  using (true)
  with check (true);

create policy "Owner can delete invoices"
  on public.invoices for delete
  to authenticated
  using (true);

-- ----------------------------------------------------------------------------
-- 5. SAFE PUBLIC RPC FUNCTIONS (No PII leak!)
-- ----------------------------------------------------------------------------

-- Returns ONLY the booked "HH:MM" time strings for a given date so public users
-- can see disabled slots WITHOUT exposing customer names or phone numbers.
create or replace function public.get_booked_slots(target_date date)
returns table (slot_time text)
language sql
security definer
set search_path = public
as $$
  select b.booking_time as slot_time
  from public.bookings b
  where b.booking_date = target_date
    and b.status <> 'Cancelled';
$$;

revoke all on function public.get_booked_slots(date) from public;
grant execute on function public.get_booked_slots(date) to anon, authenticated;

-- Creates a booking securely from the public form:
--   - Pulls authoritative service_name, duration & price directly from `services`
--   - Forces initial status = 'Pending'
--   - Enforces the unique active slot index (raises 23505 on double-booking)
--   - Returns the confirmation summary without granting SELECT on `bookings`
create or replace function public.create_public_booking(
  p_customer_name text,
  p_phone         text,
  p_service_id    text,
  p_booking_date  date,
  p_booking_time  text,
  p_notes         text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_service public.services%rowtype;
  v_clean_phone text;
  v_booking public.bookings%rowtype;
begin
  v_clean_phone := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');

  if char_length(trim(coalesce(p_customer_name, ''))) < 2 then
    raise exception 'Please enter a valid full name.';
  end if;

  if char_length(v_clean_phone) < 10 then
    raise exception 'Please enter a valid 10-digit mobile number.';
  end if;

  select * into v_service
  from public.services
  where id = p_service_id and active = true;

  if not found then
    raise exception 'Selected service is unavailable.';
  end if;

  insert into public.bookings (
    customer_name,
    phone,
    service_id,
    service_name,
    duration,
    price,
    booking_date,
    booking_time,
    notes,
    status
  )
  values (
    trim(p_customer_name),
    v_clean_phone,
    v_service.id,
    v_service.name,
    v_service.duration,
    v_service.price,
    p_booking_date,
    trim(p_booking_time),
    coalesce(trim(p_notes), ''),
    'Pending'
  )
  returning * into v_booking;

  return jsonb_build_object(
    'id', v_booking.id,
    'customerName', v_booking.customer_name,
    'phone', v_booking.phone,
    'serviceId', v_booking.service_id,
    'serviceName', v_booking.service_name,
    'duration', v_booking.duration,
    'price', v_booking.price,
    'date', v_booking.booking_date::text,
    'time', v_booking.booking_time,
    'notes', v_booking.notes,
    'status', v_booking.status,
    'createdAt', v_booking.created_at
  );
end;
$$;

revoke all on function public.create_public_booking(text, text, text, date, text, text) from public;
grant execute on function public.create_public_booking(text, text, text, date, text, text) to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6. SEED DATA — Salon & Wellness Studio Menu (safe to re-run)
-- ----------------------------------------------------------------------------
insert into public.services (id, name, category, duration, price, description, active)
values
  ('SRV-101', 'Signature Haircut & Styling', 'Hair', 45, 699, 'Consultation, precision cut, relaxing hair wash, and blow-dry finish.', true),
  ('SRV-102', 'Keratin Hair Spa Treatment', 'Hair', 90, 2499, 'Deep keratin infusion for frizz control, shine, and smoother hair.', true),
  ('SRV-103', 'Hydra Glow Facial', 'Skin & Facial', 60, 1899, 'Multi-step exfoliation, hydration infusion, and soothing LED mask.', true),
  ('SRV-104', 'Aromatherapy Full Body Massage', 'Spa & Massage', 60, 2199, 'Tension-relieving full body therapy with warm essential oils.', true),
  ('SRV-105', 'Classic Gel Manicure & Pedicure', 'Nails', 75, 1299, 'Cuticle care, exfoliating scrub, massage, and glossy gel polish.', true),
  ('SRV-106', 'Bridal / Party Makeup Trial', 'Skin & Facial', 45, 1499, 'Personalized look consultation with skin prep and mini glam trial.', true),
  ('SRV-107', 'Executive Beard Grooming & Hot Towel', 'Grooming', 30, 499, 'Precision trim, razor detailing, hot towel wrap, and beard oil finish.', true),
  ('SRV-108', 'Anti-Dandruff Scalp Detox Ritual', 'Wellness', 45, 1199, 'Purifying clay mask, steam therapy, and cooling tonic scalp massage.', true)
on conflict (id) do nothing;

-- Optional sample bookings & invoices so the Owner Dashboard looks populated on first login
insert into public.bookings (id, customer_name, phone, service_id, service_name, duration, price, booking_date, booking_time, notes, status)
values
  ('BK-' || to_char(current_date, 'YYYY') || '-101', 'Ananya Sharma', '9876543211', 'SRV-103', 'Hydra Glow Facial', 60, 1899, current_date, '10:00', 'Sensitive skin — prefers fragrance-free serum.', 'Confirmed'),
  ('BK-' || to_char(current_date, 'YYYY') || '-102', 'Rohan Verma', '9876543212', 'SRV-101', 'Signature Haircut & Styling', 45, 699, current_date, '11:30', 'Regular fade + textured top.', 'Completed'),
  ('BK-' || to_char(current_date, 'YYYY') || '-103', 'Priya Nair', '9876543213', 'SRV-104', 'Aromatherapy Full Body Massage', 60, 2199, current_date, '13:00', 'Lavender oil preferred.', 'Pending'),
  ('BK-' || to_char(current_date, 'YYYY') || '-104', 'Vikram Mehta', '9876543214', 'SRV-107', 'Executive Beard Grooming & Hot Towel', 30, 499, current_date, '15:30', '', 'Completed'),
  ('BK-' || to_char(current_date, 'YYYY') || '-105', 'Sneha Kulkarni', '9876543215', 'SRV-102', 'Keratin Hair Spa Treatment', 90, 2499, current_date + 1, '10:30', 'First-time keratin treatment.', 'Confirmed'),
  ('BK-' || to_char(current_date, 'YYYY') || '-106', 'Arjun Patel', '9876543216', 'SRV-105', 'Classic Gel Manicure & Pedicure', 75, 1299, current_date + 1, '14:00', 'Booking for anniversary weekend.', 'Pending')
on conflict (id) do nothing;

insert into public.invoices (
  id, booking_id, customer_name, customer_phone, customer_address, invoice_date,
  items, discount_type, discount_value, gst_percent,
  subtotal, discount_amount, taxable_amount, gst_amount, grand_total,
  payment_mode, payment_status, notes
)
values
  (
    'INV-' || to_char(current_date, 'YYYY') || '-001',
    'BK-' || to_char(current_date, 'YYYY') || '-102',
    'Rohan Verma', '9876543212', 'South Extension II, New Delhi', current_date,
    '[{"description":"Signature Haircut & Styling","qty":1,"rate":699}]'::jsonb,
    'flat', 0, 18, 699, 0, 699, 125.82, 824.82,
    'UPI', 'Paid', 'Thank you for visiting Aura Luxe! We look forward to seeing you again.'
  ),
  (
    'INV-' || to_char(current_date, 'YYYY') || '-002',
    'BK-' || to_char(current_date, 'YYYY') || '-104',
    'Vikram Mehta', '9876543214', 'Hauz Khas, New Delhi', current_date,
    '[{"description":"Executive Beard Grooming & Hot Towel","qty":1,"rate":499},{"description":"Deep Cleansing Hair Wash (Add-on)","qty":1,"rate":250}]'::jsonb,
    'percent', 10, 18, 749, 74.9, 674.1, 121.34, 795.44,
    'Card', 'Paid', '10% loyalty member discount applied. Thank you for your visit!'
  )
on conflict (id) do nothing;
