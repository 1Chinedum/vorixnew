-- Table privileges for the API roles (see setup.sql).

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
