// Demo only: contact forms have no backend. Intercept submit on window (capture) so it runs before
// React/jQuery/CF7/native submission, then show a fake "sent" popup.
(function () {
  if (window.__demoForm) return;
  window.__demoForm = true;

  var SKIP = /search|cart|checkout|login|register|recover|\/_ext\//i;
  var CONTACT = /contact|lien-he|mailto:|wpcf7|comments|newsletter|subscribe|dang-ky|booking|dat-lich/i;

  function isContactForm(f) {
    if (f.matches("[data-demo], .local-form, [role=search]")) return false;
    if (f.querySelector("input[type=password], input[type=search]")) return false;
    var sig = (f.getAttribute("action") || "") + " " + f.className + " " + f.id;
    if (SKIP.test(sig) || /\/account\/?$/.test(f.getAttribute("action") || "")) return false;
    return CONTACT.test(sig) || !!f.querySelector("textarea, input[type=email], input[type=tel]");
  }

  function popup() {
    var vi = /^vi/i.test(document.documentElement.lang || "vi");
    var o = document.createElement("div");
    o.setAttribute("role", "dialog");
    o.setAttribute("aria-modal", "true");
    o.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.45)";
    o.innerHTML =
      '<div style="box-sizing:border-box;width:100%;max-width:360px;padding:28px 24px;border-radius:12px;background:#fff;color:#111;text-align:center;font:15px/1.5 system-ui,-apple-system,sans-serif;box-shadow:0 20px 50px rgba(0,0,0,.25)">' +
      '<div aria-hidden="true" style="width:48px;height:48px;margin:0 auto 12px;border-radius:50%;background:#16a34a;color:#fff;font-size:26px;line-height:48px">&#10003;</div>' +
      '<p style="margin:0 0 6px;font-size:18px;font-weight:700">' + (vi ? "Đã gửi thành công!" : "Sent successfully!") + "</p>" +
      '<p style="margin:0 0 18px;color:#555">' + (vi ? "Cảm ơn bạn, chúng tôi sẽ liên hệ lại sớm nhất." : "Thank you, we will get back to you soon.") + "</p>" +
      '<button type="button" style="min-width:120px;padding:10px 20px;border:0;border-radius:8px;background:#111;color:#fff;font:600 15px system-ui,sans-serif;cursor:pointer">OK</button></div>';
    function close() { o.remove(); document.removeEventListener("keydown", esc); }
    function esc(e) { if (e.key === "Escape") close(); }
    o.addEventListener("click", function (e) { if (e.target === o || e.target.tagName === "BUTTON") close(); });
    document.addEventListener("keydown", esc);
    document.body.appendChild(o);
    o.querySelector("button").focus();
  }

  window.addEventListener("submit", function (e) {
    var f = e.target;
    if (!(f instanceof HTMLFormElement) || !isContactForm(f)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    f.reset();
    popup();
  }, true);
})();
