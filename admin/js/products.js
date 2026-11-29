/* VORIX admin: Products, Categories, Media library. */
"use strict";
const PAGE = 12;

/* ---------------- Products list ---------------- */
Pages.products = async function (root, params) {
  if (params[0]) return productEditor(root, params[0]);
  const st = { page: 0, q: "", status: "", cat: "" };
  const cats = (await run(sb.from("categories").select("id,name").order("name"))).data;
  root.innerHTML = `<div class="head"><div><h1>Products</h1><p>Everything you publish here appears on the storefront immediately.</p></div><a class="btn" href="#/products/new">+ Add product</a></div>
  <div class="card"><div class="tools"><input type="search" id="q" placeholder="Search products…"><select id="st"><option value="">All statuses</option><option value="published">Published</option><option value="draft">Draft</option></select>
  <select id="ct"><option value="">All categories</option>${cats.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select></div>
  <div class="tbl-wrap" id="tb">${loadingHTML}</div><div class="pager" id="pg"></div></div>`;
  async function load() {
    $("#tb", root).innerHTML = loadingHTML;
    try {
      let q = sb.from("products").select("id,name,price,previous_price,stock_quantity,status,is_featured,categories(name),product_images(image_url,is_primary,display_order)", { count: "exact" }).order("created_at", { ascending: false }).range(st.page * PAGE, st.page * PAGE + PAGE - 1);
      if (st.q) q = q.ilike("name", `%${safeFilter(st.q)}%`); if (st.status) q = q.eq("status", st.status); if (st.cat) q = q.eq("category_id", st.cat);
      const { data, count } = await run(q);
      $("#tb", root).innerHTML = data.length ? `<table><thead><tr><th></th><th>Product</th><th>Price</th><th>Stock</th><th>Status</th><th></th></tr></thead><tbody>${data.map(p => {
        const im = (p.product_images || []).slice().sort((a, b) => (b.is_primary - a.is_primary) || (a.display_order - b.display_order))[0];
        return `<tr><td>${im ? `<img class="thumb" src="${esc(im.image_url)}" alt="">` : '<div class="thumb"></div>'}</td>
        <td><a href="#/products/${p.id}"><strong>${esc(p.name)}</strong></a><div class="hint">${esc(p.categories ? p.categories.name : "No category")}${p.is_featured ? " · ★ Featured" : ""}</div></td>
        <td>${p.previous_price && p.previous_price > p.price ? `${money(p.price)} <s class="hint">${money(p.previous_price)}</s>` : money(p.price)}</td>
        <td>${p.stock_quantity === 0 ? badge("Out of stock", "b-bad") : p.stock_quantity}</td><td>${badge(p.status, p.status === "published" ? "b-ok" : "")}</td>
        <td><div class="acts"><button class="btn ghost sm" data-pub="${p.id}" data-s="${p.status}">${p.status === "published" ? "Unpublish" : "Publish"}</button><a class="btn ghost sm" href="#/products/${p.id}">Edit</a><button class="btn danger sm" data-del="${p.id}" data-n="${esc(p.name)}">Delete</button></div></td></tr>`; }).join("")}</tbody></table>` : '<p class="empty">No products found.</p>';
      pager($("#pg", root), st.page, PAGE, count, p => { st.page = p; load(); });
    } catch (e) { $("#tb", root).innerHTML = `<p class="empty">${esc(e.message)}</p>`; }
  }
  $("#q", root).oninput = debounce(e => { st.q = e.target.value; st.page = 0; load(); });
  $("#st", root).onchange = e => { st.status = e.target.value; st.page = 0; load(); }; $("#ct", root).onchange = e => { st.cat = e.target.value; st.page = 0; load(); };
  $("#tb", root).onclick = async e => {
    const pub = e.target.closest("[data-pub]"), del = e.target.closest("[data-del]");
    try {
      if (pub) { const to = pub.dataset.s === "published" ? "draft" : "published"; await run(sb.from("products").update({ status: to }).eq("id", pub.dataset.pub)); ok(to === "published" ? "Published" : "Unpublished"); load(); }
      if (del && await confirmBox("Delete product", `Delete “${del.dataset.n}” and all of its images? This cannot be undone.`)) { await deleteProduct(del.dataset.del); ok("Product deleted"); load(); }
    } catch (x) { fail(x); }
  };
  load();
};
async function deleteProduct(id) {          // removes stored image files first so nothing is left orphaned, then the product (images rows cascade)
  const { data } = await run(sb.from("product_images").select("storage_path").eq("product_id", id));
  await removeFiles(BUCKET_PRODUCTS, data.map(i => i.storage_path));
  await run(sb.from("products").delete().eq("id", id));
}

/* ---------------- Product editor ---------------- */
async function productEditor(root, idParam) {
  const isNew = idParam === "new", id = isNew ? null : Number(idParam);
  const cats = (await run(sb.from("categories").select("id,name").order("name"))).data;
  let p = { name: "", description: "", price: null, previous_price: null, stock_quantity: 0, sku: "", category_id: null, sizes: [], colours: [], status: "draft", is_featured: false, is_new_arrival: false };
  let imgs = [], removed = [];
  if (!isNew) {
    const { data } = await run(sb.from("products").select("*,product_images(*)").eq("id", id).maybeSingle());
    if (!data) { root.innerHTML = '<p class="empty">Product not found. <a href="#/products">Back to products</a></p>'; return; }
    p = data; imgs = (data.product_images || []).sort((a, b) => a.display_order - b.display_order).map(i => ({ key: "i" + i.id, id: i.id, url: i.image_url, path: i.storage_path, colour: i.colour || "", primary: i.is_primary }));
  }
  const regular = p.previous_price != null && p.previous_price > p.price ? p.previous_price : p.price, disc = p.previous_price != null && p.previous_price > p.price ? p.price : "";
  let cols = (p.colours || []).map(c => ({ name: c.name, a: Array.isArray(c.swatch) ? c.swatch[0] : c.swatch, b: Array.isArray(c.swatch) && c.swatch[1] || null, old: c.name }));
  const hexOk = c => /^#[0-9a-f]{6}$/i.test(c || "") ? c : "#bdb5a8";
  root.innerHTML = `<div class="head"><div><h1>${isNew ? "New product" : esc(p.name)}</h1><p><a href="#/products">← All products</a></p></div><div style="display:flex;gap:.5rem"><button class="btn" id="save">Save product</button></div></div>
  <div class="grid2" style="grid-template-columns:2fr 1fr;align-items:start"><div>
    <div class="card"><h3 style="margin-bottom:.8rem">Details</h3>
      <div class="f"><label for="n">Product name *</label><input id="n" type="text" maxlength="160" value="${esc(p.name)}"></div>
      <div class="f"><label for="d">Description</label><textarea id="d" rows="5">${esc(p.description)}</textarea></div>
      <div class="grid2"><div class="f"><label for="c">Category</label><select id="c"><option value="">No category</option>${cats.map(c => `<option value="${c.id}" ${c.id === p.category_id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>
      <div class="f"><label for="sku">SKU / keyword</label><input id="sku" type="text" value="${esc(p.sku || "")}"></div></div></div>
    <div class="card"><h3 style="margin-bottom:.8rem">Images</h3><p class="hint" style="margin-bottom:.7rem">The primary image is shown first. Assign each image to a colour so shoppers see the right photos when they pick it. Changes apply when you press Save.</p>
      <label class="drop" for="addf">Click to add images (several at once) or drop them here<input id="addf" type="file" accept="image/*" multiple hidden></label><div class="imgs" id="imgs" style="margin-top:.9rem"></div></div>
    <div class="card"><h3 style="margin-bottom:.8rem">Colours &amp; sizes</h3>
      <div id="cols"></div><button class="btn ghost sm" id="addcol" type="button">+ Add colour</button>
      <div class="f" style="margin-top:1rem"><label for="sz">Sizes (comma separated, leave empty if none)</label><input id="sz" type="text" placeholder="S, M, L, XL" value="${esc((p.sizes || []).join(", "))}"></div></div>
  </div><div>
    <div class="card"><h3 style="margin-bottom:.8rem">Publishing</h3>
      <div class="f"><label for="s">Status</label><select id="s"><option value="draft" ${p.status === "draft" ? "selected" : ""}>Draft (hidden)</option><option value="published" ${p.status === "published" ? "selected" : ""}>Published (visible on storefront)</option></select></div>
      <label class="chk f"><input type="checkbox" id="ft" ${p.is_featured ? "checked" : ""}> Featured on homepage</label>
      <label class="chk"><input type="checkbox" id="na" ${p.is_new_arrival ? "checked" : ""}> Show in New Arrivals</label></div>
    <div class="card"><h3 style="margin-bottom:.8rem">Pricing</h3>
      <div class="f"><label for="pr">Regular price (₦)</label><input id="pr" type="number" min="0" step="1" value="${regular == null ? "" : regular}"><p class="hint">Leave empty to show “Price on request”.</p></div>
      <div class="f"><label for="dp">Discounted price (₦, optional)</label><input id="dp" type="number" min="0" step="1" value="${disc}"><p class="hint">When set, the regular price is shown struck through. Without it, the store-wide sale % from Settings applies.</p></div></div>
    <div class="card"><h3 style="margin-bottom:.8rem">Stock</h3><div class="f"><label for="st">Quantity available</label><input id="st" type="number" min="0" step="1" value="${p.stock_quantity}"><p class="hint">At 0 the product shows as “Out of stock” and cannot be ordered.</p></div></div>
    ${isNew ? "" : '<div class="card"><button class="btn danger" id="del" style="width:100%;justify-content:center">Delete product</button></div>'}
  </div></div>`;

  function drawCols() {
    $("#cols", root).innerHTML = cols.length ? cols.map((c, i) => `<div class="colrow" data-i="${i}"><input type="text" data-f="name" placeholder="Colour name" value="${esc(c.name)}" style="flex:1"><input type="color" data-f="a" value="${hexOk(c.a)}" aria-label="Swatch colour"><label class="chk" style="margin:0"><input type="checkbox" data-f="two" ${c.b ? "checked" : ""}>2-tone</label>${c.b ? `<input type="color" data-f="b" value="${hexOk(c.b)}" aria-label="Second swatch colour">` : ""}<button class="btn ghost sm" type="button" data-rm="${i}">Remove</button></div>`).join("") : '<p class="hint">No colours yet. Add at least one if images should be grouped by colour.</p>';
    drawImgs();
  }
  const colOptions = cur => ['<option value="">First colour / none</option>', ...cols.filter(c => c.name.trim()).map(c => `<option ${c.name.trim() === cur ? "selected" : ""}>${esc(c.name.trim())}</option>`), (cur && !cols.some(c => c.name.trim() === cur)) ? `<option selected>${esc(cur)}</option>` : ""].join("");
  function drawImgs() {
    $("#imgs", root).innerHTML = imgs.length ? imgs.map((m, i) => `<div class="img ${m.primary ? "pri" : ""}" data-k="${m.key}"><img src="${esc(m.preview || m.url)}" alt="">
      <select data-colour aria-label="Colour">${colOptions(m.colour)}</select>
      <div class="row"><button class="btn ghost sm" type="button" data-pri>${m.primary ? "★ Primary" : "Make primary"}</button><button class="btn ghost sm" type="button" data-up ${i === 0 ? "disabled" : ""}>↑</button><button class="btn ghost sm" type="button" data-dn ${i === imgs.length - 1 ? "disabled" : ""}>↓</button></div>
      <div class="row"><label class="btn ghost sm" style="margin:0">Replace<input type="file" accept="image/*" hidden data-rep></label><button class="btn danger sm" type="button" data-x>Remove</button></div></div>`).join("") : '<p class="hint" style="grid-column:1/-1">No images yet.</p>';
  }
  const addFiles = files => { [...files].forEach(f => { if (!f.type.startsWith("image/")) return toast(f.name + " is not an image.", "err"); imgs.push({ key: "n" + Math.random().toString(36).slice(2), file: f, preview: URL.createObjectURL(f), colour: cols[0] ? cols[0].name.trim() : "", primary: false }); }); drawImgs(); };
  $("#addf", root).onchange = e => { addFiles(e.target.files); e.target.value = ""; };
  const dz = $(".drop", root); dz.ondragover = e => { e.preventDefault(); dz.classList.add("over"); }; dz.ondragleave = () => dz.classList.remove("over"); dz.ondrop = e => { e.preventDefault(); dz.classList.remove("over"); addFiles(e.dataTransfer.files); };
  $("#imgs", root).addEventListener("click", e => {
    const el = e.target.closest(".img"); if (!el) return; const i = imgs.findIndex(m => m.key === el.dataset.k), m = imgs[i];
    if (e.target.closest("[data-pri]")) { imgs.forEach(x => x.primary = false); m.primary = true; }
    else if (e.target.closest("[data-up]") && i > 0) [imgs[i - 1], imgs[i]] = [imgs[i], imgs[i - 1]];
    else if (e.target.closest("[data-dn]") && i < imgs.length - 1) [imgs[i + 1], imgs[i]] = [imgs[i], imgs[i + 1]];
    else if (e.target.closest("[data-x]")) { if (m.id) removed.push({ id: m.id, path: m.path }); imgs.splice(i, 1); if (m.primary && imgs[0]) imgs[0].primary = true; }
    else return; drawImgs();
  });
  $("#imgs", root).addEventListener("change", e => {
    const el = e.target.closest(".img"); if (!el) return; const m = imgs.find(x => x.key === el.dataset.k);
    if (e.target.matches("[data-colour]")) m.colour = e.target.value;
    if (e.target.matches("[data-rep]") && e.target.files[0]) { const f = e.target.files[0]; if (!f.type.startsWith("image/")) return toast("Choose an image file.", "err"); if (m.id && !m.replaces) m.replaces = { path: m.path }; m.file = f; m.preview = URL.createObjectURL(f); drawImgs(); }
  });
  $("#addcol", root).onclick = () => { cols.push({ name: "", a: "#151515", b: null, old: "" }); drawCols(); };
  $("#cols", root).addEventListener("input", e => { const r = e.target.closest(".colrow"); if (!r) return; const c = cols[r.dataset.i], f = e.target.dataset.f; if (f === "name") c.name = e.target.value; if (f === "a") c.a = e.target.value; if (f === "b") c.b = e.target.value; });
  $("#cols", root).addEventListener("change", e => {
    const r = e.target.closest(".colrow"); if (!r) return; const c = cols[r.dataset.i], f = e.target.dataset.f;
    if (f === "two") { c.b = e.target.checked ? (c.b || "#ffffff") : null; drawCols(); }
    if (f === "name") { const nn = c.name.trim(); imgs.forEach(m => { if (m.colour === c.old) m.colour = nn; }); c.old = nn; drawImgs(); }
  });
  $("#cols", root).addEventListener("click", e => { const b = e.target.closest("[data-rm]"); if (b) { cols.splice(Number(b.dataset.rm), 1); drawCols(); } });
  drawCols();

  $("#save", root).onclick = ev => busy(ev.target, async () => {
    const v = id_ => $("#" + id_, root), name = v("n").value.trim();
    if (!name) throw new Error("Please enter a product name.");
    const num = (s, label) => { s = s.trim(); if (s === "") return null; const n = Number(s); if (!Number.isFinite(n) || n < 0) throw new Error(label + " must be a number of 0 or more."); return Math.round(n * 100) / 100; };
    const regularP = num(v("pr").value, "Regular price"), discP = num(v("dp").value, "Discounted price");
    if (discP != null && regularP == null) throw new Error("Enter the regular price as well as the discounted price.");
    if (discP != null && discP >= regularP) throw new Error("The discounted price must be lower than the regular price.");
    const stock = Number(v("st").value); if (!Number.isInteger(stock) || stock < 0) throw new Error("Stock must be a whole number of 0 or more.");
    const names = cols.map(c => c.name.trim()).filter(Boolean); if (new Set(names.map(n => n.toLowerCase())).size !== names.length) throw new Error("Colour names must be different from each other.");
    const row = { name, description: v("d").value.trim(), category_id: v("c").value ? Number(v("c").value) : null, sku: v("sku").value.trim() || null,
      price: discP != null ? discP : regularP, previous_price: discP != null ? regularP : null, stock_quantity: stock, status: v("s").value, is_featured: v("ft").checked, is_new_arrival: v("na").checked,
      sizes: v("sz").value.split(",").map(s => s.trim()).filter(Boolean), colours: cols.filter(c => c.name.trim()).map(c => ({ name: c.name.trim(), swatch: c.b ? [hexOk(c.a), hexOk(c.b)] : hexOk(c.a) })) };
    if (row.status === "published" && !imgs.length && !confirm("This product has no images. Publish it anyway?")) return;
    let pid = id;
    if (pid) await run(sb.from("products").update(row).eq("id", pid)); else pid = (await run(sb.from("products").insert(row).select("id").single())).data.id;
    for (const m of imgs) if (m.file) { const u = await uploadImage(BUCKET_PRODUCTS, "products/" + pid, m.file); m.newUrl = u.url; m.newPath = u.path; }   // new + replacement files
    if (!imgs.some(m => m.primary) && imgs[0]) imgs[0].primary = true;
    if (id) await run(sb.from("product_images").update({ is_primary: false }).eq("product_id", pid));
    for (const r of removed) await run(sb.from("product_images").delete().eq("id", r.id));
    await removeFiles(BUCKET_PRODUCTS, removed.map(r => r.path));
    for (let i = 0; i < imgs.length; i++) {
      const m = imgs[i], common = { colour: m.colour || null, is_primary: !!m.primary, display_order: i, alt_text: name + (m.colour ? " in " + m.colour : "") };
      if (m.id) { await run(sb.from("product_images").update(m.newUrl ? { ...common, image_url: m.newUrl, storage_path: m.newPath } : common).eq("id", m.id)); if (m.replaces) await removeFiles(BUCKET_PRODUCTS, [m.replaces.path]); }
      else await run(sb.from("product_images").insert({ ...common, product_id: pid, image_url: m.newUrl, storage_path: m.newPath }));
    }
    ok("Product saved"); if (isNew) location.hash = "#/products/" + pid; else Router.render();
  });
  const del = $("#del", root); if (del) del.onclick = async () => { if (await confirmBox("Delete product", `Delete “${p.name}” and all of its images? This cannot be undone.`)) { try { await deleteProduct(id); ok("Product deleted"); location.hash = "#/products"; } catch (e) { fail(e); } } };
}

/* ---------------- Categories ---------------- */
Pages.categories = async function (root) {
  async function load() {
    root.innerHTML = loadingHTML;
    const [cs, ps] = await Promise.all([run(sb.from("categories").select("*").order("display_order").order("name")), run(sb.from("products").select("id,name,category_id").order("name"))]);
    const count = {}; ps.data.forEach(p => { if (p.category_id) count[p.category_id] = (count[p.category_id] || 0) + 1; });
    root.innerHTML = `<div class="head"><div><h1>Categories</h1><p>Categories become the collection tiles and filters on the storefront.</p></div><button class="btn" id="new">+ Add category</button></div>
    <div class="card"><div class="tbl-wrap">${cs.data.length ? `<table><thead><tr><th></th><th>Name</th><th>Products</th><th>Order</th><th>Visibility</th><th></th></tr></thead><tbody>${cs.data.map(c => `<tr><td>${c.image_url ? `<img class="thumb" src="${esc(c.image_url)}" alt="">` : '<div class="thumb"></div>'}</td><td><strong>${esc(c.name)}</strong><div class="hint">${esc(c.description || "")}</div></td><td>${count[c.id] || 0}</td><td>${c.display_order}</td><td>${badge(c.is_visible ? "Visible" : "Hidden", c.is_visible ? "b-ok" : "")}</td><td><div class="acts"><button class="btn ghost sm" data-e="${c.id}">Edit</button><button class="btn danger sm" data-d="${c.id}">Delete</button></div></td></tr>`).join("")}</tbody></table>` : '<p class="empty">No categories yet.</p>'}</div></div>`;
    $("#new", root).onclick = () => form(null); root.onclick = async e => {
      const ed = e.target.closest("[data-e]"), de = e.target.closest("[data-d]");
      if (ed) form(cs.data.find(c => c.id == ed.dataset.e));
      if (de) { const c = cs.data.find(x => x.id == de.dataset.d); if (await confirmBox("Delete category", `Delete “${c.name}”? Its ${count[c.id] || 0} product(s) are kept but will have no category.`)) { try { if (c.image_path) await removeFiles(BUCKET_SITE, [c.image_path]); if (c.image_path) await sb.from("media_assets").delete().eq("storage_path", c.image_path); await run(sb.from("categories").delete().eq("id", c.id)); ok("Category deleted"); load(); } catch (x) { fail(x); } } }
    };
    function form(c) {
      let img = c ? { url: c.image_url, path: c.image_path } : { url: null, path: null }, newPick = false;
      const assigned = new Set(ps.data.filter(p => c && p.category_id === c.id).map(p => p.id));
      const m = modal(c ? "Edit category" : "New category", `<div class="f"><label>Name *</label><input id="cn" type="text" maxlength="80" value="${esc(c ? c.name : "")}"></div><div class="f"><label>Description</label><textarea id="cd" rows="2">${esc(c ? c.description || "" : "")}</textarea></div>
        <div class="grid2"><div class="f"><label>Display order</label><input id="co" type="number" value="${c ? c.display_order : 0}"></div><div class="f"><label>&nbsp;</label><label class="chk"><input type="checkbox" id="cv" ${!c || c.is_visible ? "checked" : ""}> Visible on storefront</label></div></div>
        <div class="f"><label>Category image</label><div style="display:flex;gap:.7rem;align-items:center"><img id="cp" class="thumb" style="width:70px;height:90px" ${img.url ? `src="${esc(img.url)}"` : ""} alt=""><button class="btn ghost sm" id="ci" type="button">Choose / upload</button><button class="btn ghost sm" id="cx" type="button">Remove</button></div><p class="hint">If empty, the storefront uses a product photo.</p></div>
        <div class="f"><label>Products in this category</label><div style="max-height:180px;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:.5rem">${ps.data.map(p => `<label class="chk" style="padding:.15rem 0"><input type="checkbox" data-p="${p.id}" ${assigned.has(p.id) ? "checked" : ""}> ${esc(p.name)}</label>`).join("") || '<span class="hint">No products yet.</span>'}</div></div>
        <div class="foot"><button class="btn ghost" data-x>Cancel</button><button class="btn" data-s>Save</button></div>`, { wide: true });
      const paint = () => { const i = $("#cp", m.el); if (img.url) i.src = img.url; else i.removeAttribute("src"); };
      $("#ci", m.el).onclick = async () => { const r = await pickImage("categories"); if (r) { img = r; newPick = true; paint(); } };
      $("#cx", m.el).onclick = () => { img = { url: null, path: null }; newPick = true; paint(); };
      $("[data-x]", m.el).onclick = m.close;
      $("[data-s]", m.el).onclick = ev => busy(ev.target, async () => {
        const name = $("#cn", m.el).value.trim(); if (!name) throw new Error("Please enter a category name.");
        const row = { name, slug: slugify(name) || null, description: $("#cd", m.el).value.trim() || null, display_order: Number($("#co", m.el).value) || 0, is_visible: $("#cv", m.el).checked, image_url: img.url, image_path: img.path };
        const cid = c ? (await run(sb.from("categories").update(row).eq("id", c.id)), c.id) : (await run(sb.from("categories").insert(row).select("id").single())).data.id;
        const want = new Set($$("[data-p]:checked", m.el).map(x => Number(x.dataset.p)));
        const add = [...want].filter(x => !assigned.has(x)), drop = [...assigned].filter(x => !want.has(x));
        if (add.length) await run(sb.from("products").update({ category_id: cid }).in("id", add));
        if (drop.length) await run(sb.from("products").update({ category_id: null }).in("id", drop));
        ok("Category saved"); m.close(); load();
      });
    }
  }
  await load();
};

/* ---------------- Media library ---------------- */
Pages.media = async function (root) {
  const st = { folder: "", page: 0 };
  root.innerHTML = `<div class="head"><div><h1>Media library</h1><p>Banners, promotional graphics and content images. Product photos are managed inside each product.</p></div></div>
  <div class="card"><div class="tools"><select id="uf" aria-label="Upload folder">${FOLDERS.map(f => `<option>${f}</option>`).join("")}</select><label class="btn" style="margin:0">Upload images<input id="up" type="file" accept="image/*" multiple hidden></label><span style="flex:1"></span><select id="ff"><option value="">All folders</option>${FOLDERS.map(f => `<option>${f}</option>`).join("")}</select></div>
  <div id="gl">${loadingHTML}</div><div class="pager" id="pg"></div></div>`;
  async function load() {
    try { let q = sb.from("media_assets").select("*", { count: "exact" }).eq("bucket", BUCKET_SITE).order("created_at", { ascending: false }).range(st.page * 24, st.page * 24 + 23); if (st.folder) q = q.eq("folder", st.folder);
      const { data, count } = await run(q);
      $("#gl", root).innerHTML = data.length ? `<div class="imgs">${data.map(a => `<div class="img" data-id="${a.id}"><img src="${esc(a.public_url)}" alt="${esc(a.alt_text || "")}"><div class="hint" style="margin-top:.3rem">${esc(a.folder)} · ${a.width ? a.width + "×" + a.height + " · " : ""}${Math.round((a.size_bytes || 0) / 1024)} KB</div>
        <div class="row"><button class="btn ghost sm" data-copy="${esc(a.public_url)}">Copy URL</button><label class="btn ghost sm" style="margin:0">Replace<input type="file" accept="image/*" hidden data-rep></label><button class="btn danger sm" data-del>Delete</button></div></div>`).join("")}</div>` : '<p class="empty">No images yet. Upload your first one above.</p>';
      $("#gl", root).onclick = async e => {
        const c = e.target.closest("[data-copy]"), d = e.target.closest("[data-del]"); const a = (e.target.closest(".img") ? data.find(x => x.id == e.target.closest(".img").dataset.id) : null);
        if (c) { try { await navigator.clipboard.writeText(c.dataset.copy); ok("URL copied"); } catch (x) { prompt("Copy this URL:", c.dataset.copy); } }
        if (d && await confirmBox("Delete image", "Delete this image? Any page still using it will show a missing picture.")) { try { await deleteSiteMedia(a); ok("Image deleted"); load(); } catch (x) { fail(x); } }
      };
      $("#gl", root).onchange = async e => { if (!e.target.matches("[data-rep]") || !e.target.files[0]) return; const a = data.find(x => x.id == e.target.closest(".img").dataset.id);
        try { const f = e.target.files[0], cm = await compressImage(f);       // same storage path, so every place using this image updates automatically
          const { error } = await sb.storage.from(a.bucket).upload(a.storage_path, cm.blob, { contentType: cm.type, upsert: true, cacheControl: "60" }); if (error) throw new Error(error.message);
          await run(sb.from("media_assets").update({ size_bytes: cm.blob.size, width: cm.width, height: cm.height, filename: f.name }).eq("id", a.id)); ok("Image replaced (browsers may take a minute to refresh their cached copy)"); load(); } catch (x) { fail(x); } };
      pager($("#pg", root), st.page, 24, count, p => { st.page = p; load(); });
    } catch (e) { $("#gl", root).innerHTML = `<p class="empty">${esc(e.message)}</p>`; }
  }
  $("#up", root).onchange = async e => { const files = [...e.target.files]; e.target.value = ""; let n = 0; for (const f of files) { try { await uploadSiteMedia($("#uf", root).value, f); n++; } catch (x) { fail(x); } } if (n) ok(n + " image(s) uploaded"); load(); };
  $("#ff", root).onchange = e => { st.folder = e.target.value; st.page = 0; load(); };
  load();
};
