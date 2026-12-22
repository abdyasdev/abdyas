// Post claps from Lyket (https://lyket.dev), browser only. Lyket's client batches every count
// asked for within 500 ms into one request (POST /v1/buttons/batch), so a list of posts costs
// one call. No key, a blocked request or a Lyket outage: the counts stay hidden (a failed
// batch never settles in Lyket's client, so nothing may wait on these counts).
import * as React from "react"

const KEY = import.meta.env.PUBLIC_LYKET_API_KEY

let readClient, clapClient
// Reading counts needs no Lyket session id, so the list pages store nothing in the browser.
const reader = async () => (readClient ??= import("@lyket/react").then(({ Client }) => new Client({ apiKey: KEY, disableSessionId: true })))
// Clapping keeps Lyket's session id, as its own clap button did: it caps claps per browser.
const clapper = async () => (clapClient ??= import("@lyket/react").then(({ Client }) => new Client({ apiKey: KEY })))

const total = out => out?.data?.attributes?.total_claps ?? null

/** Clap totals for Lyket ids: {id: n}; ids that failed are left out. */
export async function clapCounts(ids) {
  if (!KEY || ids.length === 0) return {}
  const client = await reader()
  const answers = await Promise.all(ids.map(id => client.clapButtons.info({ id }).then(total, () => null)))
  return Object.fromEntries(ids.map((id, i) => [id, answers[i]]).filter(([, n]) => typeof n === "number"))
}

/** One post's clap total and a clap action. total is null until loaded (or without Lyket). */
export function useClaps(id) {
  const [count, setCount] = React.useState(null)
  React.useEffect(() => {
    if (!KEY) return
    let stale = false
    clapper()
      .then(client => client.clapButtons.info({ id }))
      .then(out => !stale && setCount(total(out)))
      .catch(err => console.warn("claps unavailable", err?.message))
    return () => {
      stale = true
    }
  }, [id])
  const clap = React.useCallback(() => {
    if (!KEY) return
    clapper()
      .then(client => client.clapButtons.press({ id }))
      .then(out => setCount(total(out)))
      .catch(err => console.warn("clap failed", err?.message))
  }, [id])
  return { count, clap, enabled: Boolean(KEY) }
}
