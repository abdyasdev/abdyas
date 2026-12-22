// Contact and privacy popups (approved mockups abdyas.blog-home-contact / -privacy): a centered
// dialog with an X from 600px up, the bottom sheet below. Both close on Esc, a click outside and
// (dialog) the X; MUI keeps focus inside and stops the page scrolling behind.
// Type as a post: the title is the post title (frame.css .pg-title), the text the post body's font.
import * as React from "react"

import Box from "@mui/material/Box"
import Button from "@mui/material/Button"
import Dialog from "@mui/material/Dialog"
import IconButton from "@mui/material/IconButton"
import Typography from "@mui/material/Typography"

import { pillButton } from "./Responses" // the response form's Respond button, as Send and Got it

const titleSx = {
  m: 0,
  pr: "40px", // clear of the X
  font: "900 32px/40px Roboto, sans-serif",
  letterSpacing: "-.016em",
  "@media (max-width: 640px)": { fontSize: "26px", lineHeight: "34px" },
  "&[hidden]": { display: "none" },
}
// post body font at the phone size scaled down to 16/26 (owner), grey like the old lead
export const popupText = {
  fontFamily: '"Charis SIL", Charter, Georgia, serif',
  fontSize: "16px",
  lineHeight: "26px",
  letterSpacing: "-.003em",
  color: "text.secondary",
}

// One MUI Dialog; CSS alone makes it a sheet below 600px, so it follows a resize and renders the
// same on the server.
const PHONE = "@media (max-width: 599.95px)"
const dialogSx = {
  backdropFilter: "blur(4px)",
  [PHONE]: { "& .MuiDialog-container": { alignItems: "flex-end" } },
}
const paperSx = theme => ({
  m: 0,
  width: "min(600px, calc(100vw - 48px))",
  maxWidth: "none",
  maxHeight: "calc(100vh - 48px)",
  borderRadius: "8px",
  border: "1px solid rgba(0, 0, 0, .08)",
  boxShadow: "0 24px 64px rgba(0, 0, 0, .2)",
  ...theme.applyStyles("dark", { borderColor: "rgba(255, 255, 255, .08)", boxShadow: "0 24px 64px rgba(0, 0, 0, .6)" }),
  // phone: the old bottom drawer (full width, square corners, slides up)
  [PHONE]: {
    width: "100%",
    maxHeight: "90vh",
    border: 0,
    borderRadius: 0,
    boxShadow: "none",
    animation: "popup-sheet-up .225s cubic-bezier(0, 0, .2, 1)",
    "@media (prefers-reduced-motion: reduce)": { animation: "none" },
  },
  "@keyframes popup-sheet-up": { from: { transform: "translateY(100%)" } },
})
const closeSx = {
  position: "absolute",
  top: 12,
  right: 12,
  width: 40,
  height: 40,
  color: "text.secondary",
  "&:hover": { color: "text.primary" },
  [PHONE]: { display: "none" }, // the sheet closes by a tap outside, as before
}
const bodySx = {
  p: "40px 48px 36px",
  display: "flex",
  flexDirection: "column",
  gap: "12px",
  [PHONE]: { p: "20px 16px" }, // the drawer's Container gutters and margins
}

/** `hideTitle` hides the heading (contact, once sent); it still names the dialog, as on the home page. */
export default function Popup({ open, onClose, title, hideTitle = false, children }) {
  const titleId = React.useId()
  return (
    <Dialog open={open} onClose={onClose} maxWidth={false} aria-labelledby={titleId} slotProps={{ paper: { elevation: 0, sx: paperSx } }} sx={dialogSx}>
      <IconButton onClick={onClose} aria-label="Close" title="Close" sx={closeSx}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </IconButton>
      <Box sx={bodySx}>
        <Typography id={titleId} component="h2" hidden={hideTitle} sx={titleSx}>
          {title}
        </Typography>
        {children}
      </Box>
    </Dialog>
  )
}

/** The privacy summary (content/home/privacy.md, "## Summary"), the same text as the home page's popup. */
export function PrivacyPopup({ open, onClose, paragraphs }) {
  return (
    <Popup open={open} onClose={onClose} title="Privacy Policy">
      {paragraphs.map(p => (
        <Typography key={p} sx={{ ...popupText, m: 0 }}>
          {p}
        </Typography>
      ))}
      <Box sx={{ mt: "4px" }}>
        <Button size="small" variant="contained" disableElevation onClick={onClose} sx={pillButton}>
          Got it
        </Button>
      </Box>
    </Popup>
  )
}
