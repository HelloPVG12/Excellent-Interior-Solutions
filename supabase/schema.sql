-- Excellent Interior Solutions Quotation Management System
-- Run this file in Supabase SQL Editor after creating a new project.

create extension if not exists "pgcrypto";

create type public.app_role as enum ('admin', 'staff');
create type public.unit_type as enum ('SQFT', 'Piece', 'Running Feet', 'Meter');
create type public.quotation_status as enum ('Draft', 'Sent', 'Approved', 'Rejected');
create type public.logo_position as enum ('left', 'center', 'right');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role public.app_role not null default 'staff',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  name text not null,
  mobile text not null,
  alternate_mobile text,
  email text,
  address text not null default '',
  city text not null default '',
  state text not null default '',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.price_master (
  id uuid primary key default gen_random_uuid(),
  service_name text not null,
  unit_type public.unit_type not null default 'SQFT',
  default_rate numeric(12,2) not null default 0 check (default_rate >= 0),
  gst_percentage numeric(5,2) not null default 18 check (gst_percentage >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.company_settings (
  id text primary key default 'company' check (id = 'company'),
  company_name text not null default 'Excellent Interior Solutions',
  address text not null default '',
  mobile text not null default '',
  email text not null default '',
  gst_number text not null default '',
  website text not null default '',
  bank_name text not null default '',
  account_number text not null default '',
  ifsc text not null default '',
  branch text not null default '',
  logo_url text,
  signature_url text,
  terms text not null default '',
  updated_at timestamptz not null default now()
);

create table public.pdf_settings (
  id text primary key default 'pdf' check (id = 'pdf'),
  header_color text not null default '#10243f',
  footer_color text not null default '#10243f',
  accent_color text not null default '#0f766e',
  table_header_color text not null default '#164e63',
  logo_width integer not null default 28 check (logo_width between 8 and 80),
  logo_height integer not null default 18 check (logo_height between 8 and 50),
  logo_position public.logo_position not null default 'right',
  font_size integer not null default 10 check (font_size between 7 and 16),
  font_family text not null default 'Inter',
  column_visibility jsonb not null default '{"description":true,"length":true,"height":true,"quantity":true,"unit":true,"sqft":true,"rate":true,"amount":true}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.quotations (
  id uuid primary key default gen_random_uuid(),
  quotation_number text not null unique,
  customer_id uuid references public.customers(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  customer_snapshot jsonb not null,
  quote_date date not null default current_date,
  valid_until date not null default (current_date + 15),
  status public.quotation_status not null default 'Draft',
  items jsonb not null default '[]'::jsonb,
  charges jsonb not null default '{"packing":0,"transport":0,"installation":0,"additional":0,"discount":0,"gst":18}'::jsonb,
  total_sqft numeric(12,2) not null default 0,
  subtotal numeric(12,2) not null default 0,
  gst_amount numeric(12,2) not null default 0,
  grand_total numeric(12,2) not null default 0,
  amount_in_words text not null default '',
  template_id text not null default 'detailed' check (template_id in ('detailed', 'customer', 'price-only')),
  column_visibility jsonb not null default '{"description":true,"length":true,"height":true,"quantity":true,"unit":true,"sqft":true,"rate":true,"amount":true}'::jsonb,
  notes text,
  terms text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index customers_search_idx on public.customers using gin (to_tsvector('english', coalesce(name,'') || ' ' || coalesce(mobile,'') || ' ' || coalesce(email,'') || ' ' || coalesce(city,'')));
create index quotations_customer_idx on public.quotations(customer_id);
create index quotations_deleted_idx on public.quotations(deleted_at);
create index quotations_date_idx on public.quotations(quote_date desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger customers_updated_at before update on public.customers for each row execute function public.set_updated_at();
create trigger price_master_updated_at before update on public.price_master for each row execute function public.set_updated_at();
create trigger company_settings_updated_at before update on public.company_settings for each row execute function public.set_updated_at();
create trigger pdf_settings_updated_at before update on public.pdf_settings for each row execute function public.set_updated_at();
create trigger quotations_updated_at before update on public.quotations for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
security definer
set search_path = public
language plpgsql
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(coalesce(new.email, ''), '@', 1)),
    coalesce((new.raw_user_meta_data ->> 'role')::public.app_role, 'staff')
  );
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role = 'admin'
  );
$$;

create or replace function public.purge_expired_deleted_quotations()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  deleted_count integer;
begin
  delete from public.quotations
  where deleted_at is not null
    and deleted_at < now() - interval '7 days';
  get diagnostics deleted_count = row_count;
  return deleted_count;
end;
$$;

alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.price_master enable row level security;
alter table public.company_settings enable row level security;
alter table public.pdf_settings enable row level security;
alter table public.quotations enable row level security;

create policy "profiles_read_own_or_admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

create policy "profiles_admin_update" on public.profiles
  for update using (public.is_admin()) with check (public.is_admin());

create policy "customers_authenticated_read" on public.customers
  for select using (auth.role() = 'authenticated');

create policy "customers_authenticated_insert" on public.customers
  for insert with check (auth.role() = 'authenticated');

create policy "customers_owner_or_admin_update" on public.customers
  for update using (public.is_admin() or created_by = auth.uid()) with check (public.is_admin() or created_by = auth.uid());

create policy "customers_admin_delete" on public.customers
  for delete using (public.is_admin());

create policy "price_master_authenticated_read" on public.price_master
  for select using (auth.role() = 'authenticated');

create policy "price_master_admin_write" on public.price_master
  for all using (public.is_admin()) with check (public.is_admin());

create policy "company_settings_authenticated_read" on public.company_settings
  for select using (auth.role() = 'authenticated');

create policy "company_settings_admin_write" on public.company_settings
  for all using (public.is_admin()) with check (public.is_admin());

create policy "pdf_settings_authenticated_read" on public.pdf_settings
  for select using (auth.role() = 'authenticated');

create policy "pdf_settings_admin_write" on public.pdf_settings
  for all using (public.is_admin()) with check (public.is_admin());

create policy "quotations_authenticated_read" on public.quotations
  for select using (auth.role() = 'authenticated');

create policy "quotations_staff_insert" on public.quotations
  for insert with check (auth.role() = 'authenticated');

create policy "quotations_owner_or_admin_update" on public.quotations
  for update using (public.is_admin() or created_by = auth.uid()) with check (public.is_admin() or created_by = auth.uid());

create policy "quotations_admin_delete" on public.quotations
  for delete using (public.is_admin());

insert into public.company_settings (
  id, company_name, address, mobile, email, gst_number, website,
  bank_name, account_number, ifsc, branch, terms
) values (
  'company',
  'Excellent Interior Solutions',
  'No. 12, Design Avenue, Bengaluru, Karnataka',
  '+91 98765 43210',
  'info@excellentinteriors.in',
  '29ABCDE1234F1Z5',
  'www.excellentinteriors.in',
  'HDFC Bank',
  '123456789012',
  'HDFC0001234',
  'Bengaluru',
  '1. Prices are valid until the quotation validity date.
2. Work starts after advance payment confirmation.
3. Final measurements and site conditions may affect the final bill.'
) on conflict (id) do nothing;

insert into public.pdf_settings (id) values ('pdf') on conflict (id) do nothing;

insert into public.price_master (service_name, unit_type, default_rate, gst_percentage, active) values
  ('Mosquito Net', 'SQFT', 120, 18, true),
  ('Invisible Grill', 'SQFT', 240, 18, true),
  ('Cloth Drying System', 'Piece', 6500, 18, true),
  ('Furniture', 'SQFT', 1450, 18, true),
  ('False Ceiling', 'SQFT', 185, 18, true)
on conflict do nothing;

-- Optional storage bucket for future signed uploads. The app currently stores image data URLs in settings for portability.
insert into storage.buckets (id, name, public)
values ('brand-assets', 'brand-assets', true)
on conflict (id) do nothing;
