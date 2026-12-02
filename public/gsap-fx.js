/* gsap-fx.js — site-wide motion: directional scroll reveal, split-text headings, clip-path image wipes, parallax, counters, hover, click ripple, progress bar.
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
    .then(function () {
      return Promise.all([
        window.ScrollTrigger ? null : load("ScrollTrigger.min.js"),
        // SplitText is optional: headings fall back to block motion without it.
        window.SplitText ? null : load("SplitText.min.js").catch(function () {})
      ]);
    })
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
    var gsap = window.gsap, ST = window.ScrollTrigger, Split = window.SplitText;
    gsap.registerPlugin(ST);
    if (Split) gsap.registerPlugin(Split);
    var seq = 0; // rotates effect variants so neighbouring blocks never move the same way
    var P = { transformPerspective: 1100 };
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
        var m = motion(el);
        el._fx = m;
        gsap.set(el, m.from);
        el.dataset.fxPending = "1";
      });
      ST.batch("[data-fx-pending]", {
        start: "clamp(top 88%)",
        once: true,
        onEnter: function (batch) {
          batch.forEach(function (el, i) {
            delete el.dataset.fxPending;
            var m = el._fx;
            if (!m) return;
            el._fx = null;
            if (m.split != null) return splitIn(el, m.split, i * 0.12);
            gsap.to(el, Object.assign({ delay: i * 0.1, overwrite: true, clearProps: "transform,clipPath,filter" }, m.to));
          });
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
        c.addEventListener("mouseenter", function () { gsap.to(c, { y: -6, duration: 0.35, ease: "power2.out", overwrite: "auto" }); });
        c.addEventListener("mouseleave", function () { gsap.to(c, { y: 0, duration: 0.45, ease: "power2.out", overwrite: "auto" }); });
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

    // Picks an entrance by element kind and where it sits: left column flies in from the left,
    // right column from the right, centred blocks rise / flip / drop / scale in rotation.
    function motion(el) {
      var r = el.getBoundingClientRect(), cx = (r.left + r.width / 2) / window.innerWidth;
      var side = cx < 0.42 ? -1 : cx > 0.58 ? 1 : 0, k = seq++, tag = el.tagName;

      if (tag === "IMG") {
        var wipes = [["inset(0% 100% 0% 0%)", "inset(0% 0% 0% 0%)"], ["inset(0% 0% 0% 100%)", "inset(0% 0% 0% 0%)"],
          ["inset(100% 0% 0% 0%)", "inset(0% 0% 0% 0%)"], ["circle(0% at 50% 50%)", "circle(75% at 50% 50%)"],
          ["polygon(50% 0%, 50% 0%, 50% 100%, 50% 100%)", "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)"]];
        var w = side < 0 ? wipes[0] : side > 0 ? wipes[1] : wipes[2 + k % 3];
        return { from: { clipPath: w[0], scale: 1.3, autoAlpha: 1 }, to: { clipPath: w[1], scale: 1, duration: 1.4, ease: "expo.inOut" } };
      }

      if (Split && (tag === "H1" || tag === "H2") && el.textContent.trim().length < 140) {
        return { from: { autoAlpha: 0 }, split: k % 3 };
      }

      var text = /^(H[1-6]|P|LI)$/.test(tag), from;
      if (text) {
        from = side < 0 ? { x: -90, skewX: 12 } : side > 0 ? { x: 90, skewX: -12 }
          : [{ y: 60, rotationX: -70 }, { y: 30, filter: "blur(12px)", scale: 1.06 }, { x: k % 2 ? 60 : -60, rotation: k % 2 ? 3 : -3 }][k % 3];
        return { from: Object.assign({ autoAlpha: 0 }, P, from),
          to: { autoAlpha: 1, x: 0, y: 0, skewX: 0, rotation: 0, rotationX: 0, scale: 1, filter: "blur(0px)", duration: 1, ease: "power4.out" } };
      }

      // Cards, products, services, articles.
      from = side < 0 ? { x: -140, rotationY: 40, transformOrigin: "left center" }
        : side > 0 ? { x: 140, rotationY: -40, transformOrigin: "right center" }
        : [{ y: 140, rotationX: -50, transformOrigin: "center bottom" }, { scale: 0.55, rotation: k % 2 ? 9 : -9 },
           { y: -90, rotationX: 45, transformOrigin: "center top" }, { y: 80, x: k % 2 ? 80 : -80, rotation: k % 2 ? -6 : 6 }][k % 4];
      return { from: Object.assign({ autoAlpha: 0 }, P, from),
        to: { autoAlpha: 1, x: 0, y: 0, rotation: 0, rotationX: 0, rotationY: 0, scale: 1, duration: 1.2, ease: k % 2 ? "expo.out" : "back.out(1.4)" } };
    }

    // Headings break into characters / words; three choreographies rotate so no two headings in a row match.
    function splitIn(el, v, delay) {
      gsap.set(el, { autoAlpha: 1 });
      var s = new Split(el, v === 2 ? { type: "words", mask: "words" } : { type: "words,chars" });
      var done = function () { s.revert(); gsap.set(el, { clearProps: "opacity,visibility" }); };
      if (v === 0) {
        gsap.from(s.chars, { yPercent: 120, rotationX: -100, autoAlpha: 0, transformPerspective: 600, transformOrigin: "50% 100%",
          duration: 1, ease: "back.out(2)", delay: delay, stagger: { amount: 0.6 }, onComplete: done });
      } else if (v === 1) {
        gsap.from(s.chars, { x: function () { return gsap.utils.random(-260, 260); }, y: function () { return gsap.utils.random(-160, 160); },
          rotation: function () { return gsap.utils.random(-120, 120); }, scale: 0, autoAlpha: 0,
          duration: 1.3, ease: "expo.out", delay: delay, stagger: { amount: 0.5, from: "random" }, onComplete: done });
      } else {
        gsap.from(s.words, { yPercent: function (i) { return i % 2 ? -110 : 110; }, rotation: function (i) { return i % 2 ? -8 : 8; },
          duration: 1.1, ease: "power4.out", delay: delay, stagger: 0.07, onComplete: done });
      }
    }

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
