// Post lists (home and topic pages): one entry per post with its clap and response counts,
// and the chip row shown above the home list on phones and tablets. Styles: frame.css.
import * as React from "react"

import { clapCounts } from "../lib/claps.js"
import { getJson } from "../lib/api.js"

export function ClapIcon({ size = 16 }) {
  return (
    <svg viewBox="0 0 29 29" width={size} height={size} fill="currentColor" aria-hidden="true">
      <path d="M13.74 1l.76 2.97.76-2.97zM18.63 2.22l-1.43-.47-.4 3.03zM11.79 1.75l-1.43.47 1.84 2.56zM24.47 14.3L21.45 9c-.29-.43-.69-.7-1.12-.78a1.16 1.16 0 0 0-.91.22c-.3.23-.48.52-.54.84l.05.07 2.85 5c1.95 3.56 1.32 6.97-1.85 10.14a8.46 8.46 0 0 1-.55.5 5.75 5.75 0 0 0 3.36-1.76c3.26-3.27 3.04-6.75 1.73-8.91M14.58 10.89c-.16-.83.1-1.57.7-2.15l-2.5-2.49c-.5-.5-1.38-.5-1.88 0-.18.18-.27.4-.33.63l4.01 4z" />
      <path d="M17.81 10.04a1.37 1.37 0 0 0-.88-.6.81.81 0 0 0-.64.15c-.18.13-.71.55-.24 1.56l1.43 3.03a.54.54 0 1 1-.87.61L9.2 7.38a.99.99 0 1 0-1.4 1.4l4.4 4.4a.54.54 0 1 1-.76.76l-4.4-4.4L5.8 8.3a.99.99 0 0 0-1.4 0 .98.98 0 0 0 0 1.39l1.25 1.24 4.4 4.4a.54.54 0 0 1 0 .76.54.54 0 0 1-.76 0l-4.4-4.4a1 1 0 0 0-1.4 0 .98.98 0 0 0 0 1.4l1.86 1.85 2.76 2.77a.54.54 0 0 1-.76.76L4.58 15.7a.98.98 0 0 0-1.4 0 .99.99 0 0 0 0 1.4l5.33 5.32c3.37 3.37 6.64 4.98 10.49 1.12 2.74-2.74 3.27-5.54 1.62-8.56l-2.8-4.94z" />
    </svg>
  )
}

export function ResponseIcon({ size = 16 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      {/* a round speech bubble (owner) */}
      <path d="M12 3.5c-5 0-9 3.4-9 7.6 0 2.1 1 4 2.7 5.4L5 20.5l4.3-2.1c.9.2 1.8.3 2.7.3 5 0 9-3.4 9-7.6S17 3.5 12 3.5z" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  )
}

// reading time and reads as icons (owner), drawn like ResponseIcon
export function ClockIcon({ size = 16 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  )
}

export function EyeIcon({ size = 16 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

/** Claps (Lyket), responses and reads (our API) per post id, loaded after the page shows. Each source
    fills in on its own; a failed one just leaves its counts out. Posts the API leaves out have 0. */
export function usePostCounts(posts) {
  const [claps, setClaps] = React.useState({})
  const [responses, setResponses] = React.useState(null) // null until /api/counts answers
  React.useEffect(() => {
    getJson("/api/counts")
      .then(setResponses)
      .catch(err => console.warn("response counts unavailable", err.message))
    clapCounts([...new Set(posts.map(p => p.lyketId))])
      .then(setClaps)
      .catch(err => console.warn("clap counts unavailable", err?.message))
  }, [posts])
  return post => ({
    claps: claps[post.lyketId] ?? 0,
    responses: responses?.[post.id]?.responses ?? 0,
    reads: responses ? (responses[post.id]?.reads ?? 0) : null, // null: not loaded, or the API is down
  })
}

export function PostEntry({ data, counts }) {
  const withCounts = counts !== undefined
  return (
    <article className="nw-e" itemScope itemType="http://schema.org/Article">
      <div className="nw-t">
        {/* one line on top (owner): the date left; reading time, reads, claps and responses at the far
            right, or reading time beside the date when the list has no counts (home). A count of 0
            shows nothing, not even its icon (owner) */}
        <div className="nw-m nw-r">
          <span>{data.dateLong}</span>
          <span className={withCounts ? "nw-n nw-rt" : "nw-n"} title="Reading time">
            <ClockIcon />
            {`${data.timeToRead} min`}
          </span>
          {counts?.reads > 0 && (
            <span className="nw-n" title="Reads">
              <EyeIcon />
              {counts.reads.toLocaleString("en-US")}
            </span>
          )}
          {counts?.claps > 0 && (
            <span className="nw-n" title="Claps">
              <ClapIcon />
              {counts.claps.toLocaleString("en-US")}
            </span>
          )}
          {counts?.responses > 0 && (
            <span className="nw-n" title="Responses">
              <ResponseIcon />
              {counts.responses.toLocaleString("en-US")}
            </span>
          )}
        </div>
        <h2>
          <a href={data.slug}>{data.title || data.slug}</a>
        </h2>
        <p className="nw-d">{data.description}</p>
      </div>
      <a className="nw-i" href={data.slug} tabIndex={-1} aria-hidden="true">
        <img src={data.thumb} alt="" loading="lazy" decoding="async" />
      </a>
    </article>
  )
}

/** A list of posts; `heading` makes it a titled section, `Icon` (an MUI icon) goes before it. Without
    `countsOf` the entries show reading time only (the home page). */
export function PostSection({ heading, Icon, posts, countsOf }) {
  if (posts.length === 0) return null
  return (
    <section className="nw-sec">
      {heading && (
        <h2 className="nw-h">
          {Icon && <Icon fontSize="inherit" />}
          <span>{heading}</span>
        </h2>
      )}
      {posts.map(post => (
        <PostEntry key={post.slug} data={post} counts={countsOf?.(post)} />
      ))}
    </section>
  )
}

/** Phones and tablets: every topic chip in one row that scrolls sideways (owner's pick); no "All topics". */
export function ChipRow({ tags }) {
  // an edge fades where there is more that way: the right until the row's end, the left once it
  // is scrolled, both the same (owner)
  const row = React.useRef(null)
  const [atEnd, setAtEnd] = React.useState(false)
  const [scrolled, setScrolled] = React.useState(false)
  const check = React.useCallback(() => {
    const el = row.current
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1)
    setScrolled(el.scrollLeft > 1)
  }, [])
  React.useEffect(() => {
    const watch = new ResizeObserver(check) // also after styles and fonts change the chip widths
    watch.observe(row.current)
    document.fonts.ready.then(check)
    return () => watch.disconnect()
  }, [check])
  return (
    <div className="nw-top">
      <h3>Topics</h3>
      <div ref={row} className={["nw-chips", atEnd && "at-end", scrolled && "scrolled"].filter(Boolean).join(" ")} onScroll={check}>
        {tags.map(tag => (
          <a key={tag.name} className="nw-c" href={tag.path}>
            {tag.name}
          </a>
        ))}
      </div>
    </div>
  )
}
