/* VORIX admin: sign-in guard, sidebar and router. */
"use strict";
const NAV = [["dashboard", "Overview", "M3 12l9-8 9 8M5 10v10h14V10"], ["products", "Products", "M20 7l-8-4-8 4v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10"], ["discounts", "Discounts", "M19 5L5 19M7.5 6a1.5 1.5 0 1 0 0-.01M16.5 18a1.5 1.5 0 1 0 0-.01"], ["categories", "Categories", "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"],
  ["media", "Media", "M4 5h16v14H4zM8 10a1.5 1.5 0 1 0 0-.01M4 17l5-5 4 4 3-3 4 4"], ["homepage", "Homepage", "M4 5h16v6H4zM4 15h7v4H4zM14 15h6v4h-6z"], ["pages", "Pages", "M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6"],
  ["orders", "Orders", "M6 7h14l-1.5 9h-11zM6 7L5 3H2M9 20a1 1 0 1 0 0-.01M17 20a1 1 0 1 0 0-.01"], ["customers", "Customers", "M16 19v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1M10 11a3.5 3.5 0 1 0 0-.01M20 19v-1a3 3 0 0 0-2-2.8"], ["settings", "Settings", "M12 15a3 3 0 1 0 0-.01M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.3 1a7 7 0 0 0-2-1.2L14 3h-4l-.6 2.7a7 7 0 0 0-2 1.2l-2.3-1-2 3.4 2 1.5a7 7 0 0 0 0 2.4l-2 1.5 2 3.4 2.3-1a7 7 0 0 0 2 1.2L10 21h4l.6-2.7a7 7 0 0 0 2-1.2l2.3 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z"]];
const Router = {
  async render() {
    const [name = "dashboard", ...params] = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean), page = Pages[name] ? name : "dashboard", root = $("#view");
    $$("#nav a").forEach(a => a.classList.toggle("on", a.dataset.r === page));
    $("#ttl").textContent = (NAV.find(n => n[0] === page) || [])[1] || "Dashboard"; $("#app").classList.remove("open");
    root.innerHTML = loadingHTML; window.scrollTo(0, 0);
    try { await Pages[page](root, params); } catch (e) { console.error(e); root.innerHTML = `<div class="card"><h2>Something went wrong</h2><p>${esc(e.message)}</p><p class="hint" style="margin-top:.6rem">If this mentions a missing table or permission, make sure supabase/setup.sql has been run and your account is an administrator.</p></div>`; }
  }
};
(async function init() {
  const gone = r => location.replace("login.html" + (r ? "?reason=" + r : ""));
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return gone();
  const { data: { session } } = await sb.auth.getSession(); if (!session) return gone();
  const { data: adm } = await sb.from("admin_profiles").select("user_id").eq("user_id", session.user.id).maybeSingle();
  if (!adm) { await sb.auth.signOut(); return gone("unauthorized"); }
  sb.auth.onAuthStateChange(ev => { if (ev === "SIGNED_OUT") gone("expired"); });
  $("#nav").innerHTML = NAV.map(([k, l, d]) => `<a class="nav" href="#/${k}" data-r="${k}"><svg viewBox="0 0 24 24"><path d="${d}"/></svg><span class="lbl">${l}</span></a>`).join("");
  $("#who").textContent = session.user.email; $("#boot").hidden = true; $("#app").hidden = false;
  const app = $("#app"); if (localStorage.getItem("vx_side") === "1") app.classList.add("collapsed");
  $("#tog").onclick = () => { if (matchMedia("(max-width:900px)").matches) app.classList.toggle("open"); else { app.classList.toggle("collapsed"); localStorage.setItem("vx_side", app.classList.contains("collapsed") ? "1" : "0"); } };
  $("#logout").onclick = async e => { e.preventDefault(); await sb.auth.signOut(); gone(); };
  addEventListener("hashchange", Router.render); Router.render();
})();
