// Cloudflare Turnstile for the forms that post to an API (contact, responses).
// The script loads only when a form is sent; a challenge shows only when needed.

const SITE_KEY = "0x4AAAAAAGjOcdg413agu-nW" // public Turnstile site key, same as the home page
const TURNSTILE_JS = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
const UNVERIFIED = "Couldn't verify you're human. Please retry."

let turnstilePromise
function loadTurnstile() {
  turnstilePromise ??= new Promise((resolve, reject) => {
    const s = document.createElement("script")
    s.src = TURNSTILE_JS
    s.async = true
    s.onload = () => {
      const check = () => (window.turnstile ? resolve(window.turnstile) : setTimeout(check, 100))
      check()
    }
    s.onerror = () => {
      turnstilePromise = null
      reject(new Error("Verification is unavailable right now. Please try again later."))
    }
    document.head.append(s)
  })
  return turnstilePromise
}

/** A fresh, single-use Turnstile token from a widget in `el`. */
export async function humanToken(el) {
  const ts = await loadTurnstile()
  return new Promise((resolve, reject) => {
    if (el.dataset.widget) ts.remove(el.dataset.widget)
    el.dataset.widget = ts.render(el, {
      sitekey: SITE_KEY,
      appearance: "interaction-only",
      callback: resolve,
      "error-callback": () => reject(new Error(UNVERIFIED)),
    })
  })
}
