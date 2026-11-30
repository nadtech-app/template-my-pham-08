// Usage: node scripts/clone-site.mjs
// Crawls flawless-skin.mrweb.vn, stores each page as full HTML in src/data/pages/*.json, mirrors same-origin
// CSS/JS/fonts into public/, converts every image to WebP q80, swaps known libraries/fonts to pinned CDN builds
// and replaces the original contact details with NAD's.
import { mkdir, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ORIGIN = "https://flawless-skin.mrweb.vn";
const HOST = "flawless-skin.mrweb.vn";
const PAGES = "src/data/pages";
const MAX = { product: 10, post: 10 };
const SKIP = /^\/(cart|checkout|my-account|wishlist|wp-admin|wp-login|wp-json|feed|comments\/feed)|\/feed\/$|\/(cart|checkout)-\d+\//;
const ALT = "https://enzian.la-studioweb.com"; // theme demo host some post/product images still point to
const UA = { "User-Agent": "Mozilla/5.0" };

// Library files that exist on public CDNs (versions pinned from the original ?ver=).
const CDN = {
  "/wp-includes/js/jquery/jquery.min.js": "https://code.jquery.com/jquery-3.7.1.min.js",
  "/wp-includes/js/jquery/jquery-migrate.min.js": "https://code.jquery.com/jquery-migrate-3.4.1.min.js",
  "/wp-includes/js/jquery/ui/core.min.js": "https://cdnjs.cloudflare.com/ajax/libs/jqueryui/1.13.3/jquery-ui.min.js",
  "/wp-includes/js/underscore.min.js": "https://cdnjs.cloudflare.com/ajax/libs/underscore.js/1.13.7/underscore-min.js",
  "/wp-includes/js/hoverIntent.min.js": "https://cdnjs.cloudflare.com/ajax/libs/jquery.hoverintent/1.10.2/jquery.hoverIntent.min.js",
  "/wp-content/plugins/woocommerce/assets/js/js-cookie/js.cookie.min.js": "https://cdnjs.cloudflare.com/ajax/libs/js-cookie/2.1.4/js.cookie.min.js",
  "/wp-content/plugins/woocommerce/assets/js/jquery-blockui/jquery.blockUI.min.js": "https://cdnjs.cloudflare.com/ajax/libs/jquery.blockUI/2.70/jquery.blockUI.min.js",
  "/wp-content/plugins/elementor/assets/lib/swiper/v8/css/swiper.min.css": "https://cdnjs.cloudflare.com/ajax/libs/Swiper/8.4.5/swiper-bundle.min.css",
  "/wp-content/plugins/lastudio-element-kit/includes/extensions/elementor/assets/css/simple-line-icons.css": "https://cdnjs.cloudflare.com/ajax/libs/simple-line-icons/2.5.5/css/simple-line-icons.min.css",
  "/wp-content/plugins/elementor/assets/lib/font-awesome/css/all.min.css": "https://cdnjs.cloudflare.com/ajax/libs/font-awesome/5.15.4/css/all.min.css",
  "/wp-content/plugins/woocommerce/assets/fonts/Inter-VariableFont_slnt,wght.woff2": "https://cdn.jsdelivr.net/npm/@fontsource-variable/inter@5.1.0/files/inter-latin-wght-normal.woff2",
  "/wp-content/plugins/woocommerce/assets/fonts/cardo_normal_400.woff2": "https://cdn.jsdelivr.net/npm/@fontsource/cardo@5.1.0/files/cardo-latin-400-normal.woff2",
};

const CONTACT = [
  [/tel:\+?0?981\.?427\.?229/g, "tel:0859571638"],
  [/0981[ .]?427[ .]?229/g, "0859.571.638"],
  [/hello@mrweb\.vn/g, "nad.duyna@gmail.com"],
  [/https?:\/\/(www\.)?facebook\.com\/mrweb[^"'\s<]*/g, "https://www.facebook.com/Saccapabha"],
  [/https?:\/\/(www\.)?instagram\.com\/mrweb[^"'\s<]*/g, "https://zalo.me/0859571638"],
  [/https?:\/\/(mrweb\.vn|la-studioweb\.com)\/?/g, "https://nadtech.app/"],
  [/<div class="mrweb-footer-media">[\s\S]*?<\/div>/g,
    '<div class="mrweb-footer-media">© Bản quyền thuộc về NAD Technologies<div class="nad-credit" style="margin-top:6px;opacity:.8">Design &amp; development by NAD</div></div>'],
  [/>([^<>]*?)MrWeb([^<>]*)</g, ">$1NAD$2<"],
  [/<!-- Optimized with LaStudio[^>]*-->/g, ""],
];

const IMG = /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i;
const assetDone = new Map(); // local path -> promise
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function get(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: UA });
      if (r.ok) return r;
      if (r.status === 404) return null;
    } catch {}
  }
  return null;
}

// Mirror one same-origin asset into public/; returns the local URL to reference.
function localUrl(p) {
  if (CDN[p]) return CDN[p];
  if (IMG.test(p) && !/\/fonts?\//.test(p)) return p.replace(IMG, ".webp");
  return p;
}
function mirror(p, force) {
  if ((CDN[p] && !force) || assetDone.has(p)) return assetDone.get(p);
  const job = (async () => {
    const r = (await get(ORIGIN + encodeURI(decodeURI(p)))) ?? (await get(ALT + encodeURI(decodeURI(p))));
    if (!r) return console.warn("missing", p);
    const buf = Buffer.from(await r.arrayBuffer());
    const out = path.join("public", decodeURI(force ? p : localUrl(p)));
    await mkdir(path.dirname(out), { recursive: true });
    if (IMG.test(p) && !/\/fonts?\//.test(p)) {
      try { await sharp(buf, { density: 150, animated: true }).webp({ quality: 80 }).toFile(out); }
      catch (e) { console.warn("img fail", p, e.message); }
    } else if (/\.css$/.test(p)) await writeFile(out, await rewrite(buf.toString("utf8"), p));
    else await writeFile(out, buf);
  })();
  assetDone.set(p, job);
  return job;
}

// Rewrite every same-origin asset reference in text (HTML, CSS, JSON-escaped blobs). `base` resolves CSS relative urls.
const REF = new RegExp(`(?:(?:https?:)?\\\\?/\\\\?/${esc(HOST)})?((?:\\\\?/)(?:wp-content|wp-includes|mrweb-brand)(?:\\\\?/[^"'\\s)<>,?\\\\]*|\\\\/[^"'\\s)<>,?]*)+)(\\?[^"'\\s)<>\\\\]*)?`, "g");
async function rewrite(text, base) {
  const jobs = [];
  for (const k of Object.keys(CDN)) if (k.includes(",")) text = text.split(k).join(CDN[k]); // REF stops at commas
  if (base) {
    text = text.replace(/url\(\s*(['"]?)(?!data:|https?:|\/\/|#)([^'")]+)\1\s*\)/g, (_, q, u) => {
      const abs = new URL(u, ORIGIN + base);
      return `url(${q}${abs.pathname}${q})`;
    });
  }
  text = text.replace(REF, (m, p) => {
    const escaped = p.includes("\\/");
    const clean = p.replace(/\\\//g, "/");
    if (!/\.[a-z0-9]{2,5}$/i.test(clean)) return m; // directory refs (e.g. elementor assets base) stay as path
    jobs.push(mirror(clean));
    let out = localUrl(clean);
    return escaped ? out.replace(/\//g, "\\/") : out;
  });
  await Promise.all(jobs);
  return text;
}

// ---- crawl ----
const pages = new Map(); // path -> html
const count = { product: 0, post: 0 };
const queue = ["/"];
const seen = new Set();
while (queue.length) {
  const batch = queue.splice(0, 6).filter((p) => !seen.has(p) && seen.add(p));
  await Promise.all(batch.map(async (p) => {
    const r = await get(ORIGIN + p);
    if (!r || !r.headers.get("content-type")?.includes("html")) return;
    const html = await r.text();
    const body = html.match(/<body[^>]*class="([^"]*)"/)?.[1] ?? "";
    const kind = /single-product/.test(body) ? "product" : /single-post/.test(body) ? "post" : null;
    if (kind && count[kind]++ >= MAX[kind]) return;
    pages.set(p, html);
    for (const [, h] of html.matchAll(/<a[^>]+href=["']([^"'#]+)/g)) {
      let u;
      try { u = new URL(h.replace(/&amp;/g, "&"), ORIGIN + p); } catch { continue; }
      if (u.host !== HOST || u.search || /\.[a-z0-9]{2,5}$/i.test(u.pathname) || SKIP.test(u.pathname)) continue;
      if (!seen.has(u.pathname)) queue.push(u.pathname);
    }
  }));
}
console.log("pages", pages.size, count);

// ---- write ----
await rm(PAGES, { recursive: true, force: true });
await mkdir(PAGES, { recursive: true });
const kept = new Set(pages.keys());
for (const [p, raw] of pages) {
  let html = raw.replace(new RegExp(`https?:(\\\\?/){2}${esc(HOST)}(?=[\\\\/"'\\s?#])`, "g"), "");
  html = await rewrite(html.split(ALT + "/wp-content/").join("/wp-content/"));
  for (const [re, to] of CONTACT) html = html.replace(re, to);
  // Internal links to pages we did not clone (products/posts over the cap, cart, account) go nowhere.
  html = html.replace(/href="(\/[^"#?]*)(\?[^"]*)?"/g, (m, u, q) =>
    /\.[a-z0-9]{2,5}$/i.test(u) || (kept.has(u) && !q) ? m : 'href="#"');
  html = html.replace("</body>", '<script src="/demo-form.js" defer></script></body>');
  const title = html.match(/<title>([^<]*)/)?.[1] ?? "";
  const name = p === "/" ? "index" : p.replace(/^\/|\/$/g, "").split("/").join("__");
  await writeFile(path.join(PAGES, `${decodeURIComponent(name)}.json`), JSON.stringify({ path: p, title, html }));
}
// Loaded at runtime by Elementor's webpack/asset loader, so never referenced in the HTML (found via a headless 404 pass).
for (const p of [
  "/wp-content/plugins/elementor/assets/js/text-editor.c084ef86600b6f11690d.bundle.min.js",
  "/wp-content/plugins/elementor/assets/js/lightbox.f3fa607b705962362647.bundle.min.js",
  "/wp-content/plugins/elementor/assets/css/conditionals/dialog.min.css",
  "/wp-content/plugins/elementor/assets/lib/swiper/v8/css/swiper.min.css",
  "/wp-content/uploads/elementor/css/custom-lightbox.min.css",
  "/wp-content/plugins/elementor/assets/lib/dialog/dialog.min.js",
]) assetDone.delete(p), mirror(p, true);
await Promise.all(assetDone.values());
console.log("assets", assetDone.size);
