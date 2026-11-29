-- VORIX admin platform: core schema. Safe to re-run (idempotent).
create or replace function public.set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ===== administrators =====
create table if not exists public.admin_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text, full_name text, created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admin_profiles where user_id = auth.uid());
$$;

-- Run ONLY from the Supabase SQL editor after creating the user in Authentication > Users.
create or replace function public.make_admin(p_email text) returns text
language plpgsql security definer set search_path = public, auth as $$
declare u auth.users%rowtype;
begin
  select * into u from auth.users where lower(email) = lower(trim(p_email));
  if not found then raise exception 'No Supabase Auth user with email %. Create it first (Authentication > Users > Add user).', p_email; end if;
  insert into public.admin_profiles(user_id, email) values (u.id, u.email) on conflict (user_id) do update set email = excluded.email;
  return 'Administrator enabled: ' || u.email;
end $$;
revoke all on function public.make_admin(text) from public, anon, authenticated;

-- ===== catalogue =====
create table if not exists public.categories (
  id bigint generated always as identity primary key,
  name text not null unique check (char_length(name) between 1 and 80),
  slug text unique,
  description text,
  image_url text, image_path text,
  is_visible boolean not null default true,
  display_order int not null default 0,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.products (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 1 and 160),
  description text not null default '',
  price numeric(12,2) check (price is null or price >= 0),            -- selling price
  previous_price numeric(12,2) check (previous_price is null or previous_price >= 0), -- regular price shown struck through
  stock_quantity int not null default 0 check (stock_quantity >= 0),
  sku text,
  category_id bigint references public.categories(id) on delete set null,
  sizes text[] not null default '{}',
  colours jsonb not null default '[]'::jsonb,                          -- [{"name":"Black","swatch":"#151515"} | {"name":"Red & Black","swatch":["#D9291C","#151515"]}]
  status text not null default 'draft' check (status in ('draft','published')),
  is_featured boolean not null default false,
  is_new_arrival boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists products_status_idx on public.products(status);
create index if not exists products_category_idx on public.products(category_id);

create table if not exists public.product_images (
  id bigint generated always as identity primary key,
  product_id bigint not null references public.products(id) on delete cascade,
  image_url text not null, storage_path text,                           -- storage_path null = image shipped with the website (assets/...)
  colour text, is_primary boolean not null default false,
  display_order int not null default 0, alt_text text,
  created_at timestamptz not null default now()
);
create index if not exists product_images_product_idx on public.product_images(product_id);
create unique index if not exists product_images_one_primary on public.product_images(product_id) where is_primary;

-- ===== media library (banners, promos, category / content images) =====
create table if not exists public.media_assets (
  id bigint generated always as identity primary key,
  bucket text not null, storage_path text not null, public_url text not null,
  folder text not null default 'general', filename text,
  size_bytes int, width int, height int, alt_text text,
  created_at timestamptz not null default now(),
  unique (bucket, storage_path)
);

-- ===== storefront content =====
create table if not exists public.homepage_sections (
  id bigint generated always as identity primary key,
  key text not null unique, title text,
  content jsonb not null default '{}'::jsonb,
  image_url text, image_path text,
  is_published boolean not null default true,
  display_order int not null default 0, updated_at timestamptz not null default now()
);

create table if not exists public.content_pages (
  id bigint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null, body_html text not null default '',
  meta_description text, is_published boolean not null default false,
  show_in_footer boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table if not exists public.store_settings (
  key text primary key, value text, updated_at timestamptz not null default now()
);

-- ===== customers & orders =====
create table if not exists public.customers (
  id bigint generated always as identity primary key,
  name text not null, phone text not null unique, email text,
  state text, city text, address text,
  created_at timestamptz not null default now(), last_order_at timestamptz
);

create table if not exists public.orders (
  id bigint generated always as identity primary key,
  order_number text unique,
  customer_id bigint references public.customers(id) on delete set null,
  customer_name text not null, customer_phone text not null, customer_email text,
  delivery_state text, delivery_city text, delivery_address text, notes text,
  subtotal numeric(12,2), delivery_fee numeric(12,2), total numeric(12,2),
  status text not null default 'pending' check (status in ('pending','processing','shipped','completed','cancelled')),
  payment_status text not null default 'unpaid' check (payment_status in ('unpaid','paid','refunded')),
  payment_method text not null default 'whatsapp',
  admin_notes text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists orders_status_idx on public.orders(status);
create index if not exists orders_customer_idx on public.orders(customer_id);
create index if not exists orders_created_idx on public.orders(created_at desc);

create table if not exists public.order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders(id) on delete cascade,
  product_id bigint references public.products(id) on delete set null,
  product_name text not null, colour text, size text,
  quantity int not null check (quantity between 1 and 20),
  unit_price numeric(12,2), line_total numeric(12,2)
);
create index if not exists order_items_order_idx on public.order_items(order_id);

do $$ declare t text; begin
  foreach t in array array['categories','products','content_pages','orders','homepage_sections','store_settings'] loop
    execute format('drop trigger if exists %I on public.%I', t||'_updated', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t||'_updated', t);
  end loop; end $$;
