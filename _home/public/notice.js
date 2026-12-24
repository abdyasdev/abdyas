// Privacy notice at the bottom of the home and privacy pages until the reader clicks OK, once per
// browser. The blog has the same one (blog/src/components/PrivacyNotice.jsx): change both together.

const KEY = "privacy-notice-ok";

function accepted() {
  try {
    return Boolean(localStorage.getItem(KEY));
  } catch {
    return true; // storage blocked: the OK could not be kept, so do not ask on every page
  }
}

function showNotice() {
  const wrap = document.createElement("div");
  wrap.className = "pn-wrap";
  wrap.innerHTML = `<div class="pn" role="region" aria-label="Privacy notice">
    <p>By continuing to use this site, you agree to my <a href="/privacy">Privacy Policy</a>.</p>
    <button type="button">OK</button>
  </div>`;
  wrap.querySelector("a").addEventListener("click", (e) => {
    const footerLink = document.getElementById("privacyLink"); // home page: opens the popup (app.js)
    if (!footerLink || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    footerLink.click();
  });
  wrap.querySelector("button").addEventListener("click", () => {
    wrap.remove();
    localStorage.setItem(KEY, "1");
  });
  document.body.append(wrap);
}

if (!accepted()) showNotice();
