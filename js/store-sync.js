/* VORIX storefront catalogue sync (read-only).
   If js/supabase-config.js is filled in, the published products are loaded from Supabase every time a page opens,
   so adding, editing or deleting a product in /admin/ shows up with NO new deployment. If Supabase is not configured,
   or cannot be reached, the website quietly keeps using the products in js/products.js.
   Also loads store settings, category images, homepage text/images and CMS pages edited in /admin/.
   Uses the public anon key with plain fetch (no SDK needed): the database's Row Level Security only ever returns
   PUBLISHED products. Every page script waits for this through onStoreReady(). */
(function () {
  "use strict";
  const url = (typeof SUPABASE_URL === "string" ? SUPABASE_URL.trim().replace(/\/+$/, "") : "");
  const key = (typeof SUPABASE_ANON_KEY === "string" ? SUPABASE_ANON_KEY.trim() : "");
  const configured = /^https:\/\/[^\s/]+$/i.test(url) && key.length > 20;
  const useStaticIfEmpty = typeof USE_STATIC_WHEN_EMPTY === "boolean" ? USE_STATIC_WHEN_EMPTY : true;

  window.CATALOGUE_SOURCE = "static";

  const clean = s => String(s == null ? "" : s).replace(/[<>]/g, "").replace(/"/g, "”").trim();   // product text is placed into page markup: never allow tags or attribute breaks
  const safeImg = u => (typeof u === "string" && /^(https:\/\/|assets\/)/i.test(u.trim()) && !/\s/.test(u.trim())) ? u.trim() : null;
  const hex = c => (typeof c === "string" && /^#[0-9a-f]{3,8}$/i.test(c.trim())) ? c.trim() : "#BDB5A8";
  const sand = "#E8E2D9", PLACEHOLDER = "assets/images/logo.png";

  function mapRow(r, lowAt) {
    const imgs = (Array.isArray(r.product_images) ? r.product_images : [])
      .map(i => ({ src: safeImg(i.image_url), colour: i.colour ? clean(i.colour).toLowerCase() : "", primary: !!i.is_primary, order: Number(i.display_order) || 0 }))
      .filter(i => i.src)
      .sort((a, b) => (b.primary - a.primary) || (a.order - b.order));      // primary photo first, then the chosen order
    let defs = (Array.isArray(r.colours) ? r.colours : [])
      .filter(c => c && typeof c.name === "string" && clean(c.name))
      .map(c => ({ name: clean(c.name), swatch: Array.isArray(c.swatch) && c.swatch.length >= 2 ? [hex(c.swatch[0]), hex(c.swatch[1])] : hex(Array.isArray(c.swatch) ? c.swatch[0] : c.swatch) }));
    if (!defs.length) defs = [{ name: "Standard", swatch: "#BDB5A8" }];
    const byColour = defs.map(() => []);
    imgs.forEach(i => {
      let k = i.colour ? defs.findIndex(d => d.name.toLowerCase() === i.colour) : -1;
      if (k < 0) k = 0;                                                       // photos without a colour belong to the first colour
      byColour[k].push(i.src);
    });
    let colours = defs.map((d, k) => byColour[k].length ? { name: d.name, swatch: d.swatch, image: byColour[k][0], bg: sand, additionalImages: byColour[k].slice(1) } : null).filter(Boolean);
    if (!colours.length) colours = [{ name: defs[0].name, swatch: defs[0].swatch, image: PLACEHOLDER, bg: sand, additionalImages: [] }];
    const stock = Math.max(0, Math.floor(Number(r.stock_quantity)) || 0), sold = stock === 0;
    const price = Number(r.price), prev = r.previous_price == null ? null : Number(r.previous_price);
    const out = {
      id: Number(r.id), name: clean(r.name), category: clean(r.categories && r.categories.name) || "Collection",
      price: Number.isFinite(price) ? price : null,
      previousPrice: Number.isFinite(prev) && prev > price ? prev : null,
      description: clean(r.description), colours,
      sizes: (Array.isArray(r.sizes) ? r.sizes : []).map(clean).filter(Boolean),
      availability: sold ? "Out of stock" : (stock <= lowAt ? "Low stock: only " + stock + " left" : "Available to order on WhatsApp"),
      soldOut: sold, stock, featured: !!r.is_featured, newArrival: !!r.is_new_arrival,
      keywords: r.sku ? [clean(r.sku)] : []
    };
    return typeof applySale === "function" ? applySale(out) : out;      // the site-wide sale (DISCOUNT_PERCENT in products.js) also applies to products from Supabase
  }

  const rest = (path, opt) => fetch(url + "/rest/v1/" + path, opt).then(r => { if (!r.ok) throw new Error(path.split("?")[0] + " failed (" + r.status + ")"); return r.json(); });
  const settings = {};

  function applySettings(rows) {                                               // store_settings -> the globals the rest of the site already uses
    (rows || []).forEach(r => { settings[r.key] = r.value == null ? "" : String(r.value); });
    const wa = (settings.whatsapp_number || "").replace(/\D/g, "");
    if (/^\d{10,15}$/.test(wa)) WHATSAPP_NUMBER = wa;
    if (settings.discount_percent !== undefined && Number.isFinite(Number(settings.discount_percent))) DISCOUNT_PERCENT = Number(settings.discount_percent);
    if (settings.delivery_fee !== undefined) DELIVERY_FEE = settings.delivery_fee !== "" && Number.isFinite(Number(settings.delivery_fee)) ? Number(settings.delivery_fee) : null;
    ["instagram", "tiktok", "facebook"].forEach(k => { const u = settings[k + "_url"]; if (u && /^https:\/\//i.test(u)) SOCIAL_LINKS[k] = u; });
    window.STORE_SETTINGS = settings;
  }

  async function load() {
    const ctl = typeof AbortController === "function" ? new AbortController() : null, t = setTimeout(() => ctl && ctl.abort(), 8000);
    const opt = { headers: { apikey: key, Authorization: "Bearer " + key }, signal: ctl ? ctl.signal : undefined };
    const soft = p => p.catch(e => { console.warn("VORIX:", e && e.message); return null; });                // content extras must never break the shop
    try {
      const sel = "id,name,description,price,previous_price,stock_quantity,sku,is_featured,is_new_arrival,sizes,colours,categories(name),product_images(image_url,colour,is_primary,display_order)";
      const [rows, st, cats, hp, pages] = await Promise.all([
        rest("products?select=" + encodeURIComponent(sel) + "&status=eq.published&order=created_at.desc,id.asc", opt),
        soft(rest("store_settings?select=key,value", opt)),
        soft(rest("categories?select=name,image_url,display_order&order=display_order.asc,name.asc", opt)),
        soft(rest("homepage_sections?select=key,content,image_url&is_published=eq.true", opt)),
        soft(rest("content_pages?select=slug,title,body_html,meta_description,show_in_footer&is_published=eq.true&order=title.asc", opt))
      ]);
      if (!Array.isArray(rows)) throw new Error("Unexpected catalogue response");
      applySettings(st);                                                       // BEFORE mapping, so the sale percentage applies to database products
      window.CATEGORY_META = {}; (cats || []).forEach(c => { window.CATEGORY_META[c.name] = { image: safeImg(c.image_url), order: c.display_order }; });
      window.HOMEPAGE = {}; (hp || []).forEach(h => { window.HOMEPAGE[h.key] = Object.assign({}, h.content, { image_url: safeImg(h.image_url) }); });
      window.CMS_PAGES = pages || [];
      const low = Number.isFinite(Number(settings.low_stock_threshold)) && settings.low_stock_threshold !== "" ? Number(settings.low_stock_threshold) : 5;
      return rows.map(r => mapRow(r, low)).filter(p => Number.isFinite(p.id));
    } finally { clearTimeout(t); }
  }

  /* Owner-edited text and images from the admin dashboard. Defaults in the HTML stay in place for anything not set. */
  function applyContent() {
    if (window.CATALOGUE_SOURCE !== "supabase" && !window.STORE_SETTINGS && !window.HOMEPAGE) return;
    const $1 = s => document.querySelector(s), txt = (el, v) => { if (el && typeof v === "string" && v.trim()) el.textContent = v.trim(); };
    const href = (el, v) => { if (el && typeof v === "string" && /^(https?:\/\/|[a-z0-9_\-./?=&#%]+$)/i.test(v.trim()) && !/^javascript:/i.test(v.trim())) el.href = v.trim(); };
    const img = (el, u) => { if (el && u) { el.src = u; el.removeAttribute("onerror"); } };
    const S = window.STORE_SETTINGS || {}, H = window.HOMEPAGE || {};
    document.querySelectorAll("[data-phone]").forEach(a => txt(a, S.phone));
    document.querySelectorAll("[data-phone-tel]").forEach(a => { if (S.phone) { a.textContent = S.phone; a.href = "tel:" + S.phone.replace(/[^\d+]/g, ""); } });
    if (S.contact_email && /^[^\s@<>"]+@[^\s@<>"]+$/.test(S.contact_email)) {
      const c = $1(".contact"); if (c) { const p = document.createElement("p"); p.append("Email: "); const a = document.createElement("a"); a.className = "link"; a.href = "mailto:" + S.contact_email; a.textContent = S.contact_email; p.append(a); c.append(p); }
    }
    const an = H.announcement;                                                  // announcement bar (only when published and has text)
    if (an && an.text) {
      const bar = document.createElement("div"); bar.className = "vx-announce"; bar.setAttribute("role", "region"); bar.setAttribute("aria-label", "Announcement");
      bar.append(an.text + " "); if (an.link_label && an.link_url) { const a = document.createElement("a"); a.textContent = an.link_label; a.href = "#"; href(a, an.link_url); bar.append(a); }
      document.body.prepend(bar);
    }
    if ($1(".hero") && H.hero) {                                                // homepage sections
      const h = H.hero, lab = $1(".hero-text .label"), lns = document.querySelectorAll(".hero-text h1 .ln"), btns = document.querySelectorAll(".hero-text .btn-row a");
      if (lab && h.eyebrow) { const b = lab.querySelector("b"); lab.textContent = " " + h.eyebrow; if (b) lab.prepend(b); }
      txt(lns[0], h.line1); txt(lns[1] && lns[1].querySelector("em") || lns[1], h.line2); txt($1(".hero-text .sub"), h.subheading);
      txt(btns[0], h.primary_label); href(btns[0], h.primary_url); txt(btns[1], h.secondary_label); href(btns[1], h.secondary_url);
      img($1(".hero-photo img"), h.image_url); txt($1(".hero-photo figcaption"), h.caption);
    }
    if (H.marquee && Array.isArray(H.marquee.words) && H.marquee.words.length) {
      const tr = $1(".marquee .track"); if (tr) { tr.textContent = ""; for (let k = 0; k < 8; k++) H.marquee.words.forEach(w => { const sp = document.createElement("span"); sp.textContent = String(w); tr.append(sp); const x = document.createElement("i"); x.textContent = "✕"; tr.append(x); }); }
    }
    if (H.collections) { txt($1("#shop .eyebrow"), H.collections.eyebrow); txt($1("#shop h2"), H.collections.heading); }
    if (H.featured) { txt($1("section.alt .eyebrow"), H.featured.eyebrow); txt($1("section.alt h2"), H.featured.heading); }
    if (H.brand && $1(".editorial")) { const b = H.brand; txt($1(".ed-text .eyebrow"), b.eyebrow); txt($1(".ed-text h2"), b.heading); txt($1(".ed-text p"), b.text); txt($1(".ed-text .btn"), b.cta_label); href($1(".ed-text .btn"), b.cta_url); img($1(".ed-img img"), b.image_url); }
    if (H.cta && $1("section.cta")) { const c = H.cta, bt = document.querySelectorAll("section.cta .btn-row a"); txt($1("section.cta h2"), c.heading); txt($1("section.cta p"), c.text); txt(bt[0], c.primary_label); href(bt[0], c.primary_url); txt(bt[1], c.secondary_label); href(bt[1], c.secondary_url); }
    // CMS pages: About / Contact show the owner's extra content under the designed page; other published pages get a footer link
    const pages = window.CMS_PAGES || [], here = (location.pathname.split("/").pop() || "").replace(".html", "");
    const own = pages.find(p => p.slug === here), slot = $1("#cms-body");
    if (own && slot && here !== "page" && own.body_html && typeof vxSanitize === "function") { slot.innerHTML = vxSanitize(own.body_html); slot.hidden = false; }
    const fn = $1(".foot nav");
    if (fn) pages.filter(p => p.show_in_footer && !["about", "contact"].includes(p.slug)).forEach(p => { const a = document.createElement("a"); a.href = "page.html?slug=" + encodeURIComponent(p.slug); a.textContent = p.title; fn.append(a); });
  }

  const domReady = document.readyState !== "loading" ? Promise.resolve() : new Promise(r => document.addEventListener("DOMContentLoaded", r, { once: true }));
  const catalogue = !configured ? Promise.resolve() : load().then(list => {
    if (!list.length && useStaticIfEmpty) return;                              // empty database: keep the built-in products
    products.splice(0, products.length, ...list);                              // swap the catalogue in place; every page script reads this same array
    window.CATALOGUE_SOURCE = "supabase";
  }).catch(e => { console.warn("VORIX: using the built-in product list.", e && e.message); });

  const ready = Promise.all([domReady, catalogue]).then(() => { try { applyContent(); } catch (e) { console.warn("VORIX content:", e && e.message); } });
  window.onStoreReady = fn => { ready.then(fn).catch(e => setTimeout(() => { throw e; })); };
})();
