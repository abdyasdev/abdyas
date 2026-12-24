// A YouTube video that loads only after a click: until then nothing is asked from YouTube.
// Without JavaScript the button is a plain link to the video.
import React, { useState } from "react"

export default function VideoPlayer({ id, title, poster }) {
  const [playing, setPlaying] = useState(false)
  if (playing)
    return (
      <iframe
        className="post-video"
        src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
        title={title}
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
      />
    )
  return (
    <a
      className="post-video"
      href={`https://www.youtube.com/watch?v=${id}`}
      target="_blank"
      rel="noopener"
      aria-label={`Play video: ${title}`}
      onClick={e => {
        e.preventDefault()
        setPlaying(true)
      }}
    >
      {poster && <img src={poster} alt="" loading="lazy" />}
      <span>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="10" />
          <path d="M10 8l6 4-6 4z" />
        </svg>
        Play video
      </span>
    </a>
  )
}
