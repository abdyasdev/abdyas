// Reader responses under a post (approved mockup abdyas.blog-post-comments*.html), and the
// read count. Data comes from the blog's own API; a new response waits for the owner's approval.
import * as React from "react"

import Avatar from "@mui/material/Avatar"
import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import Chip from "@mui/material/Chip"
import Menu from "@mui/material/Menu"
import MenuItem from "@mui/material/MenuItem"
import SvgIcon from "@mui/material/SvgIcon"
import TextField from "@mui/material/TextField"
import Typography from "@mui/material/Typography"

import ExpandMoreIcon from "@mui/icons-material/ExpandMore"

import { firstTime, forget, getJson, postJson } from "../lib/api.js"
import { humanToken } from "../lib/turnstile.js"

const LIMITS = { name: 50, body: 2000 } // same as worker/index.js
const panelHeading = { color: "text.primary", fontSize: "16px !important", letterSpacing: 0, fontWeight: "500", lineHeight: "20px" }
const SORTS = { relevant: "Most relevant", recent: "Most recent" }

/** Counts this visit once per browser, then loads the count and the approved responses.
    null until loaded, and stays null when the API is down: the post reads fine without it. */
export function usePostResponses(slug) {
  const [data, setData] = React.useState(null)
  const load = React.useCallback(() => getJson(`/api/responses?post=${encodeURIComponent(slug)}`).then(setData), [slug])
  React.useEffect(() => {
    const key = `read:${slug}`
    const counted = firstTime(key) ? postJson("/api/reads", { post: slug }).catch(() => forget(key)) : null
    Promise.resolve(counted)
      .then(load)
      .catch(err => console.warn("responses unavailable", err.message))
  }, [slug, load])
  return data
}

/** Responses shown in counts: top-level ones (replies sit under them), as in the mockup. */
export const responseCount = responses => responses.filter(r => !r.parent_id).length

const shortDate = iso => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })

/** Top-level responses in the chosen order, each with its replies oldest first. */
function threads(responses, sort) {
  const replies = new Map()
  for (const r of responses) if (r.parent_id) replies.set(r.parent_id, [...(replies.get(r.parent_id) || []), r])
  const byRecent = (a, b) => b.id - a.id
  const byRelevant = (a, b) => b.claps - a.claps || byRecent(a, b)
  return responses
    .filter(r => !r.parent_id)
    .sort(sort === "relevant" ? byRelevant : byRecent)
    .map(r => ({ ...r, replies: replies.get(r.id) || [] }))
}

function ClapIcon(props) {
  return (
    <SvgIcon viewBox="0 0 29 29" {...props}>
      <path d="M13.74 1l.76 2.97.76-2.97zM18.63 2.22l-1.43-.47-.4 3.03zM11.79 1.75l-1.43.47 1.84 2.56zM24.47 14.3L21.45 9c-.29-.43-.69-.7-1.12-.78a1.16 1.16 0 0 0-.91.22c-.3.23-.48.52-.54.84l.05.07 2.85 5c1.95 3.56 1.32 6.97-1.85 10.14a8.46 8.46 0 0 1-.55.5 5.75 5.75 0 0 0 3.36-1.76c3.26-3.27 3.04-6.75 1.73-8.91M14.58 10.89c-.16-.83.1-1.57.7-2.15l-2.5-2.49c-.5-.5-1.38-.5-1.88 0-.18.18-.27.4-.33.63l4.01 4z" />
      <path d="M17.81 10.04a1.37 1.37 0 0 0-.88-.6.81.81 0 0 0-.64.15c-.18.13-.71.55-.24 1.56l1.43 3.03a.54.54 0 1 1-.87.61L9.2 7.38a.99.99 0 1 0-1.4 1.4l4.4 4.4a.54.54 0 1 1-.76.76l-4.4-4.4L5.8 8.3a.99.99 0 0 0-1.4 0 .98.98 0 0 0 0 1.39l1.25 1.24 4.4 4.4a.54.54 0 0 1 0 .76.54.54 0 0 1-.76 0l-4.4-4.4a1 1 0 0 0-1.4 0 .98.98 0 0 0 0 1.4l1.86 1.85 2.76 2.77a.54.54 0 0 1-.76.76L4.58 15.7a.98.98 0 0 0-1.4 0 .99.99 0 0 0 0 1.4l5.33 5.32c3.37 3.37 6.64 4.98 10.49 1.12 2.74-2.74 3.27-5.54 1.62-8.56l-2.8-4.94z" />
    </SvgIcon>
  )
}

const linkButton = { p: 0, minWidth: 0, color: "text.secondary", textTransform: "none", fontWeight: 400, textDecoration: "underline", "&:hover": { textDecoration: "underline", background: "none" } }
export const pillButton = { borderRadius: "2rem", textTransform: "none", fontWeight: 500 }
// form fields: the usual border, with the code block's corners (0.3em = 4.8px, owner); the contact form uses them too
export const fieldCorners = {
  // a shade darker than the page in both themes (owner)
  "& .MuiOutlinedInput-root": theme => ({
    borderRadius: "4.8px",
    bgcolor: "rgba(0, 0, 0, 0.03)",
    ...theme.applyStyles("dark", { bgcolor: "rgba(0, 0, 0, 0.15)" }),
  }),
  "& .MuiOutlinedInput-root.Mui-focused .MuiOutlinedInput-notchedOutline": { borderWidth: "1px" }, // focus: colour only, not 2px (owner)
}

/** Name + text + Turnstile. `parentId` makes it a reply. */
function ResponseForm({ slug, parentId = null, onCancel, onSent }) {
  const [sending, setSending] = React.useState(false)
  const [error, setError] = React.useState("")
  const widget = React.useRef(null)

  const onSubmit = async e => {
    e.preventDefault()
    const form = e.currentTarget
    setError("")
    if (!form.checkValidity()) {
      setError("Please fill in your name and a response.")
      return
    }
    const { name, body } = Object.fromEntries(new FormData(form))
    setSending(true)
    try {
      const token = await humanToken(widget.current)
      await postJson("/api/responses", { post: slug, parent_id: parentId, name, body, token })
      onSent()
    } catch (err) {
      setError(err.message)
      setSending(false)
    }
  }

  return (
    <Box component="form" noValidate onSubmit={onSubmit} sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
        <Avatar sx={{ width: 32, height: 32, bgcolor: "divider" }} />
        <TextField name="name" placeholder="Name" size="small" fullWidth required inputProps={{ maxLength: LIMITS.name, "aria-label": "Name" }} sx={fieldCorners} />
      </Box>
      <TextField name="body" placeholder="What are your thoughts?" multiline minRows={3} required autoFocus inputProps={{ maxLength: LIMITS.body, "aria-label": "Response" }} sx={fieldCorners} />
      <div ref={widget} />
      {error && (
        <Typography role="alert" variant="body2" sx={{ color: "error.main" }}>
          {error}
        </Typography>
      )}
      {/* the approval note sits beside the buttons it is about (owner) */}
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1 }}>
        <Typography variant="caption" sx={{ color: "text.secondary", mr: "auto" }}>
          Shows after I approve it. No email, no account.
        </Typography>
        <Button size="small" variant="outlined" color="inherit" onClick={onCancel} sx={{ ...pillButton, borderColor: "divider" }}>
          Cancel
        </Button>
        <Button size="small" variant="contained" disableElevation type="submit" disabled={sending} sx={pillButton}>
          {sending ? "Sending" : "Respond"}
        </Button>
      </Box>
    </Box>
  )
}

const Thanks = () => (
  <Typography role="status" variant="body2" sx={{ px: 1.5, py: 1.25, border: 1, borderColor: "divider", borderRadius: 1 }}>
    Thanks! Your response shows here after I approve it.
  </Typography>
)

/** "Write a response" until clicked, then the form, then the thank-you. */
function WriteBox({ slug }) {
  const [state, setState] = React.useState("closed") // closed | open | sent
  if (state === "sent") return <Thanks />
  if (state === "open") return <ResponseForm slug={slug} onCancel={() => setState("closed")} onSent={() => setState("sent")} />
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, color: "text.secondary", fontSize: "14px" }}>
        <Avatar sx={{ width: 32, height: 32, bgcolor: "divider" }} />
        Write a response
      </Box>
      <Box
        component="button"
        type="button"
        onClick={() => setState("open")}
        sx={{ textAlign: "left", font: "inherit", fontSize: "14px", color: "text.secondary", bgcolor: "action.hover", border: 0, borderRadius: 1, px: 1.5, py: 1.1, cursor: "text" }}
      >
        What are your thoughts?
      </Box>
    </Box>
  )
}

// The sort menu copies the canvas menu (agenthub tools/artifacts/static/app.css .menu, owner):
// 4px inset, 12px corners; items 34px high with 6px corners; hover a soft pill; the picked one an
// accent wash on the same pill, no tick.
const menuPaper = { mt: 0.5, minWidth: 180, p: "4px", border: 1, borderColor: "divider", borderRadius: "12px", backgroundImage: "none" }
const menuItem = {
  height: 34, minHeight: 34, px: "10px", borderRadius: "6px", fontSize: "14px",
  "& + &": { mt: "2px" },
  "&.Mui-selected, &.Mui-selected:hover, &.Mui-selected.Mui-focusVisible": {
    bgcolor: theme => `color-mix(in srgb, ${theme.palette.primary.main} 22%, transparent)`,
  },
}

function SortMenu({ sort, onSort }) {
  const [anchor, setAnchor] = React.useState(null)
  const pick = key => {
    onSort(key)
    setAnchor(null)
  }
  return (
    <>
      <Button size="small" onClick={e => setAnchor(e.currentTarget)} endIcon={<ExpandMoreIcon />} sx={{ px: 0, minWidth: 0, fontSize: "12px", letterSpacing: ".04em" }}>
        {SORTS[sort]}
      </Button>
      <Menu
        anchorEl={anchor}
        open={Boolean(anchor)}
        onClose={() => setAnchor(null)}
        slotProps={{ paper: { elevation: 8, sx: menuPaper }, list: { sx: { p: 0 } } }}
      >
        {Object.entries(SORTS).map(([key, label]) => (
          <MenuItem key={key} selected={key === sort} onClick={() => pick(key)} sx={menuItem}>
            {label}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}

/** Folds to four lines; "more" shows only when the fold really hides text. */
function ResponseText({ body }) {
  const [open, setOpen] = React.useState(false)
  const [cut, setCut] = React.useState(false)
  const box = React.useRef(null)
  const folded = !open
  React.useLayoutEffect(() => {
    const el = box.current
    setCut(folded && el.scrollHeight > el.clientHeight + 1)
  }, [body, folded])
  return (
    <>
      <Typography
        ref={box}
        variant="body1"
        sx={{
          fontSize: "15px",
          lineHeight: "24px",
          whiteSpace: "pre-line",
          overflowWrap: "anywhere",
          ...(folded && { display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" }),
        }}
      >
        {body}
      </Typography>
      {cut && (
        <Button size="small" onClick={() => setOpen(true)} sx={linkButton}>
          more
        </Button>
      )}
    </>
  )
}

function Clap({ response }) {
  const [claps, setClaps] = React.useState(response.claps)
  const clap = () => {
    const key = `clap:${response.id}`
    if (!firstTime(key)) return
    setClaps(n => n + 1)
    postJson("/api/claps", { id: response.id }).catch(() => {
      forget(key)
      setClaps(n => n - 1)
    })
  }
  return (
    <Button size="small" onClick={clap} startIcon={<ClapIcon />} aria-label="Clap" sx={{ ...linkButton, textDecoration: "none", "&:hover": { color: "text.primary", background: "none" } }}>
      {claps > 0 ? claps : ""}
    </Button>
  )
}

/** Avatar, name (with the Author tag) and date line; `children` add to the date line. */
export function ResponseHeader({ response, date, children }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, mb: 1.25 }}>
      <Avatar sx={{ width: 32, height: 32, bgcolor: "divider", color: "text.primary", fontSize: "13px", fontWeight: 500 }}>
        {response.is_author ? "AY" : response.name.charAt(0).toUpperCase()}
      </Avatar>
      <Box sx={{ minWidth: 0 }}>
        <Typography component="div" sx={{ fontSize: "14px", fontWeight: 500, lineHeight: "18px" }}>
          {response.name}
          {response.is_author && <Chip label="Author" size="small" variant="outlined" sx={{ ml: 0.75, height: 18, fontSize: "11px" }} />}
        </Typography>
        <Typography variant="body2" sx={{ color: "text.secondary", fontSize: "13px" }}>
          {date}
          {children}
        </Typography>
      </Box>
    </Box>
  )
}

function ResponseItem({ slug, response, isReply = false }) {
  const [replying, setReplying] = React.useState(false)
  const [sent, setSent] = React.useState(false)
  return (
    <Box sx={isReply ? { mt: 1.75, ml: 1.5, pl: 1.75, borderLeft: 2, borderColor: "divider" } : { py: 2, borderBottom: 1, borderColor: "divider" }}>
      <ResponseHeader response={response} date={shortDate(response.created_at)} />
      <ResponseText body={response.body} />
      <Box sx={{ display: "flex", alignItems: "center", gap: 2, mt: 1.25 }}>
        <Clap response={response} />
        {!isReply && (
          <Button size="small" onClick={() => setReplying(true)} sx={linkButton}>
            Reply
          </Button>
        )}
      </Box>
      {response.replies?.map(reply => (
        <ResponseItem key={reply.id} slug={slug} response={reply} isReply />
      ))}
      {(replying || sent) && (
        <Box sx={{ mt: 2, ml: 1.5 }}>
          {sent ? <Thanks /> : <ResponseForm slug={slug} parentId={response.id} onCancel={() => setReplying(false)} onSent={() => setSent(true)} />}
        </Box>
      )}
    </Box>
  )
}

export default function Responses({ slug, responses }) {
  const [sort, setSort] = React.useState("relevant")
  const list = threads(responses, sort)
  return (
    <Box id="responses" component="section" sx={{ scrollMarginTop: "72px" }}>
      <Typography variant="h3" sx={panelHeading}>
        Responses ({responseCount(responses)})
      </Typography>
      <Box sx={{ py: 2 }}>
        <WriteBox slug={slug} />
      </Box>
      {list.length > 0 && (
        <>
          <Box sx={{ pb: 1, borderBottom: 1, borderColor: "divider" }}>
            <SortMenu sort={sort} onSort={setSort} />
          </Box>
          {list.map(response => (
            <ResponseItem key={response.id} slug={slug} response={response} />
          ))}
        </>
      )}
    </Box>
  )
}
