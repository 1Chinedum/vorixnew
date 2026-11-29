/* VORIX HTML sanitizer: used by the admin rich-text editor (before saving) and by the website (before showing CMS content).
   Keeps a short whitelist of formatting tags; removes scripts, event handlers, styles and unsafe links. */
(function () {
  "use strict";
  const TAGS = new Set(["P","BR","H2","H3","H4","STRONG","B","EM","I","U","S","UL","OL","LI","A","BLOCKQUOTE","IMG","HR","SPAN","DIV","FIGURE","FIGCAPTION"]);
  const safeUrl = (u, img) => {
    u = String(u || "").trim();
    if (!u || /[\s\u0000-\u001f]/.test(u.replace(/%20/g, ""))) return null;
    if (img) return /^(https:\/\/|assets\/)/i.test(u) ? u : null;
    return /^(https?:\/\/|mailto:|tel:|#|[a-z0-9_\-./?=&%]+$)/i.test(u) && !/^javascript:/i.test(u) ? u : null;
  };
  function walk(node) {
    [...node.childNodes].forEach(ch => {
      if (ch.nodeType === 3) return;
      if (ch.nodeType !== 1) { ch.remove(); return; }
      if (!TAGS.has(ch.tagName)) {
        if (/^(SCRIPT|STYLE|IFRAME|OBJECT|EMBED|FORM|INPUT|BUTTON|TEXTAREA|SELECT|LINK|META|SVG|MATH)$/.test(ch.tagName)) { ch.remove(); return; }
        walk(ch); while (ch.firstChild) node.insertBefore(ch.firstChild, ch); ch.remove(); return;   // unknown tag: keep its text, drop the tag
      }
      const keep = {};
      if (ch.tagName === "A") { const h = safeUrl(ch.getAttribute("href")); if (h) keep.href = h; if (/^https?:/i.test(h || "")) { keep.target = "_blank"; keep.rel = "noopener noreferrer"; } }
      if (ch.tagName === "IMG") { const s = safeUrl(ch.getAttribute("src"), true); if (!s) { ch.remove(); return; } keep.src = s; keep.alt = (ch.getAttribute("alt") || "").slice(0, 200); keep.loading = "lazy"; }
      if (ch.tagName !== "IMG" && ["left","center","right"].includes(ch.style && ch.style.textAlign)) keep["data-align"] = ch.style.textAlign;
      [...ch.attributes].forEach(a => ch.removeAttribute(a.name));
      Object.keys(keep).forEach(k => ch.setAttribute(k, keep[k]));
      walk(ch);
    });
  }
  window.vxSanitize = function (html) {
    const doc = new DOMParser().parseFromString("<body>" + String(html || "") + "</body>", "text/html");
    walk(doc.body);
    return doc.body.innerHTML;
  };
})();
