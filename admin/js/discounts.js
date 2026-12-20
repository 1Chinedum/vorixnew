/* VORIX admin: Discounts. Tick products (or select all), set a percentage, apply or remove it.
   A discount is stored on the product itself: "price" = reduced price, "previous_price" = regular price (shown struck through
   on the storefront with a red -% tag). Applying again always works from the regular price, so discounts never stack. */
"use strict";
Pages.discounts = async function (root) {
  const hasDisc = p => p.previous_price != null && Number(p.previous_price) > Number(p.price);
  const regularOf = p => hasDisc(p) ? Number(p.previous_price) : Number(p.price);
  const reduce = (reg, d) => Math.round(reg * (100 - d) / 100);
  const offOf = p => Math.round((1 - Number(p.price) / Number(p.previous_price)) * 100);

  const [{ data: items }, { data: set }] = await Promise.all([
    run(sb.from("products").select("id,name,price,previous_price,status,categories(name)").order("name").range(0, 4999)),
    run(sb.from("store_settings").select("value").eq("key", "discount_percent").maybeSingle())
  ]);
  const legacy = Number(set && set.value) || 0;
  const st = { q: "", sel: new Set() };

  root.innerHTML = `<div class="head"><div><h1>Discounts</h1><p>Choose products, set a percentage, and the storefront shows the reduced price with a red -% tag and the old price struck through.</p></div></div>
  ${legacy > 0 ? `<div class="card" id="legacy"><h2>A site-wide ${legacy}% discount is switched on</h2>
    <p class="hint" style="margin:.3rem 0 .8rem">It currently applies to every product that has no discount of its own, so removing a discount below would make it come back. Switch to per-product control to manage everything from this page.</p>
    <button class="btn" id="conv">Switch to per-product control</button></div>` : ""}
  <div class="card"><div class="tools"><input type="search" id="q" placeholder="Search products">
    <input type="number" id="pct" min="1" max="99" step="1" value="${legacy > 0 ? legacy : 20}" aria-label="Discount percentage" style="width:90px"><span class="hint" style="align-self:center">% off</span>
    <button class="btn" id="ap">Apply to selected</button><button class="btn ghost" id="rm">Remove from selected</button></div>
  <p class="hint" id="sum" style="margin-bottom:.8rem"></p>
  <div class="tbl-wrap" id="tb"></div></div>`;

  const pctVal = () => Number($("#pct", root).value);
  const pctOk = d => Number.isFinite(d) && d >= 1 && d <= 99;
  const visible = () => items.filter(p => !st.q || p.name.toLowerCase().includes(st.q.toLowerCase()));

  function draw() {
    const list = visible(), d = pctOk(pctVal()) ? pctVal() : null, pick = list.filter(p => p.price != null);
    const allOn = pick.length > 0 && pick.every(p => st.sel.has(p.id));
    $("#tb", root).innerHTML = list.length ? `<table><thead><tr><th style="width:36px"><input type="checkbox" id="all" aria-label="Select all" ${allOn ? "checked" : ""}></th><th>Product</th><th>Regular price</th><th>Current</th><th>${d ? "After " + d + "% off" : "After discount"}</th></tr></thead><tbody>${list.map(p => {
      const none = p.price == null, reg = none ? null : regularOf(p), np = none || d == null ? null : reduce(reg, d);
      return `<tr><td><input type="checkbox" data-id="${p.id}" ${none ? "disabled" : ""} ${st.sel.has(p.id) ? "checked" : ""} aria-label="Select ${esc(p.name)}"></td>
      <td><strong>${esc(p.name)}</strong><div class="hint">${esc(p.categories ? p.categories.name : "No category")}${p.status === "draft" ? " · Draft" : ""}</div></td>
      <td>${none ? '<span class="hint">No price set</span>' : money(reg)}</td>
      <td>${none ? "" : hasDisc(p) ? `${money(p.price)} ${badge("-" + offOf(p) + "%", "b-bad")}` : '<span class="hint">No discount</span>'}</td>
      <td>${np != null && np < reg ? money(np) : ""}</td></tr>`;
    }).join("")}</tbody></table>` : '<p class="empty">No products found.</p>';
    const n = st.sel.size;
    $("#sum", root).textContent = n ? `${n} product${n === 1 ? "" : "s"} selected.` : `Nothing selected. Tick products below, or tick the top box to select everything${st.q ? " that matches your search" : ""}.`;
  }

  async function writeAll(jobs) {                                             // small batches so a large catalogue never floods the connection
    for (let i = 0; i < jobs.length; i += 10) await Promise.all(jobs.slice(i, i + 10).map(j => run(sb.from("products").update(j.set).eq("id", j.p.id)).then(() => Object.assign(j.p, j.set))));
  }
  const applyTo = (list, d) => writeAll(list.filter(p => p.price != null).map(p => ({ p, reg: regularOf(p) })).map(x => ({ p: x.p, np: reduce(x.reg, d), reg: x.reg })).filter(x => x.np < x.reg).map(x => ({ p: x.p, set: { price: x.np, previous_price: x.reg } })));

  $("#q", root).oninput = debounce(e => { st.q = e.target.value; draw(); }, 200);
  $("#pct", root).oninput = draw;
  $("#tb", root).onchange = e => {
    if (e.target.id === "all") { visible().filter(p => p.price != null).forEach(p => e.target.checked ? st.sel.add(p.id) : st.sel.delete(p.id)); draw(); }
    else if (e.target.dataset.id) { const id = Number(e.target.dataset.id); e.target.checked ? st.sel.add(id) : st.sel.delete(id); draw(); }
  };

  $("#ap", root).onclick = ev => busy(ev.target, async () => {
    const d = pctVal(), list = items.filter(p => st.sel.has(p.id));
    if (!pctOk(d)) throw new Error("Enter a discount between 1 and 99.");
    if (!list.length) throw new Error("Tick at least one product first.");
    if (!await confirmBox("Apply discount", `Take ${d}% off ${list.length} product${list.length === 1 ? "" : "s"}? Any discount they already have is replaced, not added on top.`, "Apply", false)) return;
    await applyTo(list, d); ok(`${d}% discount applied to ${list.length} product${list.length === 1 ? "" : "s"}`); draw();
  });
  $("#rm", root).onclick = ev => busy(ev.target, async () => {
    const list = items.filter(p => st.sel.has(p.id) && hasDisc(p));
    if (!st.sel.size) throw new Error("Tick at least one product first.");
    if (!list.length) throw new Error("None of the selected products has a discount.");
    if (!await confirmBox("Remove discount", `Return ${list.length} product${list.length === 1 ? "" : "s"} to the regular price?`, "Remove", false)) return;
    await writeAll(list.map(p => ({ p, set: { price: Number(p.previous_price), previous_price: null } }))); ok("Discount removed"); draw();
  });

  const conv = $("#conv", root);
  if (conv) conv.onclick = ev => busy(ev.target, async () => {
    const list = items.filter(p => p.price != null && !hasDisc(p));
    if (!await confirmBox("Switch to per-product control", `This gives ${list.length} product${list.length === 1 ? "" : "s"} their own ${legacy}% discount and turns the site-wide discount off. Prices customers see stay exactly the same.`, "Switch", false)) return;
    await applyTo(list, legacy);
    await run(sb.from("store_settings").upsert({ key: "discount_percent", value: "0", updated_at: new Date().toISOString() }, { onConflict: "key" }));
    ok("Now managed per product"); Pages.discounts(root);
  });
  draw();
};
