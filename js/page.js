/* Generic CMS page: page.html?slug=my-page shows a published page from the admin dashboard. */
onStoreReady(() => {
  const slug = (new URLSearchParams(location.search).get("slug") || "").toLowerCase();
  const pg = (window.CMS_PAGES || []).find(p => p.slug === slug);
  if (!pg) { $("#cms-body").hidden = true; $("#pg-missing").hidden = false; document.title = "Page not found | VORIX"; return; }
  document.title = pg.title + " | VORIX";
  $("#pg-title").textContent = pg.title;
  $("#cms-body").innerHTML = vxSanitize(pg.body_html);
  const m = document.querySelector('meta[name="description"]'); if (m && pg.meta_description) m.content = pg.meta_description;
});
