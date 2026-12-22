// Calls to the blog's own API (worker/index.js). Errors carry the API's short message.

const FAILED = "Something went wrong. Please try again later."

async function answer(res) {
  const out = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(out.error || FAILED)
  return out
}

export const getJson = async path => answer(await fetch(path))

export const postJson = async (path, body) =>
  answer(await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }))

/** True once per browser for `key` (a read or a clap): the server cannot tell visitors apart. */
export function firstTime(key) {
  try {
    if (localStorage.getItem(key)) return false
    localStorage.setItem(key, "1")
    return true
  } catch {
    return false // storage blocked: count nothing rather than every visit
  }
}

/** Undo firstTime(key) after the call it guarded failed, so the reader can try again. */
export function forget(key) {
  try {
    localStorage.removeItem(key)
  } catch {
    // storage blocked: nothing was kept
  }
}
