// /admin: the owner approves, deletes or answers reader responses (approved mockup
// abdyas.blog-admin-opt-a.html). Cloudflare Access lets only the owner reach this page and its API.
import * as React from "react"

import Layout from "../components/Layout"

import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import Chip from "@mui/material/Chip"
import Link from "@mui/material/Link"
import TextField from "@mui/material/TextField"
import Typography from "@mui/material/Typography"

import { ResponseHeader } from "../components/Responses"
import { getJson, postJson } from "../lib/api.js"

const TABS = { pending: "Pending", approved: "Approved" }
const pill = { borderRadius: "2rem", textTransform: "none", fontWeight: 500, borderColor: "divider" }
const longDate = iso =>
  new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", hour12: false })

/** Both lists, reloaded after every change so the counts in the tabs stay true. */
function useModeration() {
  const [lists, setLists] = React.useState(null)
  const [error, setError] = React.useState("")
  const load = React.useCallback(async () => {
    try {
      const [pending, approved] = await Promise.all(
        Object.keys(TABS).map(status => getJson(`/api/admin/responses?status=${status}`).then(out => out.responses))
      )
      setLists({ pending, approved })
      setError("")
    } catch (err) {
      setError(err.message)
    }
  }, [])
  React.useEffect(() => {
    load()
  }, [load])
  /** Runs an admin action, then reloads. True when it worked; a failure shows above the list. */
  const act = async (path, body) => {
    try {
      await postJson(path, body)
      await load()
      return true
    } catch (err) {
      setError(err.message)
      return false
    }
  }
  return { lists, error, act }
}

function ReplyForm({ response, onPublish, onCancel }) {
  const [body, setBody] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const publish = async () => {
    setBusy(true)
    await onPublish(body)
    setBusy(false)
  }
  return (
    <Box sx={{ mt: 1.75, ml: 1.5, pl: 1.75, borderLeft: 2, borderColor: "divider", display: "flex", flexDirection: "column", gap: 1 }}>
      <Typography variant="body2" sx={{ color: "text.secondary", fontSize: "13px" }}>
        Reply to {response.name} as abdyas <Chip label="Author" size="small" variant="outlined" sx={{ height: 18, fontSize: "11px" }} />
      </Typography>
      <TextField multiline minRows={3} autoFocus value={body} onChange={e => setBody(e.target.value)} inputProps={{ maxLength: 2000, "aria-label": "Reply" }} />
      <Typography variant="caption" sx={{ color: "text.secondary" }}>
        The reply is published at once with the Author tag.
      </Typography>
      <Box sx={{ display: "flex", gap: 1 }}>
        <Button size="small" variant="contained" disableElevation disabled={busy || !body.trim()} onClick={publish} sx={pill}>
          Publish reply
        </Button>
        <Button size="small" variant="outlined" color="inherit" onClick={onCancel} sx={pill}>
          Cancel
        </Button>
      </Box>
    </Box>
  )
}

function Item({ response, title, act: runAction, nested = false }) {
  const [replying, setReplying] = React.useState(false)
  const [confirming, setConfirming] = React.useState(false)
  const [busy, setBusy] = React.useState(false) // one action at a time: a second click would 404
  const act = async (path, body) => {
    setBusy(true)
    const done = await runAction(path, body)
    setBusy(false)
    return done
  }
  const canReply = !response.parent_id && response.status === "approved" // approve first; one level deep
  return (
    <Box component="article" sx={nested ? { mt: 1.75, ml: 1.5, pl: 1.75, borderLeft: 2, borderColor: "divider" } : { py: 2, borderBottom: 1, borderColor: "divider" }}>
      <ResponseHeader response={response} date={longDate(response.created_at)}>
        {!nested && (
          <>
            {" · on "}
            <Link href={`/post/${response.post}/#responses`} color="inherit">
              {title}
            </Link>
          </>
        )}
      </ResponseHeader>
      {response.parent_id && !nested && (
        <Typography variant="body2" sx={{ mb: 1, pl: 1.5, borderLeft: 2, borderColor: "divider", color: "text.secondary", fontSize: "13px" }}>
          Reply to {response.parent_name}: “{response.parent_excerpt}…”
        </Typography>
      )}
      <Typography sx={{ fontSize: "15px", lineHeight: "24px", whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{response.body}</Typography>
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mt: 1.5 }}>
        {response.status === "pending" && (
          <Button size="small" variant="contained" disableElevation disabled={busy} onClick={() => act("/api/admin/approve", { id: response.id })} sx={pill}>
            Approve
          </Button>
        )}
        {canReply && !replying && (
          <Button size="small" variant="outlined" color="inherit" onClick={() => setReplying(true)} sx={pill}>
            Reply
          </Button>
        )}
        {confirming ? (
          <>
            <Button size="small" variant="outlined" color="error" disabled={busy} onClick={() => act("/api/admin/delete", { id: response.id })} sx={pill}>
              {response.replies?.length ? "Delete with its replies" : "Delete for good"}
            </Button>
            <Button size="small" variant="outlined" color="inherit" onClick={() => setConfirming(false)} sx={pill}>
              Keep
            </Button>
          </>
        ) : (
          <Button size="small" variant="outlined" color="error" onClick={() => setConfirming(true)} sx={pill}>
            Delete
          </Button>
        )}
      </Box>
      {replying && (
        <ReplyForm
          response={response}
          onCancel={() => setReplying(false)}
          onPublish={async body => (await act("/api/admin/reply", { parent_id: response.id, body })) && setReplying(false)}
        />
      )}
      {response.replies?.map(reply => (
        <Item key={reply.id} response={reply} act={act} nested />
      ))}
    </Box>
  )
}

/** Approved replies sit under their parent when it is in the same list; others stand alone. */
function nest(responses) {
  const ids = new Set(responses.map(r => r.id))
  const replies = new Map()
  for (const r of responses) if (r.parent_id && ids.has(r.parent_id)) replies.set(r.parent_id, [...(replies.get(r.parent_id) || []), r])
  return responses.filter(r => !(r.parent_id && ids.has(r.parent_id))).map(r => ({ ...r, replies: (replies.get(r.id) || []).reverse() }))
}

export default function AdminPage({ site, titles }) {
  const [tab, setTab] = React.useState("pending")
  const { lists, error, act } = useModeration()
  const shown = lists ? nest(lists[tab].map(r => ({ ...r, status: tab }))) : []
  return (
    <Layout site={site}>
      <Box>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1.5, flexWrap: "wrap", mb: 1 }}>
          <Typography variant="h1" sx={{ fontSize: "24px !important", fontWeight: 700, lineHeight: "32px" }}>
            Responses
          </Typography>
          <Box sx={{ display: "flex", gap: 1 }}>
            {Object.entries(TABS).map(([key, label]) => (
              <Button
                key={key}
                size="small"
                variant="outlined"
                color={key === tab ? "primary" : "inherit"}
                onClick={() => setTab(key)}
                aria-pressed={key === tab}
                sx={pill}
              >
                {label} ({lists ? lists[key].length : "…"})
              </Button>
            ))}
          </Box>
        </Box>
        {error && (
          <Typography role="alert" variant="body2" sx={{ color: "error.main", py: 1 }}>
            {error}
          </Typography>
        )}
        {lists && shown.length === 0 && (
          <Box sx={{ py: 5 }}>
            <Typography>No {TABS[tab].toLowerCase()} responses.</Typography>
            {tab === "pending" && (
              <Typography variant="body2" sx={{ color: "text.secondary", mt: 0.5 }}>
                New responses show up here.
              </Typography>
            )}
          </Box>
        )}
        {shown.map(response => (
          <Item key={response.id} response={response} title={titles[response.post] || response.post} act={act} />
        ))}
      </Box>
    </Layout>
  )
}
