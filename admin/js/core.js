/* VORIX admin: shared helpers (Supabase client, UI, image upload). */
"use strict";
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const money = n => n == null || n === "" ? "—" : "₦" + Number(n).toLocaleString("en-NG");
const fdate = d => d ? new Date(d).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "—";
const BUCKET_PRODUCTS = "product-images", BUCKET_SITE = "site-media";
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });

/* Run a Supabase query; throw a readable Error if it failed. */
async function run(p) {
  const { data, error, count } = await p;
  if (error) { console.error(error); throw new Error(error.message || "Request failed"); }
  return { data, count };
}
function toast(msg, type) {
  const t = document.createElement("div"); t.className = "toast " + (type || ""); t.textContent = msg; $("#toasts").append(t);
  setTimeout(() => t.remove(), type === "err" ? 7000 : 3500);
}
const fail = e => toast((e && e.message) || "Something went wrong.", "err");
const ok = m => toast(m, "ok");

function modal(title, html, { wide = false } = {}) {
  const o = document.createElement("div"); o.className = "ovl";
  o.innerHTML = `<div class="dlg ${wide ? "wide" : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${esc(title)}</h2><div class="body">${html}</div></div>`;
  const close = () => { o.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey);
  o.addEventListener("mousedown", e => { if (e.target === o) close(); });
  document.body.append(o); const first = $("input,textarea,select,button", o); if (first) first.focus();
  return { el: o, body: $(".body", o), close };
}
function confirmBox(title, message, label = "Delete", danger = true) {
  return new Promise(res => {
    const m = modal(title, `<p>${esc(message)}</p><div class="foot"><button class="btn ghost" data-x>Cancel</button><button class="btn ${danger ? "danger" : ""}" data-ok>${esc(label)}</button></div>`);
    $("[data-x]", m.el).onclick = () => { m.close(); res(false); }; $("[data-ok]", m.el).onclick = () => { m.close(); res(true); };
    m.el.addEventListener("mousedown", e => { if (e.target === m.el) res(false); });
  });
}
async function busy(btn, fn) {                      // disables a button while an async action runs
  const t = btn.textContent; btn.disabled = true; btn.textContent = "Working…";
  try { return await fn(); } catch (e) { fail(e); } finally { btn.disabled = false; btn.textContent = t; }
}
const loadingHTML = '<div class="loading"><span class="spin"></span> Loading…</div>';
const badge = (t, c) => `<span class="badge ${c || ""}">${esc(t)}</span>`;
const ORDER_STATUS = { pending: "b-warn", processing: "b-blue", shipped: "b-blue", completed: "b-ok", cancelled: "b-bad" };
const PAY_STATUS = { unpaid: "b-warn", paid: "b-ok", refunded: "b-bad" };
const debounce = (fn, ms = 350) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
function pager(el, page, size, total, go) {
  const pages = Math.max(1, Math.ceil(total / size));
  el.innerHTML = `<span>${total ? (page * size + 1) + "–" + Math.min(total, (page + 1) * size) + " of " + total : "No results"}</span><div><button class="btn ghost sm" ${page <= 0 ? "disabled" : ""} data-p="-1">Previous</button><button class="btn ghost sm" ${page + 1 >= pages ? "disabled" : ""} data-p="1">Next</button></div>`;
  $$("[data-p]", el).forEach(b => b.onclick = () => go(page + Number(b.dataset.p)));
}
const safeFilter = s => String(s).replace(/[,()*%\\]/g, " ").trim();    // text placed inside a PostgREST or() filter
const slugify = s => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/* ===== images: compress in the browser, upload to Supabase Storage ===== */
async function compressImage(file, max = 1600, quality = 0.82) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return { blob: file, type: file.type, ext: (file.name.split(".").pop() || "img").toLowerCase().replace(/[^a-z0-9]/g, ""), width: null, height: null };   // gif / svg / avif stay untouched
  const bmp = await createImageBitmap(file), k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k), c = document.createElement("canvas");
  c.width = w; c.height = h; c.getContext("2d").drawImage(bmp, 0, 0, w, h);
  let blob = await new Promise(r => c.toBlob(r, "image/webp", quality)), type = "image/webp", ext = "webp";
  if (!blob || blob.type !== "image/webp") { blob = await new Promise(r => c.toBlob(r, "image/jpeg", quality)); type = "image/jpeg"; ext = "jpg"; }
  if (k === 1 && blob.size > file.size) return { blob: file, type: file.type, ext: file.type.split("/")[1].replace("jpeg", "jpg"), width: w, height: h };   // never make a small file bigger
  return { blob, type, ext, width: w, height: h };
}
async function uploadImage(bucket, folder, file) {
  if (!file.type.startsWith("image/")) throw new Error(file.name + " is not an image.");
  if (file.size > 25 * 1024 * 1024) throw new Error(file.name + " is larger than 25 MB.");
  const c = await compressImage(file);
  if (c.blob.size > 5 * 1024 * 1024) throw new Error(file.name + " is still over 5 MB after compression.");
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${c.ext}`;
  const { error } = await sb.storage.from(bucket).upload(path, c.blob, { contentType: c.type, cacheControl: "31536000", upsert: false });
  if (error) throw new Error("Upload failed: " + error.message);
  return { bucket, path, url: sb.storage.from(bucket).getPublicUrl(path).data.publicUrl, width: c.width, height: c.height, size: c.blob.size, filename: file.name };
}
async function removeFiles(bucket, paths) {
  paths = (paths || []).filter(Boolean); if (!paths.length) return;
  const { error } = await sb.storage.from(bucket).remove(paths); if (error) throw new Error("Could not delete the stored file: " + error.message);
}
async function uploadSiteMedia(folder, file, alt) {          // upload + register in the media library
  const u = await uploadImage(BUCKET_SITE, folder, file);
  try { await run(sb.from("media_assets").insert({ bucket: u.bucket, storage_path: u.path, public_url: u.url, folder, filename: u.filename, size_bytes: u.size, width: u.width, height: u.height, alt_text: alt || null })); }
  catch (e) { await removeFiles(u.bucket, [u.path]).catch(() => {}); throw e; }
  return u;
}
async function deleteSiteMedia(asset) { await removeFiles(asset.bucket, [asset.storage_path]); await run(sb.from("media_assets").delete().eq("id", asset.id)); }
const FOLDERS = ["banners", "promotions", "content", "categories", "general"];

/* Image picker: upload a new image or choose one from the media library. Resolves { url, path } or null. */
function pickImage(folder = "general") {
  return new Promise(res => {
    const m = modal("Choose an image", `<div class="tools"><button class="btn sm" data-t="up">Upload new</button><button class="btn ghost sm" data-t="lib">Media library</button></div><div id="pk"></div>`, { wide: true });
    let done = false; const fin = v => { if (done) return; done = true; m.close(); res(v); };
    m.el.addEventListener("mousedown", e => { if (e.target === m.el) fin(null); });
    const pk = $("#pk", m.el);
    function up() {
      pk.innerHTML = `<label class="drop" for="pkf">Click to choose an image (JPG, PNG, WebP), or drop it here<input id="pkf" type="file" accept="image/*" hidden></label><div class="f" style="margin-top:.8rem"><label>Save in folder</label><select id="pkfold">${FOLDERS.map(f => `<option ${f === folder ? "selected" : ""}>${f}</option>`).join("")}</select></div>`;
      const go = async f => { if (!f) return; pk.insertAdjacentHTML("beforeend", '<p class="loading"><span class="spin"></span> Optimising and uploading…</p>'); try { const u = await uploadSiteMedia($("#pkfold", pk).value, f); ok("Image uploaded"); fin({ url: u.url, path: u.path }); } catch (e) { fail(e); up(); } };
      $("#pkf", pk).onchange = e => go(e.target.files[0]);
      const d = $(".drop", pk); d.ondragover = e => { e.preventDefault(); d.classList.add("over"); }; d.ondragleave = () => d.classList.remove("over"); d.ondrop = e => { e.preventDefault(); go(e.dataTransfer.files[0]); };
    }
    async function lib() {
      pk.innerHTML = loadingHTML;
      try { const { data } = await run(sb.from("media_assets").select("*").eq("bucket", BUCKET_SITE).order("created_at", { ascending: false }).limit(60));
        pk.innerHTML = data.length ? `<div class="imgs">${data.map(a => `<button class="img" data-u="${esc(a.public_url)}" data-p="${esc(a.storage_path)}" style="text-align:left"><img src="${esc(a.public_url)}" alt="${esc(a.alt_text || a.filename || "")}"><small class="hint">${esc(a.folder)}</small></button>`).join("")}</div>` : '<p class="empty">The library is empty. Upload an image first.</p>';
        $$("[data-u]", pk).forEach(b => b.onclick = () => fin({ url: b.dataset.u, path: b.dataset.p }));
      } catch (e) { pk.innerHTML = `<p class="empty">${esc(e.message)}</p>`; } }
    $("[data-t=up]", m.el).onclick = up; $("[data-t=lib]", m.el).onclick = lib; up();
  });
}
const Pages = {};
