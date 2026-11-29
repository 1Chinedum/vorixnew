/* VORIX admin: Homepage editor, CMS pages, Store settings. */
"use strict";

/* ---------------- Homepage ---------------- */
const HOME_SCHEMA = {
  announcement: { label: "Announcement bar", help: "A thin bar at the very top of every page. Turn it on and add text to show it.", fields: [["text", "Announcement text"], ["link_label", "Link label (optional)"], ["link_url", "Link URL (optional)"]], toggle: "Show announcement bar" },
  hero: { label: "Hero banner", help: "The first screen visitors see.", fields: [["eyebrow", "Small label"], ["line1", "Headline, line 1"], ["line2", "Headline, line 2 (italic)"], ["subheading", "Sub-heading", "area"], ["primary_label", "Primary button text"], ["primary_url", "Primary button link"], ["secondary_label", "Second button text"], ["secondary_url", "Second button link"], ["caption", "Photo caption"]], image: "Hero photo" },
  marquee: { label: "Scrolling banner", help: "The moving text strip under the hero. One phrase per line.", words: true },
  collections: { label: "Collections heading", fields: [["eyebrow", "Small label"], ["heading", "Heading"]] },
  featured: { label: "Featured products heading", help: "Choose which products appear below in “Featured products”.", fields: [["eyebrow", "Small label"], ["heading", "Heading"]] },
  brand: { label: "Brand story", fields: [["eyebrow", "Small label"], ["heading", "Heading"], ["text", "Text", "area"], ["cta_label", "Button text"], ["cta_url", "Button link"]], image: "Brand photo" },
  cta: { label: "Closing call to action", fields: [["heading", "Heading"], ["text", "Text"], ["primary_label", "First button text"], ["primary_url", "First button link"], ["secondary_label", "Second button text"], ["secondary_url", "Second button link"]] }
};
Pages.homepage = async function (root) {
  root.innerHTML = loadingHTML;
  const [hs, ps] = await Promise.all([run(sb.from("homepage_sections").select("*").order("display_order")), run(sb.from("products").select("id,name,is_featured,status").order("name"))]);
  const rows = {}; hs.data.forEach(r => rows[r.key] = r);
  const missing = Object.keys(HOME_SCHEMA).filter(k => !rows[k]);
  if (missing.length) { root.innerHTML = `<div class="card"><h2>Homepage sections not set up</h2><p>The database is missing: ${esc(missing.join(", "))}. Run <code>supabase/migrations/20261129000400_default_content.sql</code> in the Supabase SQL editor, then reload.</p></div>`; return; }
  root.innerHTML = `<div class="head"><div><h1>Homepage</h1><p>Edit the text and photos of the existing homepage. Switching a section off restores its original wording.</p></div><a class="btn ghost" href="../index.html" target="_blank" rel="noopener">View storefront ↗</a></div><div id="secs"></div>
  <div class="card"><h2>Featured products</h2><p class="hint" style="margin:.3rem 0 .8rem">The first 8 featured, published products are shown on the homepage.</p><div id="feat" style="columns:2;column-gap:2rem">${ps.data.map(p => `<label class="chk" style="padding:.2rem 0"><input type="checkbox" data-f="${p.id}" ${p.is_featured ? "checked" : ""}> ${esc(p.name)} ${p.status === "draft" ? badge("draft") : ""}</label>`).join("") || '<span class="hint">No products yet.</span>'}</div></div>`;
  $("#feat", root).onchange = async e => { try { await run(sb.from("products").update({ is_featured: e.target.checked }).eq("id", e.target.dataset.f)); ok("Featured products updated"); } catch (x) { fail(x); e.target.checked = !e.target.checked; } };
  Object.entries(HOME_SCHEMA).forEach(([key, sc]) => {
    const r = rows[key], c = r.content || {}; let img = { url: r.image_url, path: r.image_path };
    const card = document.createElement("div"); card.className = "card";
    card.innerHTML = `<div style="display:flex;justify-content:space-between;gap:1rem;flex-wrap:wrap"><h2>${esc(sc.label)}</h2><label class="chk"><input type="checkbox" data-pub ${r.is_published ? "checked" : ""}> ${esc(sc.toggle || "Use my edits (off = original wording)")}</label></div>${sc.help ? `<p class="hint" style="margin:.2rem 0 .8rem">${esc(sc.help)}</p>` : ""}
    <div class="grid2">${(sc.fields || []).map(([k, l, t]) => `<div class="f" ${t === "area" ? 'style="grid-column:1/-1"' : ""}><label>${esc(l)}</label>${t === "area" ? `<textarea data-k="${k}" rows="3">${esc(c[k] || "")}</textarea>` : `<input type="text" data-k="${k}" value="${esc(c[k] || "")}">`}</div>`).join("")}
    ${sc.words ? `<div class="f" style="grid-column:1/-1"><label>Phrases (one per line)</label><textarea data-words rows="4">${esc((c.words || []).join("\n"))}</textarea></div>` : ""}</div>
    ${sc.image ? `<div class="f"><label>${esc(sc.image)}</label><div style="display:flex;gap:.8rem;align-items:center"><img class="thumb" style="width:90px;height:110px" data-pv ${img.url ? `src="${esc(img.url)}"` : ""} alt=""><button class="btn ghost sm" data-pick type="button">Choose / upload</button><button class="btn ghost sm" data-clear type="button">Use original photo</button></div></div>` : ""}
    <button class="btn" data-save>Save &amp; publish</button>`;
    $("#secs", root).append(card);
    const paint = () => { const i = $("[data-pv]", card); if (i) { if (img.url) i.src = img.url; else i.removeAttribute("src"); } };
    const pk = $("[data-pick]", card); if (pk) { pk.onclick = async () => { const x = await pickImage(key === "hero" ? "banners" : "content"); if (x) { img = x; paint(); } }; $("[data-clear]", card).onclick = () => { img = { url: null, path: null }; paint(); }; }
    $("[data-save]", card).onclick = ev => busy(ev.target, async () => {
      const content = {}; $$("[data-k]", card).forEach(i => content[i.dataset.k] = i.value.trim());
      const w = $("[data-words]", card); if (w) content.words = w.value.split("\n").map(s => s.trim()).filter(Boolean);
      for (const k of Object.keys(content)) if (/_url$/.test(k) && content[k] && !/^(https?:\/\/|[a-z0-9_\-./?=&#%]+$)/i.test(content[k])) throw new Error("“" + content[k] + "” is not a valid link. Use a full https:// address or a page like collections.html.");
      await run(sb.from("homepage_sections").update({ content, image_url: img.url, image_path: img.path, is_published: $("[data-pub]", card).checked }).eq("key", key));
      ok(sc.label + " saved — the storefront is updated");
    });
  });
};

/* ---------------- CMS pages ---------------- */
Pages.pages = async function (root, params) {
  if (params[0]) return pageEditor(root, params[0]);
  root.innerHTML = `<div class="head"><div><h1>Pages</h1><p>Informational pages. About and Contact keep their designed layout; your text appears as an extra section on them.</p></div><a class="btn" href="#/pages/new">+ New page</a></div><div class="card"><div class="tbl-wrap" id="tb">${loadingHTML}</div></div>`;
  try { const { data } = await run(sb.from("content_pages").select("id,slug,title,is_published,updated_at").order("title"));
    $("#tb", root).innerHTML = data.length ? `<table><thead><tr><th>Title</th><th>Address</th><th>Status</th><th>Updated</th><th></th></tr></thead><tbody>${data.map(p => `<tr><td><a href="#/pages/${p.id}"><strong>${esc(p.title)}</strong></a></td><td class="hint">${["about", "contact"].includes(p.slug) ? p.slug + ".html" : "page.html?slug=" + esc(p.slug)}</td><td>${badge(p.is_published ? "Published" : "Draft", p.is_published ? "b-ok" : "")}</td><td>${fdate(p.updated_at)}</td><td><div class="acts"><button class="btn ghost sm" data-t="${p.id}" data-s="${p.is_published}">${p.is_published ? "Unpublish" : "Publish"}</button><a class="btn ghost sm" href="#/pages/${p.id}">Edit</a>${["about", "contact"].includes(p.slug) ? "" : `<button class="btn danger sm" data-d="${p.id}" data-n="${esc(p.title)}">Delete</button>`}</div></td></tr>`).join("")}</tbody></table>` : '<p class="empty">No pages yet.</p>';
  } catch (e) { $("#tb", root).innerHTML = `<p class="empty">${esc(e.message)}</p>`; }
  $("#tb", root).onclick = async e => { const t = e.target.closest("[data-t]"), d = e.target.closest("[data-d]");
    try { if (t) { await run(sb.from("content_pages").update({ is_published: t.dataset.s !== "true" }).eq("id", t.dataset.t)); ok("Updated"); Router.render(); }
      if (d && await confirmBox("Delete page", `Delete “${d.dataset.n}”? This cannot be undone.`)) { await run(sb.from("content_pages").delete().eq("id", d.dataset.d)); ok("Page deleted"); Router.render(); } } catch (x) { fail(x); } };
};
async function pageEditor(root, idParam) {
  const isNew = idParam === "new";
  let p = { slug: "", title: "", body_html: "", meta_description: "", is_published: false, show_in_footer: true };
  if (!isNew) { const { data } = await run(sb.from("content_pages").select("*").eq("id", idParam).maybeSingle()); if (!data) { root.innerHTML = '<p class="empty">Page not found. <a href="#/pages">Back</a></p>'; return; } p = data; }
  const system = ["about", "contact"].includes(p.slug);
  root.innerHTML = `<div class="head"><div><h1>${isNew ? "New page" : esc(p.title)}</h1><p><a href="#/pages">← All pages</a></p></div><button class="btn" id="save">Save page</button></div>
  <div class="grid2" style="grid-template-columns:2fr 1fr;align-items:start"><div class="card"><div class="f"><label>Title *</label><input id="t" type="text" maxlength="120" value="${esc(p.title)}"></div><label>Content</label>
    <div class="rte-bar" id="bar">${[["h2", "H2"], ["h3", "H3"], ["p", "¶"], ["bold", "<b>B</b>"], ["italic", "<i>I</i>"], ["underline", "<u>U</u>"], ["ul", "• List"], ["ol", "1. List"], ["quote", "❝"], ["left", "⬅"], ["center", "↔"], ["right", "➡"], ["link", "Link"], ["unlink", "Unlink"], ["image", "Image"], ["hr", "―"], ["clear", "Clear"]].map(([c, l]) => `<button type="button" data-c="${c}" title="${c}">${l}</button>`).join("")}</div>
    <div class="rte" id="ed" contenteditable="true" role="textbox" aria-multiline="true">${vxSanitize(p.body_html)}</div></div>
  <div><div class="card"><h3 style="margin-bottom:.8rem">Publishing</h3><label class="chk f"><input type="checkbox" id="pub" ${p.is_published ? "checked" : ""}> Published</label>${system ? "" : `<label class="chk f"><input type="checkbox" id="ft" ${p.show_in_footer ? "checked" : ""}> Link in website footer</label>`}
    <div class="f"><label>Web address (slug)</label><input id="sl" type="text" value="${esc(p.slug)}" ${system ? "disabled" : ""}><p class="hint">${system ? "System page: it appears on the existing " + esc(p.slug) + " page." : "Lowercase letters, numbers and hyphens. Page address: page.html?slug=…"}</p></div>
    <div class="f"><label>Search description</label><textarea id="md" rows="3" maxlength="300">${esc(p.meta_description || "")}</textarea></div></div></div></div>`;
  const ed = $("#ed", root), cmd = (c, v) => { ed.focus(); document.execCommand(c, false, v); };
  $("#bar", root).onclick = async e => { const b = e.target.closest("[data-c]"); if (!b) return; const c = b.dataset.c;
    if (["h2", "h3", "p"].includes(c)) cmd("formatBlock", c); else if (c === "quote") cmd("formatBlock", "blockquote"); else if (c === "ul") cmd("insertUnorderedList"); else if (c === "ol") cmd("insertOrderedList");
    else if (["bold", "italic", "underline", "unlink"].includes(c)) cmd(c); else if (["left", "center", "right"].includes(c)) cmd("justify" + c[0].toUpperCase() + c.slice(1)); else if (c === "hr") cmd("insertHorizontalRule"); else if (c === "clear") cmd("removeFormat");
    else if (c === "link") { const sel = getSelection(), rng = sel.rangeCount ? sel.getRangeAt(0) : null; const u = prompt("Link address (https://…, mailto:…, tel:… or a page like collections.html):"); if (u) { if (rng) { sel.removeAllRanges(); sel.addRange(rng); } cmd("createLink", u.trim()); } }
    else if (c === "image") { const sel = getSelection(), rng = sel.rangeCount ? sel.getRangeAt(0) : null; const r = await pickImage("content"); if (r) { if (rng) { sel.removeAllRanges(); sel.addRange(rng); } cmd("insertImage", r.url); } } };
  $("#t", root).addEventListener("input", e => { const s = $("#sl", root); if (isNew && !s.dataset.touched) s.value = slugify(e.target.value); }); $("#sl", root).addEventListener("input", e => e.target.dataset.touched = 1);
  $("#save", root).onclick = ev => busy(ev.target, async () => {
    const title = $("#t", root).value.trim(), slug = system ? p.slug : slugify($("#sl", root).value); if (!title) throw new Error("Please enter a title."); if (!slug) throw new Error("Please enter a web address.");
    if (!system && ["index", "page", "cart", "order", "collections", "about", "contact", "admin"].includes(slug)) throw new Error("That address is reserved. Choose another.");
    const row = { title, slug, body_html: vxSanitize(ed.innerHTML), meta_description: $("#md", root).value.trim() || null, is_published: $("#pub", root).checked, show_in_footer: system ? false : $("#ft", root).checked };
    if (row.is_published && !row.body_html.replace(/<[^>]*>/g, "").trim() && !/<img/.test(row.body_html)) throw new Error("A published page needs some content.");
    if (isNew) { const { data } = await run(sb.from("content_pages").insert(row).select("id").single()); ok("Page created"); location.hash = "#/pages/" + data.id; }
    else { await run(sb.from("content_pages").update(row).eq("id", p.id)); ok("Page saved"); Router.render(); }
  });
}

/* ---------------- Settings ---------------- */
const SETTINGS = [
  ["Store", [["store_name", "Store name"], ["contact_email", "Contact email", "email"], ["phone", "Phone number (shown on the website)"], ["whatsapp_number", "WhatsApp number for orders", "text", "International format, digits only, e.g. 2347076316859"]]],
  ["Social media", [["instagram_url", "Instagram profile URL", "url"], ["tiktok_url", "TikTok profile URL", "url"], ["facebook_url", "Facebook page URL", "url"]]],
  ["Sales & delivery", [["discount_percent", "Store-wide sale (% off every product without its own discount)", "number", "0 ends the sale."], ["delivery_fee", "Delivery fee (₦)", "number", "Leave empty to show “To be confirmed”."], ["low_stock_threshold", "Low-stock warning at (units)", "number"]]]
];
Pages.settings = async function (root) {
  root.innerHTML = loadingHTML;
  const { data } = await run(sb.from("store_settings").select("key,value")); const v = {}; data.forEach(r => v[r.key] = r.value == null ? "" : r.value);
  const user = (await sb.auth.getUser()).data.user;
  root.innerHTML = `<div class="head"><div><h1>Settings</h1><p>Store information used across the storefront.</p></div><button class="btn" id="save">Save settings</button></div>
  ${SETTINGS.map(([t, fs]) => `<div class="card"><h2 style="margin-bottom:.8rem">${t}</h2><div class="grid2">${fs.map(([k, l, ty, h]) => `<div class="f"><label>${esc(l)}</label><input type="${ty === "number" ? "number" : ty || "text"}" ${ty === "number" ? 'min="0" step="1"' : ""} data-k="${k}" value="${esc(v[k] || "")}">${h ? `<p class="hint">${esc(h)}</p>` : ""}</div>`).join("")}</div></div>`).join("")}
  <div class="card"><h2 style="margin-bottom:.3rem">Your account</h2><p class="hint" style="margin-bottom:.8rem">Signed in as ${esc(user.email)}</p><div class="grid2"><div class="f"><label>New password</label><input type="password" id="np" autocomplete="new-password" minlength="10"></div><div class="f"><label>Confirm new password</label><input type="password" id="np2" autocomplete="new-password"></div></div><button class="btn ghost" id="chg">Change password</button></div>`;
  $("#save", root).onclick = ev => busy(ev.target, async () => {
    const rows = $$("[data-k]", root).map(i => ({ key: i.dataset.k, value: i.value.trim() }));
    const g = k => rows.find(r => r.key === k).value;
    if (g("whatsapp_number") && !/^\d{10,15}$/.test(g("whatsapp_number"))) throw new Error("WhatsApp number must be 10–15 digits, no + or spaces.");
    if (g("contact_email") && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(g("contact_email"))) throw new Error("The contact email address doesn’t look right.");
    for (const k of ["instagram_url", "tiktok_url", "facebook_url"]) if (g(k) && !/^https:\/\//i.test(g(k))) throw new Error("Social links must start with https://");
    if (g("discount_percent") !== "" && !(Number(g("discount_percent")) >= 0 && Number(g("discount_percent")) < 100)) throw new Error("The sale percentage must be between 0 and 99.");
    await run(sb.from("store_settings").upsert(rows, { onConflict: "key" })); ok("Settings saved");
  });
  $("#chg", root).onclick = ev => busy(ev.target, async () => {
    const a = $("#np", root).value, b = $("#np2", root).value;
    if (a.length < 10) throw new Error("Use at least 10 characters."); if (a !== b) throw new Error("The two passwords do not match.");
    const { error } = await sb.auth.updateUser({ password: a }); if (error) throw new Error(error.message);
    $("#np", root).value = $("#np2", root).value = ""; ok("Password changed");
  });
};
