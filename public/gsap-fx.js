/* gsap-fx.js — site-wide motion: scroll reveal, parallax, counters, hover, click ripple, progress bar.
   GSAP is loaded from CDN; this file only holds the site's own effect code. */
(function () {
  if (window.__gsapFx) return;
  window.__gsapFx = true;

  var CDN = "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.13.0/";
  // Don't fight sliders, fixed chrome or other animation libraries.
  var SKIP = "header,nav,.swiper,.slick-slider,.owl-carousel,.splide,[class*='slider'],[class*='marquee'],[data-aos],.wow,.animated,[aria-hidden='true'],[data-fx-skip]";
  var REVEAL = "main h1,main h2,main h3,section h1,section h2,section h3,section p,section li,section img,section .card,section article,article,footer h3,footer h4,footer li,[class*='card'],[class*='item'] img,[class*='product'] img,[class*='service'],[class*='feature']";
  var BUTTONS = "button,.btn,.button,[class*='btn'],a[class*='button'],input[type='submit']";

  function load(src) {
    return new Promise(function (ok, fail) {
      var s = document.createElement("script");
      s.src = CDN + src;
      s.onload = ok;
      s.onerror = fail;
      document.head.appendChild(s);
    });
  }

  var ready = window.gsap ? Promise.resolve() : load("gsap.min.js");
  ready
    .then(function () { return window.ScrollTrigger ? null : load("ScrollTrigger.min.js"); })
    .then(start)
    .catch(function () { /* CDN blocked: page stays fully usable without motion */ });

  function css() {
    var st = document.createElement("style");
    st.textContent =
      "#fx-progress{position:fixed;top:0;left:0;height:3px;width:100%;z-index:99999;pointer-events:none;transform-origin:0 50%;transform:scaleX(0);background:linear-gradient(90deg,currentColor,#e8b4a0);color:var(--primary,#c08a6d)}" +
      ".fx-img-wrap{overflow:hidden}" +
      ".fx-ripple{position:absolute;border-radius:50%;background:rgba(255,255,255,.45);pointer-events:none;transform:translate(-50%,-50%) scale(0)}" +
      "[class*='card'],[class*='product'],[class*='service'],article{transition:box-shadow .35s ease}" +
      "[class*='card']:hover,[class*='product']:hover,article:hover{box-shadow:0 14px 34px rgba(0,0,0,.12)}" +
      "a:not([class]){transition:color .25s ease}";
    document.head.appendChild(st);
  }

  function ok(el) { return !el.closest(SKIP) && !el.dataset.fx; }

  function start() {
    var gsap = window.gsap, ST = window.ScrollTrigger;
    gsap.registerPlugin(ST);
    css();

    var bar = document.createElement("div");
    bar.id = "fx-progress";
    document.body.appendChild(bar);
    gsap.to(bar, { scaleX: 1, ease: "none", scrollTrigger: { start: 0, end: "max", scrub: 0.3 } });

    var mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", function () {
      scan();
      var t;
      // Picks up content added later (client navigation, injected HTML).
      var mo = new MutationObserver(function () { clearTimeout(t); t = setTimeout(scan, 250); });
      mo.observe(document.body, { childList: true, subtree: true });
      window.addEventListener("load", function () { ST.refresh(); });
      return function () { mo.disconnect(); };
    });

    function scan() {
      var vh = window.innerHeight;
      // Gentle parallax on large images (kept out of the reveal so transforms don't clash).
      document.querySelectorAll("section img").forEach(function (img) {
        if (img.dataset.fxPar || img.dataset.fx || !ok2(img) || img.offsetHeight < 320) return;
        img.dataset.fxPar = img.dataset.fx = "1";
        gsap.fromTo(img, { yPercent: -6 }, { yPercent: 6, ease: "none", scrollTrigger: { trigger: img, start: "top bottom", end: "bottom top", scrub: true } });
      });
      var els = Array.prototype.filter.call(document.querySelectorAll(REVEAL), ok);
      els.forEach(function (el) {
        el.dataset.fx = "1";
        if (el.parentElement && el.parentElement.closest("[data-fx-pending]")) return; // parent already animates
        if (el.getBoundingClientRect().top < vh * 0.9) return; // already on screen: no flash
        var img = el.tagName === "IMG";
        gsap.set(el, img ? { autoAlpha: 0, scale: 1.08 } : { autoAlpha: 0, y: 40 });
        el.dataset.fxPending = "1";
      });
      ST.batch("[data-fx-pending]", {
        start: "clamp(top 88%)",
        once: true,
        onEnter: function (batch) {
          batch.forEach(function (el) { delete el.dataset.fxPending; });
          gsap.to(batch, { autoAlpha: 1, y: 0, scale: 1, duration: 0.9, ease: "power3.out", stagger: 0.08, overwrite: true, clearProps: "transform" });
        }
      });

      // Count-up numbers like "500+", "1.200", "98%".
      document.querySelectorAll("h2,h3,h4,strong,span,b,[class*='number'],[class*='count']").forEach(function (el) {
        if (el.dataset.fxNum || el.children.length || !ok2(el)) return;
        var m = el.textContent.trim().match(/^(\d{1,3}(?:[.,]\d{3})*|\d+)(\+|%|k|K)?$/);
        if (!m) return;
        el.dataset.fxNum = "1";
        var sep = m[1].indexOf(".") > -1 ? "." : m[1].indexOf(",") > -1 ? "," : "";
        var end = parseInt(m[1].replace(/[.,]/g, ""), 10), o = { v: 0 }, suf = m[2] || "";
        if (end < 5) return;
        ST.create({ trigger: el, start: "clamp(top 90%)", once: true, onEnter: function () {
          gsap.to(o, { v: end, duration: 1.6, ease: "power2.out", onUpdate: function () {
            var n = String(Math.round(o.v));
            el.textContent = (sep ? n.replace(/\B(?=(\d{3})+(?!\d))/g, sep) : n) + suf;
          } });
        } });
      });

      // Hover: image zoom inside its frame, magnetic buttons, card lift.
      document.querySelectorAll("a img,[class*='card'] img,[class*='product'] img,[class*='item'] img").forEach(function (img) {
        if (img.dataset.fxHover || img.closest(".swiper,.slick-slider,.owl-carousel")) return;
        img.dataset.fxHover = "1";
        var p = img.parentElement;
        if (p && p.tagName !== "BODY") p.classList.add("fx-img-wrap");
        var host = img.closest("a,[class*='card'],[class*='product'],[class*='item']") || img;
        host.addEventListener("mouseenter", function () { gsap.to(img, { scale: 1.07, duration: 0.6, ease: "power2.out" }); });
        host.addEventListener("mouseleave", function () { gsap.to(img, { scale: 1, duration: 0.6, ease: "power2.out" }); });
      });

      document.querySelectorAll("[class*='card'],[class*='service'],article").forEach(function (c) {
        if (c.dataset.fxLift || !ok2(c)) return;
        c.dataset.fxLift = "1";
        c.addEventListener("mouseenter", function () { gsap.to(c, { y: -6, duration: 0.35, ease: "power2.out" }); });
        c.addEventListener("mouseleave", function () { gsap.to(c, { y: 0, duration: 0.45, ease: "power2.out" }); });
      });

      if (window.matchMedia("(hover: hover)").matches) {
        document.querySelectorAll(BUTTONS).forEach(function (b) {
          if (b.dataset.fxMag) return;
          b.dataset.fxMag = "1";
          var xTo = gsap.quickTo(b, "x", { duration: 0.4, ease: "power3.out" });
          var yTo = gsap.quickTo(b, "y", { duration: 0.4, ease: "power3.out" });
          b.addEventListener("mousemove", function (e) {
            var r = b.getBoundingClientRect();
            xTo((e.clientX - r.left - r.width / 2) * 0.25);
            yTo((e.clientY - r.top - r.height / 2) * 0.35);
          });
          b.addEventListener("mouseleave", function () { xTo(0); yTo(0); });
        });
      }
    }

    function ok2(el) { return !el.closest(SKIP); }

    // Click: press feedback + ripple on any button-like element.
    document.addEventListener("pointerdown", function (e) {
      var b = e.target.closest && e.target.closest(BUTTONS);
      if (!b || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      gsap.fromTo(b, { scale: 0.95 }, { scale: 1, duration: 0.4, ease: "back.out(3)" });
      if (getComputedStyle(b).position === "static") b.style.position = "relative";
      if (getComputedStyle(b).overflow === "visible") b.style.overflow = "hidden";
      var r = b.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.2;
      var rip = document.createElement("span");
      rip.className = "fx-ripple";
      rip.style.cssText = "width:" + d + "px;height:" + d + "px;left:" + (e.clientX - r.left) + "px;top:" + (e.clientY - r.top) + "px";
      b.appendChild(rip);
      gsap.to(rip, { scale: 1, autoAlpha: 0, duration: 0.7, ease: "power2.out", onComplete: function () { rip.remove(); } });
    });
  }
})();
