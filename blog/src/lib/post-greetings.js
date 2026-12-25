// Copyright (c) 2026 abdyas.dev, all rights reserved (see LICENSE).
// When the logo moves on a post: a greeting soon after opening, a glance at the title as it slides
// into the top bar, a goodbye at the end. Nothing in between, and nothing runs while reading: the
// browser itself reports the two places in the text.
import { animateLogo } from "../../../_home/public/logo-motion.js"

const HELLO_AFTER = 5000 // ms after the page opens
const BAR_HEIGHT = 57 // px
const END_CLEAR = 120 // px; at least 170 lie under that row, so every post can reach it
const NARROW = "(max-width: 1180px)" // as frame.css .hd-t
const TRY_AGAIN = 300 // ms, while another movement is still going on

/** `greet` sends the cat out for one greeting. Returns the function that stops watching. */
export function watchPost({ header, mark, greet }) {
  const logo = animateLogo(mark.querySelector("svg"))
  const isAtRest = () => header.dataset.morph === "home" && !logo.isMoving()
  let titleInBar // undefined until the browser's first report
  let glanced = false
  let ended = false
  let timer = 0

  const greetWhenFree = () => {
    if (isAtRest()) greet()
    else timer = setTimeout(greetWhenFree, TRY_AGAIN)
  }
  const hello = () => {
    if (document.hidden) document.addEventListener("visibilitychange", waitForHello, { once: true })
    else if (!titleInBar && !ended) greetWhenFree() // else already reading
  }
  const waitForHello = () => {
    timer = setTimeout(hello, HELLO_AFTER)
  }

  const title = new IntersectionObserver(
    ([entry]) => {
      const opened = titleInBar === undefined
      titleInBar = !entry.isIntersecting && entry.boundingClientRect.bottom <= BAR_HEIGHT
      if (opened || !titleInBar || glanced || ended || window.matchMedia(NARROW).matches || !isAtRest()) return
      glanced = true
      logo.glance()
    },
    { rootMargin: `-${BAR_HEIGHT}px 0px 0px 0px` },
  )
  // the row under the post's last line stands clear of the window's bottom, or is past it
  const end = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting && entry.boundingClientRect.top > 0) return
      ended = true
      end.disconnect()
      clearTimeout(timer)
      greetWhenFree()
    },
    { rootMargin: `0px 0px -${END_CLEAR}px 0px` },
  )
  // narrow screens cover the top bar with the reading bar (.sb) and show no title in it: hello only
  if (!window.matchMedia(NARROW).matches) end.observe(document.querySelector(".pe"))
  title.observe(document.querySelector(".pg-title"))
  waitForHello()

  return () => {
    clearTimeout(timer)
    logo.stop()
    title.disconnect()
    end.disconnect()
    document.removeEventListener("visibilitychange", waitForHello)
  }
}
