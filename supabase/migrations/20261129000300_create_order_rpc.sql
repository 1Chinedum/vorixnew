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
