// Page frame shared by every page (approved mockups abdyas.redesign-*.html): theme, top bar,
// three columns on wide screens (newsletter | content | search, topics, GitHub), footer line,
// bottom nav. Its classes live in src/styles/frame.css.
import * as React from "react"

import BottomNav from "./BottomNav"
import ContactDrawer from "./ContactDrawer"
import HeaderCat from "./HeaderCat"
import { PrivacyPopup } from "./Popup"
import PrivacyNotice from "./PrivacyNotice"
import SearchDialog from "./SearchDialog"
import Socials from "./Socials"

import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import CssBaseline from "@mui/material/CssBaseline"
import IconButton from "@mui/material/IconButton"
import Snackbar from "@mui/material/Snackbar"
import { createTheme, responsiveFontSizes, ThemeProvider, useColorScheme } from "@mui/material/styles"


// Icon buttons in the top bar: 36px, no border, 17px line icons.
const ICON = { viewBox: "0 0 24 24", width: 17, height: 17, fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true }
const iconButton = { width: 36, height: 36, borderRadius: "10px", color: "text.secondary", "&:hover": { color: "primary.main", backgroundColor: "transparent" } }
// Keyboard focus is an outline, not a fill, so it never looks like the current-page pill.
const focusRing = {
  "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: "2px" },
  "&.Mui-focusVisible .MuiTouchRipple-root": { display: "none" },
}
const headerButton = { color: "text.secondary", textTransform: "none", fontWeight: 400, minWidth: 0, px: 1.25, borderRadius: "999px", ...focusRing }
// The page you are on: same pill shape, filled, so it reads as "you are here".
const headerActive = { color: "text.primary", bgcolor: "action.selected", "&:hover": { bgcolor: "action.selected" } }
// phone and tablet: Search sits in the top bar (wide screens have it in the right rail)
const searchButton = {
  display: "none",
  "@media (max-width: 1180px)": { display: "inline-flex" },
  color: "text.secondary",
  textTransform: "none",
  fontWeight: 500,
  borderRadius: "999px",
  borderColor: "divider",
  px: 1.25,
  gap: 0.75,
  // the response fields' fill, a shade darker than the page (as frame.css button.c-search)
  bgcolor: "rgba(0, 0, 0, 0.03)",
  "&:hover": { color: "text.primary", borderColor: "text.disabled", bgcolor: "rgba(0, 0, 0, 0.03)" },
  ".mode-dark &, .mode-dark &:hover": { bgcolor: "rgba(0, 0, 0, 0.15)" },
}

// Site mark and name, the same as the home page header (logo.svg, wordmark in DejaVu Sans Mono Bold).
const BLOG_WORDMARK_D = "M850 -557Q850 -719 796.0 -811.0Q742 -903 647 -903Q552 -903 497.0 -811.0Q442 -719 442 -557Q442 -395 497.0 -303.0Q552 -211 647 -211Q742 -211 796.0 -303.0Q850 -395 850 -557ZM442 -961Q496 -1054 567.5 -1100.5Q639 -1147 729 -1147Q928 -1147 1035.5 -995.0Q1143 -843 1143 -559Q1143 -279 1037.0 -125.0Q931 29 739 29Q638 29 563.0 -20.0Q488 -69 442 -166V0H150V-1556H442Z M1579 -467V-1331H1282V-1556H1872V-467Q1872 -335 1913.0 -280.0Q1954 -225 2052 -225H2286V0H1970Q1761 0 1670.0 -108.0Q1579 -216 1579 -467Z M3000 -909Q2895 -909 2835.0 -816.5Q2775 -724 2775 -559Q2775 -394 2835.0 -301.5Q2895 -209 3000 -209Q3106 -209 3166.0 -301.5Q3226 -394 3226 -559Q3226 -724 3166.0 -816.5Q3106 -909 3000 -909ZM2482 -559Q2482 -830 2622.5 -988.5Q2763 -1147 3000 -1147Q3238 -1147 3378.5 -988.5Q3519 -830 3519 -559Q3519 -288 3378.5 -129.5Q3238 29 3000 29Q2763 29 2622.5 -129.5Q2482 -288 2482 -559Z M4379 -578Q4379 -728 4322.0 -818.5Q4265 -909 4172 -909Q4080 -909 4023.5 -819.0Q3967 -729 3967 -578Q3967 -426 4023.5 -336.0Q4080 -246 4172 -246Q4265 -246 4322.0 -336.5Q4379 -427 4379 -578ZM4672 -84Q4672 185 4550.5 304.5Q4429 424 4156 424Q4064 424 3974.0 410.5Q3884 397 3791 369V100Q3874 146 3960.0 168.0Q4046 190 4137 190Q4261 190 4320.0 131.5Q4379 73 4379 -51V-172Q4336 -92 4265.0 -53.0Q4194 -14 4092 -14Q3900 -14 3787.0 -164.0Q3674 -314 3674 -571Q3674 -837 3787.0 -993.0Q3900 -1149 4090 -1149Q4186 -1149 4261.0 -1104.0Q4336 -1059 4379 -977V-1120H4672Z" // "blog"

function Logo() {
  return (
    <Box component="a" href="/" aria-label="Blog home" sx={{ display: "inline-flex", alignItems: "center", gap: "10px", color: "text.primary", mr: "auto" }}>
      <svg viewBox="-313 -2125 2711 2711" width="26" height="26" aria-hidden="true">
        {/* blinking cursor, same as logo.svg on the home page */}
        <style>{".ab-cur{animation:ab-blink 1.06s steps(1) infinite}@keyframes ab-blink{50%{opacity:0}}@media (prefers-reduced-motion:reduce){.ab-cur{animation:none}}"}</style>
        <g transform="translate(-201.2 117.9) scale(1.3874)">
          <path d="M260 -1080 L900 -640 L260 -200" fill="none" stroke="#6b8cff" strokeWidth="230" strokeLinecap="round" strokeLinejoin="round" />
          <rect className="ab-cur" x="1188" y="-1195" width="460" height="1110" fill="#45454a" />
        </g>
      </svg>
      {/* the box keeps room for the "g" tail; moved down so the letters sit level with the mark */}
      <Box component="svg" viewBox="130 -1576 4560 2020" aria-hidden="true" sx={{ display: "block", height: "18px", width: "auto", transform: "translateY(10.5%)", "@media (max-width: 600px)": { height: "15px" } }}>
        <path fill="currentColor" d={BLOG_WORDMARK_D} />
      </Box>
    </Box>
  )
}

const PALETTE = {
  // light: a deeper page (#EDF0F6) so panels and lines stand out, as in the -light mockups
  light: {
    primary: { main: "#3b5bdb", light: "#3b5bdb14" },
    action: { selected: "#dfe5f1", hover: "rgba(28,28,26,0.04)" },
    text: { primary: "#1c1c1a", postBody: "#2b2b28", secondary: "#5f5e5a", disabled: "#8a8984" },
    background: { default: "#edf0f6", alt: "#e2e7f0", paper: "#f8f9fc", appBar: "rgba(237,240,246,0.85)" },
    divider: "#d3dae6",
  },
  dark: {
    primary: { main: "#E9DAAC", light: "#E9DAAC20" },
    text: { primary: "#f5f5f7", postBody: "#C1C1C6", secondary: "#A1A1A6", disabled: "#86868b" },
    background: { default: "#0d0f0b", alt: "#14170f", paper: "#14170f", appBar: "rgba(13,15,11,0.84)" },
    divider: "#2a2e23",
  },
}

// Both themes ship as CSS variables, switched by a class on <html> (mode-light / mode-dark)
// that the inline script in Base.astro sets before first paint: no light flash on dark pages.
const theme = responsiveFontSizes(
  createTheme({
    cssVariables: { colorSchemeSelector: ".mode-%s" },
    colorSchemes: { light: { palette: PALETTE.light }, dark: { palette: PALETTE.dark } },
    // Tags are outlined and a bit smaller, so they don't look like the filled "current page" pill.
    components: {
      MuiChip: {
        defaultProps: { variant: "outlined" },
        styleOverrides: { sizeMedium: { height: 28, fontSize: 13 } },
      },
    },
  })
)

// The server render cannot know the theme, so both icons are drawn and CSS shows one.
const showFor = { "& .for-dark": { display: "none" }, ".mode-dark & .for-dark": { display: "block" }, ".mode-dark & .for-light": { display: "none" } }

/** The resolved theme and a toggle; also keeps the old body classes and storage key in step. */
function useMode() {
  const { mode, systemMode, setMode } = useColorScheme()
  const resolved = mode === "system" ? systemMode : mode // undefined until mounted
  React.useEffect(() => {
    if (!resolved) return
    const dark = resolved === "dark"
    document.body.classList.toggle("dark-mode", dark)
    document.body.classList.toggle("light-mode", !dark)
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", PALETTE[resolved].background.default)
  }, [resolved])
  const toggle = React.useCallback(() => {
    const next = resolved === "dark" ? "light" : "dark"
    setMode(next)
    try {
      localStorage.setItem("dark-mode", JSON.stringify(next === "dark")) // the key older pages read
    } catch {}
  }, [resolved, setMode])
  return { toggle }
}

export default function Layout(props) {
  return (
    <ThemeProvider theme={theme} modeStorageKey="mui-mode">
      <CssBaseline />
      <LayoutBody {...props} />
    </ThemeProvider>
  )
}

/** The rail's search box: opens the search dialog. The shortcut hint is drawn as keys, ⌘ K on Apple
    systems, Ctrl K elsewhere (known only in the browser). */
function SearchBox({ onOpen }) {
  const [modifierKey, setModifierKey] = React.useState("⌘")
  React.useEffect(() => {
    if (!/Mac|iPhone|iPad/.test(navigator.platform)) setModifierKey("Ctrl")
  }, [])
  return (
    <button type="button" className="c-search" onClick={onOpen}>
      <span>Search</span>
      <span>
        <kbd>{modifierKey}</kbd>+<kbd>K</kbd>
      </span>
    </button>
  )
}

/** Desktop only (frame.css .hd-t): the post's title in the top bar once its own heading
    (PostPage .pg-title) has scrolled up behind the bar. */
function HeaderTitle({ text }) {
  const [shown, setShown] = React.useState(false)
  React.useEffect(() => {
    const barHeight = 57
    const heading = document.querySelector(".pg-title")
    const observer = new IntersectionObserver(
      ([entry]) => setShown(!entry.isIntersecting && entry.boundingClientRect.bottom <= barHeight),
      { rootMargin: `-${barHeight}px 0px 0px 0px` }
    )
    observer.observe(heading)
    return () => observer.disconnect()
  }, [])
  return (
    // hidden from screen readers: it repeats the heading
    <div className={shown ? "hd-t on" : "hd-t"} aria-hidden="true">
      <span>{text}</span>
    </div>
  )
}

/** Up to 16 topics for the right rail: most posts first, then A to Z. */
const topTopics = tags => [...tags].sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1)).slice(0, 16)

/**
 * `topics`: the right rail's topic chips (default: the site's top 16; null: no topics block).
 * `ownTopics`: they belong to this page (a post's topics): no "All topics" link.
 */
// railEnd: shown at the end of the right rail, under the topics (the post's More stories)
// headerTitle: a post's title, for the top bar (HeaderTitle)
function LayoutBody({ isRootPath = false, active = isRootPath ? "stories" : "", site, topics, ownTopics = false, railEnd, headerTitle, children }) {
  const { toggle } = useMode()
  const [searchOpen, setSearchOpen] = React.useState(false)
  const [contactOpen, setContactOpen] = React.useState(false)
  const [privacyOpen, setPrivacyOpen] = React.useState(false)
  const [notice, setNotice] = React.useState("") // a short note, e.g. for a feature still being built
  // the policy covers every subdomain: its summary opens as the home page's popup does; the link to
  // the full page on the home site still works without script or in a new tab
  const privacyLink = {
    href: "https://abdyas.dev/privacy",
    onClick: e => {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
      e.preventDefault()
      setPrivacyOpen(true)
    },
  }
  const railTopics = topics === undefined ? topTopics(site.tags) : topics

  React.useEffect(() => {
    // parallax: the background doodle (style.css body::before) moves up at 1.5% of the scroll speed
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const root = document.documentElement
    let frame = 0
    const update = () => {
      frame = 0
      root.style.setProperty("--doodle-shift", `${(window.scrollY * 0.015).toFixed(2)}px`) // no rounding: no 1px jumps
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => {
      window.removeEventListener("scroll", onScroll)
      cancelAnimationFrame(frame)
    }
  }, [])

  React.useEffect(() => {
    // the room kept for the scrollbar, for style.css while a popup hides it (clientWidth leaves it
    // out on a page too short to scroll, so measure the box)
    const root = document.documentElement
    const measure = () => {
      if (document.body.style.overflow !== "hidden") root.style.setProperty("--scrollbar", `${window.innerWidth - root.getBoundingClientRect().width}px`)
    }
    measure()
    window.addEventListener("resize", measure)
    return () => window.removeEventListener("resize", measure)
  }, [])

  React.useEffect(() => {
    // open search with command+k, or ctrl+k on Windows and Linux
    const onKey = event => {
      if (event.key === "k" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault() // Ctrl+K is the browser's own search box otherwise
        setSearchOpen(true)
      }
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [])

  return (
      <Box sx={{ display: "block" }}>
        <Box
          component="header"
          sx={{
            position: "sticky",
            top: 0,
            zIndex: 10,
            backgroundColor: "background.appBar",
            backdropFilter: "blur(8px)",
            borderBottom: "1px solid",
            borderColor: "divider",
          }}
        >
          <Box sx={{ maxWidth: "1134px", mx: "auto", px: "1.5rem", height: "56px", display: "flex", alignItems: "center", gap: 1 }}>
            <Logo />
            {headerTitle && <HeaderTitle text={headerTitle} />}
            {isRootPath && <HeaderCat />}
            <Box sx={{ display: "flex", gap: "2px", alignItems: "center", "@media (max-width: 1080px)": { display: "none" } }}>
              <Button size="small" href="https://abdyas.dev/" sx={headerButton}>
                About
              </Button>
              <Button size="small" href="/" sx={{ ...headerButton, ...(active === "stories" ? headerActive : {}) }}>
                Stories
              </Button>
              <Button size="small" href="/tags" sx={{ ...headerButton, ...(active === "topics" ? headerActive : {}) }}>
                Topics
              </Button>
              <Button size="small" onClick={() => setContactOpen(true)} sx={{ ...headerButton, mr: 0.5 }}>
                Contact
              </Button>
              <IconButton onClick={toggle} title="Change theme" aria-label="Change theme" sx={{ ...iconButton, ...showFor }}>
                <svg {...ICON} className="for-dark"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
                <svg {...ICON} className="for-light"><path d="M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z" /></svg>
              </IconButton>
            </Box>
            <Button variant="outlined" size="small" onClick={() => setSearchOpen(true)} sx={searchButton}>
              <svg {...ICON} width="15" height="15"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
              Search
            </Button>
            <ContactDrawer open={contactOpen} onClose={() => setContactOpen(false)} />
            <SearchDialog open={searchOpen} handleClose={() => setSearchOpen(false)} tags={site.tags} />
          </Box>
        </Box>
        <div className="c-page">
          <div className="c-grid">
            <main className="nw">{children}</main>
            <aside className="c-right">
              <SearchBox onOpen={() => setSearchOpen(true)} />
              <Socials />
              {railTopics && (
                <div className="c-topics">
                  <h3>Topics</h3>
                  <div className="tw">
                    {railTopics.map(tag => (
                      <a key={tag.name} className="nw-c" href={tag.path}>
                        {tag.name}
                      </a>
                    ))}
                    {!ownTopics && ( // a post lists only its own topics (owner)
                      <a className="nw-all" href="/tags">
                        All topics
                      </a>
                    )}
                  </div>
                </div>
              )}
              {railEnd}
            </aside>
            <aside className="c-left">
              <div className="nw-news">
                <h6>Enjoying the content?</h6>
                <p>Get a push notification when a new post is out. You can turn it off anytime.</p>
                <button type="button" className="nw-c nw-f" onClick={() => setNotice("Newsletter is in development.")}>
                  Get Newsletter
                </button>
              </div>
            </aside>
          </div>
          <footer className="c-foot">
            <div>
              <span>©{new Date().getFullYear()} Abdyas</span>
              <span className="c-sep" aria-hidden="true">
                |
              </span>
              <a {...privacyLink}>Privacy</a>
            </div>
          </footer>
        </div>
        <PrivacyNotice linkProps={privacyLink} />
        <PrivacyPopup open={privacyOpen} onClose={() => setPrivacyOpen(false)} paragraphs={site.privacy} />
        <BottomNav isRootPath={isRootPath} onToggleTheme={toggle} showFor={showFor} />
        <Snackbar
          open={Boolean(notice)}
          message={notice}
          autoHideDuration={4000}
          onClose={() => setNotice("")}
          anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
          sx={{ "@media (max-width: 1080px)": { bottom: "72px !important" } }} // above the bottom nav
        />
      </Box>
  )
}
