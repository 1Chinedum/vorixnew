/* VORIX admin: Dashboard, Orders, Customers. All figures come from the database. */
"use strict";
Pages.dashboard = async function (root) {
  root.innerHTML = loadingHTML;
  const head = t => sb.from(t);
  const cnt = (t, f) => { let q = head(t).select("id", { count: "exact", head: true }); if (f) q = f(q); return run(q).then(r => r.count || 0); };
  const [prods, pub, orders, pending, done, custs, paid, recentO, recentP, low] = await Promise.all([
    cnt("products"), cnt("products", q => q.eq("status", "published")), cnt("orders"), cnt("orders", q => q.eq("status", "pending")), cnt("orders", q => q.eq("status", "completed")), cnt("customers"),
    run(head("orders").select("total").eq("payment_status", "paid").neq("status", "cancelled").limit(5000)),
    run(head("orders").select("id,order_number,customer_name,total,status,created_at").order("created_at", { ascending: false }).limit(6)),
    run(head("products").select("id,name,status,created_at,price").order("created_at", { ascending: false }).limit(6)),
    run(head("products").select("id,name,stock_quantity").eq("status", "published").lte("stock_quantity", 5).order("stock_quantity").limit(6))]);
  const revenue = paid.data.reduce((n, o) => n + Number(o.total || 0), 0);
  const stat = (n, l, href) => `<a class="card stat" ${href ? `href="${href}"` : ""} style="text-decoration:none"><b>${n}</b><span>${l}</span></a>`;
  root.innerHTML = `<div class="head"><div><h1>Overview</h1><p>Live figures from your store database.</p></div></div>
  <div class="cards">${stat(prods, `Products (${pub} published)`, "#/products")}${stat(orders, "Total orders", "#/orders")}${stat(pending, "Pending orders", "#/orders")}${stat(done, "Completed orders", "#/orders")}${stat(custs, "Customers", "#/customers")}
  ${stat(paid.data.length ? money(revenue) : "—", paid.data.length ? `Revenue (${paid.data.length} paid order${paid.data.length === 1 ? "" : "s"})` : "No orders marked as paid yet")}</div>
  <div class="grid2"><div class="card"><div class="head" style="margin-bottom:.5rem"><h2>Recent orders</h2><a href="#/orders">View all</a></div>${recentO.data.length ? `<table><tbody>${recentO.data.map(o => `<tr><td><a href="#/orders/${o.id}"><strong>${esc(o.order_number || "#" + o.id)}</strong></a><div class="hint">${esc(o.customer_name)} · ${fdate(o.created_at)}</div></td><td>${money(o.total)}</td><td>${badge(o.status, ORDER_STATUS[o.status])}</td></tr>`).join("")}</tbody></table>` : '<p class="empty">No orders yet. Orders placed on the storefront appear here.</p>'}</div>
  <div class="card"><div class="head" style="margin-bottom:.5rem"><h2>Recently added products</h2><a href="#/products">View all</a></div>${recentP.data.length ? `<table><tbody>${recentP.data.map(p => `<tr><td><a href="#/products/${p.id}"><strong>${esc(p.name)}</strong></a><div class="hint">${fdate(p.created_at)}</div></td><td>${money(p.price)}</td><td>${badge(p.status, p.status === "published" ? "b-ok" : "")}</td></tr>`).join("")}</tbody></table>` : '<p class="empty">No products yet.</p>'}</div></div>
  ${low.data.length ? `<div class="card"><h2 style="margin-bottom:.5rem">Low stock</h2><table><tbody>${low.data.map(p => `<tr><td><a href="#/products/${p.id}">${esc(p.name)}</a></td><td>${p.stock_quantity === 0 ? badge("Out of stock", "b-bad") : p.stock_quantity + " left"}</td></tr>`).join("")}</tbody></table></div>` : ""}`;
};

Pages.orders = async function (root, params) {
  if (params[0]) return orderDetail(root, params[0]);
  const st = { page: 0, q: "", status: "" };
  root.innerHTML = `<div class="head"><div><h1>Orders</h1><p>Orders placed on the storefront checkout.</p></div></div><div class="card"><div class="tools"><input type="search" id="q" placeholder="Search order no., name or phone…"><select id="s"><option value="">All statuses</option>${Object.keys(ORDER_STATUS).map(s => `<option>${s}</option>`).join("")}</select></div><div class="tbl-wrap" id="tb">${loadingHTML}</div><div class="pager" id="pg"></div></div>`;
  async function load() {
    try { let q = sb.from("orders").select("id,order_number,customer_name,customer_phone,total,status,payment_status,created_at,order_items(quantity)", { count: "exact" }).order("created_at", { ascending: false }).range(st.page * PAGE, st.page * PAGE + PAGE - 1);
      if (st.status) q = q.eq("status", st.status); if (st.q) { const s = safeFilter(st.q); q = q.or(`order_number.ilike.%${s}%,customer_name.ilike.%${s}%,customer_phone.ilike.%${s}%`); }
      const { data, count } = await run(q);
      $("#tb", root).innerHTML = data.length ? `<table><thead><tr><th>Order</th><th>Date</th><th>Customer</th><th>Items</th><th>Total</th><th>Payment</th><th>Status</th></tr></thead><tbody>${data.map(o => `<tr style="cursor:pointer" onclick="location.hash='#/orders/${o.id}'"><td><a href="#/orders/${o.id}"><strong>${esc(o.order_number || "#" + o.id)}</strong></a></td><td>${fdate(o.created_at)}</td><td>${esc(o.customer_name)}<div class="hint">${esc(o.customer_phone)}</div></td><td>${(o.order_items || []).reduce((n, i) => n + i.quantity, 0)}</td><td>${money(o.total)}</td><td>${badge(o.payment_status, PAY_STATUS[o.payment_status])}</td><td>${badge(o.status, ORDER_STATUS[o.status])}</td></tr>`).join("")}</tbody></table>` : '<p class="empty">No orders found.</p>';
      pager($("#pg", root), st.page, PAGE, count, p => { st.page = p; load(); });
    } catch (e) { $("#tb", root).innerHTML = `<p class="empty">${esc(e.message)}</p>`; }
  }
  $("#q", root).oninput = debounce(e => { st.q = e.target.value; st.page = 0; load(); }); $("#s", root).onchange = e => { st.status = e.target.value; st.page = 0; load(); };
  load();
};
async function orderDetail(root, id) {
  const { data: o } = await run(sb.from("orders").select("*,order_items(*)").eq("id", id).maybeSingle());
  if (!o) { root.innerHTML = '<p class="empty">Order not found. <a href="#/orders">Back</a></p>'; return; }
  const wa = o.customer_phone.replace(/\D/g, "").replace(/^0/, "234");
  root.innerHTML = `<div class="head"><div><h1>Order ${esc(o.order_number || "#" + o.id)}</h1><p><a href="#/orders">← All orders</a> · placed ${fdate(o.created_at)}</p></div><div>${badge(o.status, ORDER_STATUS[o.status])} ${badge(o.payment_status, PAY_STATUS[o.payment_status])}</div></div>
  <div class="grid2" style="grid-template-columns:2fr 1fr;align-items:start"><div><div class="card"><h2 style="margin-bottom:.6rem">Items</h2><div class="tbl-wrap"><table><thead><tr><th>Product</th><th>Colour</th><th>Size</th><th>Qty</th><th>Unit</th><th>Total</th></tr></thead><tbody>${o.order_items.map(i => `<tr><td>${esc(i.product_name)}</td><td>${esc(i.colour || "—")}</td><td>${esc(i.size || "—")}</td><td>${i.quantity}</td><td>${money(i.unit_price)}</td><td>${money(i.line_total)}</td></tr>`).join("")}</tbody></table></div>
    <dl class="kv" style="margin-top:1rem"><dt>Subtotal</dt><dd>${o.subtotal == null ? "To be confirmed" : money(o.subtotal)}</dd><dt>Delivery fee</dt><dd>${o.delivery_fee == null ? "To be confirmed" : money(o.delivery_fee)}</dd><dt><strong>Total</strong></dt><dd><strong>${o.total == null ? "To be confirmed" : money(o.total)}</strong></dd></dl></div>
    <div class="card"><h2 style="margin-bottom:.6rem">Customer &amp; delivery</h2><dl class="kv"><dt>Name</dt><dd>${esc(o.customer_name)}</dd><dt>Phone</dt><dd>${esc(o.customer_phone)} · <a href="https://wa.me/${wa}" target="_blank" rel="noopener">WhatsApp</a></dd><dt>Email</dt><dd>${esc(o.customer_email || "—")}</dd><dt>State / City</dt><dd>${esc([o.delivery_state, o.delivery_city].filter(Boolean).join(", ") || "—")}</dd><dt>Address</dt><dd>${esc(o.delivery_address || "—")}</dd><dt>Customer notes</dt><dd>${esc(o.notes || "—")}</dd>${o.customer_id ? `<dt>Profile</dt><dd><a href="#/customers/${o.customer_id}">View customer</a></dd>` : ""}</dl></div></div>
  <div><div class="card"><h2 style="margin-bottom:.6rem">Order status</h2><div class="f"><select id="os">${Object.keys(ORDER_STATUS).map(s => `<option ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}</select></div>
    <div style="display:flex;gap:.4rem;flex-wrap:wrap;margin-bottom:1rem"><button class="btn ghost sm" data-q="processing">Mark processing</button><button class="btn ghost sm" data-q="shipped">Mark shipped</button><button class="btn ghost sm" data-q="completed">Mark completed</button><button class="btn danger sm" data-q="cancelled">Cancel order</button></div>
    <div class="f"><label>Payment status</label><select id="ps">${Object.keys(PAY_STATUS).map(s => `<option ${s === o.payment_status ? "selected" : ""}>${s}</option>`).join("")}</select><p class="hint">Orders start as unpaid. Set to paid only after you have confirmed the payment yourself (transfer, cash or card).</p></div>
    <div class="f"><label>Internal notes</label><textarea id="an" rows="3">${esc(o.admin_notes || "")}</textarea></div><button class="btn" id="sv" style="width:100%;justify-content:center">Save changes</button></div></div></div>`;
  async function save(extra) { const row = { status: $("#os", root).value, payment_status: $("#ps", root).value, admin_notes: $("#an", root).value.trim() || null, ...extra }; await run(sb.from("orders").update(row).eq("id", id)); ok("Order updated"); Router.render(); }
  $("#sv", root).onclick = ev => busy(ev.target, () => save());
  $$("[data-q]", root).forEach(b => b.onclick = async () => { if (b.dataset.q === "cancelled" && !(await confirmBox("Cancel order", "Mark this order as cancelled?", "Cancel order"))) return; try { await save({ status: b.dataset.q }); } catch (e) { fail(e); } });
}

Pages.customers = async function (root, params) {
  if (params[0]) return customerDetail(root, params[0]);
  const st = { page: 0, q: "" };
  root.innerHTML = `<div class="head"><div><h1>Customers</h1><p>People who have placed an order. The storefront has no customer accounts, so customers are created from their orders.</p></div></div><div class="card"><div class="tools"><input type="search" id="q" placeholder="Search name, phone or email…"></div><div class="tbl-wrap" id="tb">${loadingHTML}</div><div class="pager" id="pg"></div></div>`;
  async function load() {
    try { let q = sb.from("customers").select("id,name,phone,email,city,state,created_at,last_order_at,orders(count)", { count: "exact" }).order("last_order_at", { ascending: false, nullsFirst: false }).range(st.page * PAGE, st.page * PAGE + PAGE - 1);
      if (st.q) { const s = safeFilter(st.q); q = q.or(`name.ilike.%${s}%,phone.ilike.%${s}%,email.ilike.%${s}%`); }
      const { data, count } = await run(q);
      $("#tb", root).innerHTML = data.length ? `<table><thead><tr><th>Name</th><th>Phone</th><th>Email</th><th>Location</th><th>Orders</th><th>Last order</th></tr></thead><tbody>${data.map(c => `<tr style="cursor:pointer" onclick="location.hash='#/customers/${c.id}'"><td><a href="#/customers/${c.id}"><strong>${esc(c.name)}</strong></a></td><td>${esc(c.phone)}</td><td>${esc(c.email || "—")}</td><td>${esc([c.city, c.state].filter(Boolean).join(", ") || "—")}</td><td>${c.orders && c.orders[0] ? c.orders[0].count : 0}</td><td>${fdate(c.last_order_at)}</td></tr>`).join("")}</tbody></table>` : '<p class="empty">No customers yet.</p>';
      pager($("#pg", root), st.page, PAGE, count, p => { st.page = p; load(); });
    } catch (e) { $("#tb", root).innerHTML = `<p class="empty">${esc(e.message)}</p>`; }
  }
  $("#q", root).oninput = debounce(e => { st.q = e.target.value; st.page = 0; load(); }); load();
};
async function customerDetail(root, id) {
  const { data: c } = await run(sb.from("customers").select("*").eq("id", id).maybeSingle());
  if (!c) { root.innerHTML = '<p class="empty">Customer not found. <a href="#/customers">Back</a></p>'; return; }
  const { data: os } = await run(sb.from("orders").select("id,order_number,total,status,payment_status,created_at").eq("customer_id", id).order("created_at", { ascending: false }));
  const spent = os.filter(o => o.payment_status === "paid" && o.status !== "cancelled").reduce((n, o) => n + Number(o.total || 0), 0);
  root.innerHTML = `<div class="head"><div><h1>${esc(c.name)}</h1><p><a href="#/customers">← All customers</a></p></div></div><div class="grid2" style="grid-template-columns:1fr 2fr;align-items:start"><div class="card"><h2 style="margin-bottom:.6rem">Profile</h2><dl class="kv"><dt>Phone</dt><dd>${esc(c.phone)}</dd><dt>Email</dt><dd>${esc(c.email || "—")}</dd><dt>Location</dt><dd>${esc([c.city, c.state].filter(Boolean).join(", ") || "—")}</dd><dt>Address</dt><dd>${esc(c.address || "—")}</dd><dt>First order</dt><dd>${fdate(c.created_at)}</dd><dt>Paid orders</dt><dd>${money(spent)}</dd></dl></div>
  <div class="card"><h2 style="margin-bottom:.6rem">Order history</h2>${os.length ? `<table><tbody>${os.map(o => `<tr><td><a href="#/orders/${o.id}"><strong>${esc(o.order_number || "#" + o.id)}</strong></a><div class="hint">${fdate(o.created_at)}</div></td><td>${money(o.total)}</td><td>${badge(o.payment_status, PAY_STATUS[o.payment_status])}</td><td>${badge(o.status, ORDER_STATUS[o.status])}</td></tr>`).join("")}</tbody></table>` : '<p class="empty">No orders.</p>'}</div></div>`;
}

/* Delete buttons for orders and customers (products, categories, pages and media already have their own). */
const _orderDetail = orderDetail, _customerDetail = customerDetail;
orderDetail = async function (root, id) {
  await _orderDetail(root, id);
  if (!root.querySelector(".head")) return;
  root.insertAdjacentHTML("beforeend", '<div class="card" style="margin-top:1rem"><button class="btn danger" id="delx">Delete this order</button></div>');
  $("#delx", root).onclick = async () => {
    if (!(await confirmBox("Delete order", "Delete this order and its items? This cannot be undone."))) return;
    try { await run(sb.from("orders").delete().eq("id", id)); ok("Order deleted"); location.hash = "#/orders"; } catch (e) { fail(e); }
  };
};
customerDetail = async function (root, id) {
  await _customerDetail(root, id);
  if (!root.querySelector(".head")) return;
  root.insertAdjacentHTML("beforeend", '<div class="card" style="margin-top:1rem"><button class="btn danger" id="delx">Delete this customer</button><p class="hint" style="margin-top:.5rem">Their past orders are kept, but are no longer linked to a customer profile.</p></div>');
  $("#delx", root).onclick = async () => {
    if (!(await confirmBox("Delete customer", "Delete this customer profile? Their orders stay in Orders. This cannot be undone."))) return;
    try { await run(sb.from("customers").delete().eq("id", id)); ok("Customer deleted"); location.hash = "#/customers"; } catch (e) { fail(e); }
  };
};
