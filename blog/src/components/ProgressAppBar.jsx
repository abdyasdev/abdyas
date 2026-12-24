// Reading bar over the top bar once a post is scrolled (mockup abdyas.redesign-post-scrolled):
// the post title, a close icon and a 2px line for how far you have read. Close hides only this bar
// for the rest of the visit (owner); desktop shows no bar (frame.css).
import * as React from "react"
import Fade from "@mui/material/Fade"
import useScrollTrigger from "@mui/material/useScrollTrigger"
import CloseIcon from "@mui/icons-material/Close"

export default function ProgressAppBar({ text, percent }) {
  const trigger = useScrollTrigger({ disableHysteresis: false, threshold: 300 })
  const value = Math.min(100, Math.max(0, Math.round(percent || 0)))
  const [closed, setClosed] = React.useState(false)

  return (
    <Fade in={trigger && !closed}>
      <div className="sb mui-fixed">
        <div className="sb-in">
          <span className="sb-t">{text}</span>
          <button type="button" className="sb-x" aria-label="Close" onClick={() => setClosed(true)}>
            <CloseIcon fontSize="small" />
          </button>
        </div>
        <span className="sb-p" role="progressbar" aria-label="Read" aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} style={{ width: `${value}%` }} />
      </div>
    </Fade>
  )
}
