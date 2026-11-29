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
