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
-- Row Level Security: public visitors read only published/visible content; only administrators write.
do $$ declare t text; begin
  foreach t in array array['admin_profiles','categories','products','product_images','media_assets','homepage_sections','content_pages','store_settings','customers','orders','order_items'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop; end $$;

drop policy if exists admin_profiles_read on public.admin_profiles;
create policy admin_profiles_read on public.admin_profiles for select to authenticated using (user_id = auth.uid() or public.is_admin());

-- public read policies
drop policy if exists categories_public on public.categories;
create policy categories_public on public.categories for select to anon, authenticated using (is_visible);
drop policy if exists products_public on public.products;
create policy products_public on public.products for select to anon, authenticated
  using (status = 'published' and (category_id is null or exists (select 1 from public.categories c where c.id = category_id and c.is_visible)));
drop policy if exists product_images_public on public.product_images;
create policy product_images_public on public.product_images for select to anon, authenticated
  using (exists (select 1 from public.products p where p.id = product_id and p.status = 'published'));
drop policy if exists homepage_public on public.homepage_sections;
create policy homepage_public on public.homepage_sections for select to anon, authenticated using (is_published);
drop policy if exists pages_public on public.content_pages;
create policy pages_public on public.content_pages for select to anon, authenticated using (is_published);
drop policy if exists settings_public on public.store_settings;
create policy settings_public on public.store_settings for select to anon, authenticated using (true);  -- never store secrets here

-- administrator full access (separate policies per table)
do $$ declare t text; begin
  foreach t in array array['categories','products','product_images','media_assets','homepage_sections','content_pages','store_settings','customers','orders','order_items'] loop
    execute format('drop policy if exists %I on public.%I', t||'_admin', t);
    execute format('create policy %I on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t||'_admin', t);
  end loop; end $$;
-- customers / orders / order_items / media_assets have NO public policy: anonymous visitors cannot read them (orders arrive only through create_order()).

-- ===== storage =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('product-images','product-images', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif','image/avif']),
  ('site-media','site-media', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif','image/avif','image/svg+xml'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

do $$ declare op text; begin
  foreach op in array array['select','insert','update','delete'] loop
    execute format('drop policy if exists %I on storage.objects', 'vorix_admin_'||op);
  end loop; end $$;
create policy vorix_admin_select on storage.objects for select to authenticated using (bucket_id in ('product-images','site-media') and public.is_admin());
create policy vorix_admin_insert on storage.objects for insert to authenticated with check (bucket_id in ('product-images','site-media') and public.is_admin());
create policy vorix_admin_update on storage.objects for update to authenticated using (bucket_id in ('product-images','site-media') and public.is_admin());
create policy vorix_admin_delete on storage.objects for delete to authenticated using (bucket_id in ('product-images','site-media') and public.is_admin());
-- Buckets are public, so image URLs open for visitors without a select policy; only admins can list, upload, replace or delete.
-- Checkout recording. The storefront still opens WhatsApp exactly as before; this additionally saves the order so the owner can manage it.
-- Prices are recomputed here from the products table, so a visitor cannot change a price. No payment is ever recorded as paid automatically.
create or replace function public.create_order(p_customer jsonb, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_name text := trim(coalesce(p_customer->>'name','')); v_phone text := regexp_replace(coalesce(p_customer->>'phone',''), '[^0-9+]', '', 'g');
  v_email text := nullif(trim(coalesce(p_customer->>'email','')), ''); v_state text := left(trim(coalesce(p_customer->>'state','')), 60);
  v_city text := left(trim(coalesce(p_customer->>'city','')), 80); v_addr text := left(trim(coalesce(p_customer->>'address','')), 400);
  v_notes text := nullif(left(trim(coalesce(p_customer->>'notes','')), 1000), '');
  v_disc numeric := coalesce(nullif((select value from store_settings where key = 'discount_percent'), '')::numeric, 0);
  v_fee numeric := nullif((select value from store_settings where key = 'delivery_fee'), '')::numeric;
  v_cust bigint; v_order bigint; v_num text; v_sub numeric := 0; v_all_priced boolean := true;
  it jsonb; pr products%rowtype; v_qty int; v_unit numeric;
begin
  if char_length(v_name) < 2 or v_phone !~ '^\+?[0-9]{10,15}$' then raise exception 'invalid customer details'; end if;
  if v_email is not null and v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then v_email := null; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 30 then raise exception 'invalid items'; end if;

  insert into customers(name, phone, email, state, city, address, last_order_at) values (v_name, v_phone, v_email, v_state, v_city, v_addr, now())
  on conflict (phone) do update set name = excluded.name, email = coalesce(excluded.email, customers.email), state = excluded.state, city = excluded.city, address = excluded.address, last_order_at = now()
  returning id into v_cust;

  insert into orders(customer_id, customer_name, customer_phone, customer_email, delivery_state, delivery_city, delivery_address, notes, delivery_fee)
  values (v_cust, v_name, v_phone, v_email, v_state, v_city, v_addr, v_notes, v_fee) returning id into v_order;

  for it in select * from jsonb_array_elements(p_items) loop
    select * into pr from products where id = (it->>'product_id')::bigint and status = 'published';
    if not found then raise exception 'product not available'; end if;
    v_qty := greatest(1, least(20, coalesce((it->>'quantity')::int, 1)));
    v_unit := case when pr.price is null then null
                   when pr.previous_price is not null and pr.previous_price > pr.price then pr.price
                   when v_disc > 0 and v_disc < 100 then round(pr.price * (100 - v_disc) / 100) else pr.price end;
    if v_unit is null then v_all_priced := false; else v_sub := v_sub + v_unit * v_qty; end if;
    insert into order_items(order_id, product_id, product_name, colour, size, quantity, unit_price, line_total)
    values (v_order, pr.id, pr.name, left(it->>'colour', 60), left(it->>'size', 20), v_qty, v_unit, v_unit * v_qty);
  end loop;

  v_num := 'VX-' || to_char(now(), 'YYMMDD') || '-' || lpad(v_order::text, 4, '0');
  update orders set order_number = v_num, subtotal = case when v_all_priced then v_sub end,
         total = case when v_all_priced then v_sub + coalesce(v_fee, 0) end where id = v_order;
  return jsonb_build_object('order_number', v_num);
end $$;
revoke all on function public.create_order(jsonb, jsonb) from public;
grant execute on function public.create_order(jsonb, jsonb) to anon, authenticated;
-- Default storefront content (identical to the text already on the website) so nothing changes until the owner edits it.
insert into public.store_settings(key, value) values
  ('store_name','VORIX'), ('contact_email',''), ('phone','+234 808 532 8076'), ('whatsapp_number','2348085328076'),
  ('instagram_url','https://www.instagram.com/'), ('tiktok_url','https://www.tiktok.com/'), ('facebook_url','https://www.facebook.com/'),
  ('discount_percent','20'), ('delivery_fee',''), ('low_stock_threshold','5')
on conflict (key) do nothing;

insert into public.homepage_sections(key, title, content, is_published, display_order) values
  ('announcement','Announcement bar','{"text":"","link_label":"","link_url":""}', false, 0),
  ('hero','Hero banner','{"eyebrow":"The new standard of style","line1":"WEAR YOUR","line2":"IDENTITY.","subheading":"Discover a new expression of everyday fashion. Explore carefully selected styles designed to make every appearance count.","primary_label":"Explore Collection","primary_url":"collections.html","secondary_label":"Discover VORIX","secondary_url":"about.html","caption":"VORIX — The Collection"}', true, 1),
  ('marquee','Scrolling banner text','{"words":["WEAR YOUR IDENTITY","VORIX","THE COLLECTION"]}', true, 2),
  ('collections','Collections heading','{"eyebrow":"N°02 / Collections","heading":"Shop by collection"}', true, 3),
  ('featured','Featured heading','{"eyebrow":"N°03 / Featured","heading":"Featured pieces"}', true, 4),
  ('brand','Brand story','{"eyebrow":"N°04 / The Brand","heading":"The VORIX point of view","text":"VORIX is built on a simple idea: what you wear should say something true about you. Our pieces pair everyday ease with a confident, contemporary edge, so you can dress with intent, whatever the day brings.","cta_label":"About VORIX","cta_url":"about.html"}', true, 5),
  ('cta','Closing call to action','{"heading":"Find your next piece.","text":"Browse the collection, then message us on WhatsApp to order.","primary_label":"Explore Collection","primary_url":"collections.html","secondary_label":"Contact Us","secondary_url":"contact.html"}', true, 6)
on conflict (key) do nothing;

insert into public.content_pages(slug, title, body_html, is_published, show_in_footer) values
  ('about','About','', false, false), ('contact','Contact','', false, false)
on conflict (slug) do nothing;

-- ===== table privileges =====
-- Newer Supabase projects no longer grant table access to the API roles automatically. RLS policies above still decide which rows each role can see or change.
grant usage on schema public to anon, authenticated;
grant select on public.categories, public.products, public.product_images,
  public.homepage_sections, public.content_pages, public.store_settings to anon;
grant select on public.admin_profiles to authenticated;
grant select, insert, update, delete on
  public.categories, public.products, public.product_images, public.media_assets,
  public.homepage_sections, public.content_pages, public.store_settings,
  public.customers, public.orders, public.order_items to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.is_admin() to anon, authenticated;
grant execute on function public.create_order(jsonb, jsonb) to anon, authenticated;
