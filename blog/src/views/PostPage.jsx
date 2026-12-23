// A single post (approved mockup abdyas.redesign-post). The post body arrives as `children`:
// static HTML rendered by Astro from MDX.
import * as React from "react"

import Layout from "../components/Layout"
import ProgressAppBar from "../components/ProgressAppBar"
import Responses, { responseCount, usePostResponses } from "../components/Responses"
import { ChipRow, ClapIcon, ClockIcon, EyeIcon, ResponseIcon } from "../components/PostItem"
import { useClaps } from "../lib/claps.js"

import Box from "@mui/material/Box"
import IconButton from "@mui/material/IconButton"
import Dialog from "@mui/material/Dialog"
import Tooltip from "@mui/material/Tooltip"
import Typography from "@mui/material/Typography"

import ShareIcon from "@mui/icons-material/ShareOutlined"
import UpIcon from "@mui/icons-material/KeyboardArrowUp"
import Fade from "@mui/material/Fade"
import useScrollTrigger from "@mui/material/useScrollTrigger"

const number = n => n.toLocaleString("en-US")

function MoreStories({ more }) {
  return (
    <section className="ms">
      <h3 className="ms-h">More stories</h3>
      {more.map(item => (
        <a key={item.slug} className="ms-i" href={item.slug}>
          <div>
            <div className="nw-m nw-r">
              <span>{item.dateShort}</span>
              <span className="nw-n" title="Reading time">
                <ClockIcon />
                {`${item.timeToRead} min`}
              </span>
            </div>
            <p className="ms-t">{item.title}</p>
          </div>
          <span className="nw-i">
            <img src={item.thumb} alt="" loading="lazy" decoding="async" />
          </span>
        </a>
      ))}
    </section>
  )
}

// Post header and end: clap, responses and share as icons of one size (owner: one set, not too small).
const ACTION_ICON = 22

// Claps from Lyket: the clap icon and its count; a tap adds a clap. Hidden without a Lyket key.
function ClapAction({ claps }) {
  if (!claps.enabled) return null
  return (
    <button type="button" className="pm-n" aria-label="Clap" onClick={claps.clap}>
      <ClapIcon size={ACTION_ICON} />
      {claps.count > 0 && number(claps.count)}
    </button>
  )
}

// Tap any picture in a post (photo, screenshot or drawn SVG diagram) or the cover to see it big.
// One rule for all of them (owner): fitted to the screen, never past its own size (an SVG's
// viewBox), on the dimmed page with no box; only when that would be no bigger than in the post
// (a phone), fullscreen instead, to pan sideways.
const ZOOMABLE = ".post-body img, .post-body svg[role=img], .zoom img"
const whiteSx = { color: "rgba(255, 255, 255, .85)", textAlign: "center" }
function ImageZoom() {
  const [pic, setPic] = React.useState(null)
  React.useEffect(() => {
    const onClick = e => {
      const el = e.target.closest(ZOOMABLE)
      if (!el) return
      const shown = el.getBoundingClientRect().width
      if (el.tagName.toLowerCase() === "svg") {
        const box = el.viewBox.baseVal
        setPic({ svg: el.outerHTML, alt: el.getAttribute("aria-label") || "", width: box.width || shown, height: box.height || el.getBoundingClientRect().height, shown })
      } else {
        setPic({ src: el.currentSrc || el.src, alt: el.alt, width: el.naturalWidth, height: el.naturalHeight, shown })
      }
    }
    document.addEventListener("click", onClick)
    return () => document.removeEventListener("click", onClick)
  }, [])
  if (!pic) return null
  const close = () => setPic(null)
  const closeButton = (
    // the same small × as the contact and privacy popups (Popup.jsx), not a text button (owner)
    <IconButton onClick={close} aria-label="Close" title="Close" sx={{ width: 40, height: 40, color: "text.secondary", "&:hover": { color: "text.primary" } }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </IconButton>
  )
  // the picture at width w, on the page colour (an SVG's theme colours and a transparent PNG
  // stay readable on the dimmed page)
  const picture = w =>
    pic.svg ? (
      <Box sx={{ width: w, flex: "none", bgcolor: "background.default", "& svg": { display: "block", width: "100% !important", height: "auto !important" } }} dangerouslySetInnerHTML={{ __html: pic.svg }} />
    ) : (
      <Box component="img" src={pic.src} alt={pic.alt} sx={{ display: "block", width: w, maxWidth: "none", height: "auto", flex: "none", bgcolor: "background.default" }} />
    )
  const screenW = document.documentElement.clientWidth
  const fitW = Math.floor(Math.min(pic.width, screenW - 48, ((window.innerHeight - 140) * pic.width) / pic.height))
  // fits at its own size: always the popup (Waldo is shown at 80% of the column, a little past
  // its own 480px, and must not go fullscreen for it, owner); too big: the popup when fitting it
  // to the screen still shows it bigger than the post does
  if (fitW === Math.floor(pic.width) || fitW > pic.shown + 1) {
    return (
      <Dialog open onClose={close} maxWidth={false} sx={{ backdropFilter: "blur(4px)", "& .MuiDialog-container": { outline: "none" } }} slotProps={{ paper: { elevation: 0, sx: { m: 0, maxWidth: "none", maxHeight: "none", bgcolor: "transparent", backgroundImage: "none", boxShadow: "none", overflow: "visible", border: 0, borderRadius: 0, outline: "none", "& *": { outline: "none" } } } }}>
        <Box sx={{ position: "fixed", top: 12, right: 12, "& .MuiIconButton-root": { color: "rgba(255, 255, 255, .8)", "&:hover": { color: "#fff" } } }}>{closeButton}</Box>
        <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1.5 }}>
          {picture(fitW)}
          <Typography variant="body2" sx={{ ...whiteSx, maxWidth: fitW }}>
            {pic.alt}
          </Typography>
        </Box>
      </Dialog>
    )
  }
  // screen-wide up to twice the screen (1200px at most), never past its own size: bigger made a
  // diagram a long pan on a phone, and upscaling made a small image blurry
  const width = Math.min(pic.width, Math.max(screenW, Math.min(2 * screenW, 1200)))
  return (
    <Dialog open fullScreen onClose={close}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 2, py: 1, borderBottom: 1, borderColor: "divider" }}>
        <Typography variant="body2" sx={{ color: "text.secondary", flex: 1, minWidth: 0 }} noWrap>
          {pic.alt}
        </Typography>
        {closeButton}
      </Box>
      <Box sx={{ overflow: "auto", flex: 1, display: "flex", alignItems: "safe center" }}>
        <Box sx={{ m: "auto" }}>{picture(width)}</Box>
      </Box>
    </Dialog>
  )
}

// The OS share sheet where the browser has one (phones, macOS, Windows); else copy the link.
// Desktop only (frame.css): fixed just right of the post once the reader has scrolled down; a grey
// circle with its name centred under it (owner).
const FADE_MS = 500 // back to top fades in and out over 0.5 s (owner)

/** True from the first time the reader gets within `distance` px of the page's end. */
function useReachedEnd(distance = 700) {
  const [reached, setReached] = React.useState(false)
  React.useEffect(() => {
    if (reached) return
    const check = () => {
      const page = document.documentElement
      if (window.scrollY + window.innerHeight >= page.scrollHeight - distance) setReached(true)
    }
    check()
    window.addEventListener("scroll", check, { passive: true })
    return () => window.removeEventListener("scroll", check)
  }, [distance, reached])
  return reached
}

// Desktop only (frame.css .c-more): More stories at the end of the right rail, under the topics.
// It fades in once the reader reaches the post's end, held at the top of the column; going back
// up it stays there until it meets the topics again, then scrolls with the rail (owner).
function RailStories({ more }) {
  const reached = useReachedEnd()
  return (
    <div className={reached ? "c-more on" : "c-more"}>
      <MoreStories more={more} />
    </div>
  )
}

// the header's response icon glides down to the responses (owner) instead of jumping there
function scrollToResponses(event) {
  const target = document.getElementById("responses")
  if (!target) return // the plain link still works
  event.preventDefault()
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  target.scrollIntoView({ behavior: still ? "auto" : "smooth" })
  history.replaceState(null, "", "#responses")
}

function BackToTop() {
  const shown = useScrollTrigger({ disableHysteresis: true, threshold: 800 })
  const toTop = () => window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" })
  return (
    <Fade in={shown} timeout={FADE_MS}>
      <button type="button" className="tt" onClick={toTop}>
        <span className="tt-c">
          <UpIcon />
        </span>
        Back to top
      </button>
    </Fade>
  )
}

function ShareButton({ title }) {
  const [copied, setCopied] = React.useState(false)
  const share = () => {
    if (navigator.share) {
      navigator.share({ title, url: window.location.href }).catch(() => {}) // closed without sharing
      return
    }
    setCopied(true)
    navigator.clipboard.writeText(window.location.href)
    setTimeout(() => setCopied(false), 700)
  }
  return (
    <Tooltip
      PopperProps={{ disablePortal: true }}
      open={copied}
      disableFocusListener
      disableHoverListener
      disableTouchListener
      arrow
      title="Copied link"
    >
      <button type="button" className="pm-n" aria-label="Share" onClick={share}>
        <ShareIcon sx={{ fontSize: ACTION_ICON }} />
      </button>
    </Tooltip>
  )
}

export default function PostPage({ site, post, tags, more, children }) {
  const [percent, setPercent] = React.useState(0)
  const responses = usePostResponses(post.slug) // null until loaded, or when the API is down
  const claps = useClaps(post.lyketId)
  const count = responses ? responseCount(responses.responses) : 0

  React.useEffect(() => {
    const onScroll = () => {
      const el = document.documentElement
      const top = el.scrollTop || document.body.scrollTop
      const height = el.scrollHeight || document.body.scrollHeight
      setPercent((top / (height - el.clientHeight)) * 100)
    }
    window.addEventListener("scroll", onScroll)
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  return (
    <Layout site={site} topics={tags} ownTopics railEnd={<RailStories more={more} />} headerTitle={post.title}>
      <ProgressAppBar text={post.title} percent={percent} />
      <BackToTop />
      {tags.length > 0 && <ChipRow tags={tags} />}
      <article itemScope itemType="http://schema.org/Article" data-pagefind-body>
        <header>
          <div className="pm" data-pagefind-ignore>
            <div className="pm-a">
              <span className="rs-av">AY</span>
              <div className="pm-d">
                <span>{post.dateLong}</span>
                <span className="nw-n" title="Reading time">
                  <ClockIcon />
                  {`${post.timeToRead} min`}
                </span>
                {responses?.reads > 0 && (
                  <span className="nw-n" title="Reads">
                    <EyeIcon />
                    {number(responses.reads)}
                  </span>
                )}
              </div>
            </div>
            <div className="pm-b">
              <ClapAction claps={claps} />
              {responses && (
                <a className="pm-n" href="#responses" aria-label="Responses" onClick={scrollToResponses}>
                  <ResponseIcon size={ACTION_ICON} />
                  {count > 0 && number(count)}
                </a>
              )}
              <ShareButton title={post.title} />
            </div>
          </div>
          <div className="pg-head">
            <h1 className="pg-title">{post.title}</h1>
            <h2 className="pg-sub">{post.description}</h2>
          </div>
          <div className="zoom">
            <img src={post.image} width={post.imageWidth} height={post.imageHeight} alt="" className="cover" />
          </div>
        </header>
        <div className="post-body">{children}</div>
        {/* End of the post: claps, share, responses and three more stories (on desktop the stories
            show in the end rail instead, so they are never on screen twice) */}
        <div data-pagefind-ignore>
          <div className="pe">
            <ClapAction claps={claps} />
            <ShareButton title={post.title} />
            <span className="pe-t">Clap if you liked it</span>
          </div>
          {responses && <Responses slug={post.slug} responses={responses.responses} />}
          <div className="pe-more">
            <MoreStories more={more} />
          </div>
        </div>
        <ImageZoom />
      </article>
    </Layout>
  )
}
