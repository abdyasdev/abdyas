// Shown at the bottom of every page until the reader clicks OK, once per browser (approved mockup
// abdyas.blog-home-notice). It only informs: nothing on the site waits for the click.
// The home page has the same one (_home/public/notice.js): change both together.
import * as React from "react"

const KEY = "privacy-notice-ok"

/** `linkProps`: the privacy link's props, the same as the footer's. */
export default function PrivacyNotice({ linkProps }) {
  const [open, setOpen] = React.useState(false) // the server render cannot know the earlier OK
  React.useEffect(() => {
    try {
      setOpen(!localStorage.getItem(KEY))
    } catch {
      // storage blocked: the OK could not be kept, so do not ask on every page
    }
  }, [])
  const accept = () => {
    setOpen(false)
    try {
      localStorage.setItem(KEY, "1")
    } catch {}
  }
  if (!open) return null
  return (
    <div className="pn-wrap mui-fixed">
      <div className="pn" role="region" aria-label="Privacy notice">
        <p>
          By continuing to use this site, you agree to my <a {...linkProps}>Privacy Policy</a>.
        </p>
        <button type="button" className="nw-c nw-f" onClick={accept}>
          OK
        </button>
      </div>
    </div>
  )
}
