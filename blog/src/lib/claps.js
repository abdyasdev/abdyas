// Claps on a post, kept by the blog's own API (worker/index.js). One clap per browser, like
// the claps on responses.
import * as React from "react"

import { firstTime, forget, postJson } from "./api.js"

/** A post's clap count and a clap action. `total` comes with the post's responses: null until
    loaded or when the API is down, and a clap does nothing then. */
export function useClaps(slug, total) {
  const [added, setAdded] = React.useState(0)
  const clap = () => {
    const key = `clap:${slug}`
    if (total === null || !firstTime(key)) return
    setAdded(1)
    postJson("/api/post-claps", { post: slug }).catch(() => {
      forget(key)
      setAdded(0)
    })
  }
  return { count: (total ?? 0) + added, clap }
}
