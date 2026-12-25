// Home page: email reveal and contact form.
// Both server calls need a Cloudflare Turnstile token, so bots that only read HTML get nothing.
import { $, api, createStore, showError, withBusy } from "./lib/ui.js";

// --- constants ---
const SITE_KEY = document.querySelector('meta[name="turnstile-sitekey"]').content;

// --- state ---
// email: "" until a human asked for it; copied: briefly true after a copy.
const store = createStore({ email: "", copied: false, sent: false });

// --- helpers ---
function whenTurnstile() {
  return new Promise((resolve) => {
    const check = () => (window.turnstile ? resolve(window.turnstile) : setTimeout(check, 100));
    check();
  });
}

/** A fresh, single-use Turnstile token from the widget in `el` (a challenge shows only when needed). */
async function humanToken(el) {
  const ts = await whenTurnstile();
  return new Promise((resolve, reject) => {
    if (el.dataset.widget) ts.remove(el.dataset.widget);
    el.dataset.widget = ts.render(el, {
      sitekey: SITE_KEY,
      appearance: "interaction-only",
      callback: resolve,
      "error-callback": () => reject(new Error("Couldn't verify you're human. Please retry.")),
    });
  });
}

function emailLabel({ email, copied }) {
  if (!email) return "Show email";
  return copied ? "Copied" : email;
}

// --- render ---
function render(state) {
  const btn = $("showEmail");
  btn.textContent = emailLabel(state);
  btn.setAttribute("aria-label", state.email ? "Copy email address" : "Show email address");
  if (state.copied) btn.dataset.state = "copied";
  else delete btn.dataset.state;

  $("msg").hidden = state.sent;
  $("done").hidden = !state.sent;
  $("contact-h").hidden = $("contactLead").hidden = state.sent; // once sent, only the thank-you shows
}

/** Opens a popup; app.css needs the room kept for the scrollbar, so the page doesn't move
    (clientWidth leaves it out on a page too short to scroll, so measure the box). */
function openPopup(id) {
  const root = document.documentElement;
  root.style.setProperty("--scrollbar", `${window.innerWidth - root.getBoundingClientRect().width}px`);
  $(id).showModal();
}

// --- handlers ---
/** Privacy opens as a popup; the link still works as a page (new tab, no script). */
function onPrivacy(e) {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault();
  openPopup("privacy");
}

/** Contact opens the form as a popup; a fresh open shows the form again after a send. */
function onContact(e) {
  if (e) e.preventDefault();
  store.set({ sent: false });
  $("banner").hidden = true;
  openPopup("contact");
}

/** A click on the dimmed area around the popup closes it. */
function onBackdrop(e) {
  if (e.target === e.currentTarget) e.currentTarget.close();
}

async function onEmail() {
  const { email } = store.state;
  if (email) {
    await navigator.clipboard.writeText(email);
    store.set({ copied: true });
    setTimeout(() => store.set({ copied: false }), 1500);
    return;
  }
  try {
    const found = await withBusy($("showEmail"), "Checking you are human", async () => {
      const token = await humanToken($("tsEmail"));
      return api("email", { method: "POST", body: JSON.stringify({ token }) });
    });
    store.set({ email: found.email });
  } catch (e) {
    showError(e);
  }
  store.notify(); // withBusy restored the old label; draw from state again
}

async function onSubmit(e) {
  e.preventDefault();
  const form = e.currentTarget;
  $("banner").hidden = true;
  if (!form.checkValidity()) {
    showError(new Error("Please fill in your name, a valid email and a message."));
    return;
  }
  const data = Object.fromEntries(new FormData(form));
  try {
    await withBusy($("send"), "Sending", async () => {
      const token = await humanToken($("tsForm"));
      await api("contact", { method: "POST", body: JSON.stringify({ ...data, token }) });
    });
    form.reset();
    store.set({ sent: true });
  } catch (err) {
    showError(err);
  }
}

function bindHandlers() {
  $("showEmail").addEventListener("click", onEmail);
  $("msg").addEventListener("submit", onSubmit);
  $("privacyLink").addEventListener("click", onPrivacy);
  $("privacy").addEventListener("click", onBackdrop);
  $("contactLink").addEventListener("click", onContact);
  $("contact").addEventListener("click", onBackdrop);
  $("contactEmail").addEventListener("click", () => { $("contact").close(); $("showEmail").click(); });
  window.addEventListener("unhandledrejection", (e) => showError(e.reason));
  // a long post title slides once by itself, from then on only under the mouse (app.css .slid)
  for (const track of document.querySelectorAll(".blogline .track")) {
    track.addEventListener("animationend", () => track.closest(".bpost").classList.add("slid"));
  }
}

// --- start ---
function start() {
  store.subscribe(render);
  bindHandlers();
  $("year").textContent = new Date().getFullYear();
  store.notify();
  if (location.hash === "#contact") onContact(); // an old link to the contact section
}

start();
