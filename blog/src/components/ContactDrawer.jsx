// Contact form in the shared popup (Popup.jsx). It posts to the home page's API (abdyas.dev/api/contact),
// the same one the home page's form uses, behind the same Cloudflare Turnstile check.
import * as React from "react"

import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import Link from "@mui/material/Link"
import TextField from "@mui/material/TextField"
import Typography from "@mui/material/Typography"

import Popup, { popupText } from "./Popup"
import { fieldCorners, pillButton } from "./Responses"
import { humanToken } from "../lib/turnstile.js"

const API = "https://abdyas.dev/api/contact"

export default function ContactDrawer(props) {
  const [status, setStatus] = React.useState("idle") // idle | sending | sent
  const [error, setError] = React.useState("")
  const widget = React.useRef(null)

  const onSubmit = async e => {
    e.preventDefault()
    const form = e.currentTarget
    setError("")
    if (!form.checkValidity()) {
      setError("Please fill in your name, a valid email and a message.")
      return
    }
    const data = Object.fromEntries(new FormData(form))
    setStatus("sending")
    try {
      const token = await humanToken(widget.current)
      const res = await fetch(API, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...data, token }),
      })
      const out = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(out.error || "Something went wrong. Please try again later.")
      form.reset()
      setStatus("sent")
    } catch (err) {
      setError(err.message)
      setStatus("idle")
    }
  }

  // once sent, only the thank-you shows
  const sent = status === "sent"
  return (
    <Popup open={props.open} onClose={props.onClose} title="Reach me out" hideTitle={sent}>
      {sent ? (
        <Typography role="status" sx={{ py: "2rem", textAlign: "center", fontWeight: 500 }}>
          Sent. Thank you!
        </Typography>
      ) : (
        <>
          <Typography sx={{ ...popupText, m: 0, mb: "12px" }}>
            Have any questions, feedback or want to say hi? Fill the form, or{" "}
            <Link href="https://abdyas.dev" color={"inherit"}>
              email me
            </Link>
            , whichever is convenient.
          </Typography>
          {/* the response form's fields and button (Responses.jsx), placeholders instead of labels */}
          <Box component="form" noValidate onSubmit={onSubmit} sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
            <TextField name="name" placeholder="Name" size="small" fullWidth required inputProps={{ maxLength: 100, "aria-label": "Name" }} sx={fieldCorners} />
            <TextField name="email" type="email" placeholder="Email" size="small" fullWidth required inputProps={{ maxLength: 200, "aria-label": "Email" }} sx={fieldCorners} />
            <TextField
              name="message"
              placeholder="Something nice 😅"
              multiline
              rows={3}
              required
              inputProps={{ maxLength: 4000, "aria-label": "Message" }}
              sx={fieldCorners}
            />
            <div ref={widget} />
            {error && (
              <Typography role="alert" variant="body2" sx={{ color: "error.main" }}>
                {error}
              </Typography>
            )}
            <Box sx={{ display: "flex", justifyContent: "flex-end" }}>
              <Button size="small" variant="contained" disableElevation type="submit" disabled={status === "sending"} sx={pillButton}>
                {status === "sending" ? "Sending" : "Send"}
              </Button>
            </Box>
          </Box>
        </>
      )}
    </Popup>
  )
}
